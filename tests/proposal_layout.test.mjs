// 新建議規則的獨立佩戴排法回歸測試 — 2026-12-07 · © SCOUT SYSTEM
//
// 現在（Figure 1）保留鎖定資料；建議（Figure 2）用自己的 slot／anchor。
// 不可為了塞進同一行而把不同尺寸的右袖章縮小，也不可把服務年星拆成直行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeFor, visible } from '../src/three/badgeLayout.js';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const proposal = (section) => load(`../compare/rules-new/${section}_rules_v1.0.json`);
const current = (section) => load(`../src/data/${section}_rules_v1.0.json`);
const outfit = {
  gender: 'boy',
  finish: 'painted',
  invested: true,
  variant: 'land',
  sweater: false,
  school: false,
  vest: false,
  uniform: 'u3',
  occasion: 'formal',
  sash: false,
};

function allOn(rules) {
  return Object.fromEntries(rules.badges.map((b) => [b.id, b.choices ? (b.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
}

function proposedVisible(section, state = allOn(proposal(section))) {
  const rules = proposal(section);
  return visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
}

const one = (list, id) => {
  const p = list.find((item) => item.id === id);
  assert.ok(p, `missing ${id}`);
  return p;
};

test('現在和建議是獨立規則：Figure 1 的右袖 anchor 不會被建議 slot 取代', () => {
  for (const section of ['cub', 'scout']) {
    const oldTroop = current(section).badges.find((b) => b.id === 'troop');
    const newTroop = proposal(section).badges.find((b) => b.id === 'troop');
    assert.equal(oldTroop.anchor.slot, undefined, `${section} 現在旅章保持原本直接 anchor`);
    assert.equal(newTroop.anchor.slot, 'proposalSleeveR', `${section} 建議旅章必須用自己的右袖規則`);
    assert.notEqual(newTroop.anchor.slot, oldTroop.anchor.slot, `${section} 兩套規則不可混用`);
  }
});

test('建議幼童軍／童軍右袖按獨立行排列，原尺寸不會被塞進同一橫行', () => {
  for (const section of ['cub', 'scout']) {
    const shown = proposedVisible(section);
    const troop = one(shown, 'troop');
    const region = one(shown, 'region');
    const district = one(shown, 'district');
    const merit = one(shown, 'meritorious');
    assert.equal(troop.slot.name, 'proposalSleeveR');
    assert.equal(troop.slot.layer, 'unit');
    assert.equal(region.slot.layer, 'territory');
    assert.equal(district.slot.layer, 'territory');
    assert.equal(merit.slot.layer, 'meritorious');
    assert.equal(troop.w, 9, `${section} 旅章不可被壓縮`);
    assert.equal(merit.w, 9, `${section} 優異旅團章不可被壓縮`);
    assert.equal(region.v, district.v, `${section} 地域章和區章必須同一行`);
    assert.ok(troop.v < region.v && region.v < merit.v, `${section} 右袖行序必須由肩向袖口`);
  }
});

test('建議服務年星保持一條橫行，並以 proposal 專用 preserveRows 規則處理', () => {
  for (const section of ['cub', 'scout', 'venture', 'rover']) {
    const rules = proposal(section);
    assert.equal(rules.slots.pocketL.preserveRows, true, `${section} 缺少建議胸前行保留設定`);
    const stars = proposedVisible(section).filter((p) => p.id.startsWith('serviceStar'));
    assert.ok(stars.length >= 2, `${section} 需要至少兩枚服務年星測試橫排`);
    const y = stars[0].y;
    for (const star of stars) assert.ok(Math.abs(star.y - y) < 1e-9, `${section}/${star.id} 被錯誤拆到另一行`);
    const xs = stars.map((star) => star.x);
    assert.equal(new Set(xs).size, stars.length, `${section} 每枚服務年星要有自己的橫向位置`);
  }
});

test('建議左袖逐行採用工作小組次序，深資急救／拯溺不再錯放段章行', () => {
  const cub = proposal('cub');
  assert.deepEqual(
    cub.slots.proposalSleeveL.layers.map((layer) => layer.id),
    ['rowCore', 'act1', 'act2', 'rowW', 'rowC'],
  );

  const venture = proposedVisible('venture');
  for (const id of ['stageProject', 'stageService', 'stageActivity', 'stageExploration']) {
    const stage = one(venture, id);
    assert.equal(stage.slot.layer, 'row3', `${id} 應在段章第三行`);
    assert.ok(stage.w >= 3.8 - 1e-9, `${id} 不可因為四個並排而縮小`);
  }
  assert.equal(one(venture, 'firstAid').slot.layer, 'row5', '急救章應在第五行');
  assert.equal(one(venture, 'lifesaving').slot.layer, 'row5', '拯溺章應在第五行');

  const leader = proposal('leader');
  assert.deepEqual(
    leader.slots.proposalSleeveL.layers.map((layer) => layer.max),
    [2, 1, 1, 1, 1],
    '領袖五行容量必須跟建議相片',
  );
});

test('比較模式只為實際顯示的徽章載入靜態貼圖，避免雙 Canvas 同時耗盡 texture', () => {
  const blocky = readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8');
  assert.match(blocky, /shown\.map\(\(p\) => p\.art\)/, '靜態貼圖應由已顯示章計算');
  assert.ok(!/placeAll\(RULES, gender\)\.map\(\(p\) => p\.art\)/.test(blocky), '不可預載整套候選徽章圖');
});

test('建議規則短暫載入失敗後可以重試，切換模式／支部會重設局部 3D 錯誤邊界', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /setProposalErr\(false\);\s*loadNewRules\(section\)/, '重試前必須清除舊失敗狀態');
  assert.match(app, /setProposalErr\(false\);\s*setProposalRules\(r\)/, '成功後必須清除舊失敗狀態');
  assert.match(app, /key=\{`compare-current-\$\{section\}-\$\{look\}`\}/, '比較現在 figure 必須在切換時重設錯誤邊界');
  assert.match(app, /key=\{`compare-proposal-\$\{section\}-\$\{look\}`\}/, '比較建議 figure 必須在切換時重設錯誤邊界');
});
