// 新建議規則的獨立佩戴排法回歸測試 — 2026-12-07 · © SCOUT SYSTEM
//
// 現在（Figure 1）保留鎖定資料；建議（Figure 2）用自己的 slot／anchor。
// 不可為了塞進同一行而把不同尺寸的右袖章縮小，也不可把服務年星拆成直行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { placeFor, visible, sashActive } from '../src/three/badgeLayout.js';
import { layout, sashLayout } from '../src/three/body.js';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const proposal = (section) => load(`../compare/rules-new/${section}_rules_v1.0.json`);
const current = (section) => load(`../src/data/${section}_rules_v1.0.json`);
const outfit = {
  gender: 'boy',
  finish: 'painted',
  invested: true,
  variant: 'land',
  sweater: false,
  school: false,
  vest: false,
  uniform: 'u3',
  occasion: 'formal',
  sash: false,
};

function allOn(rules) {
  return Object.fromEntries(rules.badges.map((b) => [b.id, b.choices ? (b.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
}

function proposedVisible(section, state = allOn(proposal(section))) {
  const rules = proposal(section);
  return visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
}

const one = (list, id) => {
  const p = list.find((item) => item.id === id);
  assert.ok(p, `missing ${id}`);
  return p;
};

test('現在和建議是獨立規則：Figure 1 的右袖 anchor 不會被建議 slot 取代', () => {
  for (const section of ['cub', 'scout']) {
    const oldTroop = current(section).badges.find((b) => b.id === 'troop');
    const newTroop = proposal(section).badges.find((b) => b.id === 'troop');
    assert.equal(oldTroop.anchor.slot, undefined, `${section} 現在旅章保持原本直接 anchor`);
    assert.equal(newTroop.anchor.slot, 'proposalSleeveR', `${section} 建議旅章必須用自己的右袖規則`);
    assert.notEqual(newTroop.anchor.slot, oldTroop.anchor.slot, `${section} 兩套規則不可混用`);
  }
});

test('建議幼童軍／童軍右袖按獨立行排列，原尺寸不會被塞進同一橫行', () => {
  for (const section of ['cub', 'scout']) {
    const shown = proposedVisible(section);
    const troop = one(shown, 'troop');
    const region = one(shown, 'region');
    const district = one(shown, 'district');
    const merit = one(shown, 'meritorious');
    assert.equal(troop.slot.name, 'proposalSleeveR');
    assert.equal(troop.slot.layer, 'unit');
    assert.equal(region.slot.layer, 'territory');
    assert.equal(district.slot.layer, 'territory');
    assert.equal(merit.slot.layer, 'meritorious');
    assert.equal(troop.w, 9, `${section} 旅章不可被壓縮`);
    assert.equal(merit.w, 9, `${section} 優異旅團章不可被壓縮`);
    assert.equal(region.v, district.v, `${section} 地域章和區章必須同一行`);
    assert.ok(troop.v < region.v && region.v < merit.v, `${section} 右袖行序必須由肩向袖口`);
  }
});

test('現在與建議的服務年星都保持一條橫行', () => {
  for (const section of ['cub', 'scout', 'venture', 'rover']) {
    const proposedRules = proposal(section);
    assert.equal(proposedRules.slots.pocketL.preserveRows, true, `${section} 缺少建議胸前行保留設定`);
    for (const [kind, rules] of [['現在', current(section)], ['建議', proposedRules]]) {
      const state = allOn(rules);
      const stars = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true }).filter((p) => p.id.startsWith('serviceStar'));
      assert.ok(stars.length >= 2, `${section}/${kind} 需要至少兩枚服務年星測試橫排`);
      const y = stars[0].y;
      for (const star of stars) assert.ok(Math.abs(star.y - y) < 1e-9, `${section}/${kind}/${star.id} 被錯誤拆到另一行`);
      const xs = stars.map((star) => star.x);
      assert.equal(new Set(xs).size, stars.length, `${section}/${kind} 每枚服務年星要有自己的橫向位置`);
    }
  }
});

test('建議左袖逐行採用工作小組次序，深資急救／拯溺不再錯放段章行', () => {
  const cub = proposal('cub');
  assert.deepEqual(
    cub.slots.proposalSleeveL.layers.map((layer) => layer.id),
    ['rowCore', 'act1', 'act2', 'rowW', 'rowC'],
  );

  const venture = proposedVisible('venture');
  for (const id of ['stageProject', 'stageService', 'stageActivity', 'stageExploration']) {
    const stage = one(venture, id);
    assert.equal(stage.slot.layer, 'row3', `${id} 應在段章第三行`);
    assert.ok(stage.w >= 3.8 - 1e-9, `${id} 不可因為四個並排而縮小`);
  }
  assert.equal(one(venture, 'firstAid').slot.layer, 'row5', '急救章應在第五行');
  assert.equal(one(venture, 'lifesaving').slot.layer, 'row5', '拯溺章應在第五行');

  const leader = proposal('leader');
  assert.deepEqual(
    leader.slots.proposalSleeveL.layers.map((layer) => layer.max),
    [2, 1, 1, 1, 1],
    '領袖五行容量必須跟建議相片',
  );
});

test('比較模式只為實際顯示的徽章載入靜態貼圖，避免雙 Canvas 同時耗盡 texture', () => {
  const blocky = readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8');
  assert.match(blocky, /shown\.map\(\(p\) => p\.art\)/, '靜態貼圖應由已顯示章計算');
  assert.ok(!/placeAll\(RULES, gender\)\.map\(\(p\) => p\.art\)/.test(blocky), '不可預載整套候選徽章圖');
});

test('建議規則短暫載入失敗後可以重試，切換模式／支部會重設局部 3D 錯誤邊界', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /setProposalErr\(false\);\s*loadNewRules\(section\)/, '重試前必須清除舊失敗狀態');
  assert.match(app, /setProposalErr\(false\);\s*setProposalRules\(r\)/, '成功後必須清除舊失敗狀態');
  assert.match(app, /key=\{`compare-current-\$\{section\}-\$\{look\}`\}/, '比較現在 figure 必須在切換時重設錯誤邊界');
  assert.match(app, /key=\{`compare-proposal-\$\{section\}-\$\{look\}`\}/, '比較建議 figure 必須在切換時重設錯誤邊界');
});

