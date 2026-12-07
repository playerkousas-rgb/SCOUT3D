// 徽章擺位計算（純計數，冇 three.js，可以用 node 測試）— v1.0 · © SCOUT SYSTEM
// 全部用厘米，數字直接嚟自規則 JSON 嘅 size / anchor。
// 上身：x = 穿著者角度（+ = 穿著者左），y = 離地高度。
// 袖：u = 望住嗰隻袖外側時嘅左右（+ = 望嘅人右手邊），v = 章中心喺肩膊縫線下幾多 cm。
import { layout, neckerLayout, strapLayout, dressLayout, leaderUniform, isDress, VEST_T, sashLayout } from './body.js';

const sectionOf = (rules) => rules?.section?.id ?? 'grasshopper';

/** 動態圖案（區章、地域章、優異旅團章、童軍小隊章）嘅 art key；真正圖案由 lib/picks.js resolveArt 決定 */
export const dynKey = (id) => `dyn:${id}`;

/** 袖外側面嘅尺寸 */
export function sleeveFace(gender, section = 'grasshopper') {
  const { B } = layout(gender, section);
  return { width: B.sleeve.d, length: B.sleeve.len, cuffSeam: B.sleeve.len - B.sleeve.band };
}

/**
 * 袖章貼片喺手臂 group 入面嘅位置同轉角（Badges.jsx 用）。貼片本身面向 +z、圖案左→右 = 本地 +x；
 * 轉 rotY 之後，圖案右手邊會指向 artRight（世界方向）。右袖：artRight = +z（近胸），
 * 即係圖案左邊（例如小隊章第一個隊色）近背 —— 同用戶確認嘅方向一致。
 */
export function sleevePose(side, sleeveW, seamY, p, eps = 0.06) {
  const s = side === 'l' ? 1 : -1;
  const rotY = (s * Math.PI) / 2;
  return {
    position: [s * (sleeveW / 2 + eps), seamY - p.v, -s * p.u],
    rotY,
    // 繞 y 軸轉 θ：本地 +x → (cos θ, 0, −sin θ)
    artRight: [Math.round(Math.cos(rotY)), 0, Math.round(-Math.sin(rotY))],
  };
}

/** 進步獎章每一步喺 2×2 格入面嘅位置（望住左袖外側）：下行紅、啡；上行藍、綠 */
export const PROGRESS_GRID = [
  { step: 1, col: -1, row: 0 },
  { step: 2, col: 1, row: 0 },
  { step: 3, col: -1, row: 1 },
  { step: 4, col: 1, row: 1 },
];

/** 某套制服用邊個位置（anchorBy：例如感謝章喺晚禮服改戴喺右襟領童軍徽下面） */
export const anchorOf = (b, uniform) => (uniform && b.anchorBy?.[uniform]) || b.anchor;

/** 有選項（例：銀／金）嘅章每個有圖案嘅選項各出一個；冇選項就用 b.art */
const artOpts = (b, art) => (b.choices ? b.choices.filter((c) => c.art).map((c) => ({ choice: c.id, art: c.art.file })) : [{ art }]);

/** 圖案（px = [闊, 高] 像素）喺 w × h 入面置中縮放（勳章相片比例唔同） */
export function fitPx(px, w, h) {
  const k = Math.min(w / px[0], h / px[1]);
  return { w: Math.round(px[0] * k * 100) / 100, h: Math.round(px[1] * k * 100) / 100 };
}

/** 勳章圓形牌當 3.6 cm 高：勳章底喺袋蓋頂下面 3.6 cm（手冊 P.187「圓形牌頂端緊貼袋蓋頂」、P.193 各勳章底同一水平） */
export const DISC_CM = 3.6;
/** 晚禮服小型章 = 一半大小（手冊冇寫尺寸） */
export const MINI = 0.5;

/**
 * 掛頸勳章（手冊 P.186 插圖：勳章喺胸袋袋蓋附近）：v17 用戶指示「要低D」。
 * 相片頂嘅 U 形綬帶（STRAP_CROP，相高嘅 8%）唔畫，改由衣領拉落嚟（Badges.jsx 用相片嗰一行拉長），勳章本身向下移 NECK_DROP cm。
 */
export const NECK_DROP = { default: 7, u2: 4 };
export const STRAP_CROP = 0.08;

/** 一般場合勳條模式（手冊 P.190、P.194）：只限 rules.ribbons.uniforms（禮服、恤衫；晚禮服冇勳條） */
export const ribbonsOn = (rules, uniform, occasion) => !!(rules?.ribbons && occasion === 'general' && uniform && rules.ribbons.uniforms.includes(uniform));

/** 所有勳條圖（預先載入 texture 用） */
export function ribbonUrls(rules) {
  const out = [];
  for (const b of rules.badges || []) {
    if (b.ribbon?.file) out.push(b.ribbon.file);
    for (const c of b.choices || []) if (c.ribbon?.file) out.push(c.ribbon.file);
  }
  return out;
}

/**
 * 計出所有徽章嘅位置（就算未開都計，方便測試同聚焦）。
 * uniform = 成年成員制服編號（anchorBy、晚禮服襟領用）
 * @returns {Array<{key,id,mount,shape,w,h,x?,y?,u?,v?,art,step?}>}
 */
