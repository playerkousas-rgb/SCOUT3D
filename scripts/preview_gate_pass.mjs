// SCOUT3D v1.0 · © SCOUT SYSTEM
// 本機 dev／preview 專用：喺**記憶體**加一張同分頁通行證，令白名單卡唔會冚住 3D 畫面。
//
// 背景：`entry-gate` 只放行「由 APP STORE／圖書館撳入」、「已加主畫面」或者
// 「已有同分頁通行證」三個情況。喺沙盒預覽網址（`*.e2b.app`，唔係 localhost）直開，
// 三個都唔中，所以就連開發者自己都只見到白名單卡（ADR-0026／ADR-0030）。
//
// 做法（故意唔改閘門）：`public/store_gate_v1.0.js` 由真理倉模板原封不動抄入，
// SHA-256 由 tests/whitelist.test.mjs 鎖住。呢個 plugin 唔碰佢，只喺**serve 階段**
// 喺 HTML 前面插一段 `sessionStorage.setItem('<appKey>.store_pass', '1')`；
// 即係行閘門自己嘅「同分頁通行證」路徑（同由 APP STORE 撳入過之後一樣），
// 唔會令 `entry-gate` 變 `open`、唔會加 `allowedOrigins`、唔會放寬任何判定。
//
// 安全邊界：
//   1. 只喺 serve 生效（`apply: 'serve'` + `configurePreviewServer`）。`npm run build`
//      出嘅 `dist/html` 一個字都唔會多，Vercel 部署物零影響。
//   2. 通行證寫入 sessionStorage，關分頁即失效；唔會落 localStorage／cookie。
//   3. `scripts/guard.mjs` P3 會擋「通行證碼落盤」同「閘門設定被改鬆」。

export const PREVIEW_PASS_MARKER = 'scout3d-preview-pass';
export const PREVIEW_PASS_APP_KEY = 'scout3d';

/** 產生要插入 <head> 嘅一段（單行、無 `</script>` 字串，安全） */
export function previewPassSnippet(appKey = PREVIEW_PASS_APP_KEY) {
  const key = String(appKey).replace(/[^a-zA-Z0-9_-]/g, '') || 'scoutapp';
  return (
    `<script data-${PREVIEW_PASS_MARKER}="1">` +
    `/* 本機 dev／preview 注入，只喺記憶體，dist 冇（ADR-0030） */` +
    `try{sessionStorage.setItem(${JSON.stringify(`${key}.store_pass`)},'1')}catch(e){}` +
    `</script>`
  );
}

/**
 * 將通行證插喺 `<script src="/store_gate_v1.0.js">` **之前**（通行證一定要早過
 * initStoreGate 讀 sessionStorage；同時唔會插到 `<meta charset>` 前面）。
 * 冇閘門 script 就退而插喺 `<head>` 之後。已經有就唔會重複插。
 */
export function injectPreviewPass(html, appKey = PREVIEW_PASS_APP_KEY) {
  if (typeof html !== 'string' || !html) return html;
  if (html.includes(`data-${PREVIEW_PASS_MARKER}`)) return html;
  const snippet = previewPassSnippet(appKey);
  const gate = html.match(/<script src="\/store_gate_v1\.0\.js"><\/script>/);
  if (gate) return html.slice(0, gate.index) + snippet + html.slice(gate.index);
  const head = html.match(/<head[^>]*>/i);
  if (!head) return html;
  const at = head.index + head[0].length;
  return html.slice(0, at) + snippet + html.slice(at);
}

/** 只認 HTML 請求（避免誤插落 .js／.webp） */
function wantsHtml(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const url = (req.url || '').split('?')[0];
  if (url.startsWith('/api/') || url.startsWith('/assets/') || url.startsWith('/badges/')) return false;
  if (url === '/' || url.endsWith('/') || url.endsWith('.html')) return true;
  return String(req.headers.accept || '').includes('text/html');
}

/**
 * Vite plugin。dev：`transformIndexHtml`；preview：`configurePreviewServer` 前置中間件
 * （Vite 會喺 sirv 靜態檔之前跑 configurePreviewServer 嘅 hook，所以改得到 HTML）。
 */
export function previewGatePass({ appKey = PREVIEW_PASS_APP_KEY } = {}) {
  return {
    name: 'scout3d-preview-gate-pass',
    apply: 'serve',
    transformIndexHtml(html) {
      return injectPreviewPass(html, appKey);
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!wantsHtml(req)) return next();
        try {
          const { readFile } = await import('node:fs/promises');
          const { join } = await import('node:path');
          const distDir = server.config.build.outDir
            ? join(server.config.root, server.config.build.outDir)
            : join(server.config.root, 'dist');
          const htmlPath = join(distDir, 'index.html');
          const raw = await readFile(htmlPath, 'utf8');
          const body = injectPreviewPass(raw, appKey);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(body);
          return undefined;
        } catch {
          return next(); // 冇 dist 就交返 Vite 自己處理（會有原本嘅提示）
        }
      });
    },
  };
}
