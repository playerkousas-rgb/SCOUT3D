// 進度性胸章分組 — v1.0 · © SCOUT SYSTEM
// 保留既有 badge ID／group，避免影響儲存設定與佩戴計算。
export function isProgressAward(badge) {
  return ['progressAward', 'ventureAward', 'roverAward'].includes(badge.id);
}