// Drive V3 pp.14–15: with a school sports top, the three Grasshopper badge types go on
// the neckerchief. Proposal rules deliberately use the guide's rear-point arrangement;
// Figure 1 retains the Handbook arrangement selected by the user.
test('建議小童軍校服運動上衣全部指定章移到旅巾尖背面，現在規則不變', () => {
  const schoolOutfit = { ...outfit, school: true, schoolLayout: 'uh' };
  const states = { membership: true, grasshopperAward: true, progress: 4 };
  const proposed = visible(placeFor(proposal('grasshopper'), schoolOutfit), states, { invested: true, school: true });
  assert.equal(proposal('grasshopper').proposal.schoolLayout, 'gsg');
  assert.deepEqual(new Set(proposed.map((p) => p.id)), new Set(['membership', 'grasshopperAward', 'progress']));
  assert.ok(proposed.every((p) => p.facing === 'back'), '建議章應全部在旅巾尖背面');

  const currentShown = visible(placeFor(current('grasshopper'), schoolOutfit), states, { invested: true, school: true });
  assert.ok(currentShown.some((p) => p.id === 'progress' && p.facing === 'front'), '鎖定的現在規則仍跟手冊把進步章放前巾尾');
});

test('建議樂行以 p.27 相片的藍色社區／綠色急救／拯溺同一來源行，ATAS 在滿袖時不疊印', () => {
  const rules = proposal('rover');
  const photoState = { community: true, firstAid: true, lifesaving: true, worldScout: true, natureChampions: true, plasticTide: true, goSolar: true, citizenScam: true, citizenChild: true, citizenEmergency: true, citizenNsa: true, atas: true };
  const shown = visible(placeFor(rules, structuredClone(outfit)), photoState, { invested: true });
  for (const id of Object.keys(photoState).filter((id) => id !== 'atas')) assert.ok(shown.some((p) => p.id === id), `${id} 必須在 p.27 來源行顯示`);
  assert.ok(!shown.some((p) => p.id === 'atas'), '滿袖來源相片沒有 ATAS 的額外位置，不可疊印');
  for (const id of ['community', 'firstAid', 'lifesaving']) {
    const item = one(shown, id);
    assert.equal(item.slot.name, 'proposalSleeveL');
    assert.equal(item.slot.layer, 'row3');
  }
  assert.equal(one(shown, 'firstAid').art, '/badges/extra/rover_first_aid.webp', '樂行急救章保留相片所示的綠色方形圖案');

  const atasOnly = visible(placeFor(rules, structuredClone(outfit)), { atas: true }, { invested: true });
  assert.ok(atasOnly.some((p) => p.id === 'atas'), '只選 ATAS 時保留綱要的袖口中央位置');
  assert.deepEqual(rules.badges.find((b) => b.id === 'atas').anchor, current('rover').badges.find((b) => b.id === 'atas').anchor, 'ATAS 的獨立袖口 anchor 不變');
});

