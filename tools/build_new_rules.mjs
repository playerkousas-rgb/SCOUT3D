#!/usr/bin/env node
/**
 * tools/build_new_rules.mjs — 由「現行」規則生成「新建議」規則
 *
 * 來源：`PPT_CCC_R2_20261202 V3.pdf`（2026-12-01 檢視制服佩戴布章位置工作小組）
 * 詳見 `compare/rules-new/SOURCE-PPT_CCC_R2_20261202_V3.md`
 *
 * 原則（AGENTS.md）：
 *   1. 徽章**尺寸**一律沿用 `src/data/*_rules_v1.0.json`（已審核、對過官方手冊）——
 *      PPT 全份冇任何 cm/mm，只有「行」次序。
 *   2. 徽章**位置**按 PPT 嘅「第 N 行」重排；每項 slot 都記 `sources: [{ref:'PPT', page}]`。
 *   3. 顏色（紅字＝新增或移位）記入 `proposal.changed`。
 *   4. 冇法確定嘅（例如「擺喺邊個 cm」）→ `status:'pending'`。
 *
 * 唔會自己設計或者估任何徽章圖案。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src/data');
const OUT = path.join(ROOT, 'compare/rules-new');
mkdirSync(OUT, { recursive: true });

const load = (sec) => JSON.parse(readFileSync(path.join(SRC, `${sec}_rules_v1.0.json`), 'utf8'));

const PPT = (page) => ({ ref: 'PPT', page: String(page) });

/* ------------------------------------------------------------------ *
 * 袖：由肩膊向下數嘅「行」定義
 * gapCm = 同上一行嘅空隙；max = 該行最多幾多個
 * ------------------------------------------------------------------ */

/** 領袖左袖 5 行（PPT 第 9 頁，16 吋領） */
const LEADER_ROWS = {
  part: 'sleeve',
  side: 'left',
  fromShoulderCm: 2,
  layers: [
    { id: 'row1', gapCm: 0, max: 2, spacingCm: 0.5, label: '飛行章／跳傘章（＋香港青年獎勵計劃金章）' },
    { id: 'row2', gapCm: 1, max: 1, label: '急救章' },
    { id: 'row3', gapCm: 1, max: 1, label: '拯溺章' },
    { id: 'row4', gapCm: 1, max: 1, label: '服務段章' },
    { id: 'row5', gapCm: 1, max: 1, label: 'ATAS 標誌' },
  ],
  zh: '穿著者左袖，由上而下五行（簡報第 9 頁，16 吋領童軍衫）：第一行飛行章／跳傘章、第二行急救章、第三行拯溺章、第四行服務段章、第五行 ATAS 標誌。簡報第 4 頁將「飛行章／跳傘章（或取消佩戴於制服上）」標成紅字（新增或移位）。',
  en: 'Wearer’s left sleeve, five rows from the shoulder (deck p.9, 16-inch collar shirt): row 1 Flying/Parachute, row 2 First Aid, row 3 Lifesaving, row 4 Service Bars, row 5 ATAS. Deck p.4 marks the Flying/Parachute badge in red (added or moved).',
  sources: [PPT(4), PPT(9)],
  proposalRows: 5,
};

/** 童軍左袖 7 行（PPT 第 22 頁，14 吋領）
 *  ⚠️ [第二至五行最多 10 個] = 四行**合共**最多 10 個，唔係每行 10 個（第 22 頁原文）。
 *  14 吋領袖闊 14 cm、專章菱形 4.28 cm → 一行最多 3 個，所以第 2–5 行用 3/2 咬合（同 PPT 相片一致）。
 */
