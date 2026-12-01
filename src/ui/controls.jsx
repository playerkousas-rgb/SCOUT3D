// 共用小控件（分段鈕／色盤／開關／來源清單）— v1.0 · © SCOUT SYSTEM
// 由 App.jsx 分拆（第 3 項），原本就有 6 個地方各自用同一組控件；集中一處先改一次就處處生效。
import { useId } from 'react';
import { useLang, bi } from '../i18n.jsx';
import { sourceLines } from '../data/rules.js';

function Segmented({ id, label, value, options, onChange }) {
  const auto = useId();
  const labelId = `lbl-${id ?? auto}`;
  return (
    <div className="field">
      <span className="field__label" id={labelId}>
        {label}
      </span>
      <div className="seg" role="radiogroup" aria-labelledby={labelId}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={`seg__btn${value === o.value ? ' is-on' : ''}`}
            disabled={!!o.disabled}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}


const HEX = /^#[0-9a-f]{6}$/i;

function Swatches({ label, value, options, onChange }) {
  const { lang, t } = useLang();
  // 最後一格：用色盤自選顏色（用戶指示）
  const custom = !!value && !options.some((o) => o.id === value);
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="swatches">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`swatch${value === o.id ? ' is-on' : ''}`}
            style={{ background: o.id }}
            aria-label={bi(lang, o.zh, o.en)}
            aria-pressed={value === o.id}
            title={bi(lang, o.zh, o.en)}
            onClick={() => onChange(o.id)}
          />
        ))}
        <label className={`swatch swatch--custom${custom ? ' is-on' : ''}`} title={t('swatch.custom')} style={custom ? { background: value } : undefined}>
          <input type="color" value={HEX.test(value ?? '') ? value : '#888888'} onChange={(e) => onChange(e.target.value)} aria-label={`${label}${lang === 'en' ? ': ' : '：'}${t('swatch.custom')}`} />
        </label>
      </div>
    </div>
  );
}


function Switch({ label, checked, onChange, disabled }) {
  return (
    <div className={`switchrow${disabled ? ' is-disabled' : ''}`}>
      <label className="switch">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch__track" aria-hidden="true" />
        <span className="switch__label">{label}</span>
      </label>
    </div>
  );
}

function Sources({ rules, list }) {
  const { lang, t } = useLang();
  return (
    <ul className="srclist">
      {sourceLines(rules, lang, list).map((s) => (
        <li key={`${s.ref}-${s.page}`}>
          {s.name}
          {lang === 'en' ? ', ' : '，'}
          {t('info.page')} {s.page}
        </li>
      ))}
    </ul>
  );
}

export { Segmented, Swatches, Switch, Sources };
