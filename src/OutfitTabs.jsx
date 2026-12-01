// 服裝分頁（小童軍／幼童軍／童軍／深資／樂行／成年成員）＋「來源」「規定」分頁 — v1.0 · © SCOUT SYSTEM
// 由 App.jsx 分拆（第 3 項：2,096 行超級組件）。行為完全冇改，只係搬位；一切照舊由 props 傳入。
import { useEffect, useState } from 'react';
import { useLang, bi, pick } from './i18n.jsx';
import { guideFor } from './rulesGuide.js';
import { SECTIONS, loadRules } from './data/rules.js';
import { garmentsFor, variantOf } from './data/validate.js';
import { NECKER, WOGGLE, PLAIN } from './palette.js';
import { leaderUniform, isDress, isSenior } from './three/body.js';
import { leaderNeckwear } from './lib/picks.js';
import { NECKER_THIRD } from './lib/necker.js';
import { Segmented, Swatches, Switch, Sources } from './ui/controls.jsx';
import { WornList, uniformIdFor } from './WornList.jsx';

/* ---------- 服裝分頁 ---------- */
/** 旅巾顏色：素色＋花邊／斜紋（2／3 色）、左右唔同顏色、每格都可以自選顏色（用戶指示） */
function NeckerColours({ outfit, setOutfit }) {
  const { t } = useLang();
  const set = (k, v) => setOutfit((o) => ({ ...o, [k]: v }));
  const stripe = outfit.neckerPattern === 'stripe';
  const n = outfit.neckerStripes === 2 ? 2 : 3;
  const split = !!outfit.neckerSplit;
  const side = (right) => {
    const key = (b) => (right ? `neckerR${b}` : `necker${b}`);
    const val = (b) => outfit[key(b)] ?? outfit[`necker${b}`] ?? (b === 'Third' ? NECKER_THIRD : undefined);
    const pre = split ? t(right ? 'outfit.neckerRightPre' : 'outfit.neckerLeftPre') : '';
    const parts = stripe
      ? ['Main', 'Border', 'Third'].slice(0, n).map((b, i) => [b, t('outfit.neckerStripeN').replace('{n}', String(i + 1))])
      : [
          ['Main', t('outfit.neckerMain')],
          ['Border', t('outfit.neckerBorder')],
        ];
    return parts.map(([b, lbl]) => (
      <Swatches key={key(b)} label={t('outfit.neckerPart').replace('{a}', t('outfit.necker')).replace('{b}', `${pre}${lbl}`)} value={val(b)} options={NECKER} onChange={(v) => set(key(b), v)} />
    ));
  };
  return (
    <>
      <Segmented
        label={t('outfit.neckerPattern')}
        value={stripe ? 'stripe' : 'plain'}
        onChange={(v) => set('neckerPattern', v)}
        options={[
          { value: 'plain', label: t('outfit.neckerPlain') },
          { value: 'stripe', label: t('outfit.neckerStripe') },
        ]}
      />
      {stripe && (
        <Segmented
          label={t('outfit.neckerStripes')}
          value={n}
          onChange={(v) => set('neckerStripes', v)}
          options={[
            { value: 2, label: t('outfit.stripes2') },
            { value: 3, label: t('outfit.stripes3') },
          ]}
        />
      )}
      <Switch
        label={t('outfit.neckerSplit')}
        checked={split}
        onChange={(x) =>
          setOutfit((o) => ({
            ...o,
            neckerSplit: x,
            // 第一次開：右邊預設主色、花邊對調，一開就見到分別
            ...(x && !o.neckerRMain ? { neckerRMain: o.neckerBorder, neckerRBorder: o.neckerMain, neckerRThird: o.neckerThird ?? NECKER_THIRD } : {}),
          }))
        }
      />
      {side(false)}
      {split && side(true)}
    </>
  );
}