test('機電先鋒及國家安全大使章是跨支部共用的積極公民章', () => {
  const expected = {
    citizenEm: { zh: '機電先鋒章', en: 'E&M Pioneer Badge', file: '/badges/cub/citizen_eme.webp' },
    citizenNsa: { zh: '國家安全大使章', en: 'National Security Ambassador Badge', file: '/badges/cub/citizen_nsa.webp' },
  };
  for (const section of ['cub', 'scout', 'venture', 'rover']) {
    for (const rules of [current(section), proposal(section)]) {
      for (const [id, want] of Object.entries(expected)) {
        const badge = rules.badges.find((b) => b.id === id);
        assert.ok(badge, `${section}/${id} 必須在現在與建議規則中提供`);
        assert.equal(badge.zh.name, want.zh);
        assert.equal(badge.en.name, want.en);
        assert.equal(badge.art.file, want.file, `${section}/${id} 使用同一張官方積極公民章圖案`);
        assert.ok(existsSync(new URL(`../public${want.file}`, import.meta.url)), `${section}/${id} 圖案必須已發佈`);
      }
    }
  }
});

test('建議深資與樂行的機電先鋒／國家安全大使章留在各自的有限左袖來源行，而非共用圓章蜂巢', () => {
  const expectedLayer = { venture: 'row6', rover: 'row5' };
  for (const section of ['venture', 'rover']) {
    const rules = proposal(section);
    assert.equal(rules.slots.proposalSleeveLCircles, undefined, `${section} 不可再有通用圓章蜂巢`);
    for (const id of ['citizenEm', 'citizenNsa']) {
      const badge = rules.badges.find((item) => item.id === id);
      assert.equal(badge.anchor.side, 'left', `${section}/${id} 必須依 proposal 留在左袖`);
      assert.equal(badge.anchor.slot, 'proposalSleeveL', `${section}/${id} 必須使用該支部相片的左袖規則`);
      assert.equal(badge.anchor.layer, expectedLayer[section], `${section}/${id} 必須在該支部的積極公民來源行`);
    }
  }
});