const SCOUT_ROWS = {
  part: 'sleeve',
  side: 'left',
  // 驗證器規定 honeycomb 只可以有一層；第 2–5 行（4 組專章，合共上限 10 個）用咬合排法
  honeycomb: { aboveCuffSeamCm: 0.4, rows: [3, 2], spacingCm: 0.1, pitch: 0.5, topFirst: true },
  layers: [{ id: 'row2', gapCm: 0, max: 10, label: '第二至五行：教導組／服務組／技能組／興趣組專章（合共最多 10 個）' }],
  zh: '穿著者左袖（簡報第 22 頁，14 吋領童軍衫）：第一行海／空／香港青年獎勵計劃徽章；第二至五行教導組、服務組、技能組、興趣組專章，**四行合共最多 10 個**；第六行世界童軍組織推行的獎章（最多 4 個）；第七行積極公民系列徽章（最多 4 個）。其餘專章放專章帶（第 23 頁）。',
  en: 'Wearer’s left sleeve (deck p.22, 14-inch collar shirt): row 1 Sea/Air/HKAYP; rows 2–5 the Instructor, Service, Skills and Interest groups, **at most 10 in total across the four rows**; row 6 WOSM awards (max 4); row 7 Active Citizen series (max 4). The rest go on the proficiency sash (p.23).',
  sash: { max: 16 },
  overflowNote: {
    zh: '超出第二至五行合共十個上限嘅專章，以及第六、七行超過四個嘅章，改放專章帶（第 23 頁）。',
    en: 'Proficiency badges beyond the ten across rows 2–5, and any beyond four in rows 6–7, go on the proficiency sash (p.23).',
  },
  // 第 1 行（海／空／HKAYP）喺咬合區之上；第 6、7 行喺咬合區之下
  upperRows: {
    part: 'sleeve', side: 'left', fromShoulderCm: 0.5,
    layers: [{ id: 'row1', gapCm: 0, max: 3, spacingCm: 0.5, label: '海、空及香港青年獎勵計劃徽章' }],
    zh: '穿著者左袖最上（簡報第 22 頁第一行）：海、空及香港青年獎勵計劃徽章。',
    en: 'Top of the wearer’s left sleeve (deck p.22, row 1): Sea, Air and HKAYP badges.',
    sources: [PPT(22)],
  },
  lowerRows: {
    part: 'sleeve', side: 'left', belowBadge: '__honeycomb__',
    layers: [
      { id: 'row6', gapCm: 0.6, max: 4, spacingCm: 0.4, label: '世界童軍組織推行的獎章（最多 4 個）' },
      { id: 'row7', gapCm: 0.5, max: 4, spacingCm: 0.4, label: '積極公民系列徽章（最多 4 個）' },
    ],
    zh: '穿著者左袖最下（簡報第 22 頁第六、七行）：第六行世界童軍組織推行的獎章（最多 4 個）、第七行積極公民系列徽章（最多 4 個）。',
    en: 'Bottom of the wearer’s left sleeve (deck p.22, rows 6–7): WOSM awards (max 4), then the Active Citizen series (max 4).',
    sources: [PPT(22)],
  },
  sources: [PPT(22), PPT(23)],
  proposalRows: 7,
};

/** 幼童軍左袖 5 行 × 4（PPT 第 17–20 頁，12 吋領） */
const CUB_ROWS = {
  part: 'sleeve',
  side: 'left',
  fromShoulderCm: 2,
  layers: [
    { id: 'row1', gapCm: 0, max: 4, spacingCm: 0.15, label: '核心範疇徽章' },
    { id: 'row2', gapCm: 0.5, max: 4, spacingCm: 0.15, label: '興趣範疇徽章（第一行）' },
    { id: 'row3', gapCm: 0.5, max: 4, spacingCm: 0.15, label: '興趣範疇徽章（第二行）' },
    { id: 'row3b', gapCm: 0.5, max: 4, spacingCm: 0.15, label: '興趣範疇徽章（第三行）' },
    { id: 'row4', gapCm: 0.5, max: 4, spacingCm: 0.15, label: '世界童軍組織推行的獎章' },
    { id: 'row5', gapCm: 0.5, max: 4, spacingCm: 0.15, label: '積極公民系列徽章' },
  ],
  zh: '穿著者左袖，由上而下五行、每行最多四個（簡報第 17–19 頁，12 吋領最小尺寸童軍衫）：第一行核心範疇徽章；第二及三行興趣範疇徽章；第四行世界童軍組織推行的獎章；第五行積極公民系列徽章。按 8 月 15 日推出的綱要共有超過 50 個徽章；其餘放黃邊章帶（第 20 頁）。',
  en: 'Wearer’s left sleeve, five rows of up to four (deck pp.17–19, 12-inch minimum collar shirt): row 1 core area; rows 2–3 interest areas; row 4 WOSM awards; row 5 Active Citizen series. Over 50 badges under the 15 August syllabus; the rest go on a yellow-edged sash (p.20).',
  // 幼童軍黃邊章帶（第 20 頁）
  sash: { max: 16, edge: 'yellow' },
  overflowNote: {
    zh: '五行二十個以外嘅興趣範疇徽章、世界童軍組織推行的獎章及積極公民系列徽章改放黃邊章帶（第 20 頁）。',
    en: 'Interest-area, WOSM and Active Citizen badges beyond the twenty on the five rows go on the yellow-edged sash (p.20).',
  },
  sources: [PPT(17), PPT(18), PPT(19), PPT(20)],
  proposalRows: 5,
};

