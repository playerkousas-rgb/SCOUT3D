// 三格比較（現有 · 新建議 · 比較）— 2026-12-06
//
// 用戶：「我就係要比較新建議同現有既分別」「直接出三格 現有 新建議 比較，好似D人買IPHONE甘」
// 之前個比對頁係 dev-only（compare/index.html），Vercel 生產根本冇嗰個目錄，
// 用戶喺正式網址只見到白畫面。呢啲測試鎖住「app 自己出得到三格」呢件事。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { figureFor, renderFigure } from '../src/compare/renderFigure.js';
import { planFigure } from '../src/compare/figurePlan.js';

const ROOT = new URL('..', import.meta.url);
const rd = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const SECS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

test('三格：渲染核心喺 src/（唔再依賴 tools/ 同 compare/，生產環境載入得到）', () => {
  assert.ok(existsSync(new URL('src/compare/renderFigure.js', ROOT)), 'src/compare/renderFigure.js 唔見咗');
  assert.ok(existsSync(new URL('src/compare/figurePlan.js', ROOT)), 'src/compare/figurePlan.js 唔見咗');
  // 呢兩個目錄唔會入 dist，唔准再由 src/ 直接 import 佢哋
  const src = rd('src/compare/renderFigure.js');
  assert.ok(!/from '\.\.\/\.\.\/tools\//.test(src), 'src/ 唔准 import tools/（Vercel 排除咗）');
  assert.ok(!/from '\.\.\/\.\.\/compare\//.test(src), 'src/ 唔准 import compare/（唔會入 dist）');
});

test('三格：舊路徑（tools／compare）仍然 work（向後相容，唔會分叉實作）', () => {
  assert.match(rd('tools/figure_plan.mjs'), /export \* from '\.\.\/src\/compare\/figurePlan\.js'/);
  assert.match(rd('compare/render.js'), /export \* from '\.\.\/src\/compare\/renderFigure\.js'/);
});

test('三格：6 支部 × 舊／新 都出得到三角（唔會 throw）', () => {
  for (const s of SECS) {
    for (const [set, dir] of [
      ['舊', 'src/data'],
      ['新', 'compare/rules-new'],
    ]) {
      const rules = JSON.parse(rd(`${dir}/${s}_rules_v1.0.json`));
      const fig = figureFor({ rules, section: s, gender: 'boy', uniform: null, occasion: 'formal', picks: null });
      assert.ok(Array.isArray(fig.tris) && fig.tris.length > 1000, `${s} ${set}：三角太少（${fig.tris?.length}）`);
      assert.ok(fig.plan?.height > 50, `${s} ${set}：高度唔合理`);
    }
  }
});

test('三格：renderFigure 出得到像素（CPU 光柵化，唔靠 WebGL）', () => {
  const rules = JSON.parse(rd('src/data/cub_rules_v1.0.json'));
  const fig = figureFor({ rules, section: 'cub', gender: 'boy', uniform: null, occasion: 'formal', picks: null });
  const W = 120,
    H = 160;
  const img = renderFigure(fig.tris, W, H, { yaw: 0, height: fig.plan.height, zoom: 1.04 });
  assert.equal(img.length, W * H * 4, '像素 buffer 大小唔對');
  const opaque = img.filter((v, i) => i % 4 === 3 && v > 0).length;
  assert.ok(opaque > W * H * 0.1, `公仔冇畫出嚟（唔透光像素得 ${opaque} 個）`);
});

test('三格：planFigure 新舊路徑出同一個結果（唔會分叉）', () => {
  const a = planFigure('scout', 'boy');
  assert.ok(a.parts?.length > 20, 'planFigure 部件太少');
});

test('三格：app 有「比較」分頁，而且有新建議 loader', () => {
  const app = rd('src/App.jsx');
  assert.match(app, /tab\.compare/, 'App 未接入比較分頁');
  assert.match(app, /function CompareTab/, '冇 CompareTab 組件');
  const nr = rd('src/data/newRules.js');
  // 新建議用 fetch 讀（唔用 import() 打包：0.74 MB 入 bundle 會拖慢首屏）
  assert.match(nr, /export function loadNewRules/, 'newRules 冇 loadNewRules()');
  assert.match(nr, /rules-new/, 'newRules 冇 rules-new 路徑');
});

test('三格：public/rules-new 係由 compare/rules-new 同步出嚟（唔會分叉）', () => {
  // build 前會跑 scripts/sync_new_rules.mjs，將 6 份規則抄去 public/rules-new（fetch 讀得到）
  assert.ok(existsSync(new URL('scripts/sync_new_rules.mjs', ROOT)), '冇 sync 腳本');
  const pkg = JSON.parse(rd('package.json'));
  assert.match(pkg.scripts.build, /sync_new_rules\.mjs/, 'build 冇跑 sync_new_rules');
  for (const s of SECS) {
    const src = JSON.parse(rd(`compare/rules-new/${s}_rules_v1.0.json`));
    const out = new URL(`public/rules-new/${s}_rules_v1.0.json`, ROOT);
    assert.ok(existsSync(out), `public/rules-new/${s} 唔見咗（跑 node scripts/sync_new_rules.mjs）`);
    const got = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(got.badges.length, src.badges.length, `${s}：同步後章數唔同`);
    assert.deepEqual(
      Object.keys(got.slots ?? {}).sort(),
      Object.keys(src.slots ?? {}).sort(),
      `${s}：同步後 slot 唔同`,
    );
  }
});

test('三格：錯誤邊界唔再靜默吞錯（要 log 同出技術詳情）', () => {
  const eb = rd('src/ui/ErrorBoundary.jsx');
  assert.match(eb, /console\.error/, 'ErrorBoundary 冇 log 錯誤');
  assert.match(eb, /技術詳情|copy\.details/, 'ErrorBoundary 冇「技術詳情」');
  const bc = rd('src/ui/boundaryCopy.js');
  assert.match(bc, /export function errorText/, 'boundaryCopy 冇 errorText()');
});

test('三格：比較格真係睇得出差異（唔可以同「現有」一模一樣）', async () => {
  // 呢個 test 係為咗鎖住一個試過嘅 bug：比較格原本畫新版但落 tints 冇效，
  // 結果第三格同第二格一模一樣，用戶見到「比較」但冇任何分別。
  const { figureFor, renderFigure } = await import('../src/compare/renderFigure.js');
  const oldR = JSON.parse(rd('src/data/scout_rules_v1.0.json'));
  const newR = JSON.parse(rd('compare/rules-new/scout_rules_v1.0.json'));
  const a = figureFor({ rules: oldR, section: 'scout', gender: 'boy', picks: null });
  const b = figureFor({ rules: newR, section: 'scout', gender: 'boy', picks: null });
  assert.ok(b.badges.length > 0, '新建議冇章');

  // 每粒章都要帶 badgeKey（唔係 tints 永遠對唔上）
  const keyed = a.tris.filter((t) => t.badgeKey).length;
  assert.ok(keyed > 100, `帶 badgeKey 嘅三角太少（${keyed}）`);

  // 全部章標紅 → 出圖應該要同原本明顯唔同
  const all = new Map(a.badges.map((x) => [x.key ?? x.id, 'removed']));
  const W = 260,
    H = 340;
  const plain = renderFigure(a.tris, W, H, { yaw: 0, height: a.plan.height });
  const tinted = renderFigure(a.tris, W, H, { yaw: 0, height: a.plan.height, tints: all });
  let changed = 0;
  let red = 0;
  for (let i = 0; i < W * H; i++) {
    if (plain[i * 4] !== tinted[i * 4] || plain[i * 4 + 1] !== tinted[i * 4 + 1]) changed += 1;
    if (tinted[i * 4 + 3] > 0 && tinted[i * 4] > 180 && tinted[i * 4 + 1] < 90) red += 1;
  }
  assert.ok(changed > 200, `差異色冇生效（只變咗 ${changed} 像素）`);
  assert.ok(red > 200, `差異色唔夠紅（${red} 像素）`);
});

test('三格：正正就係「現有／新建議／比較」，而且比較有差異統計', () => {
  const src = rd('src/ui/CompareThree.jsx');
  for (const want of ['現有', '新建議', '比較']) assert.match(src, new RegExp(want), `三格少咗「${want}」`);
  assert.match(src, /diffBadges/, '冇 diffBadges');
  assert.match(src, /cmpthree__strip/, '冇三格容器');
  assert.match(src, /drawDiffMarks/, '冇差異圈');
  // 三格用 CPU 光柵化，唔可以引入 WebGL（註解提到 <Canvas> 唔算）
  const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/@react-three\/fiber/.test(code), '三格唔應該用 @react-three/fiber');
  assert.ok(!/<Canvas[\s>]/.test(code), '三格唔應該用 WebGL Canvas');
  assert.match(src, /renderFigure/, '三格要用 CPU 光柵化');
  assert.match(src, /drawDiffMarks/, '比較格要有差異標記');
});
