// 錯誤邊界：任何 render 期錯誤只收埋壞咗嗰塊，唔會白屏 — v1.0 · © SCOUT SYSTEM
// 用法：<ErrorBoundary label="…" onReset={…}><Thing /></ErrorBoundary>
// 點解要：badgeById 以前會 throw，一個過期 selected id 就會炸晒整個 app；
// 3D chunk（WebGL／匯出）亦可能喺驅動層 throw。兩處都應該係「局部壞」，唔係「全站白」。
import { Component } from 'react';
import { COPY } from './boundaryCopy.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
    this.reset = this.reset.bind(this);
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // 唔好靜靜食咗：留一條線索畀人手跟（唔記 PII，唔送 network）。
    this.props.onError?.(error, info);
  }

  reset() {
    this.setState({ failed: false });
    this.props.onReset?.();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const copy = COPY[this.props.lang] ?? COPY.zh;
    return (
      <div className={this.props.className ?? 'boundary'} role="alert">
        <p className="boundary__title">{copy.title}</p>
        <p className="boundary__body">{copy.body}</p>
        <button type="button" className="btn btn--ghost" onClick={this.reset}>
          {copy.retry}
        </button>
      </div>
    );
  }
}