function OutfitTab({ outfit, setOutfit }) {
  const { t } = useLang();
  const set = (k, v) => setOutfit((o) => ({ ...o, [k]: v }));
  // 學校運動上衣唔係橙色活動服：開學校運動上衣就轉做單色有領；揀返橙色活動服就閂咗佢
  const setTop = (v) => setOutfit((o) => ({ ...o, top: v, school: v === 'orange' ? false : o.school }));
  const setSchool = (v) => setOutfit((o) => ({ ...o, school: v, top: v && o.top === 'orange' ? 'polo' : o.top }));
  return (
    <div className="tabbody">
      <Segmented
        label={t('outfit.figure')}
        value={outfit.gender}
        onChange={(v) => set('gender', v)}
        options={[
          { value: 'boy', label: t('outfit.boy') },
          { value: 'girl', label: t('outfit.girl') },
        ]}
      />
      <Segmented
        label={t('outfit.finish')}
        value={outfit.finish}
        onChange={(v) => set('finish', v)}
        options={[
          { value: 'painted', label: t('outfit.painted') },
          { value: 'unpainted', label: t('outfit.unpainted') },
        ]}
      />
      <Switch
        label={t('outfit.invested')}
        checked={outfit.invested}
        onChange={(v) => set('invested', v)}
      />
      <Segmented
        label={t('outfit.top')}
        value={outfit.top}
        onChange={setTop}
        options={[
          { value: 'orange', label: t('outfit.orange') },
          { value: 'polo', label: t('outfit.polo') },
          { value: 'tee', label: t('outfit.tee') },
        ]}
      />
      {outfit.top !== 'orange' && (
        <Swatches label={t('outfit.topColour')} value={outfit.topColour} options={PLAIN} onChange={(v) => set('topColour', v)} />
      )}
      <Segmented
        label={t('outfit.sleeves')}
        value={outfit.sleeves}
        onChange={(v) => set('sleeves', v)}
        options={[
          { value: 'short', label: t('outfit.short') },
          { value: 'long', label: t('outfit.long') },
        ]}
      />
      <Switch
        label={t('outfit.school')}
        checked={outfit.school}
        onChange={setSchool}
      />
      {outfit.school && (
        <Segmented
          label={t('outfit.schoolLayout')}
          value={outfit.schoolLayout}
          onChange={(v) => set('schoolLayout', v)}
          options={[
            { value: 'uh', label: t('outfit.schoolUHShort') },
            { value: 'gsg', label: t('outfit.schoolGSGShort') },
          ]}
        />
      )}
      <Segmented
        label={t('outfit.legs')}
        value={outfit.legwear}
        onChange={(v) => set('legwear', v)}
        options={[
          { value: 'shorts', label: t('outfit.shorts') },
          { value: 'trousers', label: t('outfit.trousers') },
        ]}
      />
      <Swatches label={t('outfit.legColour')} value={outfit.legColour} options={PLAIN} onChange={(v) => set('legColour', v)} />
      <Segmented
        label={t('outfit.socks')}
        value={outfit.socks}
        onChange={(v) => set('socks', v)}
        options={[
          { value: 'short', label: t('outfit.shortSocks') },
          { value: 'long', label: t('outfit.longSocks') },
        ]}
      />
      <Segmented
        label={t('outfit.hat')}
        value={outfit.hat}
        onChange={(v) => set('hat', v)}
        options={[
          { value: 'none', label: t('outfit.noHat') },
          { value: 'bucket', label: t('outfit.bucket') },
          { value: 'cap', label: t('outfit.cap') },
        ]}
      />
      {outfit.hat !== 'none' && (
        <Swatches label={t('outfit.hatColour')} value={outfit.hatColour} options={PLAIN} onChange={(v) => set('hatColour', v)} />
      )}
      <Switch label={t('outfit.vest')} checked={outfit.vest} onChange={(v) => set('vest', v)} />
      {outfit.vest && <Swatches label={t('outfit.vestColour')} value={outfit.vestColour} options={PLAIN} onChange={(v) => set('vestColour', v)} />}
      {outfit.invested && (
        <>
          <NeckerColours outfit={outfit} setOutfit={setOutfit} />
          <Swatches label={t('outfit.woggle')} value={outfit.woggle} options={WOGGLE} onChange={(v) => set('woggle', v)} />
        </>
      )}
    </div>
  );
}

