// SCOUT3D 入口 — v1.0 · © SCOUT SYSTEM
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LangProvider } from './i18n.jsx';
import ErrorBoundary from './ui/ErrorBoundary.jsx';
import App from './App.jsx';
import './styles.css';

// 最後一道防線：就算 App 喺 render 期 throw（例如資料壞咗），
// 用家見到嘅係一句人話 + 重試，而唔係白屏。
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LangProvider>
      <ErrorBoundary className="boundary boundary--full">
        <App />
      </ErrorBoundary>
    </LangProvider>
  </StrictMode>,
);
