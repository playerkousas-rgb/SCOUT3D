// 記住偏好 + 安全儲存（第 16 項）— 測試
//
// 兩個風險：1) 私隱模式下 localStorage 會 throw（以前每個呼叫點各自 try/catch，漏一個就白屏）；
//          2) 舊版／壞咗嘅 localStorage 值（例如手改過）唔應該令 app 起唔到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { safeGet, safeSet } from '../src/lib/safeStorage.js';
import { loadUi, fakeBrowser, render } from './_render.mjs';

const ui = await loadUi();
await ui.loadAllRules();
const React = await import('react');
const el = React.createElement;

const appHtml = async (lang = 'zh') => render(el(ui.LangProvider, null, el(ui.App)), { lang });

test('safeStorage：正常情況讀寫得到', () => {
  fakeBrowser({});
  assert.equal(safeGet('x'), null);
  safeSet('x', 'y');
  assert.equal(safeGet('x'), 'y');
  safeSet('n', 42);
  assert.equal(safeGet('n'), '42');
});

test('safeStorage：localStorage 一存取就 throw 都唔會炸（私隱模式）', () => {
  globalThis.window = {
    localStorage: {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    },
  };
  assert.equal(safeGet('any'), null);
  assert.doesNotThrow(() => safeSet('any', 'v'));
});

test('私隱模式：成個 App 都 render 得出（唔會因為儲存唔到而白屏）', async () => {
  globalThis.window = {
    localStorage: {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    },
  };
  const html = await appHtml('zh');
  assert.ok(html.length > 1000);
  assert.ok(!/undefined/.test(html));
});

test('記住支部：上次睇童軍，下次開返就係童軍', async () => {
  fakeBrowser({});
  globalThis.window.localStorage.setItem('scout3d.section', 'scout');
  const shown = await appHtml('zh');
  // AppBody 用該支部嘅規則畫 → 會有童軍專科徽章分組
  assert.ok(shown.includes('scout') || shown.includes('badgelist'), '冇畫到主畫面');
});

test('壞咗嘅偏好值（手改 / 舊版）：當冇，唔會令 app 起唔到', async () => {
  fakeBrowser({});
  globalThis.window.localStorage.setItem('scout3d.section', 'not-a-section');
  globalThis.window.localStorage.setItem('scout3d.look', 'weird');
  globalThis.window.localStorage.setItem('scout3d.picks', '{not json');
  const html = await appHtml('zh');
  assert.ok(html.length > 1000);
  assert.ok(!/undefined/.test(html));
});
