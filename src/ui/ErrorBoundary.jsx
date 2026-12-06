// 錯誤邊界：任何 render 期錯誤只收埋壞咗嗰塊，唔會白屏 — v1.0 · © SCOUT SYSTEM
// 用法：<ErrorBoundary label="…" onReset={…}><Thing /></ErrorBoundary>
// 點解要：badgeById 以前會 throw，一個過期 selected id 就會炸晒整個 app；
// 3D chunk（WebGL／匯出）亦可能喺驅動層 throw。兩處都應該係「局部壞」，唔係「全站白」。
//
// v30（2026-12-06 用戶報「3D 出咗問題」但查唔到原因）：
//   以前錯誤**完全靜默**——畫面只有一句「出咗問題」，console 都冇嘢留低，無法診斷。
//   而家：① 一定 console.error（帶 componentStack）② 畫面可以撳開「技術詳情」
//   ③ 有「複製」掣，方便用家直接貼返嚟報錯。改動唔影響正常路徑（冇 throw 就唔會 render 呢啲嘢）。
import { Component } from 'react';
import { COPY, errorText } from './boundaryCopy.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, error: null, info: null, open: false, copied: false };
    this.reset = this.reset.bind(this);
    this.toggle = this.toggle.bind(this);
    this.copy = this.copy.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { failed: true, error };
  }

  componentDidCatch(error, info) {
    // 唔好靜靜食咗：一定留低線索（唔記 PII，唔送 network）。
    this.setState({ error, info });
    const tag = '[SCOUT3D] 3D 區塊 render 失敗';
    console.error(tag, error, info?.componentStack ?? '');
    this.props.onError?.(error, info);
  }

  reset() {
    this.setState({ failed: false, error: null, info: null, open: false, copied: false });
    this.props.onReset?.();
  }

  toggle() {
    this.setState((s) => ({ open: !s.open, copied: false }));
  }

  async copy() {
    const text = errorText(this.state.error, this.state.info);
    const done = () => this.setState({ copied: true });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        done();
        return;
      }
    } catch {
      // 落下面嘅 fallback（例如唔係 https、冇權限）
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch {
      this.props.onCopyFail?.(this.props.lang);
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const copy = COPY[this.props.lang] ?? COPY.zh;
    const detail = errorText(this.state.error, this.state.info);
    // 只出頭兩行做摘要（唔好一開就倒成個 stack 出嚟）
    const brief = detail.split('\n').slice(0, 2).join(' ').trim();
    return (
      <div className={this.props.className ?? 'boundary'} role="alert">
        <p className="boundary__title">{copy.title}</p>
        <p className="boundary__body">{copy.body}</p>
        <div className="boundary__row">
          <button type="button" className="btn btn--ghost" onClick={this.reset}>
            {copy.retry}
          </button>
          {detail && (
            <button type="button" className="btn btn--ghost" onClick={this.toggle} aria-expanded={this.state.open}>
              {copy.details}
            </button>
          )}
        </div>
        {brief && <p className="boundary__brief">{brief}</p>}
        {this.state.open && detail && (
          <div className="boundary__detail">
            <pre className="boundary__pre">{detail}</pre>
            <button type="button" className="btn btn--ghost" onClick={this.copy}>
              {this.state.copied ? copy.copied : copy.copy}
            </button>
          </div>
        )}
      </div>
    );
  }
}