/** 幼童軍：制服固定（手冊 P.28–29），只揀人物、帽、旅巾顏色 */
function CubOutfitTab({ outfit, setOutfit }) {
  const { t } = useLang();
  const set = (k, v) => setOutfit((o) => ({ ...o, [k]: v }));
  return (
    <div className="tabbody">
      <Segmented
        label={t('outfit.figure')}
        value={outfit.gender}
        onChange={(v) => set('gender', v)}
        options={[
          { value: 'boy', label: t('outfit.boy') },
          { value: 'girl', label: t('outfit.girl') },
        ]}
      />
      <Segmented
        label={t('outfit.finish')}
        value={outfit.finish}
        onChange={(v) => set('finish', v)}
        options={[
          { value: 'painted', label: t('outfit.painted') },
          { value: 'unpainted', label: t('outfit.unpainted') },
        ]}
      />
      <Switch
        label={t('outfit.invested')}
        checked={outfit.invested}
        onChange={(v) => set('invested', v)}
      />
      <Switch
        label={t(outfit.gender === 'girl' ? 'outfit.cubHatGirl' : 'outfit.cubHatBoy')}
        checked={outfit.hat}
        disabled={!outfit.invested}
        onChange={(v) => set('hat', v)}
      />
      <Switch label={t('outfit.sweater')} checked={!!outfit.sweater} onChange={(v) => set('sweater', v)} />
      {outfit.invested && (
        <>
          <NeckerColours outfit={outfit} setOutfit={setOutfit} />
          <Swatches label={t('outfit.woggle')} value={outfit.woggle} options={WOGGLE} onChange={(v) => set('woggle', v)} />
        </>
      )}
    </div>
  );
}

/** 童軍：揀款式（童軍／海童軍／空童軍，手冊 P.30–35），制服跟款式固定；只揀人物、帽、旅巾顏色；巾圈固定係皮巾圈 */
const HAT_KEY = {
  scout: { land: 'scoutHat', sea: 'seaHat', air: 'airHat' },
  venture: { land: 'ventureHat', sea: 'ventureSeaHat', air: 'ventureAirHat' },
  rover: { land: 'roverHat', sea: 'roverSeaHat', air: 'roverAirHat' },
};
/** 童軍同深資童軍共用（深資童軍：手冊 P.36–41；女團員可揀半截裙／長褲，綱要 P.15） */
function ScoutOutfitTab({ section = 'scout', outfit, setOutfit, rules: rulesIn }) {
  const { lang, t } = useLang();
  const set = (k, v) => setOutfit((o) => ({ ...o, [k]: v }));
  const R = rulesIn ?? SECTIONS[section];
  const variants = R.variants ?? [];
  const v = variantOf(R, outfit.variant)?.id ?? 'land';
  const venture = isSenior(section);
  const hatKey = HAT_KEY[section][v];
  const tie = venture && outfit.neckwear === 'tie';
  return (
    <div className="tabbody">
      <Segmented
        label={t('outfit.scoutVariant')}
        value={v}
        onChange={(x) => set('variant', x)}
        options={variants.map((x) => ({ value: x.id, label: pick(lang, x, 'name') }))}
      />
      <Segmented
        label={t('outfit.figure')}
        value={outfit.gender}
        onChange={(v) => set('gender', v)}
        options={[
          { value: 'boy', label: t('outfit.boy') },
          { value: 'girl', label: t('outfit.girl') },
        ]}
      />
      <Segmented
        label={t('outfit.finish')}
        value={outfit.finish}
        onChange={(v) => set('finish', v)}
        options={[
          { value: 'painted', label: t('outfit.painted') },
          { value: 'unpainted', label: t('outfit.unpainted') },
        ]}
      />
      <Switch
        label={t('outfit.invested')}
        checked={outfit.invested}
        onChange={(v) => set('invested', v)}
      />
      <Switch label={t(`outfit.${hatKey}`)} checked={outfit.hat} disabled={!outfit.invested} onChange={(x) => set('hat', x)} />
      <Switch
        label={t('outfit.sweater')}
        checked={!!outfit.sweater}
        onChange={(x) => set('sweater', x)}
      />
      {venture && outfit.gender === 'girl' && (
        <>
          <Segmented
            label={t('outfit.ventureLegwear')}
            value={outfit.ventureLegwear === 'trousers' ? 'trousers' : 'skirt'}
            onChange={(x) => set('ventureLegwear', x)}
            options={[
              { value: 'skirt', label: t('outfit.skirt') },
              { value: 'trousers', label: t('outfit.trousers') },
            ]}
          />
        </>
      )}
      {outfit.invested && venture && (
        <>
          <Segmented
            label={t('outfit.neckwear')}
            value={tie ? 'tie' : 'necker'}
            onChange={(x) => set('neckwear', x)}
            options={[
              { value: 'necker', label: t('outfit.neckwearNecker') },
              { value: 'tie', label: t('outfit.neckwearTie') },
            ]}
          />
        </>
      )}
      {outfit.invested && !tie && (
        <>
          <NeckerColours outfit={outfit} setOutfit={setOutfit} />
        </>
      )}
    </div>
  );
}

