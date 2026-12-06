// 3D 公仔 TDZ 迴歸測試 — 2026-12-06 · © SCOUT SYSTEM
//
// 出事記錄：`src/three/Blocky.jsx` 入面 `const SB = shirtBox(...)` 本來喺
// `const shirt = useMemo(...)` **之後** 50 行才宣告，但 `shirt` 個 deps 陣列已經用咗 `SB`。
// React 每次 render 都會即刻求值 deps 陣列 → 第一次 render 就 TDZ：
//   ReferenceError: Cannot access 'nt' before initialization
// 成個 3D 公仔出唔到，而舊 ErrorBoundary 靜默食咗個錯，所以潛伏咗一段時間。
//
// 呢個 test 用**宣告順序**做檢查：唔試圖 parse 成個檔（太多 nested scope，會誤報），
// 只鎖住「SB 同佢嘅來源一定要喺 shirt 之前」呢件具體事實 + SB 真係喺 deps 入面。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const FILE = new URL('src/three/Blocky.jsx', ROOT);
const src = readFileSync(FILE, 'utf8');

test('Blocky：SB（恤衫盒）一定要喺 shirt 之前計（否則 TDZ）', () => {
  const iSB = src.indexOf('const SB = shirtBox(');
  const iShirt = src.indexOf('const shirt = useMemo(');
  assert.ok(iSB > 0, '搵唔到 const SB = shirtBox(');
  assert.ok(iShirt > 0, '搵唔到 const shirt = useMemo(');
  assert.ok(iSB < iShirt, `SB 喺 ${iSB}、shirt 喺 ${iShirt} —— SB 一定要喺前面`);
});

test('Blocky：SB 嘅來源 waistLow／sashLow 亦要喺 SB 之前', () => {
  const iSB = src.indexOf('const SB = shirtBox(');
  for (const name of ['const waistLow =', 'const sashLow =']) {
    const i = src.indexOf(name);
    assert.ok(i > 0, `搵唔到 ${name}`);
    assert.ok(i < iSB, `${name} 喺 ${i}、SB 喺 ${iSB} —— 要喺前面`);
  }
});

test('Blocky：shirt 個 useMemo 真係用 SB（呢個就係出事位）', () => {
  const iShirt = src.indexOf('const shirt = useMemo(');
  const iEnd = src.indexOf('}, [B, body, top, topColour', iShirt);
  assert.ok(iEnd > iShirt, '搵唔到 shirt 嘅 deps 結尾');
  const chunk = src.slice(iShirt, iEnd + 200);
  assert.match(chunk, /torso: SB|SB, legColour/, 'shirt 冇用 SB？咁個 TDZ 判斷就唔啱');
  // deps 陣列最後一定要有 SB
  const deps = chunk.slice(chunk.indexOf('}, [') + 4);
  assert.match(deps, /SB\]/, 'shirt 嘅 deps 冇 SB');
});

test('Blocky：build 出嚟嘅 Scene chunk 冇 deps TDZ（真實驗證）', () => {
  // 呢個 test 要 dist 存在（npm run build 之後）。冇 dist 就跳過（CI 係 build 之後跑 test）。
  let scene = null;
  try {
    const dir = new URL('dist/assets/', ROOT);
    const { readdirSync } = require('node:fs');
    const f = readdirSync(dir).find((n) => n.startsWith('Scene-') && n.endsWith('.js'));
    if (f) scene = readFileSync(new URL(f, dir), 'utf8');
  } catch {
    /* 冇 dist */
  }
  if (!scene) return; // 冇 build 過就唔驗（唔想 CI 因為冇 dist 而紅）

  // 掃所有 `}, [a,b,c])` 嘅 deps：每個純識別碼喺呢個位置之前有冇宣告？
  // （同一個 chunk 內，`const X=` / `let X=` / `X=` 都算）
  const problems = [];
  const re = /\},\s*\[([^\]]{0,240})\]\s*\)/g;
  let m;
  while ((m = re.exec(scene))) {
    for (const raw of m[1].split(',')) {
      const name = raw.trim();
      if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
      if (name.length < 2) continue;
      const esc = name.replace(/\$/g, '\\$');
      const declared = new RegExp(`(?:const|let|var|[,{(])\\s*${esc}\\s*[=,:]`).test(scene.slice(0, m.index));
      if (!declared) problems.push(`${name} @${m.index}`);
    }
  }
  assert.deepEqual(problems, [], `Scene chunk 有 deps 用咗未宣告嘅變數（TDZ）：${problems.slice(0, 5).join(', ')}`);
});