export function placeAll(rules, gender, { sweater = false, uniform = null, occasion = 'formal' } = {}) {
  const section = sectionOf(rules);
  const L = layout(gender, section);
  const { B, top } = L;
  const face = sleeveFace(gender, section);
  const out = [];
  const box = {}; // 每個章喺袖上面佔嘅 v 範圍：{ top, bottom }

  // 先擺唔靠其他章嘅，再擺「喺某個章下面／上面」嘅
  const dep = (a) => !!(a.belowBadge || a.aboveBadge || a.onBadge || (a.slot && rules.slots?.[a.slot]?.belowBadge));
  // alsoAnchor（v22）：同一個章戴喺兩個位置（例：深資童軍急救章左右兩袖都戴，手冊 P.148）—— 當多一個章計，key 加 '-2'
  const badges = rules.badges.flatMap((b) => (b.alsoAnchor ? [b, { ...b, anchor: b.alsoAnchor, anchorBy: undefined, twin: true }] : [b]));
  const order = badges.sort((a, b) => dep(anchorOf(a, uniform)) - dep(anchorOf(b, uniform)));
  let sashGeo = null;
  const onStrap = {}; // 職級肩章喺肩帶上嘅位置（「R」字樣別針跟住佢）
  const RB = ribbonsOn(rules, uniform, occasion) ? rules.ribbons : null;
  for (const b of order) {
    const a = anchorOf(b, uniform);
    const { wCm: w, hCm: h, shape } = b.size;
    const art = b.dynamic ? dynKey(b.id) : Array.isArray(b.art) ? null : b.art?.file ?? null;
    const fit = b.dynamic === 'district' || b.dynamic === 'region' || b.dynamic === 'nameTag'; // 各區圖案比例唔同：喺 w × h 入面置中縮放
    const extra = {
      ...(b.needsInvestiture ? { inv: true } : {}),
      ...(b.levels ? { levels: b.levels } : {}),
      ...(b.hiddenBy ? { hiddenBy: b.hiddenBy } : {}),
      ...(b.limitWhen ? { limitWhen: b.limitWhen } : {}),
      ...(b.requires ? { requires: b.requires } : {}),
    };
    const sx = a.side === 'left' ? 1 : -1;
    const withArt = (b.choices || []).filter((c) => c.art);
    if (RB && (a.part === 'neck' || a.rack)) {
      // 一般場合（手冊 P.190、P.194）：勳章同掛頸勳章全部改戴勳條，一律喺右胸袋袋蓋上方中央；排法喺 arrangeRacks（grid）
      const P = B.pocket;
      if (!P) throw new Error(`徽章 ${b.id} 要胸袋先戴到勳條`);
      const rack = { name: 'ribbon', grid: true, perRow: RB.perRow, cx: -P.x, inward: 1, bottom: top - P.top + RB.aboveFlapCm };
      const opts = b.choices ? withArt.filter((c) => c.ribbon).map((c) => ({ choice: c.id, file: c.ribbon.file, order: c.order })) : b.ribbon ? [{ file: b.ribbon.file, order: b.rackOrder }] : [];
      for (const o of opts) {
        out.push({
          key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), kind: 'ribbon', mount: 'torso', shape: 'rect',
          w: RB.wCm, h: RB.hCm, x: rack.cx, y: rack.bottom + RB.hCm / 2, z: B.torso.d / 2, art: o.file, rack, order: o.order, ...extra,
        });
      }
      continue;
    }
    if (a.slot) {
      // v21 佩戴位置「行」（slot）：同一行嘅章並排、上下幾層按顯示咗邊幾個先排（arrangeSlots）；呢度先計「自己一個」嘅位置
      const def = rules.slots?.[a.slot];
      if (!def) throw new Error(`徽章 ${b.id} 嘅佩戴行（slot）${a.slot} 未登記`);
      let geo;
      if (def.part === 'torso') {
        const P = B.pocket;
        if (!P) throw new Error(`徽章 ${b.id} 要胸袋，但呢個身形冇胸袋`);
        const s2 = def.side === 'left' ? 1 : -1;
        geo = { kind: 'torso', cx: s2 * P.x, inward: -s2, maxW: P.w, flapTop: top - P.top, z: B.torso.d / 2 };
      } else {
        let start;
        if (def.fromShoulderCm != null) start = def.fromShoulderCm;
        else if (def.belowBadge && box[def.belowBadge]) start = box[def.belowBadge].bottom;
        else if (def.honeycomb) start = 0; // v23 六角形活動徽章：由袖口縫線上面排起（arrangeSlot）
        else continue; // 嗰個章唔戴喺呢套制服
        geo = { kind: 'sleeve', start, frontSign: def.side === 'right' ? 1 : -1, maxW: face.width - 1, faceW: face.width, cuffSeam: face.cuffSeam };
        if (def.sash) geo.sash = sashGeo ??= sashLayout(L); // v24 專章帶：頭 sash.max 個章改戴喺帶上（visible 先分）
      }
      const opts = b.choices ? withArt.map((c) => ({ choice: c.id, art: c.art, layer: c.layer ?? a.layer, rank: c.rank ?? a.rank })) : [{ art: b.art, layer: a.layer, rank: a.rank }];
      for (const o of opts) {
        const f = a.exact || b.dynamic ? { w, h } : fitPx(o.art.px, w, h); // exact：沿用 size（例：香港章 4 × 5.6 cm，唔跟相片比例）；動態圖案（地域章／區章）喺框入面置中縮放
        const slot = { name: a.slot, layer: o.layer, rank: o.rank, ...(b.area ? { area: b.area } : {}), def, geo };
        const base = { key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), shape, w: f.w, h: f.h, art: b.dynamic ? art : o.art.file, slot, ...(fit || b.fit ? { fit: true } : {}), ...extra };
        out.push(...arrangeSlot([{ ...base, ...(geo.kind === 'torso' ? { mount: 'torso', x: geo.cx, y: 0, z: geo.z } : { mount: def.side === 'left' ? 'l' : 'r', u: 0, v: 0 }) }], []).kept);
      }
      continue;
    }
    if (a.part === 'neck') {
      // 編號 3、5、6（恤衫＋領巾）：綬帶喺領巾、巾圈同木章前面；編號 4 喺領帶前面（巾圈最出到胸口外 1.7 cm）
      const neckZ = uniform && !isDress(uniform) ? 2.4 : 0.4;
      // 卓越服務勳章（手冊 P.186、P.189）：掛頸，綬帶由衣領兩邊落；相片頂喺膊頭（衣領底）
      // v17：勳章向下移 drop cm；相片頂 STRAP_CROP 唔畫，綬帶（strapCm）由衣領（top + 0.3）拉落去相片頂
      const drop = (uniform && NECK_DROP[uniform]) ?? NECK_DROP.default;
      for (const c of withArt) {
        const f = fitPx(c.art.px, w, h);
        const hc = Math.round(f.h * (1 - STRAP_CROP) * 100) / 100;
        const strapCm = Math.round((f.h * STRAP_CROP + drop) * 100) / 100;
        const y = Math.round((top + 0.3 - strapCm - hc / 2) * 100) / 100;
        out.push({ key: `${b.id}-${c.id}`, id: b.id, choice: c.id, mount: 'torso', shape, w: f.w, h: hc, x: 0, y, z: B.torso.d / 2 + neckZ, art: c.art.file, crop: 1 - STRAP_CROP, strapCm, ...extra });
      }
      continue;
    }
    if (a.rack) {
      // 勳章排（手冊 P.187、P.189、P.193）：先記低排嘅位置，真正 x 喺 arrangeRacks 按顯示咗邊幾個先計
      const k = a.rack === 'lapel' ? MINI : 1;
      let rack;
      if (a.rack === 'pocket') {
        const P = B.pocket;
        rack = { name: 'pocket', cx: sx * P.x, inward: -sx, maxW: P.w, bottom: top - P.top - DISC_CM };
      } else {
        const D = dressLayout(L, uniform);
        if (!D.fleur) throw new Error(`徽章 ${b.id} 要晚禮服翻領`);
        rack = { name: 'lapel', cx: sx * D.fleur.x, inward: -sx, maxW: D.lapelW, bottom: D.fleur.y + D.fleur.size / 2 + 0.4 };
      }
      const opts = b.choices ? withArt.map((c) => ({ choice: c.id, art: c.art, order: c.order })) : [{ art: b.art, order: b.rackOrder }];
      for (const o of opts) {
        const f = fitPx(o.art.px, w * k, h * k);
        out.push({
          key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), mount: 'torso', shape, w: f.w, h: f.h,
          x: rack.cx, y: rack.bottom + f.h / 2, z: B.torso.d / 2, art: o.art.file, rack, order: o.order, mini: k < 1, ...extra,
        });
      }
      continue;
    }
    if (a.lanyard) {
      // 嘉許笛繩（手冊 P.188–189）：3D 繩由 Blocky 畫（kind = 'lanyard'）；呢度嘅位置只係俾顯示同聚焦用
      const D = uniform === 'u2' ? dressLayout(L, uniform) : null;
      const P = B.pocket;
      for (const c of withArt) {
        out.push({
          key: `${b.id}-${c.id}`, id: b.id, choice: c.id, kind: 'lanyard', mini: !!D, mount: 'torso', shape, w, h, end: a.lanyardEnd ?? 'pocketMouth',
          x: D ? sx * D.fleur.x : sx * (P.x - P.w / 4), y: D ? D.fleur.y + 4 : top - P.top + 3, z: B.torso.d / 2, art: c.art.file, ...extra,
        });
      }
      continue;
    }
    if (a.lapel === 'belowFleur') {
      // 晚禮服：右襟領童軍徽下面（手冊 P.189）
      const D = dressLayout(L, uniform);
      for (const o of artOpts(b, art)) {
        out.push({ key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), mount: 'torso', shape, w, h, x: sx * D.fleur.x, y: D.fleur.y - D.fleur.size / 2 - a.gapCm - h / 2, z: B.torso.d / 2, art: o.art, fit: !!b.fit, ...extra });
      }
      continue;
    }
    if (a.band) {
      // 喪禮黑布（手冊 P.162）：一圈套住左袖、手肘上方；v = 黑布中心喺肩膊縫線下幾多 cm
      const seamToElbow = top - L.shoulderY + B.upperArm.h;
      out.push({ key: b.id, id: b.id, kind: 'band', mount: a.side === 'left' ? 'l' : 'r', shape, w, h, u: 0, v: seamToElbow - a.aboveElbowCm - h / 2, art, ...extra });
      continue;
    }
    if (a.part === 'shoulder' && (a.upTowards === 'collar' || a.onBadge)) {
      // 成年成員職級肩章（手冊 P.106、P.172）：套喺肩帶膊頭嗰頭、緊貼肩帶末端；徽號向衣領（圖案上 = 向衣領）。
      // 闊（w）橫跨肩帶，高（h）沿肩帶。「R」字樣別針（P.105）喺肩章徽號下面，即係近膊頭嗰半。
      // 轉角次序 YXZ：先 X 轉 -90°（平放、圖案上 = 向後），再 Y 轉 ±90°（圖案上 = 向衣領）。
      const S = strapLayout(layout(gender, section), { sweater });
      if (!S) throw new Error(`徽章 ${b.id} 要肩帶，但呢個身形冇肩帶`);
      for (const [k, sx] of [['l', 1], ['r', -1]]) {
        let x;
        let y = S.base + S.t;
        if (a.onBadge) {
          const host = onStrap[`${a.onBadge}-${k}`];
          if (!host) throw new Error(`徽章 ${b.id} 要先有 ${a.onBadge}`);
          x = host.x + sx * a.alongCm; // 向膊頭
          y = host.y + 0.04;
        } else {
          x = sx * (S.outer - 0.3 - h / 2);
          onStrap[`${b.id}-${k}`] = { x, y };
        }
        out.push({
          key: `${b.id}-${k}`, id: b.id, mount: 'torso', facing: 'up', shape, w, h, x, y, z: 0,
          rot: [-Math.PI / 2, (sx * Math.PI) / 2, 0, 'YXZ'],
          art, ...extra, ...(a.onBadge ? { requires: a.onBadge } : {}),
        });
      }
      continue;
    }
    if (a.part === 'shoulder') {
      // 深資童軍肩章：套喺雙肩肩帶上（手冊 P.145、P.170）。方頭（圖案左、徽號）近膊頭，圓頭近衣領。
      // 右膊（-x）：圖案右 = +x（向衣領）、圖案上 = 向後；左膊（+x）係同一款章轉 180°。
      const S = strapLayout(layout(gender, section), { sweater });
      if (!S) throw new Error(`徽章 ${b.id} 要肩帶，但呢個身形冇肩帶`);
      // 有 choices 就每個有圖案嘅選項各出一對（visible() 按揀咗邊個顯示）
      const opts = b.choices ? b.choices.filter((c) => c.art).map((c) => ({ choice: c.id, art: c.art.file })) : [{ art }];
      for (const o of opts) {
        for (const [k, sx] of [['l', 1], ['r', -1]]) {
          out.push({
            key: [b.id, o.choice, k].filter(Boolean).join('-'), id: b.id, mount: 'torso', facing: 'up', shape, w, h,
            x: sx * (S.outer - 0.3 - w / 2), y: S.base + S.t, z: 0,
            rot: sx > 0 ? [Math.PI / 2, Math.PI, 0] : [-Math.PI / 2, 0, 0],
            art: o.art, ...(o.choice ? { choice: o.choice } : {}), ...(b.needsInvestiture ? { inv: true } : {}),
          });
        }
      }
      continue;
    }
    if (a.part === 'torso') {
      let x = sx * a.xCm;
      let y = top - a.fromTopCm;
      if (a.pocket) {
        // 胸袋（body.js 嘅 pocket）：centre = 袋身（袋蓋以下）中央；aboveFlap = 章底喺袋蓋頂上 gapCm；flap = 袋蓋中央
        const P = B.pocket;
        if (!P) throw new Error(`徽章 ${b.id} 要胸袋，但呢個身形冇胸袋`);
        x = sx * P.x;
        // v23 bottom：袋身底上面 gapCm（隊長章喺會員章下面，手冊 P.132、綱要 P.7／P.12 附圖）
        // flapInnerCm：袋蓋近中線嗰邊（例：民政及青年事務局局長嘉許「左胸袋袋蓋右方」，手冊 P.198）
        if (a.flapInnerCm != null) x = sx * (P.x - P.w / 2 + a.flapInnerCm);
        const flapTop = top - P.top;
        y = a.pocket === 'centre' ? flapTop - P.flap - (P.h - P.flap) / 2 : a.pocket === 'flap' ? flapTop - P.flap / 2 : a.pocket === 'bottom' ? flapTop - P.h + a.gapCm : flapTop + a.gapCm + h / 2;
        // v25 flapDropCm：袋蓋上嘅章向下移（例：領袖左胸袋蓋同時有名牌同民政及青年事務局局長嘉許，兩個都要喺袋蓋上唔可以疊；
        // 手冊 P.198 相片：名牌喺袋蓋中央、局長嘉許喺袋蓋右方，嘉許章比較細所以貼近袋蓋下緣）
        if (a.flapDropCm) y -= a.flapDropCm;
      }
      for (const o of artOpts(b, art)) {
        // fitArt（v23）：每個選項按相片比例縮入 w × h（例：副隊長章扁啲、隊長章高啲）；pocket bottom 就由底邊計起
        const px = a.fitArt && b.choices?.find((c) => c.id === o.choice)?.art?.px;
        const { w: w2, h: h2 } = px ? fitPx(px, w, h) : { w, h };
        const y2 = a.pocket === 'bottom' ? y + h2 / 2 : y;
        // 香港特區章：y 稍後由 placeRegionBadge 重算（要同時滿足「章頂高過所有章」同「喺左胸袋上方」）
        // capY = 上限（唔可以高過 anchor.fromTopCm 嘅位置）；minCenterY = 下限（章底要喺袋蓋頂之上）
        const capY = b.id === 'hktRegion' && a.fromTopCm != null ? top - a.fromTopCm + h2 / 2 : undefined;
        const minCenterY = b.id === 'hktRegion' && a.pocketHug != null && B.pocket ? top - B.pocket.top + a.pocketHug + h2 / 2 : undefined;
        const pocketTopY = b.id === 'hktRegion' && B.pocket ? top - B.pocket.top : undefined;
        // 同一個「左胸直行」嘅章（香港章、服務年星…）：同特區章由上至下疊（簡報 p24 相片）
        const stackCol = b.id !== 'hktRegion' && ((a.pocket === 'aboveFlap' && a.side === 'left') || (a.side === 'left' && !a.pocket && a.xCm != null && a.fromTopCm != null && a.part === 'torso')) ? true : undefined;
        out.push({ key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), mount: 'torso', shape, w: w2, h: h2, x, y: y2, z: B.torso.d / 2 + (a.flapInnerCm != null ? 0.05 : 0), art: o.art, fit: fit || !!b.fit, ...(capY != null ? { capY } : {}), ...(minCenterY != null ? { minCenterY } : {}), ...(pocketTopY != null ? { pocketTopY } : {}), ...(stackCol ? { stackCol } : {}), ...extra });
      }
      continue;
    }
    const mount = a.side === 'left' ? 'l' : 'r';
    // 袖面 u：+ = 望住袖外側嘅右手邊。右袖右手邊 = 穿著者前面；左袖右手邊 = 後面
    const frontSign = a.side === 'right' ? 1 : -1;
    const u = a.towards ? (a.towards === 'front' ? frontSign : -frontSign) * a.offsetCm : 0;
    if (a.stack) {
      // 服務段章（手冊 P.184、P.189）：第一段底喺袖口縫線上方 aboveCuffSeamCm，之後每段縫喺上一段上面；
      // 每個選項（一至四段）係一張疊好嘅相，高度 = 段數 × 每段高度（按相片比例縮放）
      const bottom = face.cuffSeam - a.aboveCuffSeamCm;
      for (const c of withArt) {
        const f = fitPx(c.art.px, w, h * c.count);
        out.push({ key: `${b.id}-${c.id}`, id: b.id, choice: c.id, count: c.count, mount, shape, w: f.w, h: f.h, u, v: bottom - f.h / 2, art: c.art.file, ...extra });
      }
      box[b.id] = { top: bottom - h * 4, bottom };
      continue;
    }
    if (a.grid) {
      // 2×2 格：底邊喺袖口縫線上方 aboveCuffSeamCm
      const bottom = face.cuffSeam - a.aboveCuffSeamCm;
      box[b.id] = { top: bottom - 2 * h, bottom };
      for (const g of PROGRESS_GRID) {
        out.push({
          key: `${b.id}-${g.step}`,
          id: b.id,
          step: g.step,
          mount,
          shape,
          w,
          h,
          u: (g.col * w) / 2,
          v: bottom - h / 2 - g.row * h,
          art: b.art[g.step - 1].file,
        });
      }
      continue;
    }
    let t;
    if (a.fromShoulderCm != null) t = a.fromShoulderCm;
    else if (a.belowBadge && !box[a.belowBadge]) continue; // 嗰個章唔戴喺呢套制服
    else if (a.belowBadge) t = box[a.belowBadge].bottom + a.gapCm;
    else if (a.aboveBadge) t = box[a.aboveBadge].top - a.gapCm - h;
    else if (a.aboveCuffSeamCm != null) t = face.cuffSeam - a.aboveCuffSeamCm - h;
    else throw new Error(`徽章 ${b.id} 冇袖上位置`);
    box[b.id] = { top: t, bottom: t + h };
    // v23：有選項嘅袖章（例：幼童軍核心範疇章初級／中級／高級）每個有圖案嘅選項各出一個，位置一樣
    for (const o of b.choices ? artOpts(b, art) : [{ art }]) {
      out.push({ key: [b.id, o.choice].filter(Boolean).join('-'), id: b.id, ...(o.choice ? { choice: o.choice } : {}), mount, shape, w, h, u, v: t + h / 2, art: o.art, fit: fit || !!b.fit, ...extra });
    }
  }
  // 同一個章兩個位置：第二個 key 加 '-2'（React key、聚焦用）
  const seen = new Set();
  return out.map((p) => {
    if (!seen.has(p.key)) {
      seen.add(p.key);
      return p;
    }
    return { ...p, key: `${p.key}-2` };
  });
}

