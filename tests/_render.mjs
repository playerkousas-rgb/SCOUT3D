// 真 render 測試工具 — 用 esbuild 打包 JSX，再用 react-dom/server 出 HTML
//
// 為咩要咁做（第 7 項）：以前好多測試係「用正則喺 .jsx 原文搵字串」，
// 好處係快，壞處係（a）改個變數名／搬個檔案就爆、（b）**唔會發現真 bug**——
// 例如 aria-labelledby 指去一個唔存在嘅 id、某個支部 render 到一半 throw，
// 原文正則全部照樣綠。而家真係 render 一次，assert 出嚟嘅 HTML。
//
// 注意：react/react-dom 保持 external，令 SSR 同 app 用同一份 React
// （否則會撞 "Invalid hook call / more than one copy of React"）。
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'ssr');

const EXTERNAL = ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime', 'three', '@react-three/fiber', '@react-three/drei'];

let built = null;

/**
 * 打包 UI 入口（只做一次）。
 * @returns {Promise<Record<string, any>>} 打包後嘅 exports
 */
export async function loadUi() {
  if (built) return built;
  mkdirSync(CACHE, { recursive: true });
  const entry = path.join(CACHE, 'entry.jsx');
  writeFileSync(
    entry,
    `export { default as App } from ${JSON.stringify(path.join(ROOT, 'src/App.jsx'))};
export { default as ExportPanel } from ${JSON.stringify(path.join(ROOT, 'src/ExportPanel.jsx'))};
export * from ${JSON.stringify(path.join(ROOT, 'src/OutfitTabs.jsx'))};
export * from ${JSON.stringify(path.join(ROOT, 'src/ui/controls.jsx'))};
export { default as ErrorBoundary } from ${JSON.stringify(path.join(ROOT, 'src/ui/ErrorBoundary.jsx'))};
export { AppBody, BadgesTab, InfoCard, CUB_BADGES, DEFAULT_OUTFITS, DEFAULT_PICKS, DEFAULT_BADGE_STATES, badgeDefaultsFor, enableAllBadges } from ${JSON.stringify(path.join(ROOT, 'src/App.jsx'))};
export { LangProvider, useLang, LANG_KEY } from ${JSON.stringify(path.join(ROOT, 'src/i18n.jsx'))};
export { WornList, wornGroups, badgeLine, uniformIdFor } from ${JSON.stringify(path.join(ROOT, 'src/WornList.jsx'))};
export { SECTIONS, DISTRICTS, PATROLS, SECTION_NAMES, SECTION_IDS, DEFAULT_SECTION, loadRules, loadAllRules, rulesFor, badgeById } from ${JSON.stringify(path.join(ROOT, 'src/data/rules.js'))};
`,
  );
  const outfile = path.join(CACHE, 'bundle.mjs');
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    jsx: 'automatic',
    loader: { '.json': 'json', '.js': 'jsx' },
    external: EXTERNAL,
    define: { 'process.env.NODE_ENV': '"development"' },
    logLevel: 'error',
  });
  built = await import(`${outfile}?v=${Date.now()}`);
  return built;
}

/** 有 window／localStorage／document 嘅最小環境（SSR 冇 DOM） */
export function fakeBrowser({ lang = 'zh' } = {}) {
  const store = new Map();
  if (lang) store.set('scout3d.lang', lang);
  const el = { setAttribute() {}, removeAttribute() {}, style: {}, appendChild() {} };
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.window = { localStorage, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), location: { href: 'https://example.test/' } };
  globalThis.localStorage = localStorage;
  globalThis.document = { documentElement: el, title: '', head: el, body: el, createElement: () => ({ style: {}, getContext: () => null, setAttribute() {} }) };
  if (!globalThis.navigator) globalThis.navigator = { clipboard: { writeText: async () => {} }, userAgent: 'node' };
  return { store };
}

/**
 * Render 一個 element，回傳 HTML 字串。
 * 唔會 mock 任何 UI 行為：有 throw 就真係 throw（呢個就係測試想捉嘅嘢）。
 */
export async function render(element, opts = {}) {
  fakeBrowser(opts);
  const { renderToString } = await import('react-dom/server');
  return renderToString(element);
}

/** 方便寫 `h('div', {class:'x'}, child)` */
export async function h(type, props, ...children) {
  const React = await import('react');
  return React.createElement(type, props, ...children);
}

/** 由 HTML 抽 aria-labelledby／id 出嚟核對（HTML 解析器太重建，用正則足夠） */
export function ids(html) {
  return new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
}

export function labelledbyRefs(html) {
  return [...html.matchAll(/aria-labelledby="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/));
}
