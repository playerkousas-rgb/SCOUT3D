#!/usr/bin/env node
// 測試前檢查：依賴係唔係真嘅裝好（npm test 之前自動跑）— v1.0 · © SCOUT SYSTEM
//
// 點解要：`node --test` 會 import src/three/*、src/lib/*，而佢哋 import 'three'／'react'。
// 用 `npm install --omit=dev` 或者舊 lockfile 之後，30 個測試檔有 20 個會 ERR_MODULE_NOT_FOUND，
// 出嘅錯誤完全睇唔出「你裝漏咗」。呢支 script 用一句人話講清楚，唔會留低一堆 module 錯誤。
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEED = ['three', 'react', 'react-dom', '@react-three/fiber', '@react-three/drei'];
const missing = NEED.filter((n) => !existsSync(path.join(ROOT, 'node_modules', n, 'package.json')));

if (missing.length) {
  console.error(
    `
✗ 測試需要嘅依賴未裝齊：${missing.join(', ')}

  呢個 repo 會將 three／react 打包入產物，所以佢哋係 dependencies，
  但鎖檔有時要 ` +
      '`--include=dev`' +
      ` 才會齊。請跑：

      npm ci --include=dev

  然後再跑 npm test。
`,
  );
  process.exit(1);
}

// lockfile 同 package.json 唔同步（例如手改 package.json 之後冇 npm install）
try {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const rootPkg = lock.packages?.[''] ?? {};
  const declared = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const locked = { ...(rootPkg.dependencies || {}), ...(rootPkg.devDependencies || {}) };
  const drift = Object.keys(declared).filter((k) => locked[k] !== declared[k]);
  const gone = Object.keys(locked).filter((k) => !(k in declared));
  if (drift.length || gone.length) {
    console.error(`
✗ package.json 同 package-lock.json 唔同步：
    ${[...drift.map((k) => `${k}（package.json ${declared[k]} vs lock ${locked[k]}）`), ...gone.map((k) => `${k}（lock 有但 package.json 冇）`)].join('\n    ')}

  修法：npm install（會更新 lockfile）然後 commit package-lock.json。
`);
    process.exit(1);
  }
} catch {
  /* 冇 lockfile 都照跑測試 */
}