test('建議深資用 p.25 的圓形深資急救章與有限下段相片組合；社區章在其獨立來源狀態保留位置', () => {
  const rules = proposal('venture');
  const photoState = { firstAid: true, lifesaving: true, worldScout: true, citizenScam: true, plasticTide: true, goSolar: true, citizenChild: true, citizenNsa: true, community: true };
  const photo = visible(placeFor(rules, structuredClone(outfit)), photoState, { invested: true });
  const firstAid = one(photo, 'firstAid');
  assert.equal(firstAid.art, '/badges/extra/venture_first_aid.webp');
  assert.equal(firstAid.shape, 'circle');
  assert.equal(firstAid.slot.layer, 'row5');
  for (const id of ['worldScout', 'citizenScam', 'plasticTide', 'goSolar', 'citizenChild', 'citizenNsa']) {
    const item = one(photo, id);
    assert.equal(item.mount, 'l', `${id} 必須保留在 p.25 左袖`);
  }
  assert.ok(!photo.some((item) => item.id === 'community'), 'p.25 的滿袖例子沒有同時展示社區章，不能疊印');

  const communityOnly = visible(placeFor(rules, structuredClone(outfit)), { community: true }, { invested: true });
  const community = one(communityOnly, 'community');
  assert.equal(community.v, 17.2, '已確認的深資社區章固定位置不可被相片行推動');
  assert.equal(rules.slots.proposalSleeveLCircles, undefined, '深資不可退回通用圓章蜂巢');
});

test('建議童軍的第六、七行圓章各自上限四個，按相片交錯成 3、2、3 行且不掉出袖口', () => {
  const rules = proposal('scout');
  const wosm = ['earthTribe', 'plasticTide', 'natureChampions', 'goSolar'];
  const citizen = ['citizenScam', 'citizenDrug', 'citizenChild', 'citizenEmergency'];
  const ids = [...wosm, ...citizen];
  const state = allOn(rules);
  const circles = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true })
    .filter((item) => ids.includes(item.id))
    .sort((a, b) => a.v - b.v || a.u - b.u);
  assert.equal(circles.length, 8);
  assert.ok(circles.every((item) => item.slot?.name === 'scoutSleeveLCircles'), '圓章必須共用 proposal 左袖行');
  assert.ok(circles.filter((item) => wosm.includes(item.id)).every((item) => item.slot.layer === 'wosm'), '第六行必須獨立為世界童軍組織章，最多四個');
  assert.ok(circles.filter((item) => citizen.includes(item.id)).every((item) => item.slot.layer === 'citizen'), '第七行必須獨立為積極公民章，最多四個');
  assert.deepEqual(rules.slots.scoutSleeveLCircles.layers.map((layer) => [layer.id, layer.max]), [['wosm', 4], ['citizen', 4]]);
  const rows = [...new Map(circles.map((item) => [item.v, circles.filter((other) => other.v === item.v)])).values()];
  assert.deepEqual(rows.map((row) => row.length), [3, 2, 3], '圓章按相片交錯成三行');
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i][0].v - rows[i - 1][0].v - (rows[i][0].h + rows[i - 1][0].h) / 2;
    assert.ok(gap <= 0.4, `第 ${i + 1} 行與上一行不可留下中央空隙（${gap} cm）`);
  }
  const face = { cuffSeam: 20 };
  for (const item of circles) assert.ok(item.v + item.h / 2 <= face.cuffSeam, `${item.id} 不可跌出袖口`);
});

test('建議童軍按來源圖使用較小的 3、2、3 專章格，置於社區參與章下方而非保留錯誤密集排法', () => {
  const rules = proposal('scout');
  const state = allOn(rules);
  const shown = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
  const row1 = shown.filter((item) => item.slot?.name === 'scoutSleeveL1');
  const diamonds = shown.filter((item) => item.slot?.name === 'scoutSleeveL2');
  const community = one(shown, 'community');
  assert.equal(diamonds.length, 8, '來源圖只有八個左袖專章位');
  assert.equal(rules.slots.scoutSleeveL2.honeycomb.origin, 'shoulder', '專章由肩膊方向往下排');
  assert.deepEqual(rules.slots.scoutSleeveL2.honeycomb.rows, [3, 2, 3]);
  assert.equal(rules.slots.scoutSleeveL2.honeycomb.scale, 0.4, '來源圖的較小專章尺寸必須實際套用');
  assert.ok(diamonds.every((item) => item.w < row1[0].w && item.h < row1[0].h), '專章要細過三枚同尺寸頂行章');
  assert.ok(Math.min(...diamonds.map((item) => item.v - item.h / 2)) >= community.v + community.h / 2, '專章必須由社區參與章下方開始，不可在中間留洞或相疊');
  const rows = [...new Map(diamonds.map((item) => [item.v, diamonds.filter((other) => other.v === item.v)])).values()];
  assert.deepEqual(rows.map((row) => row.length), [3, 2, 3]);
});

