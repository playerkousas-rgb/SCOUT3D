// 錯誤邊界文案（純資料，冇 JSX，測試可以直接 import）— v1.0 · © SCOUT SYSTEM
export const COPY = {
  zh: {
    title: '呢一part 出咗問題',
    body: '3D 或資料載入失敗；其他部分照用。可以撳重試，或者重新載入頁面。',
    retry: '重試',
    // v30：以前錯誤被靜默吞掉，只出「出咗問題」四個字，查唔到原因。
    // 而家收埋嘅技術訊息可以撳開（預設收起，唔嚇親一般用家）。
    details: '技術詳情',
    copy: '複製',
    copied: '已複製',
    copiedFail: '複製唔到，請自行選取',
  },
  en: {
    title: 'Something went wrong here',
    body: 'The 3D view or its data failed to load; the rest of the page still works. Try again, or reload the page.',
    retry: 'Try again',
    details: 'Technical details',
    copy: 'Copy',
    copied: 'Copied',
    copiedFail: 'Copy failed — please select the text manually',
  },
};

/** 由 Error（或任何 throw 出嚟嘅嘢）砌一段可以貼去報錯嘅文字 */
export function errorText(error, info) {
  if (!error) return '';
  const name = error.name || 'Error';
  const msg = error.message || String(error);
  const stack = typeof error.stack === 'string' ? error.stack : '';
  // componentStack 只留頭 12 行，太長冇人睇
  const comp = (info?.componentStack || '')
    .split('\n')
    .slice(0, 12)
    .join('\n')
    .trim();
  const parts = [`${name}: ${msg}`];
  if (stack) parts.push('', stack);
  if (comp) parts.push('', 'Component stack:', comp);
  if (typeof navigator !== 'undefined' && navigator.userAgent) parts.push('', `UA: ${navigator.userAgent}`);
  return parts.join('\n');
}
