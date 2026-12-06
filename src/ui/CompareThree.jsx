// SCOUT3D 三格比較：現有 / 新建議 / 比較 — v1.0 · © SCOUT SYSTEM
//
// 用戶 2026-12-06：「直接係圖2呢D空白位出三格 現有 新建議 比較，好似D人買IPHONE甘」
//
// 點解唔用 WebGL：三格要同時出三個 3D 公仔，每個都開一個 <Canvas> 好重，手機好易爆
// （而且用戶就係報 3D 載入失敗）。所以用同一副幾何嘅 **CPU 光柵化**（compare/render.js 嘅
// renderFigure，同 PMM／OpenSCAD 匯出同源），畫落普通 <canvas> 2D：
//   · 零 WebGL 依賴，舊手機／驅動有問題都出得到
//   · 三個公仔共用同一套三角資料（舊／新各算一次），只係換 yaw 重畫，轉角度好平
//   · 出嚟係實心色塊＋簡單打光，同 app 嘅 3D 觀感一致
//
// 資料來源同 app 完全一樣：舊 = src/data/*.json（鎖定），新 = compare/rules-new/*.json。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { figureFor } from '../compare/renderFigure.js';

/** 視角（同 app 嘅 VIEWS 對齊：yaw 弧度） */
const ANGLES = [
  { id: 'front', zh: '正面', en: 'Front', yaw: 0 },
  { id: 'left', zh: '左側', en: 'Left', yaw: Math.PI / 2 },
  { id: 'back', zh: '背面', en: 'Back', yaw: Math.PI },
  { id: 'right', zh: '右側', en: 'Right', yaw: -Math.PI / 2 },
];

/** 三格嘅定義（順序就係畫面由左至右） */
export const CMP_SLOTS = [
  { id: 'old', zh: '現有', en: 'Current', note: { zh: '已鎖定制服', en: 'Locked uniform' } },
  { id: 'new', zh: '新建議', en: 'Proposed', note: { zh: '簡報新建議', en: 'Deck proposal' } },
  { id: 'diff', zh: '比較', en: 'Compare', note: { zh: '兩者差異', en: 'Differences' } },
];

/**
 * 一套規則出一組三角（已經上色）。
 * @returns {{tris, height, counts} | null}
 */
export function figureTris(rules, section, gender) {
  if (!rules) return null;
  try {
    // picks: null = 全戴（示範用「戴到最滿」，兩個版本先有得比）
    const f = figureFor({ rules, section, gender, uniform: null, occasion: 'formal', picks: null });
    return {
      tris: f.tris ?? [],
      height: f.plan?.height ?? 155,
      // 袖章座標嘅原點（同 buildFigure 一致），drawDiffMarks 要用
      shoulderY: f.plan?.dims?.top ?? (f.plan?.height ?? 155) * 0.82,
      counts: f.counts,
      badges: f.badges,
    };
  } catch (e) {
    // 一個版本壞唔應該拖死成個比較頁
    console.warn('[SCOUT3D] 比較：出圖失敗', e);
    return null;
  }
}

/** 逐章對比（做「比較」格用）：只計章 id，唔理尺寸 */
export function diffBadges(oldFig, newFig) {
  const map = (fig) => {
    const m = new Map();
    for (const b of fig?.badges ?? []) m.set(b.key ?? b.id, b);
    return m;
  };
  const A = map(oldFig);
  const B = map(newFig);
  const added = [];
  const removed = [];
  const moved = [];
  for (const [k, a] of A) {
    const b = B.get(k);
    if (!b) {
      removed.push(k);
      continue;
    }
    if (a.mount !== b.mount) moved.push({ key: k, from: a.mount, to: b.mount });
    else if (a.mount === 'torso' && (Math.abs((a.x ?? 0) - (b.x ?? 0)) > 0.05 || Math.abs((a.y ?? 0) - (b.y ?? 0)) > 0.05)) moved.push({ key: k, from: 'torso', to: 'torso' });
    else if ((a.mount === 'l' || a.mount === 'r') && (Math.abs((a.u ?? 0) - (b.u ?? 0)) > 0.05 || Math.abs((a.v ?? 0) - (b.v ?? 0)) > 0.05)) moved.push({ key: k, from: a.mount, to: b.mount });
  }
  for (const k of B.keys()) if (!A.has(k)) added.push(k);
  return { added, removed, moved, same: A.size - removed.length - moved.length };
}

/**
 * 每粒章喺新舊之間嘅狀態（做「比較」格上色用）。
 * @returns {Map<string,'added'|'removed'|'moved'|'same'>}
 */