const artOf = (rules, id, step) => {
  const b = rules.badges.find((x) => x.id === id);
  return { b, file: Array.isArray(b.art) ? b.art[step - 1].file : b.art.file };
};

/**
 * 學校運動上衣（未能縫章）：章改戴喺旅巾上。
 * - 'uh'：《儀容與制服手冊》P.24 — 團員章喺領巾尖中央；進步章依左袖排列，戴喺前面巾尾左、右末端。
 * - 'gsg'：《小童軍活動指引》第三版 P.9 附圖 — 團員章、小草蜢獎章並排喺領巾尖，藍、綠喺兩邊，紅、啡喺下面。
 * 左右跟手冊插圖「人看的角度」：
 *   巾尾喺前面，望住穿著者時左邊 = 穿著者右（-x）；
 *   領巾尖喺背後，企喺後面望時左邊 = 穿著者左（+x）。
 * 回傳嘅位置同上身一樣：x / y / z（cm），facing = 'front' | 'back'。
 */
export function placeSchool(rules, gender, mode = 'uh', { vest = false } = {}) {
  const N = neckerLayout(layout(gender, sectionOf(rules)), { vest });
  const tip = N.back.top - N.back.h; // 領巾尖最低點
  const out = [];
  const add = (id, step, x, y, facing) => {
    const { b, file } = artOf(rules, id, step);
    out.push({
      key: step ? `${id}-${step}` : id,
      id,
      step,
      mount: 'torso',
      facing,
      shape: b.size.shape,
      w: b.size.wCm,
      h: b.size.hCm,
      x,
      y,
      z: facing === 'back' ? N.back.z : N.tailZ(1) + 0.1,
      art: file,
    });
  };
  const ps = rules.badges.find((x) => x.id === 'progress').size.hCm;
  if (mode === 'gsg') {
    const m = rules.badges.find((x) => x.id === 'membership').size.wCm;
    const row = tip + 11.8; // 附圖：一行四個（藍、團員章、小草蜢獎章、綠），紅啡喺下面
    const cx = m / 2 + 0.1;
    add('membership', undefined, cx, row, 'back');
    add('grasshopperAward', undefined, -cx, row, 'back');
    add('progress', 3, cx + m / 2 + 0.2 + ps / 2, row, 'back');
    add('progress', 4, -(cx + m / 2 + 0.2 + ps / 2), row, 'back');
    add('progress', 1, cx, row - m / 2 - 0.5 - ps / 2, 'back');
    add('progress', 2, -cx, row - m / 2 - 0.5 - ps / 2, 'back');
    return out;
  }
  add('membership', undefined, 0, tip + 6.5, 'back');
  const bottom = N.tail.top - N.tail.len + N.tail.tip + 0.3; // 巾尾尖上面
  const x = N.tail.x + 0.2;
  add('progress', 1, -x, bottom + ps / 2, 'front'); // 望住穿著者：左邊巾尾 = 穿著者右
  add('progress', 3, -x, bottom + ps * 1.5, 'front');
  add('progress', 2, x, bottom + ps / 2, 'front');
  add('progress', 4, x, bottom + ps * 1.5, 'front');
  return out;
}

