// 三個分頁比較：現有 / 建議 / 比較 — v2.0 · © SCOUT SYSTEM
//
/* 用戶 2026-12-06 原話：
 *   「我就想簡單 點1個分頁可以選不同支部看齊現在的
 *     點另一個分頁再選可以看齊 建議的
 *     最後再1個分頁就是 左面現有 右面建議 可以同時看兩個3D 人仔」
 *
 * 所以呢度**只有三樣嘢**：
 *   1. 現有 — 揀支部 → 出嗰個支部嘅舊制 3D 人仔
 *   2. 建議 — 揀支部 → 出嗰個支部嘅新建議 3D 人仔
 *   3. 比較 — 揀支部 → 左：現有 3D 右：建議 3D（同一個支部，兩個一齊睇）
 *
 * 刻意**冇**嘅嘢（之前版本做多咗，用戶叫收返）：
 *   · CPU 光柵化自己畫公仔（自製 renderer，同 app 3D 唔一致，又多 bug）
 *   · 差異圈／差異上色／統計數字
 *   · 拖動同步轉角度（兩個 Canvas 各有自己嘅 OrbitControls，用返 app 本身嘅操作就得）
 *
 * 兩個 3D 都直接用 app 本身嘅 `<Scene>`，只係餵唔同嘅 rules：
 *   現有 = src/data/<id>_rules_v1.0.json（鎖定，唔准改）
 *   建議 = compare/rules-new/<id>_rules_v1.0.json（經 public/rules-new/ fetch）
 * 咁 3D 觀感、操作、載入方式同主畫面完全一致 —— 冇第二套渲染器就冇第二套 bug。
 */
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import ErrorBoundary from './ErrorBoundary.jsx';
import { loadRules } from '../data/rules.js';
import { loadNewRules } from '../data/newRules.js';
import { SECTION_IDS, SECTION_NAMES } from '../data/rulesMeta.js';
import { useLang } from '../i18n.jsx';

const Scene = lazy(() => import('../three/Scene.jsx'));

/** 比較頁嘅三個分頁（順序 = 畫面由左至右） */
export const CMP_TABS = [
  { id: 'current', zh: '現有', en: 'Current' },
  { id: 'proposal', zh: '建議', en: 'Proposed' },
  { id: 'compare', zh: '比較', en: 'Compare' },
];

/** 支部揀選列 */
function SectionPicker({ value, onChange, lang }) {
  return (
    <div className="cmpick" role="group" aria-label={lang === 'en' ? 'Section' : '支部'}>
      {SECTION_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={`cmpick__btn${value === id ? ' is-on' : ''}`}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {lang === 'en' ? SECTION_NAMES[id].en : SECTION_NAMES[id].zh}
        </button>
      ))}
    </div>
  );
}

/** 單個 3D（包住錯誤邊界，一個壞唔會拖死旁邊嗰個） */
function Figure3D({ section, rules, lang, label }) {
  return (
    <figure className="cmpfig">
      <figcaption className="cmpfig__cap">{label}</figcaption>
      <div className="cmpfig__box">
        <ErrorBoundary lang={lang} className="boundary boundary--stage">
          <Suspense fallback={<div className="cmpfig__msg">{lang === 'en' ? 'Loading 3D…' : '3D 載入中…'}</div>}>
            <Scene section={section} rules={rules} />
          </Suspense>
        </ErrorBoundary>
      </div>
    </figure>
  );
}

/**
 * 三個分頁嘅比較頁。
 * @param {object} props
 * @param {string} props.section 主畫面當前支部（做預設）
 * @param {object} props.rules 主畫面當前支部嘅舊制規則（做預設，避免重複載入）
 * @param {string} props.lang
 */
