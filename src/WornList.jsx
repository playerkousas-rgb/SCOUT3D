// 配戴記錄（徽章清單）— SCOUT SYSTEM v1.0
//
// 目的：領袖同家長會用「我考到咩／我個仔考到咩」做記錄，同埋想去集會、考章、
// 交報告時有一張印得出嘅紙。3D 畫面好睇，但唔可以交俾人做存檔。
//
// 設計原則：
//   1. **唔另存一份資料**。清單完全由 `badges`（畫面開關）＋ `resolveArt`（動態圖案）
//      即場計出嚟；用戶撳完開關，清單即刻一致。冇第二個 state 可以唔同步。
//   2. **只列戴得上嘅章**。用返同 `BadgesTab` 一樣嘅 `applies` 條件（制服、層級），
//      所以清單唔會出現 3D 上根本唔會戴嘅章。
//   3. **純文字**。列印時冇 canvas；色印黑白機都睇得清。
import { useLang, bi, pick } from './i18n.jsx';
import { resolveArt } from './lib/picks.js';
import { leaderUniform } from './three/body.js';
import { DISTRICTS, PATROLS } from './data/rules.js';

/** `badges[id]` 係咪「有戴」：有開關而且唔係 none */
export const isOn = (badges, id) => {
  const v = badges?.[id];
  return !!v && v !== 'none';
};

/** 一個章喺清單上面嘅名（有 choices 就用揀中嗰個選項嘅名） */
export function badgeLine(rules, b, badges, picks, lang) {
  const choice = b.choices ? b.choices.find((c) => c.id === badges[b.id]) : null;
  if (choice) return pick(lang, choice, 'name') || pick(lang, b, 'name');
  const now = b.dynamic ? resolveArt(b, picks, DISTRICTS, PATROLS) : null;
  if (now?.district) return bi(lang, now.district.zh, now.district.en);
  if (now?.region) return bi(lang, now.region.zh, now.region.en);
  return pick(lang, b, 'name');
}

/**
 * 已佩戴嘅章，按「位置」分組（同一位置嘅章一齊睇，方便逐個核對）。
 * 回傳 [{ key, label: {zh,en} | null, items: [{ id, name, where }] }]，次序固定（規則 JSON 次序）。
 */
export function wornGroups(rules, badges, picks, lang, { uid = null, level = null } = {}) {
  const applies = (b) => (!uid || !b.uniforms || b.uniforms.includes(uid)) && (!level || !b.levels || b.levels.includes(level));
  const groups = new Map();
  for (const b of rules.badges || []) {
    if (!applies(b) || !isOn(badges, b.id)) continue;
    // 分組用 anchor.part（torso／sleeve／shoulder／neck…）＋ group（awards／activity…）
    const part = b.anchor?.part ?? b.group ?? 'other';
    const key = `${b.group ?? 'main'}:${part}`;
    if (!groups.has(key)) groups.set(key, { key, part, group: b.group ?? 'main', items: [] });
    groups.get(key).items.push({
      id: b.id,
      name: badgeLine(rules, b, badges, picks, lang),
      where: b[lang]?.place ?? b.zh?.place ?? '',
    });
  }
  return [...groups.values()];
}

/** 徽章清單上面嘅一段（標題 + 列表）；冇章就唔出 */
export function WornList({ rules, badges, picks, uid = null, level = null }) {
  const { lang, t } = useLang();
  const groups = wornGroups(rules, badges, picks, lang, { uid, level });
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  if (!total) {
    return (
      <section className="wornlist" aria-labelledby="wornlist-h">
        <h3 id="wornlist-h" className="h3">
          {t('worn.title')}
        </h3>
        <p className="muted">{t('worn.empty')}</p>
      </section>
    );
  }
  return (
    <section className="wornlist" aria-labelledby="wornlist-h">
      <h3 id="wornlist-h" className="h3">
        {t('worn.title')}{' '}
        <span className="muted">
          {t('worn.count')} {total}
        </span>
      </h3>
      <p className="wornlist__meta">
        {bi(lang, rules.section.zh, rules.section.en)}
        {picks?.nameZh || picks?.nameEn ? ` · ${lang === 'en' ? picks.nameEn || picks.nameZh : picks.nameZh || picks.nameEn}` : ''}
        {uid ? ` · ${t('worn.uniform')} ${uid.toUpperCase()}` : ''}
      </p>
      {groups.map((g) => (
        <div key={g.key} className="wornlist__group">
          <h4 className="wornlist__head">
            {t(`worn.part.${g.part}`) === `worn.part.${g.part}` ? t('worn.part.other') : t(`worn.part.${g.part}`)}
          </h4>
          <ul className="wornlist__items">
            {g.items.map((it) => (
              <li key={it.id}>
                <strong>{it.name}</strong>
                {it.where ? <span className="wornlist__where">{it.where}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** 成年成員清單要用邊套制服（同 BadgesTab 一致） */
export function uniformIdFor(section, outfit) {
  return section === 'leader' ? leaderUniform(outfit.gender, outfit.uniform) : null;
}
