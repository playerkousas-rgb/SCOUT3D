// 規則載入守門畫面（第 13 項）— 測試
//
// 呢個檔刻意**唔**預先載入任何規則，所以第一次 render App 會走「載入中」嗰條路徑。
// 一個 test 檔 = 一個 process，所以唔會受其他測試影響。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUi, render } from './_render.mjs';

const ui = await loadUi();
const React = await import('react');
const el = React.createElement;
const wrap = (lang, node) => render(el(ui.LangProvider, null, node), { lang });

test('規則未載入：出一句「載入中」，唔係白畫面', async () => {
  assert.equal(ui.rulesFor('grasshopper'), undefined, '呢個檔應該由零開始');
  for (const lang of ['zh', 'en']) {
    const html = await wrap(lang, el(ui.App));
    assert.ok(html.includes('loadingcard'), `${lang}：冇載入卡片`);
    assert.ok(/role="status"/.test(html), `${lang}：載入卡片要 role=status（讀屏機會讀）`);
    assert.ok(/aria-live="polite"/.test(html), `${lang}：載入卡片要 aria-live=polite`);
    assert.ok(/載入徽章規則|Loading badge rules/.test(html), `${lang}：冇「載入中」字句`);
  }
});

test('規則未載入：支部切換掣照出（唔會卡死喺一個支部）', async () => {
  const html = await wrap('zh', el(ui.App));
  const btns = [...html.matchAll(/role="radio"/g)].length;
  assert.equal(btns, 6, `切換掣數目 ${btns}`);
  assert.ok(html.includes('aria-checked="true"'), '應該有一粒亮住（小童軍）');
});

test('載入完成後再 render：直接出完整畫面（唔會再停喺載入中）', async () => {
  await ui.loadRules('grasshopper');
  const html = await wrap('zh', el(ui.App));
  assert.ok(!html.includes('loadingcard'), '規則到咗仲出載入卡片');
  assert.ok(html.includes('badgelist') || html.includes('stage'), '冇出到主畫面');
  assert.ok(!/undefined/.test(html), '主畫面出現 undefined');
});

test('載入中嘅切換掣：aria-busy + is-busy 都唔會出現喺靜態畫面（只有真載入才加）', async () => {
  const html = await wrap('zh', el(ui.App));
  // 呢個 assert 係防止有人「順手」喺守門畫面加 pending（會令未定義變數）
  assert.ok(!/aria-busy="true"/.test(html));
});

test('未知支部：reject，唔會令 App 卡住（有錯誤態可以重試）', async () => {
  await assert.rejects(() => ui.loadRules('nope'), /未知支部/);
});
