// 3D 匯出密碼檢查（伺服器邊）— SCOUT3D v1.0 · © SCOUT SYSTEM
// 密碼喺環境變數 EXPORT_PIN（冇 VITE_ 前綴，唔會打包入前端 JS）。Vercel function 同 vite dev／preview 共用。
// 檔名 _ 開頭：Vercel 唔會當佢係獨立 function。
import { timingSafeEqual } from 'node:crypto';

export const MAX_TRIES = 5;
export const WINDOW_MS = 15 * 60 * 1000;
/** 請求 body 上限：正常 payload 只係 {"pin":"1234"} 約 20 bytes，1 KB 已經極寬鬆 */
export const MAX_BODY = 1024;
/**
 * 全局失敗預算（唔分 IP）：擋「不停換 x-forwarded-for 值」嘅分布式亂試。
 * 4 位數字本來就係弱鎖；呢個預算令盲試喺時間上唔可行，同時正常人幾乎撞唔到。
 */
export const GLOBAL_MAX_FAILS = 60;
export const GLOBAL_WINDOW_MS = 10 * 60 * 1000;

/** 4 位數字先算有設定 */
export function configuredPin(env = process.env) {
  const v = String(env?.EXPORT_PIN ?? '').trim();
  return /^\d{4}$/.test(v) ? v : null;
}

/** 定時比較，唔會因為頭幾個字啱咗而快啲答 */
export function pinMatches(expected, given) {
  if (!expected || typeof given !== 'string' || !/^\d{4}$/.test(given)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

/**
 * 每個 IP 15 分鐘內最多錯 5 次（記憶體，只限同一個 function instance；擋一般亂試）。
 * 另有全局預算（唔分 IP），見 GLOBAL_MAX_FAILS。
 * 返回 { locked(ip), globalLocked(), record(ip, ok) → { left } }。
 */
export function createLimiter({
  max = MAX_TRIES,
  windowMs = WINDOW_MS,
  globalMax = GLOBAL_MAX_FAILS,
  globalWindowMs = GLOBAL_WINDOW_MS,
  now = () => Date.now(),
} = {}) {
  const fails = new Map();
  let globalFails = 0;
  let globalFirst = 0;
  const current = (ip) => {
    const f = fails.get(ip);
    if (f && now() - f.first > windowMs) {
      fails.delete(ip);
      return null;
    }
    return f ?? null;
  };
  /** 過期就清零；順手清走過期 IP，唔好令 Map 無限長大 */
  const global = () => {
    // 注意：唔可以用 `globalFirst &&` 做哨兵 —— now() 可以係 0（測試用假時鐘），0 係 falsy。
    if (globalFails > 0 && now() - globalFirst > globalWindowMs) {
      globalFails = 0;
      globalFirst = 0;
    }
    for (const [ip, f] of fails) if (now() - f.first > windowMs) fails.delete(ip);
    return globalFails;
  };
  return {
    locked: (ip) => {
      global(); // 順手清走過期 IP：唔係嘅話只有打錯 PIN 先會清，正常使用時 Map 只會長大
      return (current(ip)?.n ?? 0) >= max;
    },
    globalLocked: () => global() >= globalMax,
    record(ip, ok) {
      if (ok) {
        fails.delete(ip);
        // 打啱 PIN = 本人。全局預算係擋盲試，唔應該連累本人（例如同事之前盲試到鎖死 10 分鐘）。
        // 只有知道 PIN 嘅人先清得到，所以唔會變成攻擊手段；清咗亦唔會漏咗「試錯快照」執法。
        globalFails = 0;
        globalFirst = 0;
        return { left: max };
      }
      const f = current(ip) ?? { n: 0, first: now() };
      f.n += 1;
      fails.set(ip, f);
      global();
      if (globalFails === 0) globalFirst = now();
      globalFails += 1;
      return { left: Math.max(0, max - f.n) };
    },
  };
}

const limiter = createLimiter();

/**
 * 讀 body：有上限、一定 settle。
 * 之前用 req.destroy() 截斷，但 destroy 唔會發 'end'，個 promise 永遠唔 resolve
 * → handler 卡死（Vercel 上浪費 10–60 秒計費時間），client 只見到 ECONNRESET。
 * 而家超限即刻 resolve { tooLarge: true }，由呼叫者回 413。
 */
export function readBody(req, limit = MAX_BODY) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') {
    return Promise.resolve(req.body.length > limit ? { tooLarge: true } : safeJson(req.body));
  }
  return new Promise((resolve) => {
    let raw = '';
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      resolve(v);
    };
    req.on('data', (c) => {
      if (done) return;
      raw += c;
      if (raw.length > limit) finish({ tooLarge: true });
    });
    req.on('end', () => finish(safeJson(raw)));
    // 'error' 同 'close' 都要包：連線中斷唔可以留低一個永遠 pending 嘅 promise
    req.on('error', () => finish({}));
    req.on('close', () => finish({}));
  });
}

function safeJson(s) {
  try {
    return JSON.parse(s || '{}') ?? {};
  } catch {
    return {};
  }
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** 客戶端 IP：由平台改寫嘅 x-forwarded-for 取第一段；冇就用 socket */
export function clientKey(req) {
  return String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '?')
    .split(',')[0]
    .trim();
}

/**
 * GET  → { enabled }（有冇設定密碼；唔會講密碼係乜）
 * POST { pin } → { ok } ／ 400 { ok:false, error:'body' } ／ 403 { ok:false, left } ／ 429 { ok:false, locked:true }
 * 413 { error:'too_large' }（body 超上限，唔會拖死 function）
 */
export async function handlePin(req, res, env = process.env, { delayMs = 600 } = {}) {
  const expected = configuredPin(env);
  if (req.method === 'GET') return send(res, 200, { enabled: !!expected });
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!expected) return send(res, 404, { enabled: false });
  const ip = clientKey(req);
  if (limiter.locked(ip) || limiter.globalLocked()) return send(res, 429, { ok: false, locked: true });
  const body = await readBody(req);
  if (body?.tooLarge) return send(res, 413, { ok: false, error: 'too_large' });
  const { pin } = body ?? {};
  const ok = pinMatches(expected, typeof pin === 'string' ? pin : String(pin ?? ''));
  const { left } = limiter.record(ip, ok);
  if (ok) return send(res, 200, { ok: true });
  await new Promise((r) => setTimeout(r, delayMs)); // 錯咗慢少少答
  return send(res, left ? 403 : 429, { ok: false, left, locked: !left });
}