test('現在與建議童軍的左袖最高行均依航空、香港青年獎勵計劃、海上活動次序排列', () => {
  const state = { airCrew: 'advanced', hkayp: 'gold', seaBadge: 'coxswain' };
  for (const [kind, rules] of [['現在', current('scout')], ['建議', proposal('scout')]]) {
    const shown = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
    const top = shown
      .filter((item) => ['airCrew', 'hkayp', 'seaBadge'].includes(item.id))
      .sort((a, b) => a.u - b.u);
    assert.deepEqual(top.map((item) => item.id), ['airCrew', 'hkayp', 'seaBadge'], `${kind}第一行必須由前至後為航空、香港青年獎勵計劃、海上活動`);
    assert.ok(top.every((item) => item.slot?.name === 'scoutSleeveL1'), `${kind}三枚最高章必須共用左袖第一行`);
    assert.ok(top.every((item) => item.v === top[0].v), `${kind}三枚最高章必須同一高度`);
  }

  // Current Scout's legacy proficiency grid remains contiguous. The source
  // layout permits visual overlap with the newly exposed top row; suppressing
  // cells here creates the rejected empty hole in the current display.
  const currentRules = current('scout');
  const full = visible(placeFor(currentRules, structuredClone(outfit)), { ...allOn(currentRules) }, { invested: true });
  assert.equal(full.filter((item) => item.slot?.name === 'profL').length, 18, '現在童軍全開時不能為避碰而挖走專章格');
});

test('建議深資及樂行的世界童軍組織／積極公民圓章依 proposal 移到左袖', () => {
  const circularSeries = ['worldScout', 'earthTribe', 'plasticTide', 'natureChampions', 'goSolar', 'citizenScam', 'citizenChild', 'citizenDrug', 'citizenEmergency', 'citizenGreen', 'citizenEm', 'citizenNsa'];
  for (const section of ['venture', 'rover']) {
    for (const id of circularSeries) {
      const newBadge = proposal(section).badges.find((item) => item.id === id);
      assert.ok(newBadge, `${section}/${id} 必須保留在 proposal 規則`);
      assert.equal(newBadge.anchor.side, 'left', `${section}/${id} 必須跟 proposal 放到左袖`);
      assert.ok(['proposalSleeveL', 'proposalSleeveLCircles'].includes(newBadge.anchor.slot), `${section}/${id} 必須在 proposal 左袖行`);
      const shown = visible(placeFor(proposal(section), structuredClone(outfit)), { [id]: true }, { invested: true });
      assert.equal(one(shown, id).mount, 'l', `${section}/${id} 必須畫在左袖`);
    }
  }
});

