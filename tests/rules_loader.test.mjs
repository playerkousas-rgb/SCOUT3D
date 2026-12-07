// 規則資料接需載入（第 13 項）— 測試
//
// 呢個檔案驗「載入機制本身」，唔驗規則內容（內容由各支部測試驗）。
// 重點：一個支部只落一次、未知支部要 reject、未載入嘅查詢要安全、預設徽章狀態要跟 JSON default。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// 註：src/data/rules.js 用 `import './x.json'`，Node 直接 import 會要 import attribute；
// 所以同其他 UI 測試一樣，經 esbuild 打包（同 Vite 一樣嘅 loader）再驗。
import { loadUi } from './_render.mjs';

const ui = await loadUi();
const { loadRules, loadAllRules, rulesFor, SECTIONS, SECTION_IDS, SECTION_NAMES, DEFAULT_SECTION, badgeById, badgeDefaultsFor, enableAllBadges, CUB_BADGES } = ui;

const json = (id) => JSON.parse(readFileSync(new URL(`../src/data/${id}_rules_v1.0.json`, import.meta.url), 'utf8'));

test('載入之前：SECTIONS 唔會 throw，只係回 undefined', () => {
  // 呢個 test 檔可能同其他 test 同一個 process，所以只驗「唔 throw + 型別」
  for (const id of SECTION_IDS) {
    assert.doesNotThrow(() => SECTIONS[id]);
  }
  assert.equal(typeof DEFAULT_SECTION, 'string');
  assert.ok(SECTION_IDS.includes(DEFAULT_SECTION));
});

test('loadRules：六個支部都載入到，同一份資料、同一個 id', async () => {
  const all = await loadAllRules();
  assert.equal(all.length, SECTION_IDS.length);
  for (const id of SECTION_IDS) {
    const rules = rulesFor(id);
    assert.ok(rules, `${id} 未載入`);
    assert.equal(rules.section.id, id);
    assert.ok(Array.isArray(rules.badges) && rules.badges.length > 0, `${id} 冇徽章`);
    assert.equal(rules, SECTIONS[id], `${id}：SECTIONS 同 rulesFor 要係同一個物件`);
  }
});

test('loadRules：同一個支部只解析一次（回同一個物件）', async () => {
  const a = await loadRules('scout');
  const b = await loadRules('scout');
  assert.equal(a, b);
});

test('loadRules：未知支部 reject（唔會靜靜回空規則）', async () => {
  await assert.rejects(() => loadRules('not-a-section'), /未知支部/);
});

test('rulesMeta：支部名同規則 JSON 完全一致（切換掣唔會寫錯名）', () => {
  for (const id of SECTION_IDS) {
    const j = json(id);
    assert.equal(SECTION_NAMES[id].zh, j.section.zh, `${id} 中文名`);
    assert.equal(SECTION_NAMES[id].en, j.section.en, `${id} 英文名`);
  }
});

test('rules.js 冇靜態 import 規則 JSON（否則入口 chunk 會食晒六個支部）', () => {
  const src = readFileSync(new URL('../src/data/rules.js', import.meta.url), 'utf8');
  assert.equal((src.match(/^import\s+\w+\s+from\s+'\.\/\w+_rules_v1\.0\.json'/gm) || []).length, 0);
  for (const id of SECTION_IDS) {
    assert.match(src, new RegExp(`\\b${id}:\\s*\\(\\)\\s*=>\\s*import\\(`), `${id} 冇 loader`);
  }
});

test('預設徽章狀態：有選項嘅章跟規則 JSON 嘅 default（唔係寫死）', () => {
  for (const id of SECTION_IDS) {
    const rules = rulesFor(id);
    const defaults = badgeDefaultsFor(id, rules);
    for (const b of rules.badges) {
      if (!('choices' in b)) continue;
      assert.equal(defaults[b.id], b.default, `${id}/${b.id} 預設值唔跟 JSON default`);
    }
  }
});

test('預設徽章狀態：基本章同以前一樣開住（小童軍、幼童軍、領袖）', () => {
  assert.deepEqual(badgeDefaultsFor('grasshopper', rulesFor('grasshopper')), {
    membership: true,
    progress: 2,
    grasshopperAward: false,
    troop: true,
    district: true,
    meritorious: false,
    commemorative: false,
  });
  const cub = badgeDefaultsFor('cub', rulesFor('cub'));
  for (const k of Object.keys(CUB_BADGES)) assert.equal(cub[k], CUB_BADGES[k], `cub.${k}`);
  const leader = badgeDefaultsFor('leader', rulesFor('leader'));
  for (const k of ['membership', 'hongKong', 'hkTitle', 'troop', 'ahq', 'region', 'district', 'epaulette', 'metalEpaulette']) {
    assert.equal(leader[k], true, `leader.${k} 應該預設開`);
  }
  for (const k of ['retiredPin', 'meritorious', 'nameTag', 'mourningBand', 'thanksBadge']) {
    assert.equal(leader[k], false, `leader.${k} 應該預設熄`);
  }
});

test('比較全章開啟：每種徽章都打開；選項章揀最高／最後一個有圖案的級別', () => {
  for (const id of SECTION_IDS) {
    const rules = rulesFor(id);
    const previous = { keep: 'unchanged' };
    const allOn = enableAllBadges(rules, previous);
    assert.equal(previous.keep, 'unchanged', `${id} 不可改寫原來 state`);
    assert.equal(allOn.keep, 'unchanged', `${id} 保留不相關 state`);
    for (const badge of rules.badges) {
      const preferred = badge.id === 'wings' ? badge.choices?.find((choice) => choice.id === 'flying' && choice.art)?.id : null;
      const expected = badge.choices ? (preferred ?? badge.choices.findLast((choice) => choice.art)?.id ?? badge.default ?? 'none') : badge.id === 'progress' ? 4 : true;
      assert.equal(allOn[badge.id], expected, `${id}/${badge.id} 未完全開啟`);
    }
  }
});

test('badgeById：搵唔到回 null（唔 throw）— 過期 id 唔會炸晒個 app', () => {
  const rules = rulesFor('scout');
  assert.equal(badgeById(rules, 'nope'), null);
  assert.equal(badgeById(null, 'membership'), null);
  assert.ok(badgeById(rules, rules.badges[0].id));
});
