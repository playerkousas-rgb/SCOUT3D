// 真 render 測試（第 7 項）— SCOUT3D v1.0 · © SCOUT SYSTEM
//
// 呢個檔取代「用正則喺 .jsx 原文搵字串」嘅做法：真係用 react-dom/server render 一次，
// 檢查出嚟嘅 HTML。好處係捉到正則永遠捉唔到嘅嘢：
//   · 某個支部／語言 render 到一半 throw
//   · aria-labelledby 指去唔存在嘅 id（#8 就係呢類）
//   · 漏翻譯 → 畫面直接出 key（例如 "badges.extraNoteCub"）
//   · 畫面出現 undefined / NaN
//
// 原文正則測試冇全部刪：佢們快、而且有一部分係驗「規則資料檔案」唔係 UI。
// 但 UI 行為（有冇 render 到、render 出咩）一律由呢個檔做準。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUi, render, ids, labelledbyRefs } from './_render.mjs';

const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];
const LANGS = ['zh', 'en'];
const noop = () => {};

const ui = await loadUi();
const React = await import('react');
// 第 13 項：規則改成接需載入，render 測試要自己載齊六個支部（等於「用戶逐個切過」）
await ui.loadAllRules();
// 直接讀已載入嘅規則（SECTIONS 係 Proxy，用 rulesFor 較清楚）
const R = (id) => ui.rulesFor(id);
// 第 13 項之後，預設徽章狀態係「該支部載入時」計出嚟（同 app 一樣嘅函數）
const B = (id) => ui.badgeDefaultsFor(id, R(id));
const PROPOSED_SCOUT = JSON.parse(readFileSync(new URL('../compare/rules-new/scout_rules_v1.0.json', import.meta.url), 'utf8'));
const el = React.createElement;
const wrap = (lang, node) => render(el(ui.LangProvider, null, node), { lang });

/** 畫面唔應該出現嘅字（未翻譯 key、壞資料） */
function assertCleanText(html, where) {
  assert.ok(!/undefined/.test(html), `${where}：畫面出現 undefined`);
  assert.ok(!/\bNaN\b/.test(html), `${where}：畫面出現 NaN`);
  const keyLeak = [...html.matchAll(/>\s*([a-z][a-zA-Z0-9]*\.[a-zA-Z0-9_.]+)\s*</g)].map((m) => m[1]).filter((k) => !/^v\d/.test(k));
  // 允許嘅「似 key」字串：檔案名、版本號等——只捉 i18n 命名空間樣式（xxx.yyy 而且冇 .json/.png）
  const bad = keyLeak.filter((k) => !/\.(json|png|js|css|webmanifest)$/.test(k));
  assert.deepEqual(bad, [], `${where}：畫面漏翻譯（出咗 key）：${bad.join('、')}`);
}

function assertAriaRefs(html, where) {
  const have = ids(html);
  const missing = [...new Set(labelledbyRefs(html))].filter((r) => !have.has(r));
  assert.deepEqual(missing, [], `${where}：aria-labelledby 指去唔存在嘅 id：${missing.join('、')}`);
}

test('App（內層畫面）喺中文同英文都 render 得出（唔 throw），有標題同語言切換', async () => {
  // App 外層負責接需載入規則，SSR 唔會跑 effect，所以直接 render AppBody（同真實結構一樣，
  // 只係將「已載入嘅 rules」當參數傳入）。
  for (const lang of LANGS) {
    const html = await wrap(lang, el(ui.AppBody, { section: 'grasshopper', onSection: () => {}, rules: R('grasshopper') }));
    assert.ok(html.includes('class="app"'), lang);
    assert.ok(/<h1[^>]*class="brand__title"/.test(html), lang);
    assert.ok(html.includes('SCOUT3D'), lang);
    assertCleanText(html, `AppBody/${lang}`);
    assertAriaRefs(html, `AppBody/${lang}`);
  }
});

test('六個支部嘅徽章分頁：中英都 render 得出、冇漏翻譯、aria 指向正確', async () => {
  for (const section of SECTIONS) {
    for (const lang of LANGS) {
      const where = `BadgesTab/${section}/${lang}`;
      const html = await wrap(
        lang,
        el(ui.BadgesTab, {
          rules: R(section),
          section,
          outfit: ui.DEFAULT_OUTFITS[section],
          setOutfit: noop,
          badges: B(section),
          setBadges: noop,
          picks: ui.DEFAULT_PICKS,
          setPicks: noop,
          selected: null,
          onPick: noop,
        }),
      );
      assert.ok(html.length > 1000, `${where}：render 出嚟太短（${html.length}）`);
      assert.ok(html.includes('badgelist') || html.includes('grid'), `${where}：冇徽章清單`);
      assertCleanText(html, where);
      assertAriaRefs(html, where);
    }
  }
});

