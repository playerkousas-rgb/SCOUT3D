// SCOUT3D 主介面 — v1.0 · © SCOUT SYSTEM
import { Suspense, forwardRef, lazy, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useLang, LangToggle, bi, pick } from './i18n.jsx';
import { loadRules, SECTIONS, SECTION_IDS, SECTION_NAMES, DEFAULT_SECTION, DISTRICTS, PATROLS, RULE_ERRORS, badgeById } from './data/rules.js';
import { loadNewRules } from './data/newRules.js';
import { shownReason, ribbonsOn, profOverflow, sashActive, sashOnCount, proficiencySlot, badgeSashSlot, physicalFit } from './three/badgeLayout.js';
import { resolveArt, meritYearOk, findDistrict, findPatrol, ranksFor, fixRank, rankRowOf, messCapOf, troopNumber, ordinalSuffix } from './lib/picks.js';
import { leaderUniform, isDress, isSenior } from './three/body.js';
import { APP_VERSION } from './version.js';
import { isProgressAward } from './lib/progressAwards.js';
import ErrorBoundary from './ui/ErrorBoundary.jsx';

import { safeGet, safeSet } from './lib/safeStorage.js';
import ExportPanel from './ExportPanel.jsx';
import { Segmented, Switch, Sources } from './ui/controls.jsx';
import { OutfitTab, CubOutfitTab, ScoutOutfitTab, LeaderOutfitTab, SourcesTab, RulesTab } from './OutfitTabs.jsx';

const Scene = lazy(() => import('./three/Scene.jsx'));

const DEFAULT_OUTFIT = {
  gender: 'boy',
  finish: 'painted',
  invested: true,
  // 服裝（手冊 P.23–24）：預設同手冊 P.25 附圖一樣 — 橙色活動服、短袖、灰色長褲
  top: 'orange',
  topColour: '#ffffff',
  sleeves: 'short',
  school: false,
  schoolLayout: 'uh',
  legwear: 'trousers',
  legColour: '#8a9099',
  socks: 'short',
  sockColour: '#ffffff',
  hat: 'none',
  hatColour: '#1f2f4f',
  vest: false,
  vestColour: '#1f2f4f',
  neckerMain: '#e9b425',
  neckerBorder: '#5b3fa0',
  woggle: '#1f4e9c',
};

// 幼童軍（手冊 P.28–29）：制服固定，只揀人物、帽、旅巾顏色
const CUB_OUTFIT = {
  gender: 'boy',
  finish: 'painted',
  invested: true,
  hat: true,
  sweater: false, // 制服毛衣（手冊 P.121–122）
  neckerMain: '#2e7d4f',
  neckerBorder: '#2e7d4f',
  woggle: '#1f4e9c',
};

// 童軍（手冊 P.30–35）：揀款式（童軍／海童軍／空童軍），其餘制服固定；巾圈係啡色皮巾圈（唔使揀顏色）
const SCOUT_OUTFIT = {
  variant: 'land',
  gender: 'boy',
  finish: 'painted',
  invested: true,
  hat: true,
  sweater: false, // 制服毛衣（手冊 P.121–122）
  sash: false, // v24 專章帶（綱要 P.15–16，可選）
  neckerMain: '#2e7d4f',
  neckerBorder: '#2e7d4f',
  woggle: '#1f4e9c',
};

// 深資童軍（手冊 P.36–41）：同童軍一樣揀款式；女團員可以揀半截裙／長褲（綱要 P.15）
// neckwear：旅巾／領帶（領帶制服，手冊 P.48、P.113）
const VENTURE_OUTFIT = { ...SCOUT_OUTFIT, ventureLegwear: 'skirt', neckwear: 'necker', neckerMain: '#8b2231', neckerBorder: '#8b2231' };

// 樂行童軍（手冊 P.42–47）：同深資童軍一樣嘅揀法（款式、半截裙／長褲、旅巾／領帶）
const ROVER_OUTFIT = { ...VENTURE_OUTFIT, neckerMain: '#2e7d4f', neckerBorder: '#2e7d4f' };

// 成年成員（手冊 P.52–81）：款式（陸上／海／空）、制服編號 3–6、帽（女：硬帽／軟帽；深資童軍領袖棗紅色軟帽）、
// 領巾（旅巾／會巾／基維爾領巾）、木章訓練進度（決定基維爾巾圈、木章可唔可以揀）
const LEADER_OUTFIT = {
  variant: 'land',
  gender: 'boy',
  finish: 'painted',
  invested: true,
  hat: true,
  sweater: false,
  uniform: 'u3',
  hatStyle: 'hardHat',
  ventureLeader: false,
  leaderNecker: 'unit',
  leaderWoggle: 'scout',
  training: 'none',
  woodBadge: false,
  season: 'winter', // 晚禮服：summer = 白上衣、winter = 黑上衣（手冊 P.60）
  occasion: 'formal', // 重要禮儀場合（勳章）／一般場合（勳條，手冊 P.190）
  neckerMain: '#2e7d4f',
  neckerBorder: '#e9b425',
  woggle: '#1f4e9c',
};

// 匯出俾測試用（第 7 項：真 render 測試要同 app 完全一樣嘅初始狀態）
export const DEFAULT_OUTFITS = { grasshopper: DEFAULT_OUTFIT, cub: CUB_OUTFIT, scout: SCOUT_OUTFIT, venture: VENTURE_OUTFIT, rover: ROVER_OUTFIT, leader: LEADER_OUTFIT };
/** 各支部共用嘅設定（轉支部時保留） */
const SHARED_OUTFIT_KEYS = ['gender', 'finish', 'invested'];

/** 記住上次睇緊邊個支部（唔使每次都由小童軍開始）；私隱模式唔記得都照用 */
const SECTION_KEY = 'scout3d.section';
function readSection() {
  const v = safeGet(SECTION_KEY);
  return SECTION_IDS.includes(v) ? v : DEFAULT_SECTION;
}
function saveSection(v) {
  safeSet(SECTION_KEY, v);
}

/** v25 外觀（精緻／簡約）：記喺瀏覽器；私隱模式唔記得都照用 */
const LOOK_KEY = 'scout3d.look';
/**
 * v30：只留兩款（用戶 2026-11-30：想減輕負擔）。
 *   smooth — 流線型（圓滑公仔，預設）
 *   simple — 像素方塊（Minecraft 感）
 * v29 嘅「人物」(figure) 同 v26 嘅「精緻」(detailed) 已收起唔再由 UI 揀；
 * 幾何程式仍然留喺 three/ 入面（useFigure／useDetailed），以免影響匯出同舊設定。
 */
const LOOK_ORDER = ['smooth', 'simple'];
const LOOK_LABEL = { smooth: 'view.lookSmooth', simple: 'view.lookSimple' };
function readLook() {
  const v = safeGet(LOOK_KEY);
  return LOOK_ORDER.includes(v) ? v : LOOK_ORDER[0];
}
function saveLook(v) {
  safeSet(LOOK_KEY, v);
}

// 幼童軍預設：基本徽章全開（手冊 P.26：世界童軍會員章、香港章、地域章、區章、旅章）
export const CUB_BADGES = {
  membership: true,
  hongKong: true,
  troop: true,
  region: true,
  district: true,
  meritorious: false,
};

// 預設：必須佩戴嘅章 + 旅章、區章（同手冊 P.25 附圖一樣）
const DEFAULT_BADGES = {
  membership: true,
  progress: 2,
  grasshopperAward: false,
  troop: true,
  district: true,
  meritorious: false,
  commemorative: false,
};

// 「其他獎章及徽章」說明（每個支部跟唔同文件）
const EXTRA_NOTE = { cub: 'badges.extraNoteCub', leader: 'badges.extraNoteLeader', rover: 'badges.extraNoteRover', venture: 'badges.extraNoteVenture', scout: 'badges.extraNoteScout' };

/** 有選項嘅章 → 用規則 JSON 嘅 default（第 13 項：規則接需載入，所以呢個要等 rules 到咗先算） */
const choiceDefaultsOf = (rules) =>
  Object.fromEntries((rules?.badges ?? []).filter((b) => 'choices' in b).map((b) => [b.id, b.default]));

/**
 * 成年成員預設：必備章全開（手冊 P.92–95、P.103–106）；香港肩章／旅章、總會總部章／地域章／區章跟單位層級自動揀；
 * 「R」字樣別針（退休）、優異旅團章係可選；禮服／晚禮服（v11）金屬職級肩章必備，
 * 布質名牌、喪禮黑布、感謝章係開關；勳章、嘉許笛繩用規則 JSON 嘅 default（冇）。
 */
const LEADER_BASE = {
  membership: true, hongKong: true, hkTitle: true, troop: true, ahq: true, region: true, district: true, epaulette: true, retiredPin: false, meritorious: false,
  metalEpaulette: true, nameTag: false, mourningBand: false, thanksBadge: false,
};

/**
 * 一個支部嘅預設徽章狀態（該支部第一次載入之後計一次，之後由 state 管）。
 * v21–v24：有選項嘅章一律用規則 JSON 嘅 default（冇／未考獲；開關式預設熄）。
 * @param {string} section
 * @param {object} rules 該支部已載入嘅規則
 */