test('建議童軍 V3 紅邊專章帶按相片分組，建議幼童軍獨有黃邊章帶，核心章不會被移走', () => {
  const scout = proposal('scout');
  const scoutSash = scout.slots.scoutSleeveL2.sash;
  assert.equal(scoutSash.layout, 'sourceGroups');
  assert.equal(scoutSash.max, 22, 'V3 相片示範 22 個分組章位');
  assert.equal(scoutSash.min, 12, '保留十二個專科章的章帶資格');
  assert.equal(scout.slots.scoutSleeveLCircles.sash.id, scoutSash.id, '世界童軍組織／積極公民章必須使用同一條章帶');
  const prof = scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 12);
  const scoutState = Object.fromEntries(prof.map((badge) => [badge.id, badge.choices ? (badge.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
  const sashOutfit = { ...outfit, sash: true };
  assert.equal(sashActive(scout, sashOutfit, scoutState), true, '12 個童軍專章時建議版必須可戴專章帶');
  assert.equal(visible(placeFor(scout, sashOutfit), scoutState, { invested: true, sash: true }).filter((item) => item.onSash).length, 12);

  // V3 p.23/source photo: a compact triangle of three Instructor diamonds,
  // followed by three four-diamond specialty groups, then the WOSM and Active
  // Citizen round-badge clusters. These are one red-edged sash, not sleeve cells.
  const photoBadges = [
    ...scout.badges.filter((badge) => badge.area === 'instructor').slice(0, 3),
    ...scout.badges.filter((badge) => badge.area === 'service').slice(0, 4),
    ...scout.badges.filter((badge) => badge.area === 'pursuit').slice(0, 4),
    ...scout.badges.filter((badge) => badge.area === 'interest').slice(0, 4),
    ...scout.badges.filter((badge) => badge.anchor?.layer === 'wosm').slice(0, 3),
    ...scout.badges.filter((badge) => badge.anchor?.layer === 'citizen').slice(0, 4),
  ];
  const photoState = Object.fromEntries(photoBadges.map((badge) => [badge.id, badge.choices ? (badge.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
  const photoSash = visible(placeFor(scout, sashOutfit), photoState, { invested: true, sash: sashActive(scout, sashOutfit, photoState) })
    .filter((item) => item.onSash)
    .sort((a, b) => a.sashIndex - b.sashIndex);
  assert.equal(photoSash.length, 22);
  assert.deepEqual(
    ['instructor', 'service', 'pursuit', 'interest', 'wosm', 'citizen'].map((group) => photoSash.filter((item) => item.sashGroup === group).length),
    [3, 4, 4, 4, 3, 4],
    '必須保留相片的 3／4／4／4／3／4 分組次序',
  );
  const instructor = photoSash.filter((item) => item.sashGroup === 'instructor');
  assert.deepEqual(instructor.map((item) => [item.sashRow, item.sashColumn]), [[0, 0], [1, -0.5], [1, 0.5]], '三個教導組章要緊密成三角，不能留第四格洞');
  assert.ok(photoSash.filter((item) => ['wosm', 'citizen'].includes(item.sashGroup)).every((item) => item.w < instructor[0].w && item.h < instructor[0].h), '圓章保留相片所示的小尺寸，不可被放大成菱形格');
  assert.ok(photoSash.every((item) => item.mount === 'torso' && !item.slot), '章帶章必須離開左袖 slot 並附在紅邊章帶上');

  const onlyEightSpecialties = Object.fromEntries([
    ...scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 8),
    ...scout.badges.filter((badge) => badge.anchor?.slot === 'scoutSleeveLCircles').slice(0, 8),
  ].map((badge) => [badge.id, badge.choices ? (badge.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
  assert.equal(sashActive(scout, sashOutfit, onlyEightSpecialties), false, '圓章不可取代十二個專科章的佩戴資格');

  const cub = proposal('cub');
  assert.equal(cub.slots.proposalSleeveL.sash.edge, 'yellow');
  assert.equal(cub.slots.proposalSleeveL.sash.autoEquip, true, '建議幼童軍黃邊章帶必須由規則指定為自動佩戴');
  const cubState = { coreSkills: 'gold', actCamper: true, earthTribe: true };
  const cubOutfit = { ...outfit, sash: false };
  assert.equal(sashActive(cub, cubOutfit, cubState), true, '建議幼童軍有已選可上帶徽章時，毋須手動開啟制服章帶');
  const cubShown = visible(placeFor(cub, cubOutfit), cubState, { invested: true, sash: sashActive(cub, cubOutfit, cubState) });
  assert.ok(cubShown.some((item) => item.id === 'actCamper' && item.onSash), '興趣範疇章要自動上黃邊章帶');
  assert.ok(cubShown.some((item) => item.id === 'earthTribe' && item.onSash), '世界童軍組織章要自動上黃邊章帶');
  assert.ok(cubShown.some((item) => item.id === 'coreSkills' && !item.onSash), '核心範疇章必須留在左袖第一行');

  // Compare mode's all-enable action chooses all eligible Cub badges. The first
  // 16 stay inside the yellow-edged sash: their compact three-column centres are
  // no farther than the sash half-width from its diagonal centre line.
  const allCub = allOn(cub);
  const allCubShown = visible(placeFor(cub, cubOutfit), allCub, { invested: true, sash: sashActive(cub, cubOutfit, allCub) });
  const onYellowSash = allCubShown.filter((item) => item.onSash);
  const geometry = sashLayout(layout('boy', 'cub'));
  assert.equal(onYellowSash.length, 16, '全章開啟時黃邊章帶最多承載十六枚章');
  for (const item of onYellowSash) {
    const dx = item.x - geometry.cTop;
    const dy = item.y - geometry.top;
    const along = dx * -Math.sin(geometry.theta) + dy * -Math.cos(geometry.theta);
    const across = dx * -Math.cos(geometry.theta) + dy * Math.sin(geometry.theta);
    assert.ok(along >= 9.9 && along <= 25.1, `${item.id} 必須在章帶長度範圍內`);
    assert.ok(Math.abs(across) + Math.max(item.w, item.h) / 2 <= geometry.full / 2, `${item.id} 必須完全留在黃邊章帶內`);
    assert.equal(item.rot[2], geometry.rotZ, `${item.id} 必須跟隨章帶角度`);
  }
  // New source-photo packing: each native-size row is laid edge-to-edge with
  // only the declared 0.05 cm breathing room. In particular, a 2.2 cm round
  // badge may not create a 2.6 cm blank cell around every Cub hexagon.
  const local = (item) => {
    const dx = item.x - geometry.cTop;
    const dy = item.y - geometry.top;
    return {
      ...item,
      along: dx * -Math.sin(geometry.theta) + dy * -Math.cos(geometry.theta),
      across: dx * -Math.cos(geometry.theta) + dy * Math.sin(geometry.theta),
    };
  };
  const rows = [...new Map(onYellowSash.map((item) => [item.sashRow, onYellowSash.filter((other) => other.sashRow === item.sashRow).map(local)])).values()];
  for (const row of rows) {
    const ordered = [...row].sort((a, b) => b.across - a.across);
    for (let i = 1; i < ordered.length; i++) {
      const gap = ordered[i - 1].across - ordered[i].across - (ordered[i - 1].w + ordered[i].w) / 2;
      assert.ok(gap <= 0.07, `${ordered[i - 1].id}/${ordered[i].id} 之間不可有鬆散格位（${gap} cm）`);
    }
  }
});

test('童軍社區參與章按 P013/23 在現在及建議規則提供', () => {
  for (const rules of [current('scout'), proposal('scout')]) {
    const badge = rules.badges.find((item) => item.id === 'community');
    assert.ok(badge, '必須提供 Scout Community Involvement Badge 開關');
    assert.equal(badge.size.shape, 'circle');
    assert.deepEqual([badge.size.wCm, badge.size.hCm], [4, 4]);
    assert.ok(badge.sources.some((source) => source.ref === 'P013/23' && source.page === '6'));
    assert.ok(existsSync(new URL(`../public${badge.art.file}`, import.meta.url)), '社區參與章圖案必須已發佈');
    assert.match(badge.zh.place, /左袖.*急救|左袖.*拯溺/);
  }
  const proposedCommunity = proposal('scout').badges.find((item) => item.id === 'community');
  assert.equal(proposedCommunity.anchor.fromShoulderCm, 4.8, '建議圖的灰色社區參與章必須位於頂行三章下方');

  // Current Scout remains locked: correcting the proposal diagram must not
  // delete, clear or create a hole in the current full-sleeve proficiency grid.
  const oldRules = current('scout');
  assert.equal(oldRules.badges.find((item) => item.id === 'community').anchor.clearSlot, undefined, '目前版不可為社參章刪除或推移專章格');
  const full = visible(placeFor(oldRules, structuredClone(outfit)), allOn(oldRules), { invested: true });
  const community = one(full, 'community');
  const profs = full.filter((item) => item.slot?.name === 'profL');
  assert.equal(profs.length, 18, '全開時目前童軍左袖專章必須連續顯示');
  assert.equal(community.v, 17.5, '目前版社參章保留既有固定左袖位置');
  for (const parent of ['profServiceFirstAider', 'profServiceLifesaver']) {
    const paired = visible(placeFor(oldRules, structuredClone(outfit)), { [parent]: true, community: true }, { invested: true });
    assert.ok(paired.some((item) => item.id === parent), `${parent} 必須仍可與社參章一同顯示`);
    assert.ok(paired.some((item) => item.id === 'community'), '社參章必須保留固定位置，不因同時選章而被推移');
  }
});

test('比較側欄使用目前與建議規則的聯集，並露出建議幼童軍黃邊章帶控制', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /comparisonRules = null/, 'BadgesTab 必須可收到另一邊規則');
  assert.match(app, /new Map\(\[\.\.\.comparisonRules\.badges, \.\.\.rules\.badges\]/, '比較側欄必須合併兩套 badge availability');
  assert.match(app, /comparisonRules=\{badgePanelComparisonRules\}/, '比較模式必須把現在規則傳入右欄');
  assert.match(app, /badges\.sashCub/, '建議幼童軍黃邊章帶必須有明確右欄控制標籤');
});

test('建議童軍規則可由 production JSON 完整投影，沒有漏圖或 slot 例外', () => {
  const source = proposal('scout');
  const publicRules = load('../public/rules-new/scout_rules_v1.0.json');
  assert.deepEqual(publicRules, source, 'production fetch 的童軍 JSON 必須是已審計來源的同步副本');
  const state = allOn(source);
  assert.doesNotThrow(() => placeFor(source, structuredClone(outfit)));
  assert.ok(visible(placeFor(source, structuredClone(outfit)), state, { invested: true }).length > 0, '童軍建議要有可畫出的章');
});

test('Drive V3 審計：未列入建議袖位的章保留現在 anchor，所有建議靜態圖均存在', () => {
  const allowedSlots = {
    cub: /^(proposalSleeveL|proposalSleeveR)$/,
    scout: /^(proposalSleeveR|scoutSleeveL(?:[1-7]|Circles))$/,
    venture: /^proposalSleeveL(?:Circles)?$/,
    rover: /^proposalSleeveL(?:Circles)?$/,
  };
  for (const section of ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader']) {
    const oldRules = current(section);
    const newRules = proposal(section);
    for (const badge of newRules.badges) {
      const old = oldRules.badges.find((item) => item.id === badge.id);
      if (old && JSON.stringify(old.anchor) !== JSON.stringify(badge.anchor)) {
        if (section === 'leader') {
          assert.ok(badge.id === 'leaderEmblem' || badge.anchor.slot === 'proposalSleeveL', `${section}/${badge.id} 並非 V3 列明的移位`);
        } else if ((section === 'venture' || section === 'rover') && badge.id === 'community') {
          assert.equal(badge.anchor.fromShoulderCm != null || badge.anchor.slot === 'proposalSleeveL', true, `${section}/community 必須使用該支部的來源左袖位置，而非被通用 slot 補位`);
        } else if (section === 'scout' && badge.id === 'community') {
          assert.equal(badge.anchor.fromShoulderCm, 4.8, '童軍來源圖把灰色社區參與章置於頂行三章下方');
        } else {
          assert.match(badge.anchor.slot ?? '', allowedSlots[section] ?? /^$/, `${section}/${badge.id} 並非 V3 列明的移位`);
        }
      }
      for (const art of [...(Array.isArray(badge.art) ? badge.art : [badge.art]), ...(badge.choices ?? []).map((choice) => choice.art)]) {
        if (art?.file) assert.ok(existsSync(new URL(`../public${art.file}`, import.meta.url)), `${section}/${badge.id} 引用不存在的圖案`);
      }
    }
  }
});