/** 深資童軍左袖 6 行（PPT 第 25 頁，14 吋領） */
const VENTURE_ROWS = {
  part: 'sleeve',
  side: 'left',
  fromShoulderCm: 2,
  layers: [
    { id: 'row1', gapCm: 0, max: 1, label: '飛行章／跳傘章' },
    { id: 'row2', gapCm: 1, max: 3, spacingCm: 0.5, label: '海、空及香港青年獎勵計劃徽章' },
    { id: 'row3', gapCm: 0.8, max: 4, spacingCm: 0.5, label: '段章' },
    { id: 'row4', gapCm: 0.5, max: 4, spacingCm: 0.5, label: '金帶' },
    { id: 'row5', gapCm: 0.8, max: 3, spacingCm: 0.4, label: '中間：急救／拯溺／世界童軍／積極公民' },
    { id: 'row6', gapCm: 0.5, max: 4, spacingCm: 0.4, label: '世界童軍／積極公民' },
  ],
  zh: '穿著者左袖，由上而下六行（簡報第 25 頁，14 吋領童軍衫）：第一行飛行章／跳傘章（或取消佩戴於制服上）；第二行海、空及香港青年獎勵計劃徽章；第三行段章；第四行金帶；第五行中間急救章、拯溺章、世界童軍組織推行的獎章／積極公民系列徽章；第六行世界童軍組織推行的獎章／積極公民系列徽章。',
  en: 'Wearer’s left sleeve, six rows from the shoulder (deck p.25, 14-inch collar shirt): row 1 Flying/Parachute (or removed); row 2 Sea/Air/HKAYP; row 3 Stage badges; row 4 Gold bars; row 5 First Aid/Lifesaving/WOSM/Active Citizen in the middle; row 6 WOSM/Active Citizen.',
  sources: [PPT(25)],
  proposalRows: 6,
};

/** 樂行童軍左袖 5 行（PPT 第 27 頁，16 吋領） */
const ROVER_ROWS = {
  part: 'sleeve',
  side: 'left',
  fromShoulderCm: 2,
  layers: [
    { id: 'row1', gapCm: 0, max: 1, label: '飛行章／跳傘章' },
    { id: 'row2', gapCm: 1, max: 3, spacingCm: 0.5, label: '海、空及香港青年獎勵計劃徽章' },
    { id: 'row3', gapCm: 0.8, max: 2, spacingCm: 0.5, label: '急救章、拯溺章' },
    { id: 'row4', gapCm: 0.8, max: 3, spacingCm: 0.4, label: '世界童軍組織推行的獎章' },
    { id: 'row5', gapCm: 0.5, max: 4, spacingCm: 0.4, label: '積極公民系列徽章' },
  ],
  zh: '穿著者左袖，由上而下五行（簡報第 27 頁，16 吋領童軍衫）：第一行飛行章／跳傘章（或取消佩戴於制服上）；第二行海、空及香港青年獎勵計劃徽章；第三行急救章、拯溺章；第四行世界童軍組織推行的獎章；第五行積極公民系列徽章。備註（第 28 頁）：榮譽童軍獎章持有人可佩戴 ATAS 標誌，惟手袖已無位置。',
  en: 'Wearer’s left sleeve, five rows from the shoulder (deck p.27, 16-inch collar shirt): row 1 Flying/Parachute (or removed); row 2 Sea/Air/HKAYP; row 3 First Aid/Lifesaving; row 4 WOSM awards; row 5 Active Citizen series. Note (p.28): ATAS holders may wear it but the sleeve is already full.',
  sources: [PPT(27), PPT(28)],
  proposalRows: 5,
};