export function badgeDefaultsFor(section, rules) {
  const choiceDefaults = choiceDefaultsOf(rules);
  switch (section) {
    case 'cub':
      return { ...CUB_BADGES, ...choiceDefaults };
    case 'scout':
      // 童軍：制服頁列明嘅基本徽章全開（手冊 P.30：世界童軍會員章、香港章、地域章、區章、旅章、小隊章）
      return { ...CUB_BADGES, patrol: true, ...choiceDefaults };
    case 'venture':
      // 深資童軍：基本徽章全開（手冊 P.36）；深資童軍肩章（有選項）用規則 JSON default
      return { ...CUB_BADGES, ...choiceDefaults };
    case 'rover':
      // 樂行童軍：基本徽章全開（手冊 P.42）；樂行童軍肩章（有選項）用規則 JSON default
      return { ...CUB_BADGES, ...choiceDefaults };
    case 'leader':
      return { ...LEADER_BASE, ...choiceDefaults };
    default:
      return DEFAULT_BADGES;
  }
}

/** 比較用「全章開啟」：選項式徽章採用最高／最後一個有圖案的級別；小童軍進度章選四步。 */
export function enableAllBadges(rules, badges = {}) {
  const values = Object.fromEntries(
    rules.badges.map((badge) => {
      if (badge.choices) {
        // 飛行章與跳傘章不能同時佩戴；全開示範選較高的飛行章，而不是 JSON 中排在最後的跳傘章。
        const preferred = badge.id === 'wings' ? badge.choices.find((choice) => choice.id === 'flying' && choice.art) : null;
        return [badge.id, preferred?.id ?? badge.choices.findLast((choice) => choice.art)?.id ?? badge.default ?? 'none'];
      }
      return [badge.id, badge.id === 'progress' ? 4 : true];
    }),
  );
  return { ...badges, ...values };
}

/** 未有任何支部載入之前嘅初始狀態：預設支部（小童軍）嘅固定預設，唔需要讀 JSON */
export const DEFAULT_BADGE_STATES = { grasshopper: DEFAULT_BADGES };

// 用戶自選：所屬區（決定區章、地域章圖案）、優異旅團章年份、童軍小隊；成年成員：單位層級、職級
// 布質名牌姓名（nameZh／nameEn）只喺瀏覽器入面用，唔會上載
export const DEFAULT_PICKS = { districtId: '', regionId: '', troopNo: '', meritYear: new Date().getFullYear(), patrolId: '', level: 'group', rank: 'sectionLeader', nameZh: '', nameEn: '' };

/** 記住嘅「自選資料」（區、旅號、小隊、名牌…）——只喺本機，唔會上載 */
const PICKS_KEY = 'scout3d.picks';
/**
 * 讀返上次填嘅資料。逐個欄位驗型別，壞值／舊版資料一律當冇（唔好令一個爛咗嘅
 * localStorage 值令成個 app 起唔到）；數量上限由 cleanName／troopNumber 本身再擋一次。
 */
function readPicks() {
  try {
    const raw = safeGet(PICKS_KEY);
    if (!raw) return DEFAULT_PICKS;
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object') return DEFAULT_PICKS;
    const str = (x, n = 80) => (typeof x === 'string' ? x.slice(0, n) : '');
    const year = Number(v.meritYear);
    return {
      ...DEFAULT_PICKS,
      districtId: str(v.districtId, 40),
      regionId: str(v.regionId, 40),
      troopNo: str(v.troopNo, 4),
      patrolId: str(v.patrolId, 40),
      level: ['group', 'district', 'region', 'hq'].includes(v.level) ? v.level : DEFAULT_PICKS.level,
      rank: str(v.rank, 40) || DEFAULT_PICKS.rank,
      nameZh: str(v.nameZh, 8),
      nameEn: str(v.nameEn, 20),
      meritYear: Number.isFinite(year) && year > 1900 && year < 2200 ? year : DEFAULT_PICKS.meritYear,
    };
  } catch {
    return DEFAULT_PICKS;
  }
}
function savePicks(p) {
  safeSet(PICKS_KEY, JSON.stringify(p));
}

/** 成年成員：單位層級（只喺 leader 用，其他支部唔篩） */
const levelOf = (section, picks) => (section === 'leader' ? picks.level : null);

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

/* ---------- 小元件 ---------- */
/**
 * 單選掣。`label` 係畀人睇嘅文字，**唔可以**攞嚟砌 id：
 * aria-labelledby 係以空格分隔嘅 id 清單，英文標籤（"Hat (optional)"）會拆成幾個唔存在嘅 id；
 * 同一個標籤喺唔同支部又會撞重複 id。所以用 useId() 產生穩定、唯一、同語言無關嘅 id。
 */
/* ---------- 徽章圖案 ---------- */
function ArtLine({ rules, art }) {
  const { lang, t } = useLang();
  const src = rules.sources[art.ref];
  return (
    <span className="muted">
      {t(art.user ? 'info.artUser' : art.example ? 'info.artExample' : 'info.artOfficial')}
      {lang === 'en' ? ': ' : '：'}
      {src ? bi(lang, src.zh, src.en) : art.ref}
      {!art.user && (
        <>
          {lang === 'en' ? ', ' : '，'}
          {t('info.page')} {art.page}
        </>
      )}
    </span>
  );
}