export default function CompareTab({ section: mainSection, rules: mainRules, lang = 'zh' }) {
  const { t } = useLang();
  const [tab, setTab] = useState('compare');
  // 每個分頁自己記住揀咗邊個支部（用戶要「點一個分頁選一個支部」）
  const [pick, setPick] = useState(() => ({ current: mainSection, proposal: mainSection, compare: mainSection }));
  const [oldRules, setOldRules] = useState({});
  const [newRules, setNewRules] = useState({});
  const [err, setErr] = useState({});

  const active = pick[tab] ?? mainSection;

  // 舊制規則：主畫面已經有嘅就唔再載。
  // 用 ref 記住「已經開始載」嘅支部，避免 oldRules 入 deps 造成自己觸發自己。
  const loadingOld = useRef(new Set());
  useEffect(() => {
    for (const id of new Set(Object.values(pick))) {
      if (id === mainSection && mainRules) {
        setOldRules((all) => (all[id] ? all : { ...all, [id]: mainRules }));
        continue;
      }
      if (loadingOld.current.has(id)) continue;
      loadingOld.current.add(id);
      loadRules(id)
        .then((r) => setOldRules((all) => ({ ...all, [id]: r })))
        .catch(() => {
          loadingOld.current.delete(id); // 失敗可以重試
          setErr((e) => ({ ...e, [`old:${id}`]: true }));
        });
    }
  }, [pick, mainSection, mainRules]);

  // 新建議規則：只載「建議」同「比較」分頁用到嘅
  const loadingNew = useRef(new Set());
  useEffect(() => {
    const need = tab === 'current' ? [] : [active];
    for (const id of need) {
      if (loadingNew.current.has(id)) continue;
      loadingNew.current.add(id);
      loadNewRules(id)
        .then((r) => setNewRules((all) => ({ ...all, [id]: r })))
        .catch(() => {
          loadingNew.current.delete(id);
          setErr((e) => ({ ...e, [`new:${id}`]: true }));
        });
    }
  }, [tab, active]);

  const msg = (k) => (lang === 'en' ? k.en : k.zh);

  return (
    <div className="cmpanel">
      <div className="cmpanel__tabs" role="tablist" aria-label={msg({ zh: '比較模式', en: 'Compare mode' })}>
        {CMP_TABS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={tab === v.id}
            className={`cmpanel__tab${tab === v.id ? ' is-on' : ''}`}
            onClick={() => setTab(v.id)}
          >
            {msg(v)}
          </button>
        ))}
      </div>

      <SectionPicker value={active} onChange={(id) => setPick((p) => ({ ...p, [tab]: id }))} lang={lang} />

      {err[`old:${active}`] && <p className="cmpanel__msg">{t('cmp.nonew')}</p>}
      {tab !== 'current' && err[`new:${active}`] && (
        <p className="cmpanel__msg">
          {lang === 'en' ? 'Proposed rules not available for this section.' : '呢個支部未有新建議規則。'}
        </p>
      )}

      <div className={`cmpane cmpane--${tab}`}>
        {/* ---------- 現有 ---------- */}
        {tab === 'current' &&
          (oldRules[active] ? (
            <Figure3D section={active} rules={oldRules[active]} lang={lang} label={lang === 'en' ? 'Current' : '現有'} />
          ) : (
            <p className="cmpanel__msg">{lang === 'en' ? 'Loading…' : '載入中…'}</p>
          ))}

        {/* ---------- 建議 ---------- */}
        {tab === 'proposal' &&
          (newRules[active] ? (
            <Figure3D section={active} rules={newRules[active]} lang={lang} label={lang === 'en' ? 'Proposed' : '建議'} />
          ) : (
            <p className="cmpanel__msg">{lang === 'en' ? 'Loading…' : '載入中…'}</p>
          ))}

        {/* ---------- 比較（左現有／右建議）---------- */}
        {tab === 'compare' && (
          <div className="cmpair">
            {oldRules[active] ? (
              <Figure3D section={active} rules={oldRules[active]} lang={lang} label={lang === 'en' ? 'Current' : '現有'} />
            ) : (
              <p className="cmpanel__msg">{lang === 'en' ? 'Loading…' : '載入中…'}</p>
            )}
            {newRules[active] ? (
              <Figure3D section={active} rules={newRules[active]} lang={lang} label={lang === 'en' ? 'Proposed' : '建議'} />
            ) : (
              <p className="cmpanel__msg">{lang === 'en' ? 'Loading…' : '載入中…'}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