/**
 * 按服裝計出所有章嘅位置。
 * - 學校運動上衣：用 placeSchool（衫上面嘅章唔戴）。
 * - 背心：團員章戴喺背心左胸（手冊 P.24），所以向外移；紀念章俾背心遮住。
 */
/** 成年成員制服毛衣（手冊 P.122、P.127）：只戴世界童軍會員章、香港章、香港肩章／旅章、職級肩章（連「R」字樣別針）、布質名牌 */
export const LEADER_SWEATER = new Set(['membership', 'hongKong', 'hkTitle', 'troop', 'epaulette', 'retiredPin', 'nameTag']);

export function placeFor(rules, outfit) {
  const gender = outfit.gender === 'girl' ? 'girl' : 'boy';
  const vest = !!outfit.vest;
  if (sectionOf(rules) === 'leader') {
    // 成年成員：章跟制服編號（uniforms）；禮服／晚禮服上衣同制服毛衣一樣係一層殼，胸前章向外移、肩章喺外套肩帶上
    const uid = leaderUniform(gender, outfit.uniform);
    const dress = isDress(uid);
    const sweater = !dress && !!outfit.sweater;
    const R = { ...rules, badges: rules.badges.filter((b) => (!b.uniforms || b.uniforms.includes(uid)) && (!sweater || LEADER_SWEATER.has(b.id))) };
    const shell = dress || sweater;
    return placeAll(R, gender, { sweater: shell, uniform: uid, occasion: outfit.occasion }).map((p) => (shell && p.mount === 'torso' && p.facing !== 'up' ? { ...p, z: p.z + VEST_T } : p));
  }
  // 建議小童軍（PPT V3 pp.14–15）：校服運動上衣冇得縫章時，團員章、小草蜢章、
  // 進步章一律移去旅巾尖背面。現在 Figure 1 冇 proposal 設定，仍然完全跟使用者揀嘅
  // 手冊／指引排法；Figure 2 才可由自己規則指定建議排法。
  const schoolLayout = rules.proposal?.schoolLayout ?? outfit.schoolLayout ?? 'uh';
  if (outfit.school) return placeSchool(rules, gender, schoolLayout, { vest });
  if (outfit.sweater && hasSweater(rules)) {
    // 制服毛衣（手冊 P.122）：只戴世界童軍會員章、香港章、旅章（「或制服毛衣相同位置」）同深資童軍肩章；
    // 其他章唔可以戴喺毛衣上。胸前章向外移一個毛衣厚度；袖章喺毛衣袖同一位置。
    const ok = new Set(rules.badges.filter((b) => b.sweater === true).map((b) => b.id));
    return placeAll(rules, gender, { sweater: true })
      .filter((p) => ok.has(p.id))
      .map((p) => (p.mount === 'torso' && p.facing !== 'up' ? { ...p, z: p.z + VEST_T } : p));
  }
  return placeAll(rules, gender)
    .filter((p) => !(vest && p.id === 'commemorative'))
    .map((p) => (vest && p.id === 'membership' ? { ...p, z: p.z + VEST_T } : p));
}

/** 呢個支部有冇制服毛衣（規則 JSON 有 sweater 衣物） */
export const hasSweater = (rules) => (rules.garments || []).some((g) => g.id === 'sweater');

/** 成年成員：呢個章喺呢個單位層級戴唔戴（冇 levels = 全部層級都戴；冇揀層級 = 唔篩） */
export const levelOk = (p, level) => !p.levels || !level || p.levels.includes(level);

/**
 * 按開關揀返要顯示嘅章。
 * unavailable = 而家冇圖案嘅章（例如揀咗總會總部屬下嘅區，冇地域章）
 * level = 成年成員單位層級（旅／區／地域／總部）：香港肩章／旅章、總會總部章／地域章／區章跟層級（手冊 P.94–95）
 */
/** 某個章揀咗（有選項嘅章唔係「冇」） */
const isOn = (state, id) => !!state[id] && state[id] !== 'none';
/** 俾另一個獎勵取代（例：獲頒長期服務獎章之後唔再戴服務段章，手冊 P.189） */
// v23：'id:choice' = 嗰個章揀咗某個選項先取代（例：團隊長唔戴小隊章，綱要 P.12）
export const hiddenBy = (p, state) => (p.hiddenBy || []).find((x) => (x.includes(':') ? state[x.split(':')[0]] === x.split(':')[1] : isOn(state, x))) ?? null;
/** 同另一個獎勵一齊戴時只限某幾個選項（例：特殊貢獻星章只可以同第十次嘅徽章一齊戴，手冊 P.183） */
export const limited = (p, state) => !!(p.limitWhen && p.choice && isOn(state, p.limitWhen.badge) && !p.limitWhen.choices.includes(p.choice));

export function visible(placements, state, { invested, school = false, unavailable = [], level = null, sash = false }) {
  if (school && !invested) return []; // 未宣誓冇旅巾，冇地方戴
  const on = (p) => {
    if ((p.id === 'membership' || p.inv) && !invested) return false; // 世界童軍會員章、童軍小隊章：宣誓後先戴
    if (unavailable.includes(p.id)) return false;
    if (!levelOk(p, level)) return false;
    if (p.id === 'progress') return p.step <= (state.progress || 0);
    if (hiddenBy(p, state)) return false;
    if (limited(p, state)) return false;
    if (p.choice) return state[p.id] === p.choice; // 有選項嘅章（例：深資童軍肩章）
    return !!state[p.id];
  };
  const first = placements.filter(on);
  // 跟住另一個章嘅（「R」字樣別針喺職級肩章上）：嗰個章冇顯示就唔顯示
  const ids = new Set(first.map((p) => p.id));
  const shown = first.filter((p) => !p.requires || ids.has(p.requires));
  const laid = arrangeSlots(arrangeRacks(centreLonePair(placements, sash ? onSash(shown) : shown)));
  return placeRegionBadge(laid);
}

/**
 * 香港特區章（《政策通告》04/2024）：「章頂必須高於制服正面所有徽章及勳章」。
 *
 * 留意守則講嘅係**章頂**（top edge），唔係章底 ——
 *   要求：特區章頂 ≥ 其他所有章嘅頂（可以同下面啲章有重疊，因為
 *         特區章喺左胸、勳章排喺右胸，橫向根本唔會撞）。
 *   唔係：特區章底 ≥ 最高章頂（咁會令個章浮喺胸口半空，太高太怪）。
 *
 * 一定要喺 arrangeRacks 之後才定位 —— 因為右胸勳章排（用戶叫「PAN PAN」：
 * 優良服務、大露營紀念、長期服務…）係「每行 3 條、多過 3 條就向上開新行」，
 * 戴幾多條決定咗排頂有幾高。左胸又係由袋蓋向上疊（會員章、和平使者章、名牌）。
 *
 * 做法：搵晒兩邊最高嗰個章頂 H，令特區章頂 = H + 1 厘米間隙。
 * 再用 anchor.fromTopCm 做上限（唔可以高過，否則穿頸／壓領巾）。
 * → 勳章排越多行，特區章就自動推得越高（用戶講嘅「推高」概念）。
 */