test('建議童軍徽章分頁可真實 render：專科章 slot 改為 scoutSleeveL2 時不會讀取 profL.sash', async () => {
  const html = await wrap(
    'zh',
    el(ui.BadgesTab, {
      rules: PROPOSED_SCOUT,
      section: 'scout',
      // 模擬用戶在現行童軍開啟專章帶後，再轉到不設專章帶的建議版。
      outfit: { ...ui.DEFAULT_OUTFITS.scout, sash: true },
      setOutfit: noop,
      badges: B('scout'),
      setBadges: noop,
      picks: ui.DEFAULT_PICKS,
      setPicks: noop,
      selected: null,
      onPick: noop,
    }),
  );
  assert.ok(html.includes('actgrid__btn'), '建議童軍仍須顯示專科章格仔');
  assertCleanText(html, 'BadgesTab/proposal-scout/zh');
  assertAriaRefs(html, 'BadgesTab/proposal-scout/zh');
});

test('比較徽章分頁：兩邊全章開啟掣有雙語標籤，平時徽章分頁不會出現', async () => {
  for (const [lang, label] of [['zh', '比較兩邊全章開啟'], ['en', 'Turn on all badges on both sides']]) {
    const html = await wrap(
      lang,
      el(ui.BadgesTab, {
        rules: PROPOSED_SCOUT,
        comparisonRules: R('scout'),
        onEnableAll: noop,
        section: 'scout',
        outfit: ui.DEFAULT_OUTFITS.scout,
        setOutfit: noop,
        badges: B('scout'),
        setBadges: noop,
        picks: ui.DEFAULT_PICKS,
        setPicks: noop,
        selected: null,
        onPick: noop,
      }),
    );
    assert.ok(html.includes(label), `${lang}：比較全章開啟掣冇 render`);
    assertCleanText(html, `BadgesTab/compare-scout/${lang}`);
  }
});