/* ------------------------------------------------------------------ *
 * 每支部：由現行規則 → 新建議
 * ------------------------------------------------------------------ */

const PLANS = {
  leader: { rows: LEADER_ROWS, uniformsNote: '領袖 6 套制服（u1–u6）行序相同' },
  scout: { rows: SCOUT_ROWS },
  cub: { rows: CUB_ROWS },
  venture: { rows: VENTURE_ROWS },
  rover: { rows: ROVER_ROWS },
  grasshopper: { rows: null, note: '小童軍只有活動服／旅巾兩種情況，冇「行」' },
};

/* 每支部嘅改動清單（紅字＝新增或移位，pages = PPT 頁碼） */
const CHANGED = {
  leader: [
    { zh: '左袖改為五行：飛行／跳傘、急救、拯溺、服務段章、ATAS', en: 'Left sleeve becomes five rows: Flying/Parachute, First Aid, Lifesaving, Service Bars, ATAS', pages: [4, 9], red: true },
    { zh: '右胸袋蓋：工蜂章／榮譽童軍／貝登堡「三選一」，放袋蓋中央', en: 'Right pocket flap: Bee / Queen’s Scout / Baden-Powell (choose one), centred on the flap', pages: [6, 8], red: true },
  ],
  scout: [
    { zh: '左袖改為七行，第二至五行最多 10 個、世界章最多 4 個、積極公民最多 4 個', en: 'Left sleeve becomes seven rows; max 10 across rows 2–5, max 4 WOSM, max 4 Active Citizen', pages: [22], red: false },
    { zh: '其餘專章放專章帶', en: 'Remaining proficiency badges go on the sash', pages: [23], red: false },
    { zh: '右袖加隊長章、優異旅團章', en: 'Right sleeve gains the Patrol Leader and Meritorious Group badges', pages: [10], red: true },
  ],
  cub: [
    { zh: '左袖改為五行、每行最多四個', en: 'Left sleeve becomes five rows of up to four', pages: [17, 18], red: false },
    { zh: '新增黃邊章帶放其餘徽章', en: 'New yellow-edged sash for the remaining badges', pages: [20], red: false },
  ],
  venture: [
    { zh: '左袖改為六行：飛行／跳傘、海空／HKAYP、段章、金帶、中間急救／拯溺／世界／積極公民、世界／積極公民', en: 'Left sleeve becomes six rows', pages: [25], red: false },
  ],
  rover: [
    { zh: '左袖改為五行：飛行／跳傘、海空／HKAYP、急救／拯溺、世界、積極公民', en: 'Left sleeve becomes five rows', pages: [27], red: false },
  ],
  grasshopper: [
    { zh: '活動服：團員章、小草蜢章、進步獎章戴喺活動服；冇活動服就只戴旅巾', en: 'Activity uniform: membership, Grasshopper and Progress badges on the activity uniform; otherwise neckerchief only', pages: [14, 15], red: false },
  ],
};

const CUB_ACT = [];