/* ---------- 成年成員服裝分頁 ---------- */
/** 成年成員（手冊 P.52–81、P.97–117）：款式、人物、制服編號、帽、領巾／巾圈／木章 */
function LeaderOutfitTab({ outfit, setOutfit, picks, rules: rulesIn }) {
  const { lang, t } = useLang();
  const set = (k, v) => setOutfit((o) => ({ ...o, [k]: v }));
  const R = rulesIn ?? SECTIONS.leader;
  const picked = variantOf(R, outfit.variant)?.id ?? 'land';
  const girl = outfit.gender === 'girl';
  const uid = leaderUniform(outfit.gender, outfit.uniform);
  const dress = isDress(uid); // 禮服／晚禮服：童軍只有一款，海／空童軍領袖都一樣（手冊 P.57–62，用戶確認）
  const evening = uid === 'u2';
  const v = dress ? 'land' : picked;
  const skirt = girl && (uid === 'u1' || uid === 'u3' || uid === 'u4');
  const tie = uid === 'u4' || uid === 'u1';
  const LN = leaderNeckwear(R, { ...outfit, uniform: uid }, picks);
  const instructor = picks.rank === 'instructor';
  const hardHatOk = v === 'land' && skirt && !instructor; // 硬帽：女、陸上、編號 1／3／4、唔係教練員（手冊 P.58、P.100）
  const hatKey = evening ? 'leaderMessHat' : v === 'sea' ? 'leaderSeaHat' : v === 'air' ? 'leaderAirHat' : hardHatOk && outfit.hatStyle !== 'beret' ? 'leaderHardHat' : 'leaderHat';
  return (
    <div className="tabbody">
      <Segmented
        label={t('outfit.scoutVariant')}
        value={v}
        onChange={(x) => set('variant', x)}
        options={R.variants.map((x) => ({ value: x.id, label: pick(lang, x, 'name') }))}
      />
      <Segmented
        label={t('outfit.figure')}
        value={outfit.gender}
        onChange={(x) => set('gender', x)}
        options={[
          { value: 'boy', label: t('outfit.man') },
          { value: 'girl', label: t('outfit.woman') },
        ]}
      />
      <Segmented
        label={t('outfit.finish')}
        value={outfit.finish}
        onChange={(x) => set('finish', x)}
        options={[
          { value: 'painted', label: t('outfit.painted') },
          { value: 'unpainted', label: t('outfit.unpainted') },
        ]}
      />
      <Segmented
        label={t('outfit.uniformNo')}
        value={uid}
        onChange={(x) => set('uniform', x)}
        options={R.uniforms.filter((x) => x.genders.includes(girl ? 'girl' : 'boy')).map((x) => ({ value: x.id, label: pick(lang, x, 'name') }))}
      />
      {evening && (
        <Segmented
          label={t('outfit.season')}
          value={outfit.season === 'summer' ? 'summer' : 'winter'}
          onChange={(x) => set('season', x)}
          options={[
            { value: 'summer', label: t('outfit.summer') },
            { value: 'winter', label: t('outfit.winter') },
          ]}
        />
      )}
      <Switch
        label={t(`outfit.${hatKey}`)}
        checked={outfit.hat}
        onChange={(x) => set('hat', x)}
      />
      {hardHatOk && (
        <Segmented
          label={t('outfit.leaderHatStyle')}
          value={outfit.hatStyle === 'beret' ? 'beret' : 'hardHat'}
          onChange={(x) => set('hatStyle', x)}
          options={[
            { value: 'hardHat', label: t('outfit.hardHat') },
            { value: 'beret', label: t('outfit.beret') },
          ]}
        />
      )}
      {v === 'land' && !dress && (!hardHatOk || outfit.hatStyle === 'beret') && (
        <Switch label={t('outfit.ventureLeader')} checked={!!outfit.ventureLeader} onChange={(x) => set('ventureLeader', x)} />
      )}
      {!dress && <Switch label={t('outfit.sweater')} checked={!!outfit.sweater} onChange={(x) => set('sweater', x)} />}
      <Segmented
        label={t('outfit.training')}
        value={LN.training}
        onChange={(x) => set('training', x)}
        options={[
          { value: 'none', label: t('outfit.trainingNone') },
          { value: 'basic', label: t('outfit.trainingBasic') },
          { value: 'woodBadge', label: t('outfit.trainingWood') },
        ]}
      />
      {!evening && !tie && (
        <>
          <Segmented
            label={t('outfit.leaderNecker')}
            value={LN.necker}
            onChange={(x) => set('leaderNecker', x)}
            options={[
              { value: 'unit', label: t('outfit.neckerUnit') },
              { value: 'association', label: t('outfit.neckerAssoc'), disabled: !LN.allowed.association },
              { value: 'gilwell', label: t('outfit.neckerGilwell'), disabled: !LN.allowed.gilwell },
            ]}
          />
          {LN.necker === 'unit' && (
            <>
              <NeckerColours outfit={outfit} setOutfit={setOutfit} />
            </>
          )}
          <Segmented
            label={t('outfit.leaderWoggle')}
            value={LN.gilwellWoggle ? 'gilwell' : 'scout'}
            onChange={(x) => set('leaderWoggle', x)}
            options={[
              { value: 'scout', label: t('outfit.woggleScout'), disabled: LN.necker === 'gilwell' },
              { value: 'gilwell', label: t('outfit.woggleGilwell'), disabled: !LN.allowed.gilwellWoggle },
            ]}
          />
        </>
      )}
      <Switch
        label={t('outfit.woodBadge')}
        checked={LN.woodBadge}
        disabled={!LN.allowed.woodBadge || LN.necker === 'gilwell'}
        onChange={(x) => set('woodBadge', x)}
      />
    </div>
  );
}

