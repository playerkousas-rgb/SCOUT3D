// 恤衫要塞入褲／裙（用戶 2026-12-06：「提提你一件重要的事，衣服是要摺進褲或裙內」）
//
// 之前：恤衫盒 = B.torso 全程由膊頭落到 torso.y，最低去到皮帶下面 3 cm，
// 而褲盒（腿）只有 27 cm 闊、恤衫盒 31 cm 闊 → 衫腳凸出褲頭外面，睇落似件衫垂喺褲外面。
// 而家：body.js shirtBox() 計恤衫盒，盒底收到腰線；褲／裙由腰線（B.waist）起計。
//
// 呢個 test 鎖住三件事：
//   1. 恤衫盒底喺腰線，唔會伸去皮帶下面（幼童軍皮帶畫喺上身盒，更重要）
//   2. 褲腰（SHORTS_TOP）同恤衫盒重叠：衫腳喺褲入面，唔會見到底邊露喺褲頭外
//   3. 專章帶最低點仍然喺恤衫盒入面（唔會浮空）
import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, shirtBox, sashBottom, sashLayout } from '../src/three/body.js';
import { planFigure } from '../tools/figure_plan.mjs';

const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

test('恤衫盒：盒底收到腰線，唔會伸去皮帶下面', () => {
  for (const section of SECTIONS) {
    for (const gender of ['boy', 'girl']) {
      const L = layout(gender, section);
      const SB = shirtBox(L);
      assert.equal(SB.y, L.B.leg.top, `${section}/${gender} 衫腳 = 褲／裙腰 ${L.B.leg.top}`);
      assert.equal(SB.w, L.B.torso.w, `${section}/${gender} 衫闊唔變`);
      assert.ok(SB.h < L.B.torso.h, `${section}/${gender} 恤衫盒要矮過原本盒（先有腰）`);
    }
  }
});

test('幼童軍：皮帶畫喺恤衫盒最底，衫腳線（褲腰）以上', () => {
  const L = layout('boy', 'cub');
  const SB = shirtBox(L);
  // cubTorsoFaces 將皮帶畫喺恤衫盒最底 3 cm：皮帶底 = 褲腰 = 衫腳入褲線
  assert.equal(SB.y, L.B.leg.top, '幼童軍衫腳 = 褲腰');
  assert.ok(SB.y < L.B.waist, '衫腳線要喺皮帶中心下面少少（皮帶一半入褲）');
  assert.ok(SB.h < L.B.torso.h, '恤衫盒矮過原本盒先畫得到皮帶');
});

test('半截裙：裙腰同褲腰一樣高，恤衫盒一樣（件衫塞入裙）', () => {
  for (const section of ['venture', 'rover', 'leader']) {
    const L = layout('girl', section);
    const pants = shirtBox(L);
    const skirt = shirtBox(L, { skirt: true });
    // 裙同褲都係由 leg.top 起（Blocky 半截裙盒頂 = waistTop）
    assert.equal(skirt.y, pants.y, `${section} 裙腰同褲腰一樣`);
    assert.equal(skirt.h, pants.h);
    assert.ok(skirt.h > 0 && skirt.h < L.B.torso.h);
  }
});

test('專章帶（童軍）：最低點仍然喺恤衫盒入面', () => {
  for (const gender of ['boy', 'girl']) {
    const L = layout(gender, 'scout');
    const low = sashBottom(L);
    const keep = Math.max(0, low - (L.top - L.B.leg.top));
    const SB = shirtBox(L, { keepBottom: keep });
    const S = sashLayout(L);
    // 帶尾可以伸入皮帶下面（實物都係貼住褲袋口），但一定要貼住恤衫盒
    assert.ok(SB.y <= low, `衫盒底 ${SB.y} 要低過專章帶最低點 ${low.toFixed(1)}`);
    assert.ok(SB.y <= S.y2 + 1e-6, '帶尾唔可以浮空');
  }
});

test('PMM／OpenSCAD 匯出：恤衫盒同褲腰重叠（衫腳入褲）', () => {
  for (const section of SECTIONS) {
    const plan = planFigure(section, 'boy', { style: 'cute' });
    const shirt = plan.parts.find((p) => p.colour === 'shirt' && p.kind === 'taperbox'); // 上身盒（袖同膊頭都係 shirt 色）
    const shorts = plan.parts.filter((p) => p.colour === 'shorts');
    assert.ok(shirt && shorts.length, `${section} 有恤衫同褲`);
    const shirtBottom = shirt.y;
    const waistTop = Math.max(...shorts.map((p) => p.y + p.h));
    // 褲腰同恤衫盒重叠：恤衫底唔可以高過褲腰（會見到底邊露喺褲頭外）
    assert.ok(shirtBottom <= waistTop + 0.001, `${section} 恤衫底 ${shirtBottom} 要高過褲腰 ${waistTop}`);
    assert.ok(waistTop - shirtBottom <= 3.01, `${section} 恤衫底同褲腰重叠唔可以太多（最多 3 cm）`);
  }
});