export function diffStatus(oldFig, newFig) {
  const A = new Map((oldFig?.badges ?? []).map((b) => [b.key ?? b.id, b]));
  const B = new Map((newFig?.badges ?? []).map((b) => [b.key ?? b.id, b]));
  const st = new Map();
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const a = A.get(k);
    const b = B.get(k);
    if (!a) st.set(k, 'added');
    else if (!b) st.set(k, 'removed');
    else if (a.mount !== b.mount) st.set(k, 'moved');
    else if (a.mount === 'torso' && (Math.abs((a.x ?? 0) - (b.x ?? 0)) > 0.05 || Math.abs((a.y ?? 0) - (b.y ?? 0)) > 0.05)) st.set(k, 'moved');
    else if ((a.mount === 'l' || a.mount === 'r') && (Math.abs((a.u ?? 0) - (b.u ?? 0)) > 0.05 || Math.abs((a.v ?? 0) - (b.v ?? 0)) > 0.05)) st.set(k, 'moved');
    else st.set(k, 'same');
  }
  return st;
}

/**
 * 畫一格。
 * @param {HTMLCanvasElement} cv
 * @param {{tris, height}|null} fig
 * @param {number} yaw
 * @param {(tris, w, h, opts) => Uint8ClampedArray} renderFigure
 */
/**
 * 喺 canvas 上面畫差異圈（「比較」格專用）。
 *
 * 為咩要咁做：章本身喺 155cm 公仔上面只有 4cm 左右，就算換咗色都只係幾十像素，
 * 縮到手機闊度就完全睇唔到。所以除咗 3D 換色，仲要喺 2D 上面畫圈 + 拉線指去邊，
 * 用戶先真正「睇到分別喺邊」。
 */
function drawDiffMarks(ctx, fig, statusMap, W, H, yaw, height) {
  if (!fig || !statusMap?.size) return;
  // 袖章 y：同 buildFigure 用同一個公式（y = dims.top - b.v），唔可以自己估，
  // 否則圈會畫咗喺頭頂（試過：用 height-18 當肩膊 → 全部圈疊喺塊面）。
  const shoulderY = fig.shoulderY ?? height * 0.82;
  const tgt = height * 0.53;
  const viewH = (height * 1.12) / 1.04;
  const scale = H / viewH;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  // 唔好逐粒章畫圈：童軍袖上 125 粒章會有成 128 個圈疊到成撻。
  // 按「位置 × 狀態」聚合，一個圈帶數字（例：袖上「+18」＝袖章新增 18 粒）。
  const bucket = new Map();
  const add = (bx, by, r, st) => {
    const k = `${Math.round(bx / 24)}:${Math.round(by / 24)}:${st}`;
    const hit = bucket.get(k);
    if (hit) {
      hit.n += 1;
      hit.r = Math.max(hit.r, r);
    } else {
      bucket.set(k, { px: bx, py: by, r, st, n: 1 });
    }
  };

  for (const b of fig.badges ?? []) {
    const st = statusMap.get(b.key ?? b.id);
    if (!st || st === 'same') continue;
    if (b.mount === 'torso') {
      // 胸章：世界座標 (x, y, z) → 螢幕
      const wx = b.x ?? 0,
        wy = b.y ?? 0,
        wz = (b.z ?? 8) * 1.06;
      const px = W / 2 + (wx * cy + wz * sy) * scale;
      const py = H / 2 - (wy - tgt) * scale;
      const z = -wx * sy + wz * cy;
      if (z > 0) add(px, py, Math.max(8, (b.w ?? 4) * scale * 0.72), st);
    } else if (b.mount === 'l' || b.mount === 'r') {
      const side = b.mount === 'l' ? 1 : -1;
      const isSideView = Math.abs(Math.sin(yaw)) > 0.5;
      if (!isSideView) {
        // 正面／背面：袖外側見唔到 → 喺肩膊邊緣標一個圈，提示「袖上有變」
        const px = W / 2 + side * scale * 12.5;
        const py = H / 2 - (shoulderY - 3 - tgt) * scale;
        add(px, py, 9, st);
      }
      // 側面：袖章本身已換色，唔加圈（加咗會遮住章）
    }
  }

  ctx.save();
  for (const m of bucket.values()) {
    const col = m.st === 'added' ? '#4ade80' : m.st === 'moved' ? '#fbbf24' : '#f87171';
    ctx.beginPath();
    ctx.arc(m.px, m.py, m.r, 0, Math.PI * 2);
    ctx.fillStyle = `${col}2e`;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (m.n > 1) {
      // 數字：幾粒章喺呢個位有變
      const fs = Math.max(9, Math.round(m.r * 1.05));
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(String(m.n), m.px, m.py + 0.5);
    }
  }
  ctx.restore();
}

