#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 極輕量 OpenSCAD 語法檢查器（沙盒冇 openscad，唔可以盲交）。
//
// 唔係完整 parser——只捉「一貼上去就爆」嘅錯誤：
//   1. 大括號／括號／方括號唔配對
//   2. 字串冇收尾
//   3. NaN／undefined／null 漏入數值（我哋曾經出過 NaN 圓角）
//   4. Customizer 參數名唔合法（PMM 只准 [A-Za-z_][A-Za-z0-9_]*）
//   5. 用咗 PMM 唔支援嘅 include（本地 include 樹唔安全）
//   6. `module` 名同內建衝突、重複定義
//   7. 有 `translate([...])` 但入面係空／非數字
//
// 用法：node tools/scad_lint.mjs tools/out/scout.scad
import { readFileSync } from 'node:fs';

const BUILTINS = new Set([
  'cube',
  'sphere',
  'cylinder',
  'polyhedron',
  'square',
  'circle',
  'polygon',
  'union',
  'difference',
  'intersection',
  'hull',
  'minkowski',
  'translate',
  'rotate',
  'scale',
  'resize',
  'mirror',
  'multmatrix',
  'color',
  'offset',
  'linear_extrude',
  'rotate_extrude',
  'projection',
  'surface',
  'render',
  'children',
  'for',
  'if',
  'else',
  'let',
  'assign',
  'echo',
  'function',
  'module',
  'include',
  'use',
]);

/** 移除註解（保留換行，令行號仍然準） */
export function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
}

/**
 * 檢查一段 OpenSCAD。回傳 { ok, errors:[{line,msg}], warns:[] }
 */
export function lintScad(src) {
  const errors = [];
  const warns = [];
  const at = (i, msg) => errors.push({ line: i + 1, msg });

  // 1. 註解先剝走，但字串要保留
  const code = stripComments(src);
  const lines = code.split('\n');

  // 2. 括號配對（逐字掃，跳過字串）
  const stack = [];
  const pairs = { '}': '{', ')': '(', ']': '[' };
  let inStr = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === '"' && code[i - 1] !== '\\') inStr = !inStr;
    if (inStr) continue;
    if (ch === '{' || ch === '(' || ch === '[') stack.push({ ch, i });
    else if (ch === '}' || ch === ')' || ch === ']') {
      const top = stack.pop();
      if (!top || top.ch !== pairs[ch]) {
        at(code.slice(0, i).split('\n').length - 1, `括號唔配對：多咗 "${ch}"`);
        break;
      }
    }
  }
  if (inStr) at(lines.length - 1, '字串冇收尾（少咗一個 "）');
  if (stack.length) {
    const unclosed = stack[stack.length - 1];
    at(code.slice(0, unclosed.i).split('\n').length - 1, `括號冇收尾："${unclosed.ch}"`);
  }

  // 3. 漏入 JS 嘅值
  lines.forEach((ln, i) => {
    for (const bad of ['NaN', 'undefined', 'null', '[object Object]']) {
      if (new RegExp(`\\b${bad.replace('[', '\\[').replace(']', '\\]')}\\b`).test(ln)) at(i, `有 ${bad}（應該係數字）`);
    }
  });

  // 4. Customizer 參數名（頂層 `name = value;`）
  const declared = [];
  lines.forEach((ln, i) => {
    const m = /^([A-Za-z_$][\w$]*)\s*=\s*[^=]/.exec(ln.trim());
    if (!m) return;
    declared.push(m[1]);
    if (/^\$/.test(m[1])) return; // $fn 之類係 OpenSCAD 內建特殊變數，唔受 Customizer 命名限制
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(m[1])) at(i, `參數名 "${m[1]}" 唔合法（PMM 只准英文字母、數字、底線）`);
  });

  // 5. include／use
  lines.forEach((ln, i) => {
    const m = /\b(include|use)\s*<([^>]+)>/.exec(ln);
    if (m) warns.push({ line: i + 1, msg: `${m[1]} <${m[2]}>：PMM 只支援內建庫（例如 BOSL2），本地 include 樹唔安全` });
  });

  // 6. module 重複／撞內建
  const mods = new Map();
  lines.forEach((ln, i) => {
    const m = /^\s*module\s+([A-Za-z_][\w]*)/.exec(ln);
    if (!m) return;
    const name = m[1];
    if (mods.has(name)) at(i, `module "${name}" 重複定義（第一次喺第 ${mods.get(name)} 行）`);
    mods.set(name, i + 1);
    if (BUILTINS.has(name)) at(i, `module "${name}" 撞 OpenSCAD 內建名`);
  });

  // 7. translate/rotate/scale 嘅第一個參數要係向量或數字
  lines.forEach((ln, i) => {
    const m = /\b(translate|rotate|scale|resize|mirror)\s*\(\s*\[\s*\]\s*\)/.exec(ln);
    if (m) at(i, `${m[1]}() 入面係空向量`);
    const m2 = /\b(translate|scale)\s*\(\s*\[\s*([^\]]*)\s*\]\s*\)/.exec(ln);
    if (m2) {
      const parts = m2[2]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.some((p) => /^[-+]?$/.test(p))) at(i, `${m2[1]}() 向量有空元素`);
    }
  });

  return { ok: errors.length === 0, errors, warns };
}

/* ---------- CLI ---------- */
const isMain = process.argv[1]?.endsWith('scad_lint.mjs');
if (isMain) {
  const file = process.argv[2];
  if (!file) {
    console.error('用法：node tools/scad_lint.mjs file.scad');
    process.exit(2);
  }
  const src = readFileSync(file, 'utf8');
  const r = lintScad(src);
  const lineCount = src.split('\n').length;
  const kb = (Buffer.byteLength(src) / 1024).toFixed(1);
  console.log(`${file}：${lineCount} 行、${kb} KB`);
  for (const w of r.warns) console.log(`  ! 第 ${w.line} 行：${w.msg}`);
  for (const e of r.errors) console.log(`  ✗ 第 ${e.line} 行：${e.msg}`);
  if (r.ok) console.log(`✓ 語法檢查通過（${r.warns.length} 個提示）`);
  else console.log(`✗ ${r.errors.length} 個錯誤`);
  process.exit(r.ok ? 0 : 1);
}
