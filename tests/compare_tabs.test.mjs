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

test('「建議」讀取新建議規則；未載入時不可冒充現有制服', () => {
  const app = rd('src/App.jsx');
  assert.match(app, /import \{ loadNewRules \} from '\.\/data\/newRules\.js'/, '冇載入新建議規則入口');
  assert.match(app, /loadNewRules\(section\)/, '冇按當前支部載入新建議規則');
  assert.match(app, /stageMode === 'proposal' && !activeProposalRules/, '建議規則未到時必須顯示載入狀態');
  assert.match(app, /rules=\{stageMode === 'proposal' \? activeProposalRules : RULES\}/, '建議模式必須餵新規則，不能餵現有規則');
  assert.match(app, /badgeDefaultsFor\(section, activeProposalRules\)/, '新建議制服必須使用其預設徽章狀態');
});

test('「比較」在舞台並排兩個 app 原生 3D：左現有、右建議', () => {
  const app = rd('src/App.jsx');
  const css = rd('src/styles.css');
  assert.match(app, /stageMode === 'compare'/, '冇比較模式渲染分支');
  assert.match(app, /className="stage__pair"/, '冇舞台左右並排容器');
  assert.match(app, /stage\.oldCap/, '左邊冇標明現有');
  assert.match(app, /stage\.newCap/, '右邊冇標明建議');
  assert.match(app, /rules=\{RULES\}/, '左邊必須使用現有規則');
  assert.match(app, /rules=\{activeProposalRules\}/, '右邊必須使用新建議規則');
  assert.match(css, /\.stage__pair\s*\{[\s\S]*?grid-template-columns:\s*1fr 1fr/, '比較模式必須兩欄並排');
  assert.match(
    css,
    /@media \(max-width: 640px\)[\s\S]*?\.stage__pair[\s\S]*?grid-template-columns:\s*1fr/,
    '手機必須改為上下排，避免兩個人仔過細',
  );
});

test('所有舞台 Scene 均傳完整外觀 props，防止 outfit.invested 崩潰', () => {
  const scenes = sceneTags(rd('src/App.jsx'));
  assert.equal(scenes.length, 3, '現在／比較左／比較右應剛好共有三個 Scene');
  for (const [i, tag] of scenes.entries()) {
    for (const prop of ['look={look}', 'outfit={outfit}', 'picks={artPicks}', 'selected={selected}', 'onSelect={onSceneSelect}']) {
      assert.ok(tag.includes(prop), `第 ${i + 1} 個 Scene 缺少 ${prop}`);
    }
    assert.match(
      tag,
      /badges=\{(?:badges|proposalBadges|stageMode === 'proposal' \? proposalBadges : badges)\}/,
      `第 ${i + 1} 個 Scene 缺少徽章狀態`,
    );
  }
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
