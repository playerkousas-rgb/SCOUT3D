// 舞台比較模式（現在／建議／比較）— 2026-12-06 · © SCOUT SYSTEM
//
// 用戶最終規格：舞台正中間上方有三個分頁；「現在」保留原來單個人仔，
// 「建議」換新制服；「比較」在舞台左、右同時顯示現有／建議兩個 3D。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const rd = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const SECS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

function sceneTags(source) {
  return source.match(/<Scene\b[\s\S]*?\/>/g) ?? [];
}

test('舞台頂部正中間有「現在／建議／比較」三個模式掣', () => {
  const app = rd('src/App.jsx');
  const css = rd('src/styles.css');
  assert.match(app, /const \[stageMode, setStageMode\] = useState\('current'\)/, '預設必須是「現在」');
  assert.match(app, /\['current', t\('stage\.current'\)\]/, '缺「現在」模式');
  assert.match(app, /\['proposal', t\('stage\.proposal'\)\]/, '缺「建議」模式');
  assert.match(app, /\['compare', t\('stage\.compare'\)\]/, '缺「比較」模式');
  assert.match(app, /className="stage__modes"/, '三個掣必須在舞台內，不可以放側欄');
  assert.match(css, /\.stage__modes\s*\{[\s\S]*?position:\s*absolute[\s\S]*?left:\s*50%/, '模式掣必須置於舞台正中上方');
});

test('「建議」讀取新建議規則；未載入時不可冒充或操作 1 號', () => {
  const app = rd('src/App.jsx');
  assert.match(app, /import \{ loadNewRules \} from '\.\/data\/newRules\.js'/, '冇載入新建議規則入口');
  assert.match(app, /loadNewRules\(section\)/, '冇按當前支部載入新建議規則');
  assert.match(app, /stageMode === 'proposal' && !activeProposalRules/, '建議規則未到時必須顯示載入狀態');
  assert.match(app, /rules=\{activeProposalRules\}/, '2 號必須餵新建議規則');
  assert.match(app, /badges=\{proposalBadges\}/, '2 號必須使用自己的章 state');
  assert.match(app, /badgeDefaultsFor\(section, activeProposalRules\)/, '2 號必須使用新規則的初始章狀態');
  assert.match(app, /stageMode !== 'current' && !badgePanelRules/, '新規則未到時右欄必須鎖住');
});

test('「比較」在舞台並排兩個 app 原生 3D：左現有、右建議', () => {
  const app = rd('src/App.jsx');
  const css = rd('src/styles.css');
  assert.match(app, /stageMode === 'compare'/, '冇比較模式渲染分支');
  assert.match(app, /className="stage__pair"/, '冇舞台左右並排容器');
  assert.match(app, /stage\.oldCap/, '左邊冇標明現有');
  assert.match(app, /stage\.newCap/, '右邊冇標明建議');
  assert.match(app, /rules=\{RULES\}/, '左邊必須使用現有規則');
  assert.match(app, /badges=\{compareBadges\}/, '比較左邊必須使用比較專用 1 號章 state');
  assert.match(app, /rules=\{activeProposalRules\}/, '右邊必須使用新建議規則');
  assert.match(app, /badges=\{proposalBadges\}/, '比較右邊必須使用 2 號章 state');
  assert.match(css, /\.stage__pair\s*\{[\s\S]*?grid-template-columns:\s*1fr 1fr/, '比較模式必須兩欄並排');
  assert.match(
    css,
    /@media \(max-width: 640px\)[\s\S]*?\.stage__pair[\s\S]*?grid-template-columns:\s*1fr/,
    '手機必須改為上下排，避免兩個人仔過細',
  );
});

test('1 號原本 Scene 保持原 state；所有舞台 Scene 都傳完整 props，防止 outfit.invested 崩潰', () => {
  const scenes = sceneTags(rd('src/App.jsx'));
  assert.equal(scenes.length, 4, '現在 1 號、建議 2 號、比較左 1 號、比較右 2 號共四個 Scene');
  for (const [i, tag] of scenes.entries()) {
    for (const prop of ['look={look}', 'outfit={outfit}', 'picks={artPicks}', 'selected={selected}', 'onSelect={onSceneSelect}']) {
      assert.ok(tag.includes(prop), `第 ${i + 1} 個 Scene 缺少 ${prop}`);
    }
    assert.match(tag, /badges=\{(?:badges|compareBadges|proposalBadges)\}/, `第 ${i + 1} 個 Scene 缺少徽章狀態`);
  }
  const current = scenes.find((tag) => tag.includes('ref={scene}') && tag.includes('rules={RULES}') && tag.includes('badges={badges}'));
  assert.ok(current, '「現在」必須保留原來 1 號 rules／badges state 路徑');
});

test('比較鏡頭：任一邊轉動、縮放或平移都同步到另一邊，且不會回送成循環', () => {
  const app = rd('src/App.jsx');
  const scene = rd('src/three/Scene.jsx');
  assert.match(app, /const compareCurrentScene = useRef\(\)/, '比較左邊需要獨立 Scene ref');
  assert.match(app, /const compareProposalScene = useRef\(\)/, '比較右邊需要獨立 Scene ref');
  assert.match(app, /ref=\{compareCurrentScene\}/, '現在版 Scene 要掛比較 ref');
  assert.match(app, /ref=\{compareProposalScene\}/, '建議版 Scene 要掛比較 ref');
  assert.match(app, /onCameraChange=\{onCompareCurrentCamera\}/, '現在版鏡頭變動必須送到建議版');
  assert.match(app, /onCameraChange=\{onCompareProposalCamera\}/, '建議版鏡頭變動必須送到現在版');
  assert.match(app, /compareProposalScene\.current\?\.setCamera\(snapshot\)/, '現在版需實際更新建議版鏡頭');
  assert.match(app, /compareCurrentScene\.current\?\.setCamera\(snapshot\)/, '建議版需實際更新現在版鏡頭');
  assert.match(scene, /setCamera\(snapshot\)/, 'Scene 必須提供套用同步鏡頭的 API');
  assert.match(scene, /position: camera\.position\.toArray\(\), target: c\.target\.toArray\(\)/, '同步必須包含旋轉／縮放位置和望住點（平移）');
  assert.match(scene, /suppressCameraChange/, '程式套用同步鏡頭時要抑制反向 event，避免無限循環');
  assert.match(app, /hint\.dragCompare/, '比較模式必須提示使用者鏡頭會同步');
});

test('右欄：建議只控制 2 號；比較同步控制比較用 1 號與 2 號，不污染現在 1 號', () => {
  const app = rd('src/App.jsx');
  const proposalSetter = app.match(/const setProposalBadges = useCallback\(([\s\S]*?\n {2}\);\n\n {2}\/\/ 比較時)/)?.[1] ?? '';
  const compareSetter = app.match(/const setCompareBadges = useCallback\(([\s\S]*?\n {2}\);\n\n {2}const unavailable)/)?.[1] ?? '';
  assert.match(proposalSetter, /setProposalBadgeStates/, '建議右欄必須寫 2 號 state');
  assert.ok(!/setBadgeStates/.test(proposalSetter), '建議右欄不可寫原本 1 號 state');
  assert.match(compareSetter, /setCompareBadgeStates/, '比較右欄必須寫比較用 1 號 state');
  assert.match(compareSetter, /setProposalBadgeStates/, '比較右欄必須同步寫 2 號 state');
  assert.ok(!/setBadgeStates/.test(compareSetter), '比較右欄不可寫主畫面 1 號 state');
  assert.match(app, /rules=\{badgePanelRules\}/, '右欄必須按舞台模式換到目標公仔規則');
  assert.match(app, /setBadges=\{badgePanelSetBadges\}/, '右欄必須按舞台模式換到目標 setter');
});

test('比較右欄有全章開啟掣，會按兩邊各自規則開啟而不污染現在畫面', () => {
  const app = rd('src/App.jsx');
  const allOn = app.match(/const enableAllCompareBadges = useCallback\(([\s\S]*?\n {2}\);\n\n {2}const switchSection)/)?.[1] ?? '';
  assert.match(app, /onEnableAll = null/, 'BadgesTab 必須可選擇性接收比較專用操作');
  assert.match(app, /badges\.compareEnableAll/, '全章開啟掣缺少雙語文字');
  assert.match(app, /onEnableAll=\{stageMode === 'compare' \? enableAllCompareBadges : null\}/, '只可在比較模式顯示全章開啟掣');
  assert.match(allOn, /enableAllBadges\(RULES, all\[section\] \?\? badges\)/, '現在版必須按自己的規則開啟');
  assert.match(allOn, /enableAllBadges\(activeProposalRules, all\[section\] \?\? proposalBadges\)/, '建議版必須按自己的規則開啟');
  assert.match(allOn, /setCompareBadgeStates/, '全章開啟必須寫比較左邊 1 號 state');
  assert.match(allOn, /setProposalBadgeStates/, '全章開啟必須寫比較右邊 2 號 state');
  assert.ok(!/setBadgeStates/.test(allOn), '全章開啟不可改動主畫面現在 1 號 state');
  assert.match(app, /\{ \.\.\.compareBadges, \.\.\.proposalBadges \}/, '兩邊獨有章在比較控制項中仍要顯示為已選');
});

test('側欄只保留服裝／徽章／規定／來源，沒有比較頁或舊 CompareTab', () => {
  const app = rd('src/App.jsx');
  assert.match(app, /\['outfit', t\('tab\.outfit'\)\]/);
  assert.match(app, /\['badges', t\('tab\.badges'\)\]/);
  assert.match(app, /\['rules', t\('tab\.rules'\)\]/);
  assert.match(app, /\['sources', t\('tab\.sources'\)\]/);
  assert.ok(!/\['compare', t\('tab\.compare'\)\]/.test(app), '比較不可留在側欄');
  assert.ok(!/CompareTab/.test(app), 'App 不可引用舊側欄 CompareTab');
  assert.ok(!existsSync(new URL('src/ui/CompareTab.jsx', ROOT)), '舊側欄元件應已移除');
});

test('新建議規則：6 份都同步到 public/rules-new（fetch 讀得到）', () => {
  assert.ok(existsSync(new URL('scripts/sync_new_rules.mjs', ROOT)), '冇 sync 腳本');
  const pkg = JSON.parse(rd('package.json'));
  assert.match(pkg.scripts.build, /sync_new_rules\.mjs/, 'build 冇跑 sync_new_rules');
  for (const s of SECS) {
    const src = JSON.parse(rd(`compare/rules-new/${s}_rules_v1.0.json`));
    const out = new URL(`public/rules-new/${s}_rules_v1.0.json`, ROOT);
    assert.ok(existsSync(out), `public/rules-new/${s} 唔見咗`);
    const got = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(got.badges.length, src.badges.length, `${s}：同步後章數唔同`);
  }
  const files = readdirSync(new URL('public/rules-new/', ROOT));
  assert.ok(!files.some((f) => f.endsWith('.gz')), '唔應該再有 .gz（已改回 plain JSON）');
});