/* 每個章喺簡報邊一頁（用嚟填 sources） */
const PAGE_OF = {
  // 第 4–6 頁：領袖準則
  leader: (b) => {
    const a = b.anchor ?? {};
    if (b.id === 'hkTitle' || b.id === 'troop' || b.id === 'ahq' || b.id === 'region' || b.id === 'district' || b.id === 'meritorious') return 4;
    if (['wings', 'hkayp', 'firstAid', 'lifesaving', 'serviceBars', 'atas'].includes(b.id)) return 9;
    if (a.part === 'torso' && a.side === 'left') return 5;
    if (a.part === 'torso' && a.side === 'right') return 6;
    return 4;
  },
  scout: (b) => {
    const id = b.id;
    if (id === 'troop' || id === 'region' || id === 'district' || id === 'patrol' || id === 'meritorious') return 10;
    if (id === 'membership' || id === 'hongKong' || id === 'serviceStar' || id === 'nameTag') return 12;
    if (['progressAward', 'emblemBauhinia', 'ventureLink', 'scoutLink', 'peace'].includes(id)) return 13;
    if (id.startsWith('prof')) return 22;
    return 10;
  },
  cub: (b) => {
    const id = b.id;
    if (['troop', 'region', 'district', 'meritorious'].includes(id)) return 10;
    if (id === 'membership' || id === 'hongKong' || id.startsWith('serviceStar')) return 12;
    if (id === 'progressAward' || id === 'scoutLink' || id === 'faith' || id === 'commemorative') return 13;
    if (id.startsWith('act') || id.startsWith('core')) return 17;
    if (id.includes('Tribe') || id.includes('Tide') || id.includes('Champions') || id === 'goSolar') return 18;
    if (id.startsWith('citizen')) return 19;
    if (id === 'leaderBar') return 10;
    if (id === 'peace') return 12;
    return 17;
  },
  venture: (b) => {
    const id = b.id;
    if (['troop', 'region', 'district', 'meritorious'].includes(id)) return 10;
    if (id === 'membership' || id === 'hongKong' || id.startsWith('serviceStar')) return 12;
    if (['ventureAward', 'emblemBauhinia', 'emblemChief', 'ventureLink', 'roverLink', 'faith', 'commemorative', 'peace'].includes(id)) return 13;
    return 25;
  },
  rover: (b) => {
    const id = b.id;
    if (['troop', 'region', 'district', 'meritorious', 'roverAward', 'modelScout'].includes(id)) return 10;
    if (id === 'membership' || id === 'peace') return 12;
    if (['emblemBauhinia', 'emblemChief', 'emblemScoutAward', 'roverLink', 'faith', 'commemorative'].includes(id)) return 13;
    if (id === 'atas') return 28;
    return 27;
  },
  grasshopper: (b) => (b.id === 'membership' || b.id === 'progress' || b.id === 'grasshopperAward' ? 14 : 10),
};

/* 由章 id 對應簡報嘅「行」 */
function layerFor(sec, b) {
  const id = b.id;
  // 袖上原本就有嘅位置：用簡報行序
  if (id === 'wings') return 'row1';
  if (id === 'firstAid') return sec === 'leader' ? 'row2' : 'row3';
  if (id === 'lifesaving') return 'row3';
  if (id === 'serviceBars') return 'row4';
  if (id === 'atas') return 'row5';
  if (sec === 'scout') {
    // 教導組 → 服務組 → 技能組 → 興趣組，順序填滿第 2–5 行（合共 10 個）
    if (id.startsWith('profInstructor') || id.startsWith('profService') || id.startsWith('profPursuit') || id.startsWith('profInterest')) return 'row2';
    if (id === 'hkayp' || id === 'seaBadge' || id === 'airCrew') return 'row1';
    if (id.startsWith('citizen')) return 'row7';
    if (['worldScout', 'earthTribe', 'plasticTide', 'natureChampions', 'goSolar'].includes(id)) return 'row6';
    return null;
  }
  if (sec === 'cub') {
    // 活動章（act*）：第一至三行，每行四個；多過十二個就入黃邊章帶
    if (id.startsWith('act')) {
      const i = CUB_ACT.indexOf(id);
      if (i < 0) return 'row2';
      return i < 4 ? 'row2' : i < 8 ? 'row3' : 'row3b';
    }
    if (id.startsWith('core')) return 'row1';
    if (id.startsWith('citizen')) return 'row5';
    if (['earthTribe', 'plasticTide', 'natureChampions', 'goSolar'].includes(id)) return 'row4';
    return null;
  }
  if (sec === 'venture') {
    if (['airCrew', 'seaBadge', 'hkayp'].includes(id)) return 'row2';
    if (id.startsWith('stage')) return 'row3';
    if (id.startsWith('bar')) return 'row4';
    if (id === 'worldScout' || id.startsWith('citizen')) return 'row6';
    // 第 25 頁第五行「中間」：急救章、拯溺章、世界童軍／積極公民
    if (id === 'firstAid' || id === 'lifesaving' || id === 'community') return 'row5';
    return null;
  }
  if (sec === 'rover') {
    if (['airCrew', 'helmsman', 'hkayp'].includes(id)) return 'row2';
    if (['firstAid', 'lifesaving', 'community'].includes(id)) return 'row3';
    if (['worldScout', 'earthTribe', 'plasticTide', 'natureChampions', 'goSolar', 'heritage'].includes(id)) return 'row4';
    if (id.startsWith('citizen')) return 'row5';
    return null;
  }
  if (sec === 'leader') {
    // 第 4 頁把「香港青年獎勵計劃金章」列喺左袖，但第 9 頁五行冇獨立一行
    // → 同第一行並排（pending：簡報冇講清楚，見 pendingReason）
    if (id === 'hkayp') return 'row1';
    return null;
  }
  return null;
}