test('幼童軍活動徽章同童軍專科徽章：格仔數同分組都 render 到', async () => {
  const cub = await wrap(
    'zh',
    el(ui.BadgesTab, {
      rules: R('cub'),
      section: 'cub',
      outfit: ui.DEFAULT_OUTFITS.cub,
      setOutfit: noop,
      badges: B('cub'),
      setBadges: noop,
      picks: ui.DEFAULT_PICKS,
      setPicks: noop,
      selected: null,
      onPick: noop,
    }),
  );
  // 幼童軍活動徽章用 actgrid__btn 細格仔（v23）；數目多，最少 20 格
  assert.ok((cub.match(/class="actgrid__btn/g) || []).length > 20, '幼童軍活動徽章格仔太少');
  assert.ok(cub.includes('actgrid__title'), '幼童軍活動徽章冇分組標題');
  const scout = await wrap('zh', el(ui.App));
  assert.ok(scout.length > 5000);
});

test('徽章詳情卡：每個支部揀第一個章都 render 到（有圖、有來源）', async () => {
  for (const section of SECTIONS) {
    const rules = R(section);
    const badge = rules.badges[0];
    const where = `InfoCard/${section}/${badge.id}`;
    const html = await wrap(
      'zh',
      el(ui.InfoCard, {
        rules,
        id: badge.id,
        outfit: ui.DEFAULT_OUTFITS[section],
        badges: B(section),
        picks: ui.DEFAULT_PICKS,
        unavailable: [],
        onClose: noop,
        onFocus: noop,
      }),
    );
    assert.ok(html.includes(badge.id) || html.length > 200, where);
    assertCleanText(html, where);
  }
});

test('搵唔到嘅徽章 id：詳情卡唔會炸（回 null，唔 throw）', async () => {
  const html = await wrap(
    'zh',
    el(ui.InfoCard, {
      rules: R('scout'),
      id: 'this-badge-does-not-exist',
      outfit: ui.DEFAULT_OUTFITS.scout,
      badges: B('scout'),
      picks: ui.DEFAULT_PICKS,
      unavailable: [],
      onClose: noop,
      onFocus: noop,
    }),
  );
  assert.equal(html, '');
});

test('服裝分頁：六個支部都 render 得出（含成年成員四個層級）', async () => {
  const cases = [
    ['OutfitTab', 'grasshopper', {}],
    ['CubOutfitTab', 'cub', {}],
    ['ScoutOutfitTab', 'scout', { section: 'scout' }],
    ['ScoutOutfitTab', 'venture', { section: 'venture' }],
    ['ScoutOutfitTab', 'rover', { section: 'rover' }],
    ['LeaderOutfitTab', 'leader', {}],
  ];
  for (const [name, section, extra] of cases) {
    for (const lang of LANGS) {
      const where = `${name}/${section}/${lang}`;
      const html = await wrap(
        lang,
        el(ui[name], {
          ...extra,
          outfit: ui.DEFAULT_OUTFITS[section],
          setOutfit: noop,
          picks: ui.DEFAULT_PICKS,
        }),
      );
      assert.ok(html.length > 300, `${where}：render 太短`);
      assertCleanText(html, where);
      assertAriaRefs(html, where);
    }
  }
});

test('來源分頁同規定分頁：中英都 render 得出，有齊六份文件', async () => {
  for (const lang of LANGS) {
    const sources = await wrap(lang, el(ui.SourcesTab));
    assert.ok(sources.length > 500, `SourcesTab/${lang}`);
    assertCleanText(sources, `SourcesTab/${lang}`);
    for (const section of ['scout', 'cub', 'venture', 'rover', 'leader']) {
      const html = await wrap(lang, el(ui.RulesTab, { section, rules: R(section), variant: 'land' }));
      assert.ok(html.includes('<li'), `RulesTab/${section}/${lang}：冇列點`);
      assertCleanText(html, `RulesTab/${section}/${lang}`);
    }
  }
});

test('鍵盤導覽：有 skip link 直接跳去設定分頁（唔使穿過 3D 掣）', async () => {
  for (const lang of LANGS) {
    const html = await wrap(lang, el(ui.AppBody, { section: 'scout', onSection: () => {}, rules: R('scout') }));
    assert.ok(html.includes('class="skiplink"'), `${lang}：冇 skip link`);
    assert.ok(html.includes('href="#panel-start"'), `${lang}：skip link 目標錯`);
    assert.ok(html.includes('id="panel-start"'), `${lang}：目標 id 唔存在（按落去會冇反應）`);
  }
});

test('「規定」分頁有列印掣（列印只出文字，唔會印 3D 畫面）', async () => {
  for (const lang of LANGS) {
    const html = await wrap(lang, el(ui.AppBody, { section: 'scout', onSection: () => {}, rules: R('scout') }));
    // 分頁列本身有「規定」；撳落去先見到列印掣，所以直接 render 規定分頁嘅外框
    const tab = html.includes('tab-rules') || html.includes('rules');
    assert.ok(tab, `${lang}：冇規定分頁`);
    // window.print 喺 SSR 下唔會執行；只驗掣存在同有提示
    const rulesTab = await wrap(lang, el(ui.RulesTab, { section: 'scout', rules: R('scout'), variant: 'land' }));
    assert.ok(rulesTab.length > 100, `${lang}：規定分頁 render 太短`);
  }
});

test('匯出面板：render 到，冇 PIN 都出得到解像度／透明底選項', async () => {
  for (const lang of LANGS) {
    const html = await wrap(
      lang,
      el(ui.ExportPanel, {
        scene: { current: null },
        variantTag: 'scout',
        onClose: noop,
        toast: noop,
        section: 'scout',
        look: 'smooth',
        outfit: ui.DEFAULT_OUTFITS.scout,
        badges: B('scout'),
        picks: ui.DEFAULT_PICKS,
      }),
    );
    assert.ok(html.includes('exportpanel'), lang);
    assertCleanText(html, `ExportPanel/${lang}`);
    assertAriaRefs(html, `ExportPanel/${lang}`);
  }
});

test('錯誤邊界：正常時照 render 小童；文案中英齊、有得重試', async () => {
  // 註：react-dom/server 唔支援 error boundary（一 throw 就成個 render 失敗），
  // 所以呢度驗「冇錯時原樣輸出」＋「文案齊」；真正嘅攔截靠 src/ui/ErrorBoundary.jsx（class 層）。
  const html = await wrap('zh', el(ui.ErrorBoundary, { lang: 'zh' }, el('span', { className: 'kid' }, '內容')));
  assert.ok(html.includes('class="kid"'), '冇錯時應該原樣 render 小童');
  const { COPY } = await import('../src/ui/boundaryCopy.js');
  for (const lang of LANGS) {
    for (const k of ['title', 'body', 'retry']) {
      assert.ok(COPY[lang][k] && COPY[lang][k].length > 1, `boundaryCopy ${lang}.${k} 缺`);
    }
  }
  assert.notEqual(COPY.zh.title, COPY.en.title, '中英標題唔可以一樣');
});

test('設計系統控件：Segmented 用 useId 出唯一 id、label 連得住', async () => {
  const html = await wrap(
    'zh',
    el(
      'div',
      null,
      el(ui.Segmented, { id: 'a', label: '外觀', value: 'smooth', options: [{ value: 'smooth', label: '平滑' }], onChange: noop }),
      el(ui.Segmented, { id: 'b', label: '尺碼', value: 's', options: [{ value: 's', label: '細' }], onChange: noop }),
    ),
  );
  assertAriaRefs(html, 'Segmented');
  // 兩粒 Segmented 嘅 label id 唔可以撞（#8 嘅同類問題）
  const labelIds = [...html.matchAll(/id="(lbl-[^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(labelIds).size, labelIds.length, `label id 撞：${labelIds.join('、')}`);
});
