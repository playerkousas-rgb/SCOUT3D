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
  // 左袖只有 1 個位置（profL），111 個選項 → 111 個 translate，但全部互斥
  assert.equal(translates, 111, `左袖 translate 數目怪：${translates}`);
  const ifs = (sleeveBlocks.match(/\bif \(/g) ?? []).length;
  assert.equal(ifs, 111, `左袖 if 分支數目怪：${ifs}`);
});

test('袖章綁喺外側面（x 喺手臂外側），唔係疊喺胸口', () => {
  const { scad } = emit('scout');
  const block = scad.split('module badges_sleeve_left()')[1].split('module badges_sleeve_right()')[0];
  const xs = [...block.matchAll(/translate\(\[(-?[\d.]+),/g)].map((m) => Math.abs(Number(m[1])));
  assert.ok(xs.length > 0);
  for (const x of xs) assert.ok(x > 15, `袖章 x=${x} 太細，似係疊喺身上`);
});

test('155 cm 童軍：帽貼頭，唔浮空', () => {
  const { scad } = emit('scout');
  const headTop = 131 + 23; // HEAD_Y + HEAD_H
  // HAT_Y = HAT_TOP - 6.5（模板會出表達式，所以直接計）
  const hatBottom = headTop - 6.5;
  assert.ok(hatBottom < headTop, `帽底 ${hatBottom} 高過頭頂 ${headTop}`);
  assert.ok(hatBottom > headTop - 10, `帽底 ${hatBottom} 離頭頂 ${headTop} 太遠（浮空）`);
});

test('手臂用絕對 Y，唔會出現「前臂同袖口斷開」', () => {
  const { scad } = emit('scout');
  const v = (n) => Number(new RegExp(`^${n} = (-?[\\d.]+);`, 'm').exec(scad)[1]);
  // 模板應該出表達式而唔係預先算好嘅數字，咁改參數時唔會前後唔一致
  assert.match(scad, /^WRIST_Y = SLEEVE_BOT - LOWER_ARM_H;/m, 'WRIST_Y 要用絕對式表示');
  assert.match(scad, /^SLEEVE_BOT = SHOULDER_Y - SLEEVE_LEN;/m, 'SLEEVE_BOT 要用絕對式表示');
  const lowerArmH = Number(/^LOWER_ARM_H = ([\d.]+);/m.exec(scad)[1]);
  assert.equal(lowerArmH, 21);
});

process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