/* ---------- 自選圖案（區章、地域章、優異旅團章） ---------- */
/** 某個章而家嘅圖案（resolveArt 結果）；優異旅團章要即場畫年份，所以有 src 狀態 */
function useArtSrc(art) {
  const [src, setSrc] = useState(art?.kind === 'image' ? art.file : null);
  const key = art ? (art.kind === 'merit' ? `m-${art.colour}-${art.year}` : art.kind === 'nameTag' ? `n-${art.zh}-${art.en}` : art.kind === 'troopTape' ? `t-${art.no}` : art.file) : '';
  useEffect(() => {
    let alive = true;
    if (!art) setSrc(null);
    else if (art.kind === 'image') setSrc(art.file);
    else if (art.kind === 'nameTag')
      import('./lib/nameTagCanvas.js')
        .then((m) => alive && setSrc(m.nameTagCanvas(art, 48).toDataURL('image/png')))
        .catch(() => alive && setSrc(null));
    else if (art.kind === 'troopTape')
      import('./lib/troopTapeCanvas.js')
        .then((m) => alive && setSrc(m.troopTapeCanvas(art, 60).toDataURL('image/png')))
        .catch(() => alive && setSrc(null));
    else
      import('./lib/meritCanvas.js')
        .then((m) => m.meritDataUrl(art))
        .then((u) => alive && setSrc(u))
        .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return src;
}

function ArtImg({ art, alt, className }) {
  const src = useArtSrc(art);
  if (!src) return <span className={`${className} artimg--empty`} aria-hidden="true" />;
  return <img src={src} alt={alt} className={className} />;
}

const MERIT_NAME = { red: { zh: '紅色', en: 'red' }, purple: { zh: '紫色', en: 'purple' }, blue: { zh: '粉藍色', en: 'light blue' } };

/** 揀區：一個選單，按地域分組；地域章跟住自動轉 */
function DistrictPicker({ picks, setPicks, id }) {
  const { lang, t } = useLang();
  const hit = picks.districtId ? findDistrict(DISTRICTS, picks.districtId) : null;
  return (
    <div className="picker">
      <label className="field__label" htmlFor={id}>
        {t('pick.district')}
      </label>
      <select id={id} className="select" value={picks.districtId} onChange={(e) => setPicks((p) => ({ ...p, districtId: e.target.value }))}>
        <option value="">{t('pick.none')}</option>
        {DISTRICTS.regions.map((r) => (
          <optgroup key={r.id} label={bi(lang, r.zh, r.en)}>
            {r.districts.map((d) => (
              <option key={d.id} value={d.id}>
                {bi(lang, d.zh, d.en)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {hit && (
        <p className="muted">
          {t('pick.region')}
          {lang === 'en' ? ': ' : '：'}
          {bi(lang, hit.region.zh, hit.region.en)}
          {!hit.region.badge && ` — ${t('pick.noRegionBadge')}`}
        </p>
      )}
    </div>
  );
}

/** 成年成員地域層級：直接揀地域（只戴地域章，手冊 P.94–95） */
function RegionPicker({ picks, setPicks, id }) {
  const { lang, t } = useLang();
  return (
    <div className="picker">
      <label className="field__label" htmlFor={id}>
        {t('pick.regionPick')}
      </label>
      <select id={id} className="select" value={picks.regionId ?? ''} onChange={(e) => setPicks((p) => ({ ...p, regionId: e.target.value }))}>
        <option value="">{t('pick.none')}</option>
        {DISTRICTS.regions
          .filter((r) => r.badge)
          .map((r) => (
            <option key={r.id} value={r.id}>
              {bi(lang, r.zh, r.en)}
            </option>
          ))}
      </select>
    </div>
  );
}

/** 旅條：輸入旅號，英文序數自動轉（1ST、22ND、33RD、44TH） */
function TroopPicker({ picks, setPicks, id }) {
  const { t } = useLang();
  const no = troopNumber(picks.troopNo);
  return (
    <div className="picker">
      <label className="field__label" htmlFor={id}>
        {t('pick.troopNo')}
      </label>
      <input
        id={id}
        className="select"
        type="text"
        inputMode="numeric"
        maxLength={8}
        value={picks.troopNo ?? ''}
        placeholder="22"
        onChange={(e) => setPicks((p) => ({ ...p, troopNo: e.target.value }))}
      />
      {no ? (
        <p className="muted">{`${no}${ordinalSuffix(no)} HONG KONG GROUP · SCOUT ASSOCIATION OF HK`}</p>
      ) : picks.troopNo ? (
        // 以前超範圍（例如 12345）會靜靜截成 1234；而家講清楚，唔替用家改數
        <p className="note note--warn">{t('pick.troopBad')}</p>
      ) : null}
    </div>
  );
}

/** 揀小隊（綱要 P.199–202：32 隊，隊名同隊色） */
function PatrolPicker({ picks, setPicks, id }) {
  const { lang, t } = useLang();
  const hit = picks.patrolId ? findPatrol(PATROLS, picks.patrolId) : null;
  return (
    <div className="picker">
      <label className="field__label" htmlFor={id}>
        {t('pick.patrol')}
      </label>
      <select id={id} className="select" value={picks.patrolId} onChange={(e) => setPicks((p) => ({ ...p, patrolId: e.target.value }))}>
        <option value="">{t('pick.patrolNone')}</option>
        {PATROLS.patrols.map((p) => (
          <option key={p.id} value={p.id}>
            {lang === 'en' ? `${p.en} (${p.colours.en})` : `${p.zh} ${p.en}（${p.colours.zh}）`}
          </option>
        ))}
      </select>
      {hit && (
        <p className="muted">
          {t('pick.patrolColours')}
          {lang === 'en' ? ': ' : '：'}
          {bi(lang, hit.colours.zh, hit.colours.en)}
        </p>
      )}
    </div>
  );
}

/** 優異旅團章年份：顏色每 3 年輪一次 */
function YearPicker({ picks, setPicks, id }) {
  const { lang, t } = useLang();
  const [text, setText] = useState(String(picks.meritYear));
  useEffect(() => setText(String(picks.meritYear)), [picks.meritYear]);
  const ok = meritYearOk(text);
  const art = resolveArt({ dynamic: 'meritorious', art: { file: '' } }, { meritYear: picks.meritYear }, DISTRICTS);
  return (
    <div className="picker">
      <label className="field__label" htmlFor={id}>
        {t('pick.year')}
      </label>
      <div className="picker__row">
        <input
          id={id}
          className="input"
          type="number"
          inputMode="numeric"
          min="1999"
          max={new Date().getFullYear() + 1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (meritYearOk(e.target.value)) setPicks((p) => ({ ...p, meritYear: Number(e.target.value) }));
          }}
          aria-invalid={!ok}
        />
        {art && (
          <span className={`chip chip--merit chip--${art.colour}`}>{bi(lang, MERIT_NAME[art.colour].zh, MERIT_NAME[art.colour].en)}</span>
        )}
      </div>
      <p className={ok ? 'muted' : 'note note--warn'}>{ok ? t('pick.yearCycle') : t('pick.yearBad')}</p>
    </div>
  );
}

/* ---------- 徽章資料卡 ---------- */
export function InfoCard({ rules, id, outfit, badges, picks, unavailable, onClose, onFocus }) {
  const { lang, t } = useLang();
  const b = badgeById(rules, id);
  if (!b) return null; // 過期 id：唔好炸，靜靜收埋張卡（守護規則見 data/rules.js）
  const arts = Array.isArray(b.art) ? b.art : [b.art];
  const now = b.dynamic ? resolveArt(b, picks, DISTRICTS, PATROLS) : null;
  const reason = shownReason(rules, outfit, badges, id, { unavailable, level: levelOf(rules.section.id, picks) });
  const shown = reason === null;
  const st = rules.schoolTop;
  const onNecker = st && outfit.school && ['membership', 'progress', 'grasshopperAward'].includes(id);
  const sizeText = `${b.size.wCm} × ${b.size.hCm} cm（${t(b.size.measured ? 'info.sizeMeasured' : 'info.sizeGuess')}）`;
  const picked = now?.district ?? now?.region;
  // 一般場合（手冊 P.190）：勳章改戴勳條 —— 資料卡另外顯示勳條同出處
  const uidI = rules.section.id === 'leader' ? leaderUniform(outfit.gender, outfit.uniform) : null;
  const ribbon = ribbonsOn(rules, uidI, outfit.occasion) ? (b.choices ? b.choices.find((c) => c.id === badges[b.id])?.ribbon : b.ribbon) : null;
  return (
    <section className="card" aria-live="polite">
      <header className="card__head">
        <h2 className="card__title">{pick(lang, b, 'name')}</h2>
        <button type="button" className="iconbtn" onClick={onClose} aria-label={t('info.close')} title={t('info.close')}>
          ×
        </button>
      </header>
      <div className="card__chips">
        <span className="chip chip--plain">{t(b.required ? 'info.required' : 'info.optional')}</span>
      </div>
      <div className="card__art">
        {b.dynamic ? (
          <ArtImg art={now} alt={pick(lang, b, 'name')} className="" />
        ) : b.choices && b.choices.some((c) => c.id === badges[b.id] && c.art) ? (
          <img src={b.choices.find((c) => c.id === badges[b.id]).art.file} alt={pick(lang, b, 'name')} />
        ) : (
          arts.map((a) => <img key={a.file} src={a.file} alt={pick(lang, b, 'name')} className={b.size.shape === 'circle' ? 'is-round' : ''} />)
        )}
      </div>
      {b.dynamic === 'troop' && now?.kind === 'troopTape' ? (
        <span className="muted">
          {t('pick.troopNo')}
          {lang === 'en' ? ': ' : '：'}
          {`${now.no}${now.suffix} HONG KONG GROUP`}
        </span>
      ) : b.dynamic === 'patrol' && now?.patrol ? (
        <span className="muted">
          {t('pick.artPatrol')}
          {lang === 'en' ? ': ' : '：'}
          {bi(lang, `${now.patrol.zh}（${now.patrol.colours.zh}）`, `${now.patrol.en} (${now.patrol.colours.en})`)}
        </span>
      ) : b.dynamic && picked ? (
        <span className="muted">
          {t('pick.artWeb')}
          {lang === 'en' ? ': ' : '：'}
          {b.dynamic === 'region' ? bi(lang, now.region.zh, now.region.en) : bi(lang, picked.zh, picked.en)}
        </span>
      ) : b.dynamic === 'rank' && now?.row ? (
        <RankLine rules={rules} row={now.row} picks={picks} />
      ) : b.dynamic === 'metalRank' && now?.row ? (
        <MetalRankLine rules={rules} row={now.row} picks={picks} />
      ) : b.dynamic === 'meritorious' && now ? (
        <span className="muted">
          {t('pick.artMerit')} {now.year}・{bi(lang, MERIT_NAME[now.colour].zh, MERIT_NAME[now.colour].en)}
        </span>
      ) : (
        <ArtLine rules={rules} art={arts[0]} />
      )}
      {!shown && <p className="note">{t(reason === 'off' ? 'info.hidden' : `badge.why.${reason}`)}</p>}
      {ribbon && (
        <div className="note ribbonnote">
          <strong>{pick(lang, rules.ribbons, 'name')}</strong>
          <img className="ribbonnote__img" src={ribbon.file} alt={pick(lang, rules.ribbons, 'name')} />
          <p>{pick(lang, rules.ribbons, 'place')}</p>
          <ArtLine rules={rules} art={ribbon} />
        </div>
      )}
      {onNecker && (
        <div className="note note--warn">
          <strong>{pick(lang, st, 'name')}</strong>
          <p>{pick(lang, st, 'place')}</p>
          <p className="muted">{t(outfit.schoolLayout === 'gsg' ? 'outfit.schoolGSG' : 'outfit.schoolUH')}</p>
        </div>
      )}
      <dl className="facts">
        <dt>{t('info.place')}</dt>
        <dd>{pick(lang, b, 'place')}</dd>
        <dt>{t('info.quote')}</dt>
        <dd>
          <blockquote>{pick(lang, b, 'quote')}</blockquote>
        </dd>
        <dt>{t('info.conditions')}</dt>
        <dd>{pick(lang, b, 'conditions')}</dd>
        <dt>{t('info.size')}</dt>
        <dd>{sizeText}</dd>
        {b.modelNote && (
          <>
            <dt>{t('info.model')}</dt>
            <dd>{bi(lang, b.modelNote.zh, b.modelNote.en)}</dd>
          </>
        )}
        <dt>{t('info.source')}</dt>
        <dd>
          <Sources rules={rules} list={b.sources} />
        </dd>
      </dl>
      <button type="button" className="btn btn--ghost" onClick={onFocus} disabled={!shown}>
        {t('info.focus')}
      </button>
    </section>
  );
}

/* ---------- 徽章分頁 ---------- */
function BadgeRowArt({ b, badges, picks }) {
  const chosen = b.choices ? b.choices.find((c) => c.id === badges[b.id]) : null;
  if (chosen && !chosen.art) return <span className="badgerow__art badgerow__art--none" aria-hidden="true" />;
  const art = chosen
    ? { kind: 'image', file: chosen.art.file }
    : b.dynamic
    ? resolveArt(b, picks, DISTRICTS, PATROLS)
    : { kind: 'image', file: (Array.isArray(b.art) ? b.art[Math.max(0, Math.min(3, (badges.progress || 1) - 1))] : b.art).file };
  return <ArtImg art={art} alt="" className={`badgerow__art${b.size.shape === 'circle' ? ' is-round' : ''}`} />;
}

/** 成年成員：單位層級 → 職級（職級清單跟層級篩選，手冊 P.94–95、P.103–104） */
function LevelRankPicker({ rules, picks, setPicks }) {
  const { lang, t } = useLang();
  const level = picks.level ?? 'group';
  const rank = fixRank(rules, level, picks.rank);
  return (
    <div className="picker picker--leader">
      <Segmented
        label={t('pick.level')}
        value={level}
        onChange={(v) => setPicks((p) => ({ ...p, level: v, rank: fixRank(rules, v, p.rank) }))}
        options={rules.levels.map((x) => ({ value: x.id, label: pick(lang, x, 'name') }))}
      />
      <label className="field__label" htmlFor="pick-rank">
        {t('pick.rank')}
      </label>
      <select id="pick-rank" className="select" value={rank ?? ''} onChange={(e) => setPicks((p) => ({ ...p, rank: e.target.value }))}>
        {ranksFor(rules, level).map((r) => (
          <option key={r.id} value={r.id}>
            {pick(lang, r, 'name')}
          </option>
        ))}
      </select>
    </div>
  );
}

/** 揀咗嘅職級：帽章顏色、肩章樣式（手冊 P.103–104 表格） */
function RankLine({ rules, row, picks }) {
  const { lang, t } = useLang();
  const r = (rules.ranks || []).find((x) => x.id === picks.rank);
  return (
    <div className="rankline">
      <img src={row.cap.file} alt="" className="rankline__cap" />
      <span className="muted">
        {r ? `${pick(lang, r, 'name')}${lang === 'en' ? ': ' : '：'}` : ''}
        {t('pick.capColour')} {bi(lang, row.cap.zh, row.cap.en)}
        {lang === 'en' ? ' · ' : '・'}
        {t('pick.epaulette')} {bi(lang, row.zh.epaulette, row.en.epaulette)}
        {lang === 'en' ? ' (Handbook pp.103–104)' : '（手冊 P.103–104）'}
      </span>
    </div>
  );
}

/** 徽章清單一行 */
function BadgeRow({ b, rules, section, outfit, badges, set, picks, setPicks, selected, onPick }) {
  const { lang, t } = useLang();
  const disabled = b.needsInvestiture && !outfit.invested;
  const example = b.dynamic ? resolveArt(b, picks, DISTRICTS, PATROLS)?.example : (Array.isArray(b.art) ? b.art[0] : b.art).example;
  return (
    <li className={`badgerow${selected === b.id ? ' is-sel' : ''}${disabled ? ' is-disabled' : ''}`}>
      <div className="badgerow__main">
        <BadgeRowArt b={b} badges={badges} picks={picks} />
        <div>
          <button type="button" className="badgerow__name" onClick={() => onPick(b.id)}>
            {pick(lang, b, 'name')}
          </button>
          <div className="badgerow__meta">
            <span className="chip chip--plain">{t(b.required ? 'info.required' : 'info.optional')}</span>
            {example && <span className="chip chip--plain">{t('badge.example')}</span>}
          </div>
        </div>
      </div>
      {b.choices ? (
        <div className="steps steps--choices" role="radiogroup" aria-label={`${t('badge.choice')}：${pick(lang, b, 'name')}`}>
          {b.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={badges[b.id] === c.id}
              disabled={disabled && !!c.art}
              className={`steps__btn steps__btn--wide${badges[b.id] === c.id ? ' is-on' : ''}`}
              onClick={() => set(b.id, c.id)}
            >
              {pick(lang, c, 'name')}
            </button>
          ))}
        </div>
      ) : b.id === 'progress' ? (
        <div className="steps" role="radiogroup" aria-label={t('badge.steps')}>
          {[0, 1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={badges.progress === n}
              className={`steps__btn${badges.progress === n ? ' is-on' : ''}`}
              onClick={() => set('progress', n)}
              title={n === 0 ? t('badge.none') : `${t('badge.steps')} ${n}`}
            >
              {n === 0 ? t('badge.none') : n}
            </button>
          ))}
        </div>
      ) : (
        <label className="switch switch--compact">
          <input
            type="checkbox"
            checked={!!badges[b.id] && !disabled}
            disabled={disabled}
            onChange={(e) => set(b.id, e.target.checked)}
            aria-label={`${t('badge.show')}：${pick(lang, b, 'name')}`}
          />
          <span className="switch__track" aria-hidden="true" />
        </label>
      )}
      {b.dynamic === 'district' && <DistrictPicker picks={picks} setPicks={setPicks} id={`pick-district-${section}`} />}
      {b.dynamic === 'region' && picks.level === 'region' && <RegionPicker picks={picks} setPicks={setPicks} id={`pick-region-${section}`} />}
      {b.dynamic === 'troop' && <TroopPicker picks={picks} setPicks={setPicks} id={`pick-troop-${section}`} />}
      {b.dynamic === 'meritorious' && <YearPicker picks={picks} setPicks={setPicks} id={`pick-year-${section}`} />}
      {b.dynamic === 'patrol' && <PatrolPicker picks={picks} setPicks={setPicks} id={`pick-patrol-${section}`} />}
      {b.dynamic === 'rank' && rankRowOf(b, picks.rank) && <RankLine rules={rules} row={rankRowOf(b, picks.rank)} picks={picks} />}
      {b.dynamic === 'metalRank' && rankRowOf(b, picks.rank) && <MetalRankLine rules={rules} row={rankRowOf(b, picks.rank)} picks={picks} />}
      {b.dynamic === 'nameTag' && <NamePicker picks={picks} setPicks={setPicks} />}
    </li>
  );
}

/** 晚禮服金屬職級肩章 + 黑色硬帽編號（手冊 P.206–211） */
function MetalRankLine({ rules, row, picks }) {
  const { lang, t } = useLang();
  const r = (rules.ranks || []).find((x) => x.id === picks.rank);
  const cap = messCapOf(rules, picks.rank, picks.gender);
  return (
    <span className="muted">
      {r ? `${pick(lang, r, 'name')}${lang === 'en' ? ': ' : '：'}` : ''}
      {t(picks.season === 'summer' ? 'pick.metalSummer' : 'pick.metalWinter')} {bi(lang, row.zh.epaulette, row.en.epaulette)}
      {cap && (
        <>
          {lang === 'en' ? ' · ' : '・'}
          {t('pick.messCap')} {cap.code}
          {lang === 'en' ? ` (${cap.en})` : `（${cap.zh}）`}
        </>
      )}
      {lang === 'en' ? ' (Handbook pp.206–211)' : '（手冊 P.206–211）'}
    </span>
  );
}

/** 布質名牌姓名（手冊 P.128）：只喺瀏覽器入面畫，唔會上載 */
function NamePicker({ picks, setPicks }) {
  const { t } = useLang();
  return (
    <div className="picker">
      <label className="field__label" htmlFor="pick-name-zh">
        {t('pick.nameZh')}
      </label>
      <input id="pick-name-zh" className="select" type="text" maxLength={8} value={picks.nameZh ?? ''} placeholder="童君好" onChange={(e) => setPicks((p) => ({ ...p, nameZh: e.target.value }))} />
      <label className="field__label" htmlFor="pick-name-en">
        {t('pick.nameEn')}
      </label>
      <input id="pick-name-en" className="select" type="text" maxLength={24} value={picks.nameEn ?? ''} placeholder="KH TUNG" onChange={(e) => setPicks((p) => ({ ...p, nameEn: e.target.value }))} />
    </div>
  );
}

export function BadgesTab({ rules, comparisonRules = null, onEnableAll = null, section, outfit, setOutfit, badges, setBadges, picks, setPicks, selected, onPick }) {
  const { t } = useLang();
  const set = (k, v) => setBadges((b) => ({ ...b, [k]: v }));
  // 比較模式要把兩套規則的可選章合併。用建議版的資料優先（圖案／名稱是最新），
  // 再補現在版獨有的章，讓只在其中一邊存在或換了位置的章也有同一個控制項。
  const candidates = comparisonRules
    ? [...new Map([...comparisonRules.badges, ...rules.badges].map((b) => [b.id, b])).values()]
    : rules.badges;
  // 成年成員：只列呢套制服戴嘅章（手冊 P.57、P.60：禮服／晚禮服只戴指定嘅章）；勳章及獎勵另外一組（編號 1–6 都戴得，用戶 2026-11-15）
  const uid = section === 'leader' ? leaderUniform(outfit.gender, outfit.uniform) : null;
  // 唔適用（呢套制服唔戴、呢個層級唔戴）嘅章直接唔列出（用戶指示：唔應該出現就冇開關）
  const level = levelOf(section, picks);
  const applies = (b) => (!uid || !b.uniforms || b.uniforms.includes(uid)) && (!level || !b.levels || b.levels.includes(level));
  const list = candidates.filter((b) => applies(b) && !b.group);
  const awards = candidates.filter((b) => applies(b) && b.group === 'awards');
  // v21：其他獎章及徽章（樂行童軍非基本章；成年成員獎章領袖標誌、公教章、飛行章等）
  const progressAwards = candidates.filter((b) => applies(b) && isProgressAward(b));
  const extras = candidates.filter((b) => applies(b) && b.group === 'extra' && !isProgressAward(b));
  // v23：幼童軍活動徽章（綱要 P.25–67）：數目多，用細格仔揀
  const activity = candidates.filter((b) => applies(b) && b.group === 'activity');
  // v24：童軍專科徽章（綱要 P.45–147）：四組細格仔 + 專章帶
  const prof = candidates.filter((b) => applies(b) && b.group === 'proficiency');
  const row = (b) => <BadgeRow key={b.id} b={b} rules={rules} section={section} outfit={outfit} badges={badges} set={set} picks={picks} setPicks={setPicks} selected={selected} onPick={onPick} />;
  return (
    <div className="tabbody">
      {onEnableAll && (
        <div className="badge-actions">
          <button type="button" className="btn btn--ghost" onClick={onEnableAll}>
            {t('badges.compareEnableAll')}
          </button>
        </div>
      )}
      {rules.levels && <LevelRankPicker rules={rules} picks={picks} setPicks={setPicks} />}
      <ul className="badgelist">{list.map(row)}</ul>
      {progressAwards.length > 0 && (
        <section aria-labelledby="progress-awards-heading">
          <h3 id="progress-awards-heading" className="h3">{t('badges.progressAwards')}</h3>
          <ul className="badgelist">{progressAwards.map(row)}</ul>
        </section>
      )}
      {extras.length > 0 && (
        <details className="awards extras" open={extras.some((b) => badges[b.id] && badges[b.id] !== 'none')}>
          <summary className="h3">{t('badges.extra')}</summary>
          <p className="occasion__note">{t(EXTRA_NOTE[section] ?? 'badges.extraNoteRover')}</p>
          <ul className="badgelist">{extras.map(row)}</ul>
        </details>
      )}
      {activity.length > 0 && <ActivityGrid rules={rules} list={activity} badges={badges} set={set} outfit={outfit} setOutfit={setOutfit} />}
      {prof.length > 0 && <ProficiencyGrid rules={rules} list={prof} badges={badges} set={set} setBadges={setBadges} outfit={outfit} setOutfit={setOutfit} />}
      {awards.length > 0 && (
        <details className="awards" open={awards.some((b) => badges[b.id] && badges[b.id] !== 'none')}>
          <summary className="h3">{t(uid === 'u2' ? 'badges.awardsMini' : 'badges.awards')}</summary>
          {rules.ribbons?.uniforms.includes(uid) && setOutfit && (
            // 場合（手冊 P.186、P.190）：重要禮儀場合戴勳章；一般場合戴勳條（兩樣唔可以同時戴）
            <div className="occasion">
              <Segmented
                label={t('badges.occasion')}
                value={outfit.occasion === 'general' ? 'general' : 'formal'}
                onChange={(x) => setOutfit((o) => ({ ...o, occasion: x }))}
                options={[
                  { value: 'formal', label: t('badges.occasionFormal') },
                  { value: 'general', label: t('badges.occasionGeneral') },
                ]}
              />
              <p className="occasion__note">{t(outfit.occasion === 'general' ? 'badges.occasionGeneralNote' : 'badges.occasionFormalNote')}</p>
            </div>
          )}
          <ul className="badgelist">{awards.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

/** 章帶開關由資料定義：建議幼童軍黃邊帶和童軍紅邊帶共用這個安全的側欄控制。 */
function SashControl({ rules, outfit, badges, setOutfit }) {
  const { lang, t } = useLang();
  const sash = badgeSashSlot(rules);
  if (!sash || !setOutfit) return null;
  const yellow = sash.def.sash.edge === 'yellow';
  const automatic = sash.def.sash.autoEquip === true;
  const active = sashActive(rules, outfit, badges);
  // Scout V3 circles equip the shared red sash when their documented
  // four-badge row overflows.  Treat that source-required state as automatic
  // in the control too; otherwise the switch appears switchable even though
  // turning it off would hide a real selected overflow badge.
  const overflowAutoEquipped = !automatic && active && !outfit.sash;
  const automaticEligible = automatic && sashOnCount(rules, badges) >= (sash.def.sash.min ?? 0);
  const noFit = physicalFit(rules, outfit, badges, { sash: active });
  const noFitCount = noFit.sleeve.length + noFit.sash.length;
  return (
    <>
      {automatic || overflowAutoEquipped ? (
        <>
          <Switch label={t(yellow ? 'badges.sashCub' : 'badges.sash')} checked={active} disabled />
          <p className="muted">{t('badges.sashAuto')}</p>
        </>
      ) : (
        <Switch label={t(yellow ? 'badges.sashCub' : 'badges.sash')} checked={!!outfit.sash} disabled={!!outfit.sweater} onChange={(v) => setOutfit((x) => ({ ...x, sash: v }))} />
      )}
      {outfit.sweater && (outfit.sash || automaticEligible) && <p className="muted">{t('badges.sashSweater')}</p>}
      {rules.proposal?.overflowNote && <p className="muted">{pick(lang, rules.proposal.overflowNote)}</p>}
      {noFitCount > 0 && <p className="prof__hidden" role="status">{t('badges.nativeNoFit').replace('{n}', noFitCount)}</p>}
    </>
  );
}

/**
 * v23 幼童軍活動徽章（綱要 P.25–67）：按學習範疇分組嘅細格仔；撳一下開／熄，
 * 三級制度章（音樂、射箭……）撳一下就初級 → 中級 → 高級 → 冇。
 */
function ActivityGrid({ rules, list, badges, set, outfit, setOutfit }) {
  const { lang, t } = useLang();
  const on = (b) => !!badges[b.id] && badges[b.id] !== 'none';
  const n = list.filter(on).length;
  const max = rules.slots?.activityL?.layers?.[0]?.max;
  const next = (b) => {
    if (!b.choices) return set(b.id, !badges[b.id]);
    const ids = b.choices.map((c) => c.id);
    const i = ids.indexOf(badges[b.id] ?? b.default);
    set(b.id, ids[(i + 1) % ids.length]);
  };
  return (
    <details className="awards extras" open={n > 0}>
      <summary className="h3">{t('badges.activity')}</summary>
      <p className="occasion__note">{t('badges.activityNote')}</p>
      <SashControl rules={rules} outfit={outfit} badges={badges} setOutfit={setOutfit} />
      <p className="muted">{t('badges.activityCount').replace('{n}', n).replace('{max}', max)}</p>
      {(rules.areas || []).map((a) => {
        const items = list.filter((b) => b.area === a.id);
        if (!items.length) return null;
        return (
          <div key={a.id} className="actgrid__area">
            <div className="actgrid__title">{pick(lang, a)}</div>
            <ul className="actgrid">
              {items.map((b) => {
                const c = b.choices?.find((x) => x.id === badges[b.id]);
                const file = (c?.art ?? b.art).file;
                const level = c?.art ? pick(lang, c, 'name') : null;
                const name = pick(lang, b, 'name');
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      className={`actgrid__btn${on(b) ? ' is-on' : ''}`}
                      aria-pressed={on(b)}
                      title={b.choices ? `${name}：${level ?? t('badge.none')}` : name}
                      onClick={() => next(b)}
                    >
                      <img src={file} alt="" />
                      <span className="actgrid__name">{name}</span>
                      {b.choices && <span className="actgrid__level">{level ?? t('badge.none')}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </details>
  );
}

/**
 * v24 童軍專科徽章（綱要 P.45–47 興趣組、P.84–86 技能組、P.124–125 服務組、P.146–147 教導組）：
 * 按組別分嘅細格仔，撳一下開／熄。左袖由袖口排到上面排滿（最多 18 個，v24b）；專章帶（綱要 P.15–16）再戴多 16 個；
 * 放唔落嘅照樣記住，但列明「未能顯示」（用戶指示）。
 */
function ProficiencyGrid({ rules, list, badges, set, setBadges, outfit, setOutfit }) {
  const { lang, t } = useLang();
  const on = (b) => !!badges[b.id] && badges[b.id] !== 'none';
  const n = list.filter(on).length;
  // 建議版童軍把專科徽章移到 scoutSleeveL2，並恢復該位置的專章帶設定。
  // UI 必須從實際 anchor 找 slot，不能假定每套規則都有 current 的 profL。
  const profSlot = proficiencySlot(rules);
  const profLayer = profSlot?.def.layers?.find((layer) => layer.id === list[0]?.anchor?.layer) ?? profSlot?.def.layers?.[0];
  const supportsSash = !!profSlot?.def.sash;
  const sash = sashActive(rules, outfit, badges);
  const sashMin = profSlot?.def.sash?.min ?? 0;
  const o = profOverflow(rules, badges, { sash });
  const fill = (s) => s.replace('{n}', o.on).replace('{sash}', o.sash).replace('{sleeve}', o.sleeve).replace('{k}', o.hidden).replace('{max}', profLayer?.max ?? 0).replace('{sashMax}', profSlot?.def.sash?.max ?? 0);
  const clear = () => setBadges((st) => Object.fromEntries(Object.entries(st).filter(([k]) => !list.some((b) => b.id === k))));
  return (
    <details className="awards extras prof" open={n > 0}>
      <summary className="h3">{t('badges.prof')}</summary>
      <p className="occasion__note">{t('badges.profNote')}</p>
      {supportsSash && setOutfit && (
        <Switch label={t('badges.sash')} checked={!!outfit.sash} disabled={!!outfit.sweater} onChange={(v) => setOutfit((x) => ({ ...x, sash: v }))} />
      )}
      {supportsSash && outfit.sash && outfit.sweater && <p className="muted">{t('badges.sashSweater')}</p>}
      {supportsSash && outfit.sash && !outfit.sweater && n < sashMin && !sash && <p className="muted">{t('badges.sashHint').replace('{n}', n).replace('{min}', sashMin)}</p>}
      <p className="muted" aria-live="polite">{fill(t(sash ? 'badges.profCountSash' : 'badges.profCount'))}</p>
      {o.hidden > 0 && <p className="prof__hidden" role="status">{fill(t('badges.profHidden'))}</p>}
      {n > 0 && (
        <button type="button" className="prof__clear" onClick={clear}>
          {t('badges.profClear')}
        </button>
      )}
      {(rules.areas || []).map((a) => {
        const items = list.filter((b) => b.area === a.id);
        if (!items.length) return null;
        const k = items.filter(on).length;
        return (
          <div key={a.id} className="actgrid__area">
            <div className="actgrid__title">
              {pick(lang, a)}
              {k > 0 && <span className="prof__n">{k}</span>}
            </div>
            <ul className="actgrid">
              {items.map((b) => {
                const name = pick(lang, b, 'name');
                return (
                  <li key={b.id}>
                    <button type="button" className={`actgrid__btn${on(b) ? ' is-on' : ''}`} aria-pressed={on(b)} title={name} onClick={() => set(b.id, !on(b))}>
                      <img src={b.art.file} alt="" loading="lazy" />
                      <span className="actgrid__name">{shortName(b, lang)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </details>
  );
}
/** 格仔用短名：「釣魚章」→「釣魚」、「釣魚教導章」→「釣魚教導」；英文去走 “Badge” */
const shortName = (b, lang) => (lang === 'en' ? b.en.name.replace(/ Badge$/, '') : b.zh.name.replace(/章$/, ''));

/* ---------- 3D 舞台：上下移動、匯出 ---------- */
/** 上下移動人物（望住點高度）：拉近之後可以睇唔同高度嘅章 */
const HeightBar = forwardRef(function HeightBar({ scene }, ref) {
  const { t } = useLang();
  const [v, setV] = useState(0.85);
  useImperativeHandle(ref, () => ({ set: (y) => setV(Math.round(y * 100) / 100) }), []);
  const go = (y) => {
    const ny = Math.max(0.1, Math.min(1.7, y));
    setV(ny);
    scene.current?.setHeight(ny);
  };
  return (
    <div className="heightbar" role="group" aria-label={t('view.height')}>
      <button type="button" className="heightbar__btn" onClick={() => go(v + 0.08)} aria-label={t('view.up')} title={t('view.up')}>
        ▲
      </button>
      <div className="heightbar__track">
        <input type="range" min={0.1} max={1.7} step={0.01} value={v} aria-label={t('view.height')} title={t('view.height')} onChange={(e) => go(Number(e.target.value))} />
      </div>
      <button type="button" className="heightbar__btn" onClick={() => go(v - 0.08)} aria-label={t('view.down')} title={t('view.down')}>
        ▼
      </button>
    </div>
  );
});

/** 規則載入中／載入失敗：一句話 + 重試；支部切換掣照出，唔會「卡死喺一個支部」。 */
function RulesLoading({ failed, section, onRetry, onSection }) {
  const { lang, t } = useLang();
  const name = SECTION_NAMES[section] ?? null;
  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/icons/favicon-32.png" width="28" height="28" alt="" className="brand__icon" />
          <div>
            <h1 className="brand__title">{t('app.title')}</h1>
          </div>
        </div>
        <div className="sectionswitch seg" role="radiogroup" aria-label={t('section.label')}>
          {SECTION_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={section === id}
              className={`seg__btn${section === id ? ' is-on' : ''}`}
              onClick={() => onSection?.(id)}
            >
              {SECTION_NAMES[id][lang] ?? SECTION_NAMES[id].zh}
            </button>
          ))}
        </div>
      </header>
      <div className="loadingcard" role="status" aria-live="polite">
        <p>
          {failed ? t('rules.loadFailed') : t('rules.loading')}
          {name ? ` ${lang === 'en' ? name.en : name.zh}` : ''}
        </p>
        {failed && onRetry && (
          <button type="button" className="btn btn--ghost" onClick={onRetry}>
            {t('rules.retry')}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- 主程式 ---------- */
// 第 13 項：規則 JSON 逐個支部接需載入，所以外層負責「載入／失敗」，內層 AppBody 負責畫面。
// 咁樣 hooks 次序唔會因為 early return 而改變，切支部時 AppBody 亦唔會 unmount（state 照舊保留）。
export default function App() {
  // `want` = 用戶揀咗（可能未載入）；`section` = 而家真正顯示嘅支部。
  // 分開嘅原因：切去未下載嘅支部時，如果用 want 去畫切換掣，「載入中」畫面嘅切換掣
  // 就會全部熄咗（睇落似壞）；用 section 畫就保持上一格亮住，載入完先跳。
  const [want, setWantState] = useState(readSection);
  const [section, setSection] = useState(want);
  const [rulesBySection, setRulesBySection] = useState(() => {
    const first = SECTIONS[want];
    return first ? { [want]: first } : {};
  });
  /** 撳支部掣：即刻記住（下次開返同一個支部），再等規則載入 */
  const setWant = useCallback((id) => {
    saveSection(id);
    setWantState(id);
  }, []);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (rulesBySection[want]) {
      setSection(want);
      setFailed(false);
      return undefined;
    }
    let live = true;
    setFailed(false);
    loadRules(want)
      .then((r) => {
        if (!live) return;
        setRulesBySection((all) => ({ ...all, [want]: r }));
        setSection(want);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [want, attempt, rulesBySection]);
  const rules = rulesBySection[section];
  if (!rules) return <RulesLoading failed={failed} section={want} onSection={setWant} onRetry={() => setAttempt((n) => n + 1)} />;
  // pending：用戶撳咗新支部、規則仲落緊 → 切換掣顯示「忙緊」，但畫面照用舊支部（唔會閃白）
  return <AppBody section={section} onSection={setWant} rules={rules} pending={want !== section} />;
}

export function AppBody({ section, onSection, rules: RULES, pending = false }) {
  const { lang, t } = useLang();
  const [outfits, setOutfits] = useState(DEFAULT_OUTFITS);
  // 該支部嘅預設徽章狀態：第一次去就計（用已載入嘅規則 JSON），之後由 state 管
  const [badgeStates, setBadgeStates] = useState(() => ({ ...DEFAULT_BADGE_STATES, [section]: badgeDefaultsFor(section, RULES) }));
  const [picks, setPicksState] = useState(readPicks);
  // 用 ref 追住最新值：唔喺 setState updater 內做 side effect（StrictMode 會跑兩次）
  const picksRef = useRef(picks);
  picksRef.current = picks;
  const setPicks = useCallback((next) => {
    const v = typeof next === 'function' ? next(picksRef.current) : next;
    picksRef.current = v;
    savePicks(v);
    setPicksState(v);
  }, []);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    // 切去未去過嘅支部：補返佢嘅預設值（render 時已經用 derive 值頂住，所以唔會閃）
    setBadgeStates((all) => (all[section] ? all : { ...all, [section]: badgeDefaultsFor(section, RULES) }));
  }, [section, RULES]);
  // 成年成員一律已宣誓（冇未宣誓狀態）
  const outfit = section === 'leader' ? { ...outfits[section], invested: true } : outfits[section];
  // 童軍支部嘅款式（海童軍／空童軍）用自己嘅副標題、截圖說明同檔名
  // 成年成員禮服／晚禮服只有一款，海／空童軍領袖都一樣（手冊 P.57–62，用戶確認）
  const dressOn = section === 'leader' && isDress(leaderUniform(outfit.gender, outfit.uniform));
  const variantTag = (section === 'scout' || isSenior(section) || section === 'leader') && !dressOn && outfit.variant && outfit.variant !== 'land' ? `${section}_${outfit.variant}` : section;
  // 第一次切去某個支部時，effect 未跑之前先用同一條函數計出嚟（唔會 render 出 undefined）
  const badges = badgeStates[section] ?? badgeDefaultsFor(section, RULES);
  // 圖案要知嘅外觀設定：晚禮服季節（金屬職級肩章白／黑）、人物（女裝硬帽編號 M 改 F）
  const artPicks = useMemo(() => (section === 'leader' ? { ...picks, season: outfit.season, gender: outfit.gender } : { ...picks, level: null }), [section, picks, outfit.season, outfit.gender]);

  /**
   * 舞台模式（用戶 2026-12-06）：
   *   current  現在 —— 原本單個 3D，完全唔變（預設）
   *   proposal 建議 —— 同一個 3D，換成新建議制服規則
   *   compare  比較 —— 舞台變左右兩個 3D 並排（左現有、右建議）
   *
   * 呢個切換掣放喺**舞台頂部正中間**（唔係側欄）：
   * 用戶原話「1開進APP 正中間上方的白色位置就是3個分頁」。
   */
  const [stageMode, setStageMode] = useState('current');
  const [proposalRules, setProposalRules] = useState(null);
  const [proposalErr, setProposalErr] = useState(false);

  /*
   * 兩個獨立嘅公仔 state：
   *
   * 1 號（badgeStates／badges）係原本 App 嘅「現在」公仔。呢條 state 路徑
   * 完全保留；建議模式絕對唔可以寫入佢。
   *
   * 2 號（proposalBadgeStates／proposalBadges）只屬於新建議規則。用戶喺
   * 「建議」撳右欄，改嘅只可以係呢個 state。
   *
   * 「比較」另存 1 號嘅 compareBadgeStates：右欄一次操作會同時寫入比較用
   * 1 號與 2 號，兩個公仔因而顯示同一枚章、但用各自規則嘅位置；唔會改到
   * 主畫面原來嗰個 1 號公仔。
   */
  const [proposalBadgeStates, setProposalBadgeStates] = useState({});
  const [compareBadgeStates, setCompareBadgeStates] = useState({});

  // 轉支部嗰一瞬間，舊支部嘅 async 結果唔可以餵畀新支部個 2 號公仔。
  const activeProposalRules = proposalRules?.section?.id === section ? proposalRules : null;
  const proposalBadges = useMemo(
    () => proposalBadgeStates[section] ?? (activeProposalRules ? badgeDefaultsFor(section, activeProposalRules) : {}),
    [proposalBadgeStates, section, activeProposalRules],
  );
  // 未曾喺「比較」操作過時，左邊以現有公仔當刻狀態作為比較起點；之後獨立保存。
  const compareBadges = compareBadgeStates[section] ?? badges;
  // 人物、外觀、宣誓各支部共用
  const setOutfit = useCallback(
    (fn) =>
      setOutfits((all) => {
        const next = typeof fn === 'function' ? fn(all[section]) : fn;
        const shared = Object.fromEntries(SHARED_OUTFIT_KEYS.map((k) => [k, next[k]]));
        return Object.fromEntries(SECTION_IDS.map((id) => [id, id === section ? next : { ...all[id], ...shared }]));
      }),
    [section],
  );
  const setBadges = useCallback(
    (fn) => setBadgeStates((all) => ({ ...all, [section]: typeof fn === 'function' ? fn(all[section]) : fn })),
    [section],
  );

  // 2 號公仔自己嘅章 state；唔經 setBadges，保證唔會寫入原本 1 號。
  const setProposalBadges = useCallback(
    (fn) => setProposalBadgeStates((all) => ({ ...all, [section]: typeof fn === 'function' ? fn(all[section] ?? proposalBadges) : fn })),
    [section, proposalBadges],
  );

  // 比較時一個右欄操作要同時加落比較用 1 號與 2 號；主畫面 1 號 state 不參與。
  const setCompareBadges = useCallback(
    (fn) => {
      setCompareBadgeStates((all) => ({ ...all, [section]: typeof fn === 'function' ? fn(all[section] ?? badges) : fn }));
      setProposalBadgeStates((all) => ({ ...all, [section]: typeof fn === 'function' ? fn(all[section] ?? proposalBadges) : fn }));
    },
    [section, badges, proposalBadges],
  );

  const unavailable = useMemo(
    () => RULES.badges.filter((b) => b.dynamic && !resolveArt(b, artPicks, DISTRICTS, PATROLS)).map((b) => b.id),
    [RULES, artPicks],
  );

  // 比較模式有兩份獨立規則；全章開啟必須各自以自己的 choice／最新級別計，
  // 不可把建議版選項 id 直接套到現在版。
  const enableAllCompareBadges = useCallback(
    () => {
      if (!activeProposalRules) return;
      setCompareBadgeStates((all) => ({ ...all, [section]: enableAllBadges(RULES, all[section] ?? badges) }));
      setProposalBadgeStates((all) => ({ ...all, [section]: enableAllBadges(activeProposalRules, all[section] ?? proposalBadges) }));
    },
    [section, RULES, badges, activeProposalRules, proposalBadges],
  );

  const switchSection = (id) => {
    setSelected(null);
    onSection(id);
  };
  const [tab, setTab] = useState('badges');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const webgl = useMemo(hasWebGL, []);
  // SG18：一鍵回跳主站讚好／收藏；網址由 store_gate 嘅 PORTAL_REGISTRY 計，唔寫死、唔直連 Supabase。
  // 閘門未載入 → 唔出死連（維持隐藏）。
  const storeSupportUrl = useMemo(() => {
    const gate = typeof window !== 'undefined' ? window.ScoutStoreGate : null;
    return gate ? gate.getAppStoreUrl('scout3d') : '';
  }, []);
  const scene = useRef();
  // 比較畫面兩個 Canvas 各有自己的 imperative Scene API；鏡頭變動會即時複製到另一邊。
  const compareCurrentScene = useRef();
  const compareProposalScene = useRef();
  const onCompareCurrentCamera = useCallback((snapshot) => compareProposalScene.current?.setCamera(snapshot), []);
  const onCompareProposalCamera = useCallback((snapshot) => compareCurrentScene.current?.setCamera(snapshot), []);
  const heightBar = useRef();
  const onHeight = useCallback((y) => heightBar.current?.set(y), []);
  const [exportOpen, setExportOpen] = useState(false);
  // v25 外觀：精緻（預設）／簡約；記喺瀏覽器
  const [look, setLook] = useState(readLook);
  const toggleLook = () =>
    setLook((x) => {
      const next = LOOK_ORDER[(LOOK_ORDER.indexOf(x) + 1) % LOOK_ORDER.length];
      saveLook(next);
      return next;
    });

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const onPick = useCallback((id) => {
    setSelected(id);
    if (id) requestAnimationFrame(() => scene.current?.focus(id));
  }, []);
  const onSceneSelect = useCallback((id) => setSelected(id), []);

  const shot = async () => {
    const canvas = scene.current?.canvas();
    if (!canvas) return;
    setBusy(true);
    try {
      const { captureScreenshot, downloadBlob, stamp } = await import('./lib/screenshot.js');
      const blob = await captureScreenshot(canvas, t(`shot.caption.${variantTag}`));
      downloadBlob(blob, `scout3d_${variantTag}_${APP_VERSION}_${stamp()}.png`);
      setToast(t('shot.done'));
    } catch {
      setToast(t('shot.fail'));
    } finally {
      setBusy(false);
    }
  };

  // 新建議規則：只有切到「建議」或「比較」才載（唔會拖慢首屏）
  useEffect(() => {
    if (stageMode === 'current' || activeProposalRules) return;
    let live = true;
    // 每次切入建議／比較都容許重新嘗試；一次短暫網絡失敗唔可以令之後
    // 已經成功載入嘅規則仍然被 proposalErr 遮住。
    setProposalErr(false);
    loadNewRules(section)
      .then((r) => {
        if (!live) return;
        setProposalErr(false);
        setProposalRules(r);
      })
      .catch(() => live && setProposalErr(true));
    return () => {
      live = false;
    };
  }, [stageMode, section, activeProposalRules]);

  // 2 號第一次收到某支部嘅新規則時，先建立佢專屬嘅初始章狀態。
  // 唔可以由 render 直接攞一個臨時物件，否則右欄按鈕永遠寫唔住。
  useEffect(() => {
    if (!activeProposalRules) return;
    setProposalBadgeStates((all) => (all[section] ? all : { ...all, [section]: badgeDefaultsFor(section, activeProposalRules) }));
  }, [section, activeProposalRules]);

  // 轉支部：清走舊嘅新建議規則（每個支部唔同）
  useEffect(() => {
    setProposalRules(null);
    setProposalErr(false);
  }, [section]);

  const tabs = [
    ['outfit', t('tab.outfit')],
    ['badges', t('tab.badges')],
    ['rules', t('tab.rules')],
    ['sources', t('tab.sources')],
  ];

  // 右欄「徽章」跟住而家舞台上應該畀用戶操作嘅公仔：
  // 現在 → 1 號；建議 → 2 號；比較 → 2 號界面，但一次操作同步落比較用嘅 1 號。
  const badgePanelRules = stageMode === 'current' ? RULES : activeProposalRules;
  // 比較右欄不是「建議版專用」：兩邊的規則聯集才是可控制的章清單。
  // BadgesTab 保留建議資料作優先顯示，並補上現在版獨有章。
  const badgePanelComparisonRules = stageMode === 'compare' ? RULES : null;
  // 比較控制項以建議版為主；現在版獨有章就用左邊 1 號的 state，避免全章開啟後視覺上仍像沒有選中。
  const badgePanelBadges = stageMode === 'current' ? badges : stageMode === 'proposal' ? proposalBadges : { ...compareBadges, ...proposalBadges };
  const badgePanelSetBadges = stageMode === 'current' ? setBadges : stageMode === 'proposal' ? setProposalBadges : setCompareBadges;
  const selectedRules = stageMode === 'current' || !activeProposalRules || activeProposalRules.badges.some((b) => b.id === selected) ? badgePanelRules : RULES;
  const selectedBadges = stageMode === 'current' ? badges : selectedRules === RULES && stageMode === 'compare' ? compareBadges : proposalBadges;

  return (
    <div className="app">
      {/* 鍵盤／讀屏用家：一撳就跳過整個 3D 舞台（唔使逐個 3D 掣 tab 過去） */}
      <a className="skiplink" href="#panel-start">
        {t('a11y.skip')}
      </a>
      <header className="top">
        <div className="brand">
          <img src="/icons/favicon-32.png" width="28" height="28" alt="" className="brand__icon" />
          <div>
            <h1 className="brand__title">{t('app.title')}</h1>
          </div>
        </div>
        <div className={`sectionswitch seg${pending ? ' is-busy' : ''}`} role="radiogroup" aria-label={t('section.label')} aria-busy={pending || undefined}>
          {SECTION_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={section === id}
              className={`seg__btn${section === id ? ' is-on' : ''}`}
              onClick={() => switchSection(id)}
            >
              {bi(lang, SECTION_NAMES[id].zh, SECTION_NAMES[id].en)}
            </button>
          ))}
        </div>
        {storeSupportUrl && (
          <a
            id="storeSupportTop"
            className="support-btn"
            href={storeSupportUrl}
            target="_blank"
            rel="noopener"
            aria-label={t('store.supportAria')}
            title={t('store.supportTitle')}
          >
            <span aria-hidden="true">❤️</span> {t('store.support')}
          </a>
        )}
        <LangToggle />
      </header>

      {RULE_ERRORS.length > 0 && (
        <div className="banner banner--error" role="alert">
          {RULE_ERRORS.join('；')}
        </div>
      )}

      <main className="main">
        <section className="stage" aria-label={t('app.title')}>
          {/* 舞台模式：現在 / 建議 / 比較（用戶要求放喺舞台頂部正中間） */}
          <div className="stage__modes" role="tablist" aria-label={t('stage.mode')}>
            {[
              ['current', t('stage.current')],
              ['proposal', t('stage.proposal')],
              ['compare', t('stage.compare')],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={stageMode === id}
                className={`stage__mode${stageMode === id ? ' is-on' : ''}`}
                onClick={() => setStageMode(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {!webgl ? (
            <div className="stage__msg">{t('nowebgl')}</div>
          ) : stageMode === 'compare' ? (
            /* 比較：左現有、右建議；任何一邊的旋轉／縮放／平移都同步到另一個 Canvas。 */
            <div className="stage__pair">
              <div className="stage__cell">
                <span className="stage__cellcap">{t('stage.oldCap')}</span>
                <ErrorBoundary key={`compare-current-${section}-${look}`} lang={lang} className="stage__msg boundary--stage">
                  <Suspense fallback={<div className="stage__msg">{t('loading')}</div>}>
                    <Scene
                      ref={compareCurrentScene}
                      section={section}
                      rules={RULES}
                      look={look}
                      outfit={outfit}
                      badges={compareBadges}
                      picks={artPicks}
                      selected={selected}
                      onSelect={onSceneSelect}
                      onCameraChange={onCompareCurrentCamera}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
              <div className="stage__cell">
                <span className="stage__cellcap">{t('stage.newCap')}</span>
                {proposalErr ? (
                  <div className="stage__msg">{t('stage.nonew')}</div>
                ) : activeProposalRules ? (
                  <ErrorBoundary key={`compare-proposal-${section}-${look}`} lang={lang} className="stage__msg boundary--stage">
                    <Suspense fallback={<div className="stage__msg">{t('loading')}</div>}>
                      <Scene
                        key={`new-${section}`}
                        ref={compareProposalScene}
                        section={section}
                        rules={activeProposalRules}
                        look={look}
                        outfit={outfit}
                        badges={proposalBadges}
                        picks={artPicks}
                        selected={selected}
                        onSelect={onSceneSelect}
                        onCameraChange={onCompareProposalCamera}
                      />
                    </Suspense>
                  </ErrorBoundary>
                ) : (
                  <div className="stage__msg">{t('loading')}</div>
                )}
              </div>
            </div>
          ) : (
            // 3D 係最容易因為驅動／WebGL 擴充而 throw 嘅部分：壞就收埋呢塊，
            // 設定面板同資料卡照用（唔會全站白屏）。
            <ErrorBoundary key={`${stageMode}-${section}-${look}`} lang={lang} className="stage__msg boundary--stage" onReset={() => scene.current?.view('front')}>
              {stageMode === 'proposal' && proposalErr ? (
                <div className="stage__msg">{t('stage.nonew')}</div>
              ) : stageMode === 'proposal' && !activeProposalRules ? (
                <div className="stage__msg">{t('loading')}</div>
              ) : stageMode === 'proposal' ? (
                /* 2 號：建議專用 Scene，同 1 號嘅 rules／badges state 完全分開。 */
                <Suspense fallback={<div className="stage__msg">{t('loading')}</div>}>
                  <Scene
                    key={`proposal-${section}`}
                    ref={scene}
                    section={section}
                    rules={activeProposalRules}
                    look={look}
                    outfit={outfit}
                    badges={proposalBadges}
                    picks={artPicks}
                    selected={selected}
                    onSelect={onSceneSelect}
                    onHeight={onHeight}
                  />
                </Suspense>
              ) : (
                /* 1 號：保留合併前原本 App 嘅 Scene props／state 路徑，唔經建議模式。 */
                <Suspense fallback={<div className="stage__msg">{t('loading')}</div>}>
                  <Scene
                    ref={scene}
                    section={section}
                    rules={RULES}
                    look={look}
                    outfit={outfit}
                    badges={badges}
                    picks={artPicks}
                    selected={selected}
                    onSelect={onSceneSelect}
                    onHeight={onHeight}
                  />
                </Suspense>
              )}
            </ErrorBoundary>
          )}
          <p className="hint hint--mouse">{t(stageMode === 'compare' ? 'hint.dragCompare' : 'hint.drag')}</p>
          <p className="hint hint--touch">{t(stageMode === 'compare' ? 'hint.touchCompare' : 'hint.touch')}</p>
          {webgl && stageMode !== 'compare' && <HeightBar ref={heightBar} scene={scene} />}
          {webgl && stageMode !== 'compare' && exportOpen && <ExportPanel scene={scene} variantTag={variantTag} onClose={() => setExportOpen(false)} toast={setToast} section={section} rules={RULES} look={look} outfit={outfit} badges={badges} picks={artPicks} />}
          {webgl && stageMode !== 'compare' && (
            <div className="views" role="toolbar" aria-label={t('view.group')}>
              {['front', 'back', 'left', 'right'].map((v) => (
                <button key={v} type="button" className="chipbtn" onClick={() => scene.current?.view(v)}>
                  {t(`view.${v}`)}
                </button>
              ))}
              <button
                type="button"
                className="chipbtn"
                onClick={() => scene.current?.view('front')}
              >
                {t('view.reset')}
              </button>
              <button
                type="button"
                className="chipbtn chipbtn--look"
                aria-pressed={look !== 'simple'}
                title={t('view.lookHint')}
                onClick={toggleLook}
              >
                {t(LOOK_LABEL[look])}
              </button>
              <button type="button" className="chipbtn chipbtn--accent" onClick={shot} disabled={busy}>
                {t('view.shot')}
              </button>
              <button type="button" className="chipbtn" aria-expanded={exportOpen} onClick={() => setExportOpen((x) => !x)}>
                {t('export.open')}
              </button>
            </div>
          )}
        </section>

        <aside className="panel" id="panel-start" tabIndex={-1}>
          {selected && (
            <InfoCard
              key={`${section}-${selected}`}
              rules={selectedRules}
              id={selected}
              outfit={outfit}
              badges={selectedBadges}
              picks={artPicks}
              unavailable={unavailable}
              onClose={() => setSelected(null)}
              onFocus={() => scene.current?.focus(selected)}
            />
          )}
          <div className="tabs" role="tablist">
            {tabs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                id={`tab-${k}`}
                aria-selected={tab === k}
                aria-controls={`pane-${k}`}
                className={`tabs__btn${tab === k ? ' is-on' : ''}`}
                onClick={() => setTab(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`pane-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === 'badges' &&
              (stageMode !== 'current' && !badgePanelRules ? (
                // 新規則未到之前，唔可以錯用 1 號嘅右欄去改壞 1 號。
                <div className="loadingcard">{t('loading')}</div>
              ) : (
                <BadgesTab
                  rules={badgePanelRules}
                  comparisonRules={badgePanelComparisonRules}
                  onEnableAll={stageMode === 'compare' ? enableAllCompareBadges : null}
                  section={section}
                  outfit={outfit}
                  setOutfit={setOutfit}
                  badges={badgePanelBadges}
                  setBadges={badgePanelSetBadges}
                  picks={artPicks}
                  setPicks={setPicks}
                  selected={selected}
                  onPick={onPick}
                />
              ))}
            {tab === 'outfit' &&
              (section === 'cub' ? (
                <CubOutfitTab outfit={outfit} setOutfit={setOutfit} />
              ) : section === 'leader' ? (
                <LeaderOutfitTab outfit={outfit} setOutfit={setOutfit} picks={picks} rules={RULES} />
              ) : section === 'scout' || isSenior(section) ? (
                <ScoutOutfitTab key={section} section={section} outfit={outfit} setOutfit={setOutfit} rules={RULES} />
              ) : (
                <OutfitTab outfit={outfit} setOutfit={setOutfit} />
              ))}
            {tab === 'rules' && (
              <>
                <div className="printrow">
                  <button type="button" className="btn btn--ghost" onClick={() => window.print()}>
                    {t('rules.print')}
                  </button>
                  <span className="printrow__hint">{t('rules.printHint')}</span>
                </div>
                <RulesTab section={section} rules={RULES} variant={outfit.variant} outfit={outfit} badges={badges} picks={artPicks} />
              </>
            )}
            {tab === 'sources' && <SourcesTab />}
          </div>
        </aside>
      </main>

      <footer className="foot">
        <p className="foot__disc">
          {t('disclaimer')} {t('unofficial')}
        </p>
        <p className="foot__meta">
          {t('rules.version')} {RULES.fileVersion}
          {lang === 'en' ? ' · ' : '・'}
          {t('rules.checked')}
          {lang === 'en' ? ': ' : '：'}
          {RULES.review.lastChecked ?? t('rules.notChecked')}
          {lang === 'en' ? ' · ' : '・'}
          {t('lr.note')}
        </p>
        <p className="foot__copy">{t('footer.copy')}</p>
      </footer>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