/* 顯示次序：同一行內按簡報次序 */
const LAYER_RANK = { wings: 1, hkayp: 2, firstAid: 1, lifesaving: 1, serviceBars: 1, atas: 1 };
function rankFor(b) {
  return LAYER_RANK[b.id] ?? 50;
}

function build(sec) {
  const src = load(sec);
  const plan = PLANS[sec];
  const out = structuredClone(src);
  if (sec === 'cub' && !CUB_ACT.length) {
    CUB_ACT.push(...src.badges.filter((b) => b.id.startsWith('act')).map((b) => b.id));
  }

  out.fileVersion = 'v1.0'; // 驗證器要求 vX.Y 格式；新建議身分記喺 proposal.source
  out.section = { ...src.section };
  out.review = {
    status: 'pending',
    reviewer: { zh: '待核對（依官方簡報重建）', en: 'Pending review (rebuilt from the official deck)' },
    lastChecked: '2026-12-06',
    compiledOn: '2026-12-06',
    note: {
      zh: '依《檢視制服佩戴布章位置工作小組》2026-12-01 簡報（PPT_CCC_R2_20261202 V3）重建。徽章尺寸沿用現行已審核規則；位置按簡報嘅「行」重排。紅字＝新增或移位，記於 proposal.changed。',
      en: 'Rebuilt from the Uniform Badge Placement Working Group deck of 1 Dec 2026 (PPT_CCC_R2_20261202 V3). Badge sizes reuse the current reviewed rules; positions follow the deck’s rows. Red text = added or moved, recorded in proposal.changed.',
    },
  };
  out.sources = { ...src.sources, PPT: {
    zh: '檢視制服佩戴布章位置工作小組簡報（2026-12-01）',
    en: 'Uniform Badge Placement Working Group deck (1 Dec 2026)',
    edition: {
      zh: 'PPT_CCC_R2_20261202 V3（Google Drive 1BhzIU4c5ApOgqYLQor4glDsvx6M8NuYh）；第 4–6 頁領袖準則、第 7–9 頁領袖建議、第 10–13 頁成員準則、第 14–15 頁小童軍、第 16–20 頁幼童軍、第 21–23 頁童軍、第 24–25 頁深資童軍、第 26–28 頁樂行童軍',
      en: 'PPT_CCC_R2_20261202 V3 (Google Drive 1BhzIU4c5ApogqYLQor4glDsvx6M8NuYh): pp.4–6 leader principles, pp.7–9 leader proposal, pp.10–13 member principles, pp.14–15 Grasshopper, pp.16–20 Cub, pp.21–23 Scout, pp.24–25 Venture, pp.26–28 Rover',
    },
  } };

  /* --- slots：重排袖 --- */
  if (plan.rows) {
    // 保留 x袖以外嘅
    const keep = {};
    for (const [k, v] of Object.entries(out.slots ?? {})) {
      if (v.part === 'sleeve' && v.side === 'left') continue; // 將被取代
      keep[k] = v;
    }
    keep.proposalSleeveL = plan.rows;
    // 童軍：第 1 行（海／空／HKAYP）同第 6、7 行（世界／積極公民）用直行 slot，唔可以同咬合排法共用
    if (sec === 'scout' && plan.upperRows) {
      keep.proposalSleeveTop = plan.upperRows;
      keep.proposalSleeveLow = plan.lowerRows;
    }
    out.slots = keep;
  }

  /* --- badges：改 anchor --- */
  const NEW_SLOT = 'proposalSleeveL';
  const redSet = new Set(['wings', 'firstAid', 'leaderEmblem', 'leaderBar', 'serviceBars', 'atas']);

  for (const b of out.badges) {
    const a = b.anchor ?? {};
    // 只改「左袖」同「左胸但簡報講明去左袖」
    const goesToSleeve =
      (a.part === 'sleeve' && a.side === 'left') ||
      (a.part === 'torso' && a.side === 'left' && (b.id === 'wings' || b.id === 'serviceBars' || b.id === 'atas'));

    if (!goesToSleeve) continue;

    const layerId = layerFor(sec, b);
    if (!layerId) continue;

    // 童軍：row1 → 上面直行 slot；row6/7 → 下面直行 slot；row2 → 咬合 slot
    const slotName =
      sec === 'scout' && layerId === 'row1' ? 'proposalSleeveTop'
      : sec === 'scout' && (layerId === 'row6' || layerId === 'row7') ? 'proposalSleeveLow'
      : NEW_SLOT;
    b.anchor = {
      part: 'sleeve',
      slot: slotName,
      layer: layerId,
      rank: rankFor(b),
      side: 'left',
      measured: false,
    };
    // 服務段章係一條條 bar 疊住戴，唔應該同其他章爭 layer 嘅 max
    if (b.id === 'serviceBars') { b.anchor.stack = true; b.anchor.edge = 'top'; }
    // choices 內殘留嘅舊 layer 名會令驗證失敗：一律跟返 anchor 嘅行
    for (const c of b.choices ?? []) if (c.art) c.layer = layerId;
    b.anchorNote = {
      zh: `簡報將此章放喺左袖第 ${layerId.replace('row', '')} 行（第 9／25／27 頁）。`,
      en: `The deck places this badge in row ${layerId.replace('row', '')} of the left sleeve.`,
    };
    b.sources = [...(b.sources ?? []), PPT(sec === 'leader' ? 9 : 25)];
    if (redSet.has(b.id)) b.redText = true;
  }

  /* --- 每章都要有 PPT 頁碼（AGENTS.md：每項要 sources） --- */
  for (const b of out.badges) {
    if (!(b.sources ?? []).some((x) => x.ref === 'PPT')) {
      b.sources = [...(b.sources ?? []), PPT(PAGE_OF[sec]?.(b) ?? 4)];
    }
  }

  /* --- proposal meta --- */
  out.proposal = {
    title: { zh: '2026-12-01 工作小組建議', en: 'Working Group proposal, 1 Dec 2026' },
    source: 'PPT_CCC_R2_20261202 V3',
    rows: plan.rows?.layers.map((L) => ({ id: L.id, max: L.max, zh: L.label })) ?? [],
    changed: CHANGED[sec] ?? [],
  };

  const file = path.join(OUT, `${sec}_rules_v1.0.json`);
  writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  return { sec, file, badges: out.badges.length, rows: plan.rows?.layers.length ?? 0 };
}

const results = Object.keys(PLANS).map(build);
for (const r of results) console.log(`✓ ${r.sec.padEnd(12)} ${r.rows} 行  ${r.badges} 章  → ${path.relative(ROOT, r.file)}`);