export function placeRegionBadge(list) {
  const region = list.find((p) => p.id === 'hktRegion');
  if (!region) return list;
  const TOP_GAP = 1.0;  // 特區章頂 同 最高其他章頂 之間嘅空隙
  const STACK_GAP = 0.4; // 左胸各行之間嘅空隙（特區章 → 香港章 → 服務年星 → 袋蓋）

  // 建議規則嘅 pocketL 明確標記 preserveRows：同一 slot/layer 係一整行，唔可以因為
  // 特區章要排喺上面就逐粒直排。服務年星同樣由手冊指定為橫排；它在現在規則沒有
  // proposal marker，仍必須保留為一行，不能被這個「胸前由上而下」修正拆成直行。
  const stack = list
    .filter(
      (p) => p.id !== 'hktRegion' && p.mount === 'torso' && p.facing !== 'up' && (p.stackCol || p.slot?.def?.side === 'left'),
    )
    .sort((a, b) => b.y - a.y);
  const preserveRows = stack.some((p) => p.slot?.def?.preserveRows || p.slot?.layer === 'stars');

  // 第一步：特區章位置 —— 章頂要高過「所有」章（左右胸都計）
  const allOthers = list.filter((p) => p.id !== 'hktRegion' && p.mount === 'torso' && p.facing !== 'up');
  const highestTop = allOthers.length ? allOthers.reduce((m, p) => Math.max(m, p.y + p.h / 2), -Infinity) : -Infinity;
  let y = Number.isFinite(highestTop) ? highestTop + TOP_GAP - region.h / 2 : region.y;
  // 特區章底唔可以跌入袋身（簡報 p.5：左胸袋上方）
  if (region.minCenterY != null) y = Math.max(y, region.minCenterY);
  // 上限：唔可以高過 fromTopCm 定義嘅位置（穿頸／壓領巾）
  if (Number.isFinite(region.capY)) y = Math.min(y, region.capY);

  if (preserveRows) {
    // 建議係另一套完整規則：同一行嘅多個章需要一齊下移，保留原本嘅
    // 橫向座標、尺寸同相互距離。唔會為咗塞位置縮細或拆散成直行。
    const groups = new Map();
    for (const p of stack) {
      // 服務年星（stars）在現在／建議兩套資料都必須橫排；其他現在章仍沿用既有直疊。
      const grouped = p.slot?.def?.preserveRows || p.slot?.layer === 'stars';
      const row = grouped ? `slot:${p.slot.name}:${p.slot.layer}` : `badge:${p.key}`;
      groups.set(row, [...(groups.get(row) ?? []), p]);
    }
    const rows = [...groups.values()]
      .map((items) => ({
        items,
        top: Math.max(...items.map((p) => p.y + p.h / 2)),
        bottom: Math.min(...items.map((p) => p.y - p.h / 2)),
      }))
      .sort((a, b) => b.top - a.top);
    const moved = new Map();
    let cursor = y - region.h / 2 - STACK_GAP;
    for (const row of rows) {
      const delta = cursor - row.top;
      for (const p of row.items) moved.set(p.key, p.y + delta);
      cursor -= row.top - row.bottom + STACK_GAP;
    }
    // 最低一行仍然要留喺袋蓋之上；不足就整組上移，行內橫排不變。
    if (rows.length && region.pocketTopY != null) {
      const lowest = cursor + STACK_GAP;
      if (lowest < region.pocketTopY) {
        const lift = region.pocketTopY - lowest;
        y += lift;
        for (const [k, v] of moved) moved.set(k, v + lift);
      }
    }
    return list.map((p) => {
      if (p === region) return { ...p, y };
      if (moved.has(p.key)) return { ...p, y: moved.get(p.key) };
      return p;
    });
  }

  // 現在（Figure 1）：舊制鎖定。以下保留既有逐章直行的邏輯，避免任何改動。
  const moved = new Map();
  let cursor = y - region.h / 2 - STACK_GAP; // 下一個章嘅「頂」
  for (const p of stack) {
    const ny = cursor - p.h / 2;
    moved.set(p.key, ny);
    cursor = ny - p.h / 2 - STACK_GAP;
  }
  // 如果疊完穿咗袋蓋，成組向上推（連特區章）
  if (stack.length && region.pocketTopY != null) {
    const lowest = cursor + STACK_GAP; // 最底嗰個章嘅底
    if (lowest < region.pocketTopY) {
      const lift = region.pocketTopY - lowest;
      y += lift;
      for (const [k, v] of moved) moved.set(k, v + lift);
    }
  }
  return list.map((p) => {
    if (p === region) return { ...p, y };
    if (moved.has(p.key)) return { ...p, y: moved.get(p.key) };
    return p;
  });
}

/**
 * 一條規則可指定一個有章帶的袖位。童軍是專科章；建議幼童軍則是活動／世界／
 * 積極公民章。`layers`（如有）限制哪些行可以上帶，讓核心範疇章留在左袖。
 */
export function badgeSashSlot(rules) {
  const candidates = Object.entries(rules?.slots ?? {})
    .filter(([, def]) => def.sash)
    .map(([id, def]) => ({ id, def }));
  if (!candidates.length) return null;

  // A proposal can extend one physical sash across more than one sleeve slot.
  // Scout V3 does this for the specialty diamonds and the WOSM/Active Citizen
  // series: they must share one capacity and one qualification gate, rather
  // than becoming two independent sashes. Existing rules without a sash id
  // remain exactly one-slot sashes.
  const root = candidates.find(({ def }) => def.sash.primary) ?? candidates[0];
  const sashId = root.def.sash.id;
  const slots = sashId
    ? candidates.filter(({ def }) => def.sash.id === sashId)
    : [root];
  const bySlot = new Map(slots.map(({ id, def }) => [id, def]));
  const badges = (rules.badges ?? []).filter((b) => {
    const def = bySlot.get(b.anchor?.slot);
    return !!def && (!def.sash.layers || def.sash.layers.includes(b.anchor.layer)) && !def.sash.excludeIds?.includes(b.id);
  });
  return { ...root, slots, badges };
}

/** A slot/layer's documented sleeve capacity. */
function sleeveLayerCapacity(def, layer) {
  return def.layers?.find((item) => item.id === layer)?.max ?? Infinity;
}

/**
 * The V3 proposal uses its sash only for badges left after the source-defined
 * sleeve rows. Keep those rows filled first; a sash is not a command to move
 * every badge off the sleeve. Existing rules retain their legacy all-on-sash
 * behaviour unless they explicitly set `overflowOnly`.
 */
function sashSleeveKeys(list, sash) {
  if (!sash.overflowOnly) return new Set();
  const inSameSash = (p) => p.slot?.def?.sash
    && (!sash.id || p.slot.def.sash.id === sash.id);
  const grouped = new Map();
  for (const p of list.filter(inSameSash)) {
    // Deck p.23 assigns the Scout WOSM / Active Citizen series to the sash
    // itself. They are not sleeve overflow: retain no left-sleeve copy merely
    // because a nominal row capacity happens to remain.
    if (p.slot.def.sash.forceSash === true) continue;
    const key = `${p.slot.name}:${p.slot.layer}`;
    grouped.set(key, [...(grouped.get(key) ?? []), p]);
  }
  const kept = new Set();
  for (const group of grouped.values()) {
    const limit = sleeveLayerCapacity(group[0].slot.def, group[0].slot.layer);
    group
      .sort((a, b) => a.slot.rank - b.slot.rank || a.id.localeCompare(b.id))
      .slice(0, limit)
      .forEach((p) => kept.add(p.key));
  }
  return kept;
}

/**
 * Number of selected badges which would actually reach the sash. For a manual
 * sash with a qualification group this remains the qualification count; for
 * the proposed auto-equipped Cub sash it is the post-sleeve overflow count.
 */
const sashCandidates = (rules, sashSlot, state) => (rules.badges ?? []).filter((b) => {
  const def = sashSlot.slots.find((slot) => slot.id === b.anchor?.slot)?.def;
  return def && (!def.sash.layers || def.sash.layers.includes(b.anchor.layer)) && state[b.id] && state[b.id] !== 'none';
});

/** Number of selected badges that are beyond their documented sleeve-row capacity. */
function sashOverflowCount(rules, state = {}) {
  const sashSlot = badgeSashSlot(rules);
  if (!sashSlot?.def.sash.overflowOnly) return 0;
  const byLayer = new Map();
  for (const b of sashCandidates(rules, sashSlot, state)) {
    const key = `${b.anchor.slot}:${b.anchor.layer}`;
    byLayer.set(key, [...(byLayer.get(key) ?? []), b]);
  }
  return [...byLayer.values()].reduce((total, group) => {
    const def = sashSlot.slots.find((slot) => slot.id === group[0].anchor.slot)?.def;
    const capacity = sleeveLayerCapacity(def, group[0].anchor.layer);
    return total + Math.max(0, group.length - capacity);
  }, 0);
}

export const sashOnCount = (rules, state = {}) => {
  const sashSlot = badgeSashSlot(rules);
  if (!sashSlot) return 0;
  const sash = sashSlot.def.sash;
  const candidate = sashCandidates(rules, sashSlot, state);
  // A manually worn proposal sash can still have a separate qualification
  // threshold (Scout: twelve proficiency badges). Its *contents* remain only
  // the post-sleeve overflow, but eligibility is based on the qualification.
  if (sash.overflowOnly && sash.qualifyingGroup) return candidate.filter((b) => b.group === sash.qualifyingGroup).length;
  if (sash.overflowOnly) return sashOverflowCount(rules, state);
  // V3 lets the Scout sash also carry WOSM/Active Citizen badges, but retains
  // the 12-specialty qualification threshold for wearing it at all.
  const qualifier = sash.qualifyingGroup;
  return candidate.filter((b) => !qualifier || b.group === qualifier).length;
};

/**
 * 建議幼童軍章帶（PPT p.20）係細六角／圓章密集排法，唔係童軍 5 cm
 * 菱形專章嘅 2×2 格。保留章本身尺寸、以三欄排喺帶面；否則把 5 cm
 * 菱形格硬套落去，章會超出 13 cm 闊帶邊，畫面上看似「飛咗出街」。
 */
function sashPoint(S, along, across, extra = {}) {
  return {
    x: Math.round((S.cTop - Math.sin(S.theta) * along - Math.cos(S.theta) * across) * 100) / 100,
    y: Math.round((S.top - Math.cos(S.theta) * along + Math.sin(S.theta) * across) * 100) / 100,
    ...extra,
  };
}

/**
 * V3 Cub sash: keep native badge dimensions and calculate every row from the
 * badges actually in it. A single large badge must not turn every small hexagon
 * into an oversized 4 cm grid cell — that was the source of the loose gaps in
 * the yellow-edged sash.
 */
function compactSashSlots(S, sash, list, count) {
  const columns = Math.min(Math.max(1, sash.columns ?? 4), count);
  const gap = sash.gapCm ?? 0.15;
  const firstCm = sash.firstCm ?? 10;
  const slots = [];
  let along = firstCm;
  for (let start = 0, row = 0; start < count; start += columns, row += 1) {
    const items = list.slice(start, Math.min(start + columns, count));
    const rowH = Math.max(...items.map((p) => p.h));
    const totalW = items.reduce((sum, p) => sum + p.w, 0) + gap * (items.length - 1);
    let cursor = totalW / 2;
    for (let column = 0; column < items.length; column += 1) {
      const p = items[column];
      const across = cursor - p.w / 2; // + = 近頸／左上
      cursor -= p.w + gap;
      slots.push(sashPoint(S, along, across, { sashRow: row, sashColumn: column }));
    }
    const next = list.slice(start + columns, Math.min(start + 2 * columns, count));
    if (next.length) along += rowH / 2 + gap + Math.max(...next.map((p) => p.h)) / 2;
  }
  return slots;
}