/* ---------- 來源分頁：只列文件（用戶指示：制服手冊、小童軍活動指引、各支部訓練綱要） ---------- */
// 第 13 項之後，規則 JSON 係逐個支部接需載入；來源分頁要跨六份文件，
// 所以要自己確保有關嘅支部都載入咗（未到之前唔畫，唔會出現半份清單）。
const DOC_REFS = [
  ['UH', 'cub'],
  ['GSG', 'grasshopper'],
  ['CTS', 'cub'],
  ['STS', 'scout'],
  ['VTS', 'venture'],
  ['RTS', 'rover'],
];

/** 六份文件嘅資料（要相應支部已載入；未載入嘅略去，唔會出 undefined） */
export function documentList() {
  return DOC_REFS.filter(([, sec]) => SECTIONS[sec]?.sources).map(([k, sec]) => ({ k, ...SECTIONS[sec].sources[k] }));
}

function SourcesTab() {
  const { lang, t } = useLang();
  const [docs, setDocs] = useState(() => (documentList().length ? documentList() : null));
  useEffect(() => {
    let live = true;
    if (docs) return undefined;
    Promise.all([...new Set(DOC_REFS.map(([, sec]) => sec))].map((sec) => loadRules(sec)))
      .then(() => live && setDocs(documentList()))
      .catch(() => live && setDocs([]));
    return () => {
      live = false;
    };
  }, [docs]);
  if (!docs) return <p className="muted">{t('rules.loadingSources')}</p>;
  return (
    <div className="tabbody">
      <h3 className="h3">{t('src.title')}</h3>
      <ul className="plainlist">
        {docs.map((d) => (
          <li key={d.k}>
            <strong>{bi(lang, d.zh, d.en)}</strong>
            <span className="muted">{lang === 'en' ? d.edition.en.split(';')[0] : d.edition.zh.split('；')[0]}</span>
            {d.url && (
              <a href={d.url} target="_blank" rel="noopener noreferrer">
                {t('src.open')}
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className="muted">{t('src.handbookCopy')}</p>
    </div>
  );
}

/* ---------- 規定分頁：服裝、徽章嘅規定以列點顯示（src/rulesGuide.js + 規則資料） ---------- */
function RulesTab({ section, rules: RULES, variant, badges, picks, outfit }) {
  const { lang, t } = useLang();
  const variants = RULES.variants ?? [];
  const current = variantOf(RULES, variant)?.id ?? 'land';
  const [v, setV] = useState(current);
  useEffect(() => setV(current), [section, current]);
  const V = variantOf(RULES, v);
  const garments = garmentsFor(RULES, V?.id);
  const colon = lang === 'en' ? ': ' : '：';
  const named = (x) => (
    <li key={x.id}>
      <strong>{pick(lang, x, 'name')}</strong>
      {colon}
      {pick(lang, x, 'note')}
    </li>
  );
  const items = (item) => {
    if (typeof item === 'string') return <li key={item}>{t(item)}</li>;
    const list = item.json === 'levels' ? RULES.levels ?? [] : item.json === 'uniforms' ? RULES.uniforms ?? [] : [];
    return list.filter((x) => pick(lang, x, 'note')).map(named);
  };
  return (
    <div className="tabbody rules">
      <p className="rules__lead">{t('rules.lead').replace('{section}', bi(lang, RULES.section.zh, RULES.section.en))}</p>
      {variants.length > 1 && (
        <Segmented label={t('rules.variant')} value={v} onChange={setV} options={variants.map((x) => ({ value: x.id, label: pick(lang, x, 'name') }))} />
      )}
      {guideFor(section, v).map((g) => (
        <section key={g.title} className="rules__group">
          <h3 className="h3">{t(g.title)}</h3>
          <ul className="rules__list">{g.items.map(items)}</ul>
        </section>
      ))}
      <section className="rules__group">
        <h3 className="h3">{t('rules.g.garments')}</h3>
        <ul className="rules__list">
          {V && pick(lang, V, 'note') && named(V)}
          {garments.map((g) => (
            <li key={g.id}>
              <strong>{pick(lang, g, 'name')}</strong>
              {colon}
              {pick(lang, g, 'rule')}
              <Sources rules={RULES} list={g.sources} />
            </li>
          ))}
        </ul>
      </section>
      <section className="rules__group">
        <h3 className="h3">{t('src.uninvested')}</h3>
        <ul className="rules__list">
          <li>{bi(lang, RULES.uninvested.zh, RULES.uninvested.en)}</li>
        </ul>
      </section>
      <section className="rules__group">
        <h3 className="h3">{t('src.notAllowed')}</h3>
        <ul className="rules__list">
          {RULES.notAllowed.map((n) => (
            <li key={n.id}>
              {bi(lang, n.zh, n.en)}
              <Sources rules={RULES} list={n.sources} />
            </li>
          ))}
        </ul>
      </section>
      {RULES.conflicts.length > 0 && (
        <section className="rules__group">
          <h3 className="h3">{t('src.conflicts')}</h3>
          <ul className="rules__list">
            {RULES.conflicts.map((c) => (
              <li key={c.id}>{bi(lang, c.zh, c.en)}</li>
            ))}
          </ul>
        </section>
      )}
      {/* 列印用嘅「已佩戴清單」：內容由畫面開關即場計，冇第二份資料 */}
      {badges && picks && (
        <>
          <WornList rules={RULES} badges={badges} picks={picks} uid={uniformIdFor(section, outfit)} level={section === 'leader' ? picks.level : null} />
          <p className="muted wornlist__note">{t('worn.note')}</p>
        </>
      )}
    </div>
  );
}

export { NeckerColours, OutfitTab, CubOutfitTab, ScoutOutfitTab, LeaderOutfitTab, SourcesTab, RulesTab, DOC_REFS };