function paint(cv, fig, yaw, renderFigure, tints, statusMap) {
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(120, Math.round(cv.clientWidth * dpr));
  const h = Math.max(180, Math.round(cv.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#e9edf1';
  ctx.fillRect(0, 0, w, h);
  if (!fig?.tris?.length) return;
  const img = renderFigure(fig.tris, w, h, { yaw, height: fig.height, zoom: 1.04, tints });
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  const id = octx.createImageData(w, h);
  id.data.set(img);
  octx.putImageData(id, 0, 0);
  ctx.drawImage(off, 0, 0);
  if (statusMap?.size) drawDiffMarks(ctx, fig, statusMap, w, h, yaw, fig.height);
}

/** 一格（含標題、角度資訊） */
function Cell({ slot, fig, yaw, lang, active, onClick, renderFigure, tints, statusMap }) {
  const ref = useRef(null);
  useEffect(() => {
    paint(ref.current, fig, yaw, renderFigure, tints, statusMap);
  }, [fig, yaw, renderFigure, tints, statusMap]);
  return (
    <button
      type="button"
      className={`cmpslot${active ? ' is-active' : ''}${fig ? '' : ' is-empty'}`}
      onClick={onClick}
      aria-pressed={active}
    >
      <span className="cmpslot__head">
        <span className="cmpslot__name">{lang === 'en' ? slot.en : slot.zh}</span>
        <span className="cmpslot__note">{lang === 'en' ? slot.note.en : slot.note.zh}</span>
      </span>
      <canvas ref={ref} className="cmpslot__cv" aria-label={`${lang === 'en' ? slot.en : slot.zh} 3D`} />
      {!fig && <span className="cmpslot__miss">{lang === 'en' ? 'No data' : '冇資料'}</span>}
    </button>
  );
}

/**
 * 三格比較區。`lazy`：只有喺畫面見到先至計圖（唔會拖慢主畫面首屏）。
 */
export default function CompareThree({ section, gender = 'boy', lang = 'zh', oldRules, newRules, onPick }) {
  const [angle, setAngle] = useState('front');
  const [dragYaw, setDragYaw] = useState(0);
  const baseYaw = ANGLES.find((a) => a.id === angle)?.yaw ?? 0;
  const yaw = baseYaw + dragYaw;
  const [active, setActive] = useState(null);
  const [renderFigure, setRenderFigure] = useState(null);
  const [ready, setReady] = useState(false);

  // 光柵化器本身唔細，動態 import（唔入主 chunk）
  useEffect(() => {
    let alive = true;
    import('../compare/renderFigure.js')
      .then((m) => alive && (setRenderFigure(() => m.renderFigure), setReady(true)))
      .catch((e) => {
        console.warn('[SCOUT3D] 比較：載入光柵化器失敗', e);
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // 公仔三角：支部／性別／規則變先重算
  const oldFig = useMemo(() => (ready ? figureTris(oldRules, section, gender) : null), [ready, oldRules, section, gender]);
  const newFig = useMemo(() => (ready ? figureTris(newRules, section, gender) : null), [ready, newRules, section, gender]);
  const diff = useMemo(() => diffBadges(oldFig, newFig), [oldFig, newFig]);
  // 「比較」格：喺新建議公仔上面標示差異（新增綠／取消紅／移位黃）
  const tints = useMemo(() => diffStatus(oldFig, newFig), [oldFig, newFig]);

  const drag = useRef(null);
  const onDown = useCallback((e) => {
    drag.current = { x: e.clientX ?? e.touches?.[0]?.clientX ?? 0, base: dragYaw };
  }, [dragYaw]);
  const onMove = useCallback((e) => {
    if (!drag.current) return;
    const x = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    setDragYaw(drag.current.base + (x - drag.current.x) * 0.012);
  }, []);
  const onUp = useCallback(() => {
    drag.current = null;
  }, []);

  // 比較格 = **新版**公仔（差異色）＋ 舊版獨有嘅「取消」章（紅）。
  //
  // 為咩唔直接畫舊版：`added` 嘅章喺舊版根本唔存在 → 綠色永遠唔會出現，
  // 咁第三格就同第一格一模一樣（試過，係咁）。反過來畫新版，`added`／`moved` 都喺新版，
  // 只有 `removed` 需要由舊版補返嗰幾塊三角（座標系一樣，直接拼埋就得）。
  const figures = useMemo(() => {
    if (!newFig) return { old: oldFig, new: newFig, diff: null };
    const gone = new Set(diff?.removed ?? []);
    const ghosts = gone.size ? (oldFig?.tris ?? []).filter((t) => t.badgeKey && gone.has(t.badgeKey)) : [];
    return {
      old: oldFig,
      new: newFig,
      diff: ghosts.length ? { ...newFig, tris: [...newFig.tris, ...ghosts] } : newFig,
    };
  }, [oldFig, newFig, diff]);

  return (
    <div className="cmpthree">
      <div className="cmpthree__angles" role="toolbar" aria-label={lang === 'en' ? 'View angle' : '視角'}>
        {ANGLES.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`cmpthree__angle${angle === a.id ? ' is-on' : ''}`}
            onClick={() => {
              setAngle(a.id);
              setDragYaw(0);
            }}
            aria-pressed={angle === a.id}
          >
            {lang === 'en' ? a.en : a.zh}
          </button>
        ))}
      </div>
      <div
        className="cmpthree__strip"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="group"
        aria-label={lang === 'en' ? 'Current, proposed and comparison' : '現有、新建議、比較'}
      >
        {CMP_SLOTS.map((slot) => (
          <Cell
            key={slot.id}
            slot={slot}
            fig={figures[slot.id]}
            yaw={yaw}
            lang={lang}
            active={active === slot.id}
            renderFigure={renderFigure}
            tints={slot.id === 'diff' ? tints : null}
            statusMap={slot.id === 'diff' ? tints : null}
            onClick={() => {
              setActive((a) => (a === slot.id ? null : slot.id));
              onPick?.(slot.id);
            }}
          />
        ))}
      </div>
      <div className="cmpthree__legend" aria-hidden="true">
        <span className="cmpthree__key cmpthree__key--added">
          {lang === 'en' ? 'Added' : '新增'}
        </span>
        <span className="cmpthree__key cmpthree__key--moved">
          {lang === 'en' ? 'Moved' : '移位'}
        </span>
        <span className="cmpthree__key cmpthree__key--removed">
          {lang === 'en' ? 'Removed' : '取消'}
        </span>
        <span className="cmpthree__keynote">
          {lang === 'en'
            ? 'The right figure is the proposal; coloured marks show what changed.'
            : '第三格＝新建議；顏色標記係同現有唔同嘅位（圈內數字＝章數）'}
        </span>
      </div>
      <div className="cmpthree__foot">
        <span className="cmpthree__hint">
          {lang === 'en' ? 'Drag left / right to rotate all three together' : '左右拖動：三格一齊轉'}
        </span>
        {diff && (
          <span className="cmpthree__diff">
            {lang === 'en'
              ? `+${diff.added.length} added · ${diff.moved.length} moved · ${diff.removed.length} removed · ${diff.same} unchanged`
              : `新增 ${diff.added.length} · 移位 ${diff.moved.length} · 取消 ${diff.removed.length} · 相同 ${diff.same}`}
          </span>
        )}
      </div>
      {active && (
        <div className="cmpthree__detail">
          {active === 'diff' ? (
            <DiffList diff={diff} lang={lang} />
          ) : (
            <SlotList fig={figures[active]} lang={lang} />
          )}
        </div>
      )}
    </div>
  );
}

function SlotList({ fig, lang }) {
  const list = fig?.badges ?? [];
  if (!list.length) return null;
  const group = { torso: [], l: [], r: [] };
  for (const b of list) (group[b.mount] ?? (group[b.mount] = [])).push(b);
  const label = { torso: { zh: '胸／身', en: 'Torso' }, l: { zh: '左袖', en: 'Left sleeve' }, r: { zh: '右袖', en: 'Right sleeve' } };
  return (
    <div className="cmpthree__groups">
      {Object.entries(group).map(([k, arr]) =>
        arr.length ? (
          <div key={k} className="cmpthree__group">
            <b>
              {lang === 'en' ? label[k]?.en ?? k : label[k]?.zh ?? k} · {arr.length}
            </b>
            <span>{arr.map((b) => b.id).join('、')}</span>
          </div>
        ) : null,
      )}
    </div>
  );
}

function DiffList({ diff, lang }) {
  if (!diff) return null;
  const rows = [
    { k: 'added', cls: 'added', zh: '新增', en: 'Added', items: diff.added },
    { k: 'moved', cls: 'moved', zh: '移位', en: 'Moved', items: diff.moved.map((m) => `${m.key}（${m.from}→${m.to}）`) },
    { k: 'removed', cls: 'removed', zh: '取消', en: 'Removed', items: diff.removed },
  ];
  return (
    <div className="cmpthree__groups">
      {rows.map((r) =>
        r.items.length ? (
          <div key={r.k} className={`cmpthree__group cmpthree__group--${r.cls}`}>
            <b>
              {lang === 'en' ? r.en : r.zh} · {r.items.length}
            </b>
            <span>{r.items.join('、')}</span>
          </div>
        ) : null,
      )}
      <div className="cmpthree__group">
        <b>{lang === 'en' ? 'Unchanged' : '相同'} · {diff.same}</b>
      </div>
    </div>
  );
}