/**
 * V3 Cub photo: regular point-up hexagons interlock in alternating 3/2 rows.
 * For a regular point-up hexagon, adjacent centres are one native width apart
 * on a row and three quarters of its native height apart between staggered
 * rows.  The 0.05 cm source gap is added to those geometric pitches; it is not
 * a rectangular-grid cell padding and no badge is resized.
 */
function compactHoneycombSashSlots(S, sash, list, count) {
  const rowPattern = sash.rows?.length ? sash.rows : [3, 2];
  const gap = sash.gapCm ?? 0.05;
  const firstCm = sash.firstCm ?? 10;
  const hex = sash.hexagon ?? { wCm: list[0].w, hCm: list[0].h };
  const pitchW = hex.wCm + gap;
  const pitchH = hex.hCm * 0.75 + gap;
  const slots = [];
  let start = 0;
  let row = 0;
  while (start < count) {
    const cells = Math.min(rowPattern[row % rowPattern.length], count - start);
    const items = list.slice(start, start + cells);
    // Row 3: -W, 0, +W. Row 2: -W/2, +W/2. This half-cell offset
    // is the actual point-up hexagon tessellation shown in the photograph.
    items.forEach((p, column) => {
      const across = (column - (cells - 1) / 2) * pitchW;
      slots.push(sashPoint(S, firstCm + row * pitchH, across, { sashRow: row, sashColumn: column }));
    });
    start += cells;
    row += 1;
  }
  return slots;
}

/**
 * The Scout photo visibly shows compact four-badge clusters on the red sash,
 * but neither the photo nor Drive V3 identifies which optional badge belongs
 * to a colour/category cluster.  Keep only that observable geometry: selected
 * sleeve overflow follows the source field order and is never labelled as an
 * invented source category.
 */
function photoClusterPattern(count) {
  if (count === 1) return [{ row: 0, column: 0 }];
  if (count === 2) return [{ row: 0, column: -0.5 }, { row: 0, column: 0.5 }];
  if (count === 3) return [{ row: 0, column: 0 }, { row: 1, column: -0.5 }, { row: 1, column: 0.5 }];
  return [{ row: 0, column: -0.5 }, { row: 0, column: 0.5 }, { row: 1, column: -0.5 }, { row: 1, column: 0.5 }];
}

function photoClusterSashSlots(S, sash, list, count) {
  const perCluster = sash.photoClusterSize ?? 4;
  const alongPitch = sash.photoDiamondAlongCm ?? 3.25;
  const acrossPitch = sash.photoDiamondAcrossCm ?? 3.65;
  const gap = sash.photoClusterGapCm ?? 0.25;
  const slots = [];
  let along = sash.firstCm ?? 8;
  for (let start = 0, cluster = 0; start < count; start += perCluster, cluster += 1) {
    const shown = list.slice(start, Math.min(start + perCluster, count));
    const pattern = photoClusterPattern(shown.length);
    pattern.forEach((cell) => {
      slots.push(sashPoint(S, along + cell.row * alongPitch, cell.column * acrossPitch, {
        sashRow: cell.row,
        sashColumn: cell.column,
        sashCluster: cluster,
      }));
    });
    const rows = Math.max(...pattern.map((cell) => cell.row)) + 1;
    along += rows * alongPitch + gap;
  }
  return slots;
}

/** v24 專章帶／建議幼童軍黃邊章帶：按 rank 頭 sash.max 個章改戴喺帶前面。 */
export function onSash(list) {
  const eligible = (p) => p.slot?.def?.sash && p.slot.geo?.sash
    && (!p.slot.def.sash.layers || p.slot.def.sash.layers.includes(p.slot.layer))
    && !p.slot.def.sash.excludeIds?.includes(p.id);
  const eligibleItems = list.filter(eligible);
  if (!eligibleItems.length) return list;
  const primary = eligibleItems.find((p) => p.slot.def.sash.primary) ?? eligibleItems[0];
  const sash = primary.slot.def.sash;
  const sleeveKeys = sashSleeveKeys(list, sash);
  const sashLayerOrder = new Map((sash.layers ?? []).map((layer, index) => [layer, index]));
  const mine = eligibleItems
    .filter((p) => !sleeveKeys.has(p.key))
    .filter((p) => !sash.id || p.slot.def.sash.id === sash.id)
    // A direct sash source must never fall back onto a sleeve merely because
    // ordinary-proficiency overflow was sorted first. The p.23 circular set
    // fits within the documented 16-badge sash capacity before optional
    // diamond overflow is considered.
    .sort((a, b) => Number(b.slot.def.sash.forceSash === true) - Number(a.slot.def.sash.forceSash === true)
      || (sashLayerOrder.get(a.slot.layer) ?? 0) - (sashLayerOrder.get(b.slot.layer) ?? 0)
      || a.slot.rank - b.slot.rank || a.id.localeCompare(b.id));
  if (!mine.length) return list;
  const S = primary.slot.geo.sash;
  const compact = sash.layout === 'compactGrid' || sash.layout === 'compactHoneycomb';
  const compactHoneycomb = sash.layout === 'compactHoneycomb';
  const photoClusters = sash.layout === 'photoClusters';
  let items = mine;
  let slots;
  if (compact) {
    const n = Math.min(sash.max, mine.length);
    items = mine.slice(0, n);
    slots = compactHoneycomb
      ? compactHoneycombSashSlots(S, sash, items, n)
      : compactSashSlots(S, sash, items, n);
  } else if (photoClusters) {
    const n = Math.min(sash.max, mine.length);
    items = mine.slice(0, n);
    slots = photoClusterSashSlots(S, sash, items, n);
  } else {
    const n = Math.min(sash.max, S.slots.length);
    items = mine.slice(0, n);
    slots = S.slots.slice(0, n);
  }
  const moved = new Map();
  items.forEach((p, i) => {
    const q = slots[i];
    const rest = { ...p };
    delete rest.slot; delete rest.u; delete rest.v; // 唔再需要（已經搬去 sash 座標）
    moved.set(p.key, {
      ...rest,
      mount: 'torso',
      onSash: true,
      sashIndex: i,
      ...(q.sashRow != null ? {
        sashRow: q.sashRow,
        sashColumn: q.sashColumn,
        ...(q.sashCluster != null ? { sashCluster: q.sashCluster } : {}),
        ...(q.sashGroup ? { sashGroup: q.sashGroup } : {}),
      } : {}),
      // Every sash badge keeps its documented physical dimensions. In
      // particular, do not replace a 5 cm diamond with a renderer cell size.
      w: p.w,
      h: p.h,
      x: q.x,
      y: q.y,
      z: S.z,
      rot: [0, 0, S.rotZ],
    });
  });
  return list.map((p) => moved.get(p.key) ?? p);
}

/** v24 專科徽章 slot 由實際 anchor 決定，不能假定每套規則都有 current 的 profL。 */
export function proficiencySlot(rules) {
  const badge = rules.badges?.find((b) => b.group === 'proficiency' && b.anchor?.slot);
  const id = badge?.anchor?.slot;
  const def = id && rules.slots?.[id];
  return def ? { id, def } : null;
}

// v24c：綱要 P.15 第 4.1 項 —— 考獲十二個專科徽章先可以用專章帶（state = 而家開咗嘅章；sash.min）
export const profOn = (rules, state = {}) => rules.badges.filter((b) => b.group === 'proficiency' && state[b.id] && state[b.id] !== 'none').length;
/** 有章帶的規則、整齊制服、並達到該規則指定的最低已選章數才會畫出章帶。 */
export const sashActive = (rules, outfit, state = {}) => {
  const sash = badgeSashSlot(rules);
  // The proposed Cub yellow-edged sash appears when an actual post-sleeve
  // overflow exists. Existing/manual Scout sashes retain their explicit switch.
  const automatic = sash?.def?.sash?.autoEquip === true;
  const count = sashOnCount(rules, state);
  const minimum = sash?.def?.sash?.min ?? 0;
  // The V3 Scout proposal retains the normal twelve-proficiency qualification,
  // but explicitly puts a selected fifth WOSM/Active Citizen circle on an
  // already chosen red sash.  Do not silently omit that real sleeve overflow
  // merely because it is not itself an ordinary proficiency badge.
  const sourceOverflow = sash?.def?.sash?.allowOverflowSash === true && sashOverflowCount(rules, state) > 0;
  // Scout V3 p.23 assigns the WOSM / Active Citizen series directly to the
  // red-edged sash. Selecting one therefore makes the documented sash visible
  // even before twelve ordinary specialties have been selected.
  const directSashBadge = sash?.slots.some(({ id, def }) => def.sash.forceSash === true
    && (rules.badges ?? []).some((b) => b.anchor?.slot === id && isOn(state, b.id))) === true;
  return !!(sash && (outfit.sash || automatic || directSashBadge) && !outfit.sweater && !outfit.school && (count >= minimum || sourceOverflow || directSashBadge));
};

/**
 * Report source-sized placements that cross a physical sleeve boundary.  This
 * intentionally does not treat documented overlaps (such as Scout Community
 * Involvement) as failures.  Consumers can tell the wearer that the model is
 * showing a real no-fit condition rather than disguising it by scaling art.
 */
