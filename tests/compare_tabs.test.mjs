// 比較頁三分頁（現有 / 建議 / 比較）— 2026-12-06 · © SCOUT SYSTEM
//
// 用戶原話：「我就想簡單 點1個分頁可以選不同支部看齊現在的
//             點另一個分頁再選可以看齊 建議的
//             最後再1個分頁就是 左面現有 右面建議 可以同時看兩個3D 人仔」
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const rd = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const SECS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

test('比較頁：有三個分頁（現有／建議／比較）', () => {
  const src = rd('src/ui/CompareTab.jsx');
  assert.match(src, /id: 'current'/, '缺「現有」分頁');
  assert.match(src, /id: 'proposal'/, '缺「建議」分頁');
  assert.match(src, /id: 'compare'/, '缺「比較」分頁');
  assert.match(src, /zh: '現有'/, '現有分頁冇中文名');
  assert.match(src, /zh: '建議'/, '建議分頁冇中文名');
  assert.match(src, /zh: '比較'/, '比較分頁冇中文名');
});

test('比較頁：每個分頁可以自己揀支部', () => {
  const src = rd('src/ui/CompareTab.jsx');
  assert.match(src, /SectionPicker/, '冇支部揀選元件');
  assert.match(src, /const \[pick, setPick\]/, '冇記住每個分頁揀咗邊個支部');
  assert.match(src, /SECTION_IDS/, '冇用支部清單');
});

test('比較頁：用返 app 本身嘅 Scene（唔准自製 renderer）', () => {
  const src = rd('src/ui/CompareTab.jsx');
  assert.match(src, /import\('\.\.\/three\/Scene\.jsx'\)|from '\.\.\/three\/Scene\.jsx'/, '冇用 app 嘅 Scene');
  // 唔准再出現自製 CPU 光柵化
  assert.ok(!/renderFigure|figureFor|figurePlan/.test(src), '唔應該再有自製 renderer');
  assert.ok(!existsSync(new URL('src/compare', ROOT)), 'src/compare（舊自製 renderer）應該已經移除');
  assert.ok(!existsSync(new URL('src/ui/CompareThree.jsx', ROOT)), 'CompareThree（舊三格）應該已經移除');
});

test('比較頁：比較分頁係「左現有 右建議」兩格並排', () => {
  const src = rd('src/ui/CompareTab.jsx');
  assert.match(src, /cmpair/, '冇左右並排容器');
  const css = rd('src/styles.css');
  assert.match(css, /\.cmpair\s*\{[^}]*grid-template-columns:\s*1fr 1fr/, 'cmpair 未設兩欄');
  assert.match(css, /@media \(max-width: 760px\)/, '窄位冇轉做上下排');
});

test('比較頁：接入 App 嘅分頁', () => {
  const app = rd('src/App.jsx');
  assert.match(app, /import CompareTab from '\.\/ui\/CompareTab\.jsx'/, 'App 冇 import 新 CompareTab');
  assert.match(app, /<CompareTab section=\{section\} rules=\{RULES\} lang=\{lang\}/, 'App 使用點唔啱');
  assert.ok(!/CompareThree/.test(app), 'App 仲有引用舊 CompareThree');
});

test('新建議規則：6 份都同步到 public/rules-new（fetch 讀得到）', () => {
  assert.ok(existsSync(new URL('scripts/sync_new_rules.mjs', ROOT)), '冇 sync 腳本');
  const pkg = JSON.parse(rd('package.json'));
  assert.match(pkg.scripts.build, /sync_new_rules\.mjs/, 'build 冇跑 sync_new_rules');
  for (const s of SECS) {
    const src = JSON.parse(rd(`compare/rules-new/${s}_rules_v1.0.json`));
    const out = new URL(`public/rules-new/${s}_rules_v1.0.json`, ROOT);
    assert.ok(existsSync(out), `public/rules-new/${s} 唔見咗`);
    const got = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(got.badges.length, src.badges.length, `${s}：同步後章數唔同`);
  }
  // 唔准再有 gzip（試過，唔值）
  const files = readdirSync(new URL('public/rules-new/', ROOT));
  assert.ok(!files.some((f) => f.endsWith('.gz')), '唔應該再有 .gz（已改回 plain JSON）');
});
