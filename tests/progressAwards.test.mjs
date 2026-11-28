// 進度性胸章回歸測試 — v1.0 · © SCOUT SYSTEM
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { isProgressAward } from '../src/lib/progressAwards.js';
import { placeFor, visible } from '../src/three/badgeLayout.js';
import { layout } from '../src/three/body.js';
const read = (s) => JSON.parse(readFileSync(new URL(`../src/data/${s}_rules_v1.0.json`, import.meta.url)));
for (const [section, id] of [['cub', 'progressAward'], ['scout', 'progressAward'], ['venture', 'ventureAward'], ['rover', 'roverAward']]) {
  test(`${section}：胸章獨立分組、每級選項可顯示及取消`, () => {
    const r = read(section);
    const awards = r.badges.filter(isProgressAward);
    assert.deepEqual(awards.map(b => b.id), [id]);
    const b = awards[0];
    assert.equal(b.default, 'none');
    for (const gender of ['boy', 'girl']) {
      const outfit = { gender, invested: true, variant: 'land' };
      const placements = placeFor(r, outfit);
      assert.ok(!visible(placements, { [id]: 'none' }, { invested: true }).some(x => x.id === id));
      for (const c of b.choices.filter(c => c.art)) {
        assert.ok(existsSync(new URL(`../public${c.art.file}`, import.meta.url)));
        const shown = visible(placements, { [id]: c.id }, { invested: true }).filter(x => x.id === id);
        assert.equal(shown.length, 1);
        assert.equal(shown[0].x, -layout(gender, section).B.pocket.x);
      }
    }
  });
}
test('童軍四級按官方綱要次序；新資料不冒充已核對', () => {
  const b = read('scout').badges.find(isProgressAward);
  assert.deepEqual(b.choices.map(c => c.id), ['none', 'pathfinder', 'standard', 'advanced', 'chief']);
  assert.equal(b.status, 'pending');
  assert.ok(b.choices.slice(1).every(c => c.art.ref === 'STS'));
});
test('介面胸章清單常駐，並從摺疊其他章排除', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /<section aria-labelledby="progress-awards-heading">/);
  assert.match(app, /progressAwards\.map\(row\)/);
  assert.match(app, /b\.group === 'extra' && !isProgressAward\(b\)/);
});