export function physicalFit(rules, outfit, state = {}, { invested = outfit.invested !== false, sash = sashActive(rules, outfit, state) } = {}) {
  const gender = outfit.gender === 'girl' ? 'girl' : 'boy';
  const face = sleeveFace(gender, sectionOf(rules));
  const shown = visible(placeFor(rules, outfit), state, { invested, school: outfit.school, sash });
  const sleeve = shown.filter((p) => (p.mount === 'l' || p.mount === 'r')
    && (Math.abs(p.u) + p.w / 2 > face.width / 2 + 1e-6
      || p.v - p.h / 2 < -1e-6
      || p.v + p.h / 2 > face.cuffSeam + 1e-6));
  return { sleeve, sash: [] };
}

/** v24：有幾多個專科徽章顯示唔到（袖 max + 專章帶 max 之外） */
export function profOverflow(rules, state, { sash = false } = {}) {
  const prof = proficiencySlot(rules);
  if (!prof) return { on: 0, sleeve: 0, sash: 0, hidden: 0 };
  const { id, def } = prof;
  const layerId = rules.badges.find((b) => b.group === 'proficiency' && b.anchor?.slot === id)?.anchor?.layer;
  const layer = def.layers?.find((item) => item.id === layerId) ?? def.layers?.[0];
  const on = profOn(rules, state);
  const sleeveMax = layer?.max ?? 0;
  const overflowOnly = def.sash?.overflowOnly === true;
  const sleeve = overflowOnly
    ? Math.min(on, sleeveMax)
    : Math.min(on - (sash && def.sash ? Math.min(on, def.sash.max) : 0), sleeveMax);
  const onS = sash && def.sash
    ? Math.min(overflowOnly ? Math.max(0, on - sleeve) : on, def.sash.max)
    : 0;
  return { on, sash: onS, sleeve, hidden: on - onS - sleeve };
}

/**
 * v21 佩戴位置「行」（slot）：手冊 P.164–167、P.171–172；綱要 P.12。
 * 上身（胸袋）：layers 由下至上；第一層底 = 袋蓋頂 + gapCm（上面仲有層就用 gapIfAboveCm，例：飛行章與上層章同戴時喺袋蓋上方 2 cm）；
 *   之後每層喺下一層頂上 0.4 cm 或者自己嘅 gapCm（取高嗰個）；clearRacks = 要喺勳章／勳條上面。
 * 袖：layers 由上至下；第一層頂 = start + gapCm，之後每層喺上一層底下面 gapCm。
 * 每層：按 rank（細 = 排先）最多 max 個；from = 'inner'（近中線先）／'outer'／'front'（袖：近前面先）；並排置中，太闊就縮細。
 * @returns {{ kept: Array, dropped: Array }}
 */
export function arrangeSlot(items, others) {
  const GAP0 = 0.4;
  let GAP = GAP0;
  if (!items.length) return { kept: [], dropped: [] };
  const { def, geo } = items[0].slot;
  const kept = [];
  const dropped = [];
  const byLayer = def.layers.map((L) => {
    const mine = items.filter((p) => p.slot.layer === L.id).sort((a, b) => a.slot.rank - b.slot.rank || a.id.localeCompare(b.id));
    const n = L.max ?? mine.length;
    dropped.push(...mine.slice(n));
    return { L, list: mine.slice(0, n) };
  }).filter((x) => x.list.length);
  const rowX = (list, from, maxW) => {
    const k = Math.min(1, maxW / (list.reduce((s, p) => s + p.w, 0) + GAP * (list.length - 1)));
    const sized = list.map((p) => (k < 1 ? { ...p, w: Math.round(p.w * k * 100) / 100, h: Math.round(p.h * k * 100) / 100 } : p));
    const total = sized.reduce((s, p) => s + p.w, 0) + GAP * (sized.length - 1);
    let o = total / 2; // 由第一個（from 嗰邊）開始
    return sized.map((p) => {
      const c = o - p.w / 2;
      o -= p.w + GAP;
      return { p, off: from === 'outer' ? -c : c };
    });
  };
  if (geo.kind === 'torso') {
    let floor = -Infinity;
    if (def.clearRacks) for (const q of others) if (q.rack && Math.sign(q.x) === Math.sign(geo.cx)) floor = Math.max(floor, q.y + q.h / 2 + GAP);
    let prevTop = -Infinity;
    byLayer.forEach(({ L, list }, i) => {
      GAP = L.spacingCm ?? GAP0;
      const gap = L.gapIfAboveCm != null && i < byLayer.length - 1 ? L.gapIfAboveCm : L.gapCm;
      const bottom = Math.max(geo.flapTop + gap, prevTop + GAP0, L.gapCm > 0 ? floor : -Infinity);
      let top = bottom;
      for (const { p, off } of rowX(list, L.from ?? 'inner', geo.maxW)) {
        kept.push({ ...p, x: geo.cx + geo.inward * off, y: bottom + p.h / 2 });
        top = Math.max(top, bottom + p.h);
      }
      prevTop = top;
    });
  } else if (def.honeycomb) {
    // v23 幼童軍活動徽章（綱要 P.7 附圖）：六角形（尖頂）由袖口縫線上面排起，一行 rows[0] 個、上一行 rows[1] 個……咬合排列；
    // 每行按格位由前面排起（格位固定，唔會疊埋），行與行相距 ¾ 高 + spacing
    // v24 童軍專科徽章（菱形，綱要 P.12 附圖）：pitch = 0.5（菱形咬合，行距 = ½ 高）；topFirst = 排先（rank 細）嘅章喺最上面一行
    const H = def.honeycomb;
    const s = H.spacingCm ?? GAP0;
    const pitch = H.pitch ?? 0.75;
    const all = byLayer.flatMap((x) => x.list);
    const cap = Math.max(...H.rows);
    // 建議行序指定每行章數時不縮細章面；overflowCm 只由新建議規則使用，
    // 容許菱形章的透明角位跨過袖面投影少少，保留原有尺寸。
    // A proposal can provide a source-chart scale for a compact sleeve layout.
    // arrangeSlot runs first for each badge and then again for the whole slot;
    // mark the first pass so the documented scale is not applied twice. Current
    // layouts do not set it, so their established geometry remains 1:1.
    const sourceScale = all[0]._honeycombSourceScaled ? 1 : (H.scale ?? 1);
    // A source image may use a diamond's diagonal as its stated size. It can
    // interlock at the transparent corners even when its square canvas is wider
    // than a sleeve projection. Preserve that documented physical size instead
    // of silently shrinking it to force a row into the 3D sleeve.
    const cellCm = H.cellCm ?? all[0].w;
    const k = H.preserveSize
      ? sourceScale
      : Math.min(sourceScale, (geo.maxW + (H.overflowCm ?? def.overflowCm ?? 0)) / (cap * cellCm + (cap - 1) * s));
    const cells = [];
    for (let r = 0; cells.length < all.length; r++) {
      const c = H.rows[r % H.rows.length];
      for (let j = 0; j < c && cells.length < all.length; j++) cells.push({ r, j, c });
    }
    // 現行專章由袖口向上排；V3 童軍建議則由第一行下面向下排。
    // 兩者的 topFirst 都代表 rank 細的章在視覺最上行，惟行的數列方向相反。
    const fromShoulder = H.origin === 'shoulder';
    if (H.topFirst) cells.sort(fromShoulder ? (a, b) => a.r - b.r || a.j - b.j : (a, b) => b.r - a.r || a.j - b.j);
    all.forEach((p0, i) => {
      const { r, j, c } = cells[i];
      const w = Math.round(p0.w * k * 100) / 100;
      const h = Math.round(p0.h * k * 100) / 100;
      // `cellCm` describes the source chart's shared honeycomb centres. Items
      // keep their own physical w/h (for example the 3.2 cm Air/HKAYP/Sea
      // badges among 5 cm Scout specialty diamonds), so no badge is resized.
      // The legacy path deliberately retains the historical per-art width and
      // height pitches: changing it would shift every current Cub sleeve badge.
      const cellW = cellCm * k;
      // A point-up regular hexagon's horizontal width and vertical height are
      // different.  Cub proposal supplies both native dimensions so dense rows
      // use the true 3/4-height pitch rather than a square renderer cell.
      const cellH = (H.cellHCm ?? cellCm) * k;
      const unitW = H.preserveSize ? cellW : w;
      const unitH = H.preserveSize ? cellH : h;
      // A point-up hexagon honeycomb offsets every other row by half a
      // native cell.  Cub proposal rows all have a capacity of four, so this
      // explicit stagger keeps consecutive four-badge category rows tightly
      // interlocked instead of turning them into a loose rectangular grid.
      const stagger = H.stagger && r % 2 ? (unitW + s) / 2 : 0;
      const off = ((c - 1) / 2 - j) * (unitW + s) + stagger; // + = 近前面
      const v = fromShoulder
        ? geo.start + unitH / 2 + r * (pitch * unitH + s)
        : geo.cuffSeam - H.aboveCuffSeamCm - unitH / 2 - r * (pitch * unitH + s);
      kept.push({ ...p0, w, h, ...(H.scale != null ? { _honeycombSourceScaled: true } : {}), u: geo.frontSign * off + 0, v: Math.round(v * 100) / 100 });
    });
  } else {
    let prev = geo.start;
    byLayer.forEach(({ L, list }, i) => {
      GAP = L.spacingCm ?? GAP0; // 同一行章與章之間（例：地域章、區章相距 1 cm，手冊 P.95）
      // 袖：上面嘅層冇章就由下一層補上去（用第一層嘅距離），唔留空位
      // v24b liftCm：上面有層時向上移入上一層（例：深資童軍航空／海上活動徽章喺香港青年獎勵計劃獎章兩側、低半個章，深資童軍議會附圖）
      const t = i === 0 ? prev + (def.layers[0].gapCm ?? 0) : prev + (L.gapCm ?? 0) - (L.liftCm ?? 0);
      let bottom = t;
      // v24b marginCm：呢一行可以用到袖外側邊 marginCm 以內（例：世界童軍組織徽章 4 cm 一行四個）
      // proposal overflowCm：建議規則有明確「一行幾個」時，寧可容許章邊微微跨過
      // 側面投影，也不可為咗硬塞落模型而縮細官方尺寸；現行規則沒有此欄位，完全不變。
      const maxW = (L.marginCm != null ? geo.faceW - 2 * L.marginCm : geo.maxW) + (L.overflowCm ?? 0);
      // v24b pos：按 rank 固定橫向位置（cm，+ = 近前面），淨係得一個都唔會走去中間
      if (L.cells) {
        // v24c 固定格位（用戶指示：右袖圓形章嘅四個位置固定，只係放咩同放幾多個唔同，唔會因為得一個就置中）：
        // cells 個 cellCm 闊嘅格由前面排起；成行太闊就一齊縮（格位同章一樣比例）；章喺自己格入面置中
        const cw = L.cellCm;
        const total = L.cells * cw + (L.cells - 1) * GAP;
        const k = Math.min(1, maxW / total);
        list.forEach((p, j) => {
          const off = (total / 2 - cw / 2 - j * (cw + GAP)) * k; // + = 近前面
          const w0 = p.w0 ?? p.w; // 原本尺寸（placeAll 已經逐個排過一次，唔好縮兩次）
          const h0 = p.h0 ?? p.h;
          const w = Math.round(w0 * k * 100) / 100;
          const h = Math.round(h0 * k * 100) / 100;
          kept.push({ ...p, w0, h0, w, h, u: Math.round(geo.frontSign * off * 100) / 100 + 0, v: t + (cw * k) / 2 });
        });
        prev = t + cw * k;
        return;
      }
      const row = L.pos ? list.map((p) => ({ p, off: L.pos[String(p.slot.rank)] ?? 0 })) : rowX(list, L.from === 'back' ? 'outer' : 'inner', maxW);
      for (const { p, off } of row) {
        // 袖：off + = 近前面（from front）；u + = 望住袖外側嘅右手邊（右袖 = 前、左袖 = 後）
        kept.push({ ...p, u: geo.frontSign * off + 0, v: t + p.h / 2 });
        bottom = Math.max(bottom, t + p.h);
      }
      prev = bottom;
    });
  }
  return { kept, dropped };
}

