// 舊制（徽章改革前）鎖定測試 — 用戶 2026-12-06
//
// 「先完成舊的，因為這是我們要用的鎖定後再加入新的徽章建議的 3D 公仔」
//
// 鎖定檔：compare/locked-old.json（由 tools/lock_old.js 產生，1922 個章位置）
// 呢個 test 嘅作用：任何人改 body.js／badgeLayout.js／規則 JSON 而令舊制公仔
// 嘅尺寸、位置、章數變咗，CI 就會爆 —— 要改就要用戶明確同意，再跑
// `node tools/lock_old.js --write` 重新鎖定。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snapshot, diff, SECTIONS, GENDERS, LEADER_UNIFORMS } from '../tools/lock_old.js';

const LOCKED = JSON.parse(readFileSync(new URL('../compare/locked-old.json', import.meta.url), 'utf8'));

test('舊制鎖定：公仔骨架同徽章位置冇變（6 支部 × 男女）', () => {
  const fresh = snapshot();
  const d = diff(LOCKED, fresh);
  assert.deepEqual(d, [], `舊制鎖定已變（${d.length} 處）：\n${d.slice(0, 12).join('\n')}`);
});

test('舊制鎖定：每個支部、每個性別都有齊（唔可以漏）', () => {
  for (const section of SECTIONS) {
    const s = LOCKED.sections[section];
    assert.ok(s, `缺 ${section}`);
    for (const gender of GENDERS) {
      const g = s.genders[gender];
      assert.ok(g, `缺 ${section}/${gender}`);
      assert.ok(g.body.height > 100, `${section}/${gender} 身高`);
      const uniforms = section === 'leader' ? LEADER_UNIFORMS : ['standard'];
      for (const u of uniforms) {
        assert.ok(g.uniforms[u], `缺 ${section}/${gender}/${u}`);
      }
    }
  }
});

test('舊制鎖定：衫腳 = 褲腰（ADR-0034 衫摺入褲）', () => {
  for (const section of SECTIONS) {
    for (const gender of GENDERS) {
      const b = LOCKED.sections[section].genders[gender].body;
      assert.equal(b.shirtBox.y, b.leg.top, `${section}/${gender} 衫腳要等於褲腰`);
      assert.ok(b.shirtBox.h < b.torso.h, `${section}/${gender} 恤衫盒矮過軀幹盒`);
    }
  }
});

test('舊制鎖定：領袖 6 套制服嘅位置都有記錄', () => {
  const g = LOCKED.sections.leader.genders.boy.uniforms;
  for (const u of LEADER_UNIFORMS) {
    assert.ok(g[u] && g[u].count > 0, `${u} 有記錄`);
    for (const b of g[u].badges) {
      assert.ok(Number.isFinite(b.w) && b.w > 0, `${u}/${b.id} 闊度`);
      if (b.mount === 'torso') assert.ok(Number.isFinite(b.y), `${u}/${b.id} y`);
    }
  }
  // u2 晚禮服有 anchorBy 改位（感謝章去右襟領）：位置應該同 u3 唔完全一樣
  const key = (u) => g[u].badges.map((b) => `${b.id}@${b.y ?? b.v}`).join('|');
  assert.notEqual(key('u2'), key('u3'), 'u2 同 u3 位置唔應該一模一樣');
});
