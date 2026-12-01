// 「已佩戴徽章清單」（列印用）— 測試
//
// 風險：清單同 3D 唔一致（列出冇戴嘅章／漏咗戴緊嘅章），或者位置分組得個英文 key。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUi, render, h } from './_render.mjs';

const ui = await loadUi();
await ui.loadAllRules();

const R = (id) => ui.SECTIONS[id];
const LANGS = ['zh', 'en'];

const wrap = async (lang, node) => render(await h(ui.LangProvider, null, node), { lang });

test('清單只列「有戴」嘅章：同 badges 開關一致', async () => {
  const rules = R('scout');
  const on = rules.badges
    .filter((b) => !b.group)
    .slice(0, 2)
    .map((b) => b.id);
  const badges = Object.fromEntries(on.map((id) => [id, 'yes']));
  for (const lang of LANGS) {
    const html = await wrap(lang, await h(ui.WornList, { rules, badges, picks: { level: null } }));
    const total = (html.match(/<li>/g) || []).length;
    assert.equal(total, on.length, `${lang}：清單項數同開關唔一致`);
  }
});

test('「none」／冇開關嘅章唔會出現（唔會列咗未考到嘅）', async () => {
  const rules = R('scout');
  const all = rules.badges.filter((b) => !b.group);
  const badges = {};
  for (const b of all) badges[b.id] = 'none';
  badges[all[0].id] = 'yes';
  const html = await wrap('zh', await h(ui.WornList, { rules, badges, picks: { level: null } }));
  const items = (html.match(/<li>/g) || []).length;
  assert.equal(items, 1);
  assert.ok(html.includes(all[0].zh.name), '揀中嘅章名要出');
});

test('一個都冇揀：出提示，唔會出空列表', async () => {
  const rules = R('cub');
  for (const lang of LANGS) {
    const html = await wrap(lang, await h(ui.WornList, { rules, badges: {}, picks: {} }));
    assert.ok(html.includes('wornlist'), `${lang}：冇清單區塊`);
    assert.ok(!html.includes('<ul class="wornlist__items"'), `${lang}：唔應該有空列表`);
  }
});

test('位置分組有中文標題（唔會露出 worn.part.xxx 呢個 key）', async () => {
  const rules = R('cub');
  const badges = Object.fromEntries(rules.badges.map((b) => [b.id, 'yes']));
  for (const lang of LANGS) {
    const html = await wrap(lang, await h(ui.WornList, { rules, badges, picks: {} }));
    assert.ok(!/worn\.part\./.test(html), `${lang}：有未翻譯嘅位置 key`);
    assert.ok(/wornlist__head/.test(html));
  }
});

test('成年成員：清單跟制服（u1／u2 只列該套制服戴得嘅章）', async () => {
  const rules = R('leader');
  const badges = Object.fromEntries(rules.badges.map((b) => [b.id, 'yes']));
  const a = await wrap('zh', await h(ui.WornList, { rules, badges, picks: { level: 'group' }, uid: 'u1' }));
  const b = await wrap('zh', await h(ui.WornList, { rules, badges, picks: { level: 'group' }, uid: 'u2' }));
  assert.notEqual(a, b, 'u1 同 u2 嘅清單唔應該一樣');
});

test('「規定」分頁真係有清單（唔止元件自己 render 得到）', async () => {
  const html = await wrap(
    'zh',
    await h(ui.RulesTab, {
      section: 'cub',
      rules: R('cub'),
      variant: 'land',
      outfit: { gender: 'boy', uniform: 'u1' },
      badges: { membership: 'yes' },
      picks: { level: null },
    }),
  );
  assert.ok(html.includes('wornlist'), '規定分頁冇出清單');
});