/** 將所有 slot 章按顯示咗邊幾個重新排；超出每層 max 嘅唔顯示 */
export function arrangeSlots(list) {
  const groups = new Map();
  for (const p of list) if (p.slot) groups.set(p.slot.name, [...(groups.get(p.slot.name) ?? []), p]);
  if (!groups.size) return list;
  const others = list.filter((p) => !p.slot);
  const moved = new Map();
  const gone = new Set();
  for (const items of groups.values()) {
    const { kept, dropped } = arrangeSlot(items, others);
    for (const p of kept) moved.set(p.key, p);
    for (const p of dropped) gone.add(p.key);
  }

  // P013/23 fixes the Community Involvement Badge below First Aid/Life Saving.
  // Its fixed source-backed anchor remains visible even where a full preview
  // makes two badge outlines touch; do not delete or shift a current-layout row.

  return list.filter((p) => !gone.has(p.key)).map((p) => moved.get(p.key) ?? p);
}

/**
 * 勳章排（手冊 P.187、P.189、P.193）：按 P.191–192 等級（order 細 = 高）由內側（近中線）排去外側；
 * 兩至三個並排，四個或以上（或者太闊）就重疊，最高等級喺最上面；底部同一水平（y 已經喺 placeAll 計好）。
 */
export function arrangeRacks(list) {
  const groups = new Map();
  for (const p of list) if (p.rack) groups.set(p.rack.name, [...(groups.get(p.rack.name) ?? []), p]);
  if (!groups.size) return list;
  const moved = new Map();
  const GAP = 0.15;
  for (const items of groups.values()) {
    const R = items[0].rack;
    if (R.grid) {
      for (const p of arrangeRibbons(items)) moved.set(p.key, p);
      continue;
    }
    const sorted = [...items].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const n = sorted.length;
    const steps = sorted.slice(1).map((p, i) => (sorted[i].w + p.w) / 2 + GAP);
    const natural = sorted.reduce((s, p) => s + p.w, 0) + GAP * (n - 1);
    const overlap = n >= 4 || natural > R.maxW;
    const span = overlap ? Math.min(natural, R.maxW) : natural;
    const ends = (sorted[0].w + sorted[n - 1].w) / 2;
    const sum = steps.reduce((s, v) => s + v, 0);
    const k = overlap && sum > 0 ? Math.max(0, (span - ends) / sum) : 1;
    let pos = -span / 2 + sorted[0].w / 2; // 由排中心向外量（+ = 外側）
    sorted.forEach((p, i) => {
      if (i > 0) pos += steps[i - 1] * k;
      moved.set(p.key, { ...p, x: Math.round((R.cx - R.inward * pos) * 100) / 100, z: p.z + (n - i) * 0.03, overlap });
    });
  }
  return list.map((p) => moved.get(p.key) ?? p);
}

/**
 * 勳條（手冊 P.194–195）：按等級（order 細 = 高）排；每行 perRow 個，緊貼串連（金屬胸針）。
 * 多出嚟嘅（n % perRow 個，即最高等級嗰幾個）喺最上面一行並置中；下面每行 perRow 個。
 * 每行由內側（近中線，佩戴者左）至外側（佩戴者右）由高至低 —— 同 P.195 四個例子一致。
 */
export function arrangeRibbons(items) {
  if (!items.length) return [];
  const R = items[0].rack;
  const per = R.perRow || 3;
  const sorted = [...items].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const n = sorted.length;
  const first = n % per || per;
  const rows = [sorted.slice(0, first)];
  for (let i = first; i < n; i += per) rows.push(sorted.slice(i, i + per));
  const out = [];
  rows.forEach((row, ri) => {
    const fromBottom = rows.length - 1 - ri;
    row.forEach((p, k) => {
      const off = (k - (row.length - 1) / 2) * p.w; // + = 外側
      out.push({ ...p, x: Math.round((R.cx - R.inward * off) * 100) / 100, y: Math.round((R.bottom + p.h / 2 + fromBottom * p.h) * 100) / 100, row: ri, col: k });
    });
  });
  return out;
}

/** 袖上並排嘅一對章（地域章喺前、區章喺後，手冊 P.95） */
export const SIDE_BY_SIDE = ['region', 'district'];

/**
 * 並排嘅一對章只得一個顯示（例：總會總部屬下嘅銀禧區冇地域章，或者熄咗其中一個）→ 嗰個章放返中間（用戶指示）。
 * 之後總會幹部制服只得一個總會章都係咁。只改袖章（u = 0），高度唔變。
 */
export function centreLonePair(placements, shown) {
  const pair = (list) => list.filter((p) => SIDE_BY_SIDE.includes(p.id) && p.mount !== 'torso');
  if (pair(placements).length < 2) return shown;
  const lone = pair(shown);
  if (lone.length !== 1) return shown;
  return shown.map((p) => (p === lone[0] ? { ...p, u: 0, centred: true } : p));
}

/** 某個章喺而家嘅服裝會唔會顯示，同埋點解唔顯示 */
export function shownReason(rules, outfit, state, id, { unavailable = [], level = null } = {}) {
  const all = placeFor(rules, outfit);
  if (!all.some((p) => p.id === id)) {
    if (sectionOf(rules) === 'leader') {
      const b = rules.badges.find((x) => x.id === id);
      const uid = leaderUniform(outfit.gender === 'girl' ? 'girl' : 'boy', outfit.uniform);
      if (b?.uniforms && !b.uniforms.includes(uid)) return 'uniform';
      return 'sweater';
    }
    return outfit.school ? 'school' : outfit.sweater && hasSweater(rules) ? 'sweater' : 'vest';
  }
  if (visible(all, state, { invested: outfit.invested, school: outfit.school, unavailable, level, sash: sashActive(rules, outfit, state) }).some((p) => p.id === id)) return null;
  if (outfit.school && !outfit.invested) return 'schoolUninvested';
  if ((id === 'membership' || all.some((p) => p.id === id && p.inv)) && !outfit.invested) return 'uninvested';
  if (all.some((p) => p.id === id && !levelOk(p, level))) return 'level';
  if (unavailable.includes(id)) return 'noArt';
  const mine = all.filter((p) => p.id === id && (!p.choice || p.choice === state[id]));
  const hider = mine.map((p) => hiddenBy(p, state)).find(Boolean);
  if (hider) return hider === 'longService' ? 'replaced' : `replaced_${hider.split(':')[0]}`;
  if (mine.some((p) => limited(p, state))) return 'limited';
  const req = all.find((p) => p.id === id && p.requires);
  if (req && state[id]) return req.requires.startsWith('stage') ? 'needsStage' : 'needsHost'; // v22：金帶要先有段章
  if (mine.some((p) => p.slot) && isOn(state, id)) return 'slotFull'; // v21：嗰一行已經揀滿（排序較前嘅章優先）
  return 'off';
}
