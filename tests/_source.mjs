// UI 原始碼一次過讀齊 — 測試用
// 第 3 項把 App.jsx（2,096 行）拆成 App.jsx / OutfitTabs.jsx / ExportPanel.jsx / ui/controls.jsx。
// 有測試會用正則去檢查 JSX 原文（唔係行為），所以要有單一入口讀「成個 UI 嘅原始碼」，
// 唔好逐個測試自己記住邊個檔案放咩。日後再搬檔案，只改呢度。
import { readFileSync } from 'node:fs';

export const UI_FILES = [
  'src/App.jsx',
  'src/OutfitTabs.jsx',
  'src/ExportPanel.jsx',
  'src/ui/controls.jsx',
  'src/ui/ErrorBoundary.jsx',
];

/** 個別檔案原文（唔存在就拋錯，避免靜靜地當空字串） */
export function readUi(file) {
  return readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
}

/** 全部 UI 檔案接住一齊讀（`\n` 分隔，令 `\nfunction ` 邊界仍然有效） */
export function uiSource() {
  return UI_FILES.map((f) => readUi(f)).join('\n');
}
