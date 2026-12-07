// SCOUT3D v1.0 · © SCOUT SYSTEM
// 守衛 OpenSCAD emitter：唔可以再出 NaN、唔可以再喺同一格疊幾十個章、
// 唔可以用 PMM 唔認嘅語法。沙盒冇 openscad，所以呢啲檢查就係唯一防線。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintScad } from '../tools/scad_lint.mjs';
import { planFigure } from '../tools/figure_plan.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'scout3d-scad-'));

/** 跑 emitter，回傳 (scad 原始碼, 檔案路徑) */
function emit(section = 'scout', girl = false) {
  const out = join(tmp, `${section}-${girl ? 'g' : 'b'}.scad`);
  execFileSync('node', ['tools/emit_openscad.mjs', '--section', section, ...(girl ? ['--girl'] : []), '--out', out], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  return { scad: readFileSync(out, 'utf8'), path: out };
}

const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

test('每個支部 × 性別都出得語法正確嘅 scad', () => {
  for (const s of SECTIONS) {
    for (const g of [false, true]) {
      const { scad } = emit(s, g);
      const r = lintScad(scad);
      assert.ok(r.ok, `${s}/${g ? 'girl' : 'boy'}：${JSON.stringify(r.errors.slice(0, 3))}`);
    }
  }
});

test('唔會漏 NaN／undefined 入數值（曾經令圓角方塊全個消失）', () => {
  const { scad } = emit('scout');
  assert.ok(!/\bNaN\b/.test(scad), '有 NaN');
  assert.ok(!/\bundefined\b/.test(scad), '有 undefined');
  assert.ok(!/\bnull\b/.test(scad), '有 null');
});

test('程式碼區冇 CJK（註解以外），否則 PMM 可能會拒收', () => {
  const { scad } = emit('scout');
  // 逐行：去掉 // 同 /* */ 註解後，程式碼區唔應該有中文字
  const bad = scad
    .split('\n')
    .map((ln, i) => [i + 1, ln.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/, '')])
    .filter(([, ln]) => /[\u3000-\u9fff\uff00-\uffef]/.test(ln));
  assert.deepEqual(bad, [], `第 ${bad.map(([i]) => i).join(', ')} 行有 CJK`);
});

test('參數名全部合法（PMM 只准 [A-Za-z_][A-Za-z0-9_]*）', () => {
  const { scad } = emit('scout');
  const names = [...scad.matchAll(/^([A-Za-z_$][\w$]*)\s*=/gm)].map((m) => m[1]);
  assert.ok(names.length > 5, '應該有若干參數');
  for (const n of names) {
    if (n.startsWith('$')) continue;
    assert.match(n, /^[A-Za-z_][A-Za-z0-9_]*$/, `參數名 ${n} 唔合法`);
  }
});

test('徽章按「位置」分組：唔會喺同一格出幾十個章', () => {
  const { scad } = emit('scout');
  // 每個 slot 只可以有一個 translate 喺 if 分支入面；統計所有袖章 translate 數目
  // 上限 = 位置數 × 選項數，但同一格嘅 translate 必須喺唔同 if 分支（互斥）。
  const sleeveBlocks = scad.split('module badges_sleeve_left()')[1]?.split('module badges_sleeve_right()')[0] ?? '';
  const translates = (sleeveBlocks.match(/translate\(\[/g) ?? []).length;
  // profL 有 111 個互斥專科章；另加 P013/23 的社區參與章一個左袖位置，
  // 以及目前童軍補回的海、空、香港青年獎勵計劃三組選項（各三級）。
  assert.equal(translates, 121, `左袖 translate 數目怪：${translates}`);
  const ifs = (sleeveBlocks.match(/\bif \(/g) ?? []).length;
  assert.equal(ifs, 121, `左袖 if 分支數目怪：${ifs}`);
});

test('袖章綁喺外側面（x 喺手臂外側），唔係疊喺胸口', () => {
  const { scad } = emit('scout');
  const block = scad.split('module badges_sleeve_left()')[1].split('module badges_sleeve_right()')[0];
  const xs = [...block.matchAll(/translate\(\[(-?[\d.]+),/g)].map((m) => Math.abs(Number(m[1])));
  assert.ok(xs.length > 0);
  for (const x of xs) assert.ok(x > 15, `袖章 x=${x} 太細，似係疊喺身上`);
});

test('帽貼頭，唔浮空', () => {
  for (const s of SECTIONS) {
    const plan = planFigure(s, 'boy', { style: 'cute' });
    const headTop = plan.dims.HAT_TOP;
    const hatBottom = plan.dims.HAT_Y;
    assert.ok(hatBottom < headTop, `${s}：帽底 ${hatBottom} 高過頭頂 ${headTop}`);
    assert.ok(hatBottom > headTop - plan.dims.h.h * 0.5, `${s}：帽底 ${hatBottom} 離頭頂太遠（浮空）`);
  }
});

test('手臂唔會同袖口斷開（喺 plan 層面驗，唔再靠 .scad 文字）', () => {
  const plan = planFigure('scout', 'boy', { style: 'cute' });
  const d = plan.dims;
  // logo 風前臂刻意縮短（FOREARM_H），所以驗「手腕 = 袖口 − 前臂長」
  assert.ok(Math.abs(d.WRIST_Y - (d.SLEEVE_BOT - d.FOREARM_H)) < 0.001, '手腕位置要同袖口一致');
  assert.ok(d.FOREARM_H > 5, '前臂唔可以短到消失');
  assert.ok(d.HAND_CY < d.WRIST_Y, '手掌中心要喺手腕之下');
  assert.ok(d.WRIST_Y - d.HAND_CY < d.B.hand.w * 1.2, '手掌唔可以離手腕太遠');
});

test('可愛風：頭夠大（chibi），但唔會食住胸章', () => {
  const plan = planFigure('scout', 'boy', { style: 'cute' });
  const d = plan.dims;
  // 頭底一定要高過最高嘅胸章（用實際徽章數據驗，唔寫死數字）
  const topBadge = Math.max(...plan.parts.filter((p) => p.kind === 'badgeRect' || p.kind === 'badgeCircle').map((p) => p.y + p.h / 2));
  assert.ok(d.h.y >= topBadge + 0.5, `頭底 ${d.h.y} 太低，會食住最高嘅胸章 y=${topBadge}`);
  assert.ok(d.h.h >= plan.height / 5.5, `頭高 ${d.h.h} 太細，未夠 chibi`);
});

test('可愛風圓角夠高、方塊風圓角夠細', () => {
  const roundOf = (p) => Math.max(...p.parts.filter((x) => x.round !== undefined).map((x) => x.round));
  assert.ok(roundOf(planFigure('scout', 'boy', { style: 'cute' })) > 0.8, 'cute 風圓角要大');
  assert.ok(roundOf(planFigure('scout', 'boy', { style: 'blocky' })) < 0.2, 'blocky 風圓角要細');
});

test('肩膀唔可以凸出恤衫（曾經變「護甲」）', () => {
  const plan = planFigure('scout', 'boy', { style: 'cute' });
  const d = plan.dims;
  const torsoHalf = (d.t.w * 0.98) / 2;
  const caps = plan.parts.filter((p) => p.kind === 'egg' && Math.abs(p.x) > 5 && p.y > d.SHOULDER_Y - 6);
  for (const c of caps) {
    assert.ok(Math.abs(c.x) - c.d / 2 < torsoHalf + d.B.upperArm.w, `膊頭 ${c.x} 凸得太出`);
  }
});

process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
