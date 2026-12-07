// 新建議規則的獨立佩戴排法回歸測試 — 2026-12-07 · © SCOUT SYSTEM
//
// 現在（Figure 1）保留鎖定資料；建議（Figure 2）用自己的 slot／anchor。
// 不可為了塞進同一行而把不同尺寸的右袖章縮小，也不可把服務年星拆成直行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { placeFor, visible, sashActive, physicalFit } from '../src/three/badgeLayout.js';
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

test('建議幼童軍隊長／副隊長章保持現行左胸袋位置，不會誤移右袖', () => {
  const oldBadge = current('cub').badges.find((item) => item.id === 'leaderBar');
  const newBadge = proposal('cub').badges.find((item) => item.id === 'leaderBar');
  assert.deepEqual(newBadge.anchor, oldBadge.anchor);
  assert.equal(newBadge.side, 'left');
  const shown = proposedVisible('cub', { membership: true, leaderBar: 'sixer' });
  const leaderBar = one(shown, 'leaderBar');
  assert.equal(leaderBar.mount, 'torso');
  assert.ok(!leaderBar.slot, '隊長／副隊長章不是右袖 proposal slot 成員');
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

test('建議左袖逐行採用工作小組次序，幼童軍圓章與六角章各用原尺寸來源行，深資急救／拯溺不再錯放段章行', () => {
  const cub = proposal('cub');
  assert.deepEqual(
    cub.slots.proposalSleeveL.layers.map((layer) => layer.id),
    ['rowCore', 'act1', 'act2'],
  );
  assert.deepEqual(
    cub.slots.proposalSleeveLCircles.layers.map((layer) => layer.id),
    ['wosm', 'citizen'],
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

test('建議樂行把 p.27 藍色社區章固定在來源位置，並保留綠色急救／拯溺與左袖 WOSM 系列', () => {
  const rules = proposal('rover');
  const photoState = { community: true, firstAid: true, lifesaving: true, worldScout: true, natureChampions: true, plasticTide: true, goSolar: true, citizenScam: true, citizenChild: true, citizenEmergency: true, citizenNsa: true, atas: true };
  const shown = visible(placeFor(rules, structuredClone(outfit)), photoState, { invested: true });
  for (const id of Object.keys(photoState).filter((id) => id !== 'atas')) assert.ok(shown.some((p) => p.id === id), `${id} 必須在 p.27 來源行顯示`);
  assert.ok(!shown.some((p) => p.id === 'atas'), '滿袖來源相片沒有 ATAS 的額外位置，不可疊印');
  const community = one(shown, 'community');
  assert.equal(community.slot, undefined, '社區章不是會隨其他選章流動的 slot 成員');
  assert.equal(community.v, 8.35, '藍色社區章回到現在規則的第三行高度，不能被推高');
  for (const id of ['firstAid', 'lifesaving']) {
    const item = one(shown, id);
    assert.equal(item.slot.name, 'proposalSleeveL');
    assert.equal(item.slot.layer, 'row3');
  }
  for (const id of ['worldScout', 'natureChampions', 'plasticTide', 'goSolar']) {
    const item = one(shown, id);
    assert.equal(item.mount, 'l', `${id} 必須是左袖 WOSM 系列而非右袖章`);
  }
  assert.equal(one(shown, 'firstAid').art, '/badges/extra/rover_first_aid.webp', '樂行急救章保留相片所示的綠色方形圖案');

  const communityOnly = one(visible(placeFor(rules, structuredClone(outfit)), { community: true }, { invested: true }), 'community');
  assert.deepEqual([communityOnly.u, communityOnly.v], [community.u, community.v], '選取其他徽章不會推移社區章');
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

test('建議深資及樂行把童軍世界遺產章放在地球部落的左袖世界組織行，而非右袖', () => {
  const expectedLayer = { venture: 'row6', rover: 'row4' };
  for (const section of ['venture', 'rover']) {
    const rules = proposal(section);
    const heritage = rules.badges.find((item) => item.id === 'heritage');
    assert.ok(heritage, `${section} 必須提供童軍世界遺產章`);
    assert.equal(heritage.side, 'left');
    assert.equal(heritage.anchor.side, 'left');
    assert.equal(heritage.anchor.slot, 'proposalSleeveL');
    assert.equal(heritage.anchor.layer, expectedLayer[section]);
    assert.match(heritage.zh.place, /左袖.*地球部落/);

    const shown = visible(placeFor(rules, structuredClone(outfit)), { heritage: true }, { invested: true });
    assert.equal(one(shown, 'heritage').mount, 'l', `${section} 的世界遺產章不可再出現在右袖`);
    assert.equal(rules.badges.some((item) => item.anchor?.slot === 'sleeveR' && item.anchor?.layer === 'row'), false, `${section} 建議右袖不可保留世界組織／積極公民行`);
  }
});

test('建議深資用 p.25 的圓形深資急救章與有限下段相片組合；社區章保留並容許來源重疊', () => {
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
  const community = one(photo, 'community');
  assert.equal(community.v, 17.2, '滿袖時也保留深資社區章的固定來源位置');

  const communityOnly = one(visible(placeFor(rules, structuredClone(outfit)), { community: true }, { invested: true }), 'community');
  assert.deepEqual([communityOnly.u, communityOnly.v], [community.u, community.v], '其他來源章不可推移深資社區章');
  assert.equal(rules.badges.find((item) => item.id === 'community').hiddenBy, undefined, '來源重疊不能藉由 hiddenBy 把社區章刪除');
  assert.equal(rules.slots.proposalSleeveLCircles, undefined, '深資不可退回通用圓章蜂巢');
});

test('建議童軍的世界／積極公民圓章必須是兩行各四個，原始 3 cm 尺寸不縮放', () => {
  const rules = proposal('scout');
  const wosm = ['earthTribe', 'plasticTide', 'natureChampions', 'goSolar'];
  const citizen = ['citizenScam', 'citizenDrug', 'citizenChild', 'citizenEmergency'];
  const ids = [...wosm, ...citizen];
  const circles = visible(placeFor(rules, structuredClone(outfit)), allOn(rules), { invested: true, sash: false })
    .filter((item) => ids.includes(item.id));
  assert.equal(circles.length, 8);
  assert.ok(circles.every((item) => item.slot?.name === 'scoutSleeveLCircles'));
  assert.deepEqual(rules.slots.scoutSleeveLCircles.layers.map((layer) => [layer.id, layer.max, layer.cells]), [['wosm', 4, 4], ['citizen', 4, 4]]);
  assert.equal(rules.slots.scoutSleeveLCircles.honeycomb, undefined, '圓章不可再排成三行蜂巢');
  assert.ok(circles.every((item) => item.shape === 'circle' && item.w === 3 && item.h === 3), '圓章必須以圓形章面保留規則列明的 3 cm 尺寸');

  const rows = new Map();
  for (const item of circles) rows.set(item.slot.layer, [...(rows.get(item.slot.layer) ?? []), item]);
  assert.deepEqual([...rows.values()].map((row) => row.length), [4, 4], '世界章一行四個、積極公民一行四個');
  assert.ok(Math.max(...rows.get('wosm').map((item) => item.v)) < Math.min(...rows.get('citizen').map((item) => item.v)), '世界章行在積極公民行上方');
  for (const row of rows.values()) {
    assert.deepEqual([...row].sort((a, b) => a.u - b.u).map((item) => item.u), [-4.65, -1.55, 1.55, 4.65]);
  }
  assert.ok(circles.every((item) => item.v + item.h / 2 <= 20), '兩行原尺寸圓章可完整留在袖長內');
  assert.equal(physicalFit(rules, outfit, allOn(rules), { sash: false }).sleeve.some((item) => ids.includes(item.id)), false, '不可把剛好合身的兩行誤報成越界');
});

const sourceDiamondDistance = (x, y, radius) => {
  const horizontal = Math.abs(x);
  const vertical = Math.abs(y);
  if (horizontal + vertical <= radius) return 0;
  if (Math.abs(horizontal - vertical) <= radius) return (horizontal + vertical - radius) / Math.SQRT2;
  return Math.hypot(Math.max(0, horizontal - radius), vertical);
};

// The specialty art is a diamond on a transparent square canvas.  Test the
// visible diamond/circle shapes instead of treating their transparent canvas
// corners as a collision.  This follows the two source layouts independently.
const sourceShapesOverlap = (a, b) => {
  const aCircle = a.shape === 'circle';
  const bCircle = b.shape === 'circle';
  const dx = a.u - b.u;
  const dy = a.v - b.v;
  if (!aCircle && !bCircle) return Math.abs(dx) / (a.w / 4 + b.w / 4) + Math.abs(dy) / (a.h / 4 + b.h / 4) < 2 - 1e-9;
  if (aCircle && bCircle) return Math.hypot(dx, dy) < a.w / 2 + b.w / 2 - 1e-9;
  const [circle, diamond] = aCircle ? [a, b] : [b, a];
  return sourceDiamondDistance(circle.u - diamond.u, circle.v - diamond.v, diamond.w / 2) < circle.w / 2 - 1e-9;
};

function assertScoutSourceField(rules, { specialtySlot, specialtyCount, priorityCenters, priorityNote, communityOverlapIds = [] }) {
  const shown = visible(placeFor(rules, structuredClone(outfit)), allOn(rules), { invested: true, sash: false });
  const priority = ['airCrew', 'hkayp', 'seaBadge'].map((id) => one(shown, id));
  const community = one(shown, 'community');
  const specialties = shown.filter((item) => item.slot?.name === specialtySlot);

  assert.equal(priority.length, 3);
  assert.deepEqual(priority.map((item) => item.id), ['airCrew', 'hkayp', 'seaBadge'], '優先次序由 anchor rank 決定，不以螢幕左右排序取代');
  assert.deepEqual(priority.map((item) => [item.u, item.v]), priorityCenters, priorityNote);
  assert.ok(priority.every((item) => item.w === 5 && item.h === 5), '海／空／香港青年獎勵計劃章與普通童軍專科章同為 5 cm，不能縮小');
  assert.deepEqual([community.u, community.v, community.w, community.h], [0, 8.2, 4, 4], '社區參與章固定在來源位置，不能為專科章讓位而移動');
  assert.equal(specialties.length, specialtyCount);

  const expectedCommunityOverlap = new Set(communityOverlapIds);
  const actualCommunityOverlap = [];
  const field = [...priority, community, ...specialties];
  for (let i = 0; i < field.length; i++) {
    for (let j = i + 1; j < field.length; j += 1) {
      const [a, b] = [field[i], field[j]];
      if (!sourceShapesOverlap(a, b)) continue;
      const other = a.id === 'community' ? b : b.id === 'community' ? a : null;
      if (other && expectedCommunityOverlap.has(other.id)) {
        actualCommunityOverlap.push(other.id);
        continue;
      }
      assert.fail(`${a.id}/${b.id} 不可重疊`);
    }
  }
  assert.deepEqual(actualCommunityOverlap.sort(), [...expectedCommunityOverlap].sort(), '只有來源容許的建議專科章可覆蓋固定社區參與章');
}

test('目前童軍獨立按圖 4 排海／空／香港青年獎勵計劃、社區及七枚專科章，所有可見章均不重疊', () => {
  const rules = current('scout');
  const field = rules.slots.profL;
  assert.deepEqual(field.honeycomb.rows, [2, 3, 2], '圖 4 的普通專科區是社區章四周的七個位置');
  assert.equal(field.layers[0].max, 7, '目前圖的左袖沒有以重疊方式偽裝 18 個位置');
  assert.equal(field.honeycomb.preserveSize, true);
  assertScoutSourceField(rules, {
    specialtySlot: 'profL',
    specialtyCount: 7,
    priorityCenters: [[0, 2.8], [-2.55, 5.4], [2.55, 5.4]],
    priorityNote: '圖 4 的空章在頂部，香港青年獎勵計劃及海章在下方兩側。',
  });
});

test('建議童軍獨立按 p.22 相片排列優先三章及上推的十枚專科章；固定社區章容許被來源專科行覆蓋', () => {
  const rules = proposal('scout');
  const field = rules.slots.scoutSleeveL2;
  assert.deepEqual(field.honeycomb.rows, [2, 3, 2, 3]);
  assert.equal(field.honeycomb.preserveSize, true);
  assert.equal(field.fromShoulderCm, 2.9, '2323 專科字段必須以半格行距緊接第一行，不能再錯誤留出一整個社區章高度而向下推');
  assert.deepEqual(rules.slots.scoutSleeveL1.honeycomb.rows, [3], 'p.22 斜放的袖相已按袖軸校正：空、香港青年獎勵計劃、海是同一首行，而不是目前版的一上二下');
  assertScoutSourceField(rules, {
    specialtySlot: 'scoutSleeveL2',
    specialtyCount: 10,
    priorityCenters: [[-5.1, 2.8], [0, 2.8], [5.1, 2.8]],
    priorityNote: 'p.22 的斜置袖相校正後，空、香港青年獎勵計劃、海是同一首行。',
    communityOverlapIds: ['profInstructorBoulderer', 'profInstructorCampfireHost', 'profInstructorCommunicator'],
  });
});

test('建議童軍紅邊章帶只接收實際溢出章，沒有虛構來源群組；幼童軍左袖與黃邊帶採用原尺寸蜂巢', () => {
  const scout = proposal('scout');
  const scoutSash = scout.slots.scoutSleeveL2.sash;
  assert.equal(scoutSash.layout, 'photoClusters');
  assert.equal(scoutSash.max, 16);
  assert.equal(scoutSash.overflowOnly, true);
  assert.equal(scoutSash.sourceGroups, undefined, '不可把任意章 ID 宣稱為來源分類');
  assert.equal(scout.slots.scoutSleeveLCircles.sash.id, scoutSash.id, '兩個袖位只會共用同一條紅邊帶作真正溢出用途');

  const twelveProficiency = scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 12);
  const overState = Object.fromEntries(twelveProficiency.map((badge) => [badge.id, badge.choices ? (badge.choices.findLast((choice) => choice.art)?.id ?? 'none') : true]));
  const sashOutfit = { ...outfit, sash: true };
  assert.equal(sashActive(scout, sashOutfit, overState), true, '十二個專科章符合紅邊章帶資格');
  const overflow = visible(placeFor(scout, sashOutfit), overState, { invested: true, sash: true }).filter((item) => item.onSash);
  assert.equal(overflow.length, 2, '十個普通專科格應先保留在左袖，只有兩枚實際溢出才上帶');
  assert.ok(overflow.every((item) => item.w === 5 && item.h === 5 && item.sashGroup === undefined), '章帶保留原尺寸而不捏造來源類別');
  assert.deepEqual(overflow.map((item) => item.sashCluster), [0, 0], '相片可見的群組外觀只用作幾何，不代表徽章分類');

  // Validate the red-edged sash against p.23 on its own — not through a
  // merged current/proposal comparison.  Four selected overflow diamonds form
  // each compact 2×2 photographic cluster, in selected source order only.
  const twentySix = scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 26);
  const fullSashState = Object.fromEntries(twentySix.map((badge) => [badge.id, true]));
  const fullSash = visible(placeFor(scout, sashOutfit), fullSashState, { invested: true, sash: true })
    .filter((item) => item.onSash)
    .sort((a, b) => a.sashIndex - b.sashIndex);
  assert.equal(fullSash.length, 16, '十個留在來源袖位後，紅邊章帶按相片最多接收十六枚實際溢出章');
  assert.deepEqual(fullSash.map((item) => item.sashCluster), [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
  assert.deepEqual(fullSash.map((item) => [item.sashRow, item.sashColumn]), [[0, -0.5], [0, 0.5], [1, -0.5], [1, 0.5], [0, -0.5], [0, 0.5], [1, -0.5], [1, 0.5], [0, -0.5], [0, 0.5], [1, -0.5], [1, 0.5], [0, -0.5], [0, 0.5], [1, -0.5], [1, 0.5]], '每組保留 p.23 的二乘二緊密外觀');
  const scoutGeometry = sashLayout(layout('boy', 'scout'));
  const sourceSash = scout.slots.scoutSleeveL2.sash;
  for (const item of fullSash) {
    const dx = item.x - scoutGeometry.cTop;
    const dy = item.y - scoutGeometry.top;
    const along = dx * -Math.sin(scoutGeometry.theta) + dy * -Math.cos(scoutGeometry.theta);
    const across = dx * -Math.cos(scoutGeometry.theta) + dy * Math.sin(scoutGeometry.theta);
    const expectedAlong = sourceSash.firstCm + item.sashCluster * (2 * sourceSash.photoDiamondAlongCm + sourceSash.photoClusterGapCm) + item.sashRow * sourceSash.photoDiamondAlongCm;
    assert.ok(Math.abs(along - expectedAlong) < 0.02, `${item.id} 必須留在來源相片對應的章帶縱向群組位置`);
    assert.ok(Math.abs(across - item.sashColumn * sourceSash.photoDiamondAcrossCm) < 0.02, `${item.id} 必須留在來源相片對應的章帶橫向群組位置`);
    assert.deepEqual([item.w, item.h], [5, 5], '紅邊章帶不可把普通專科章縮小成章帶格');
  }

  const circleState = Object.fromEntries(['earthTribe', 'plasticTide', 'natureChampions', 'goSolar', 'citizenScam', 'citizenDrug', 'citizenChild', 'citizenEmergency'].map((id) => [id, true]));
  const circles = visible(placeFor(scout, structuredClone(outfit)), circleState, { invested: true, sash: false });
  assert.equal(circles.filter((item) => item.onSash).length, 0, '兩行仍有位置時不可把圓章搬上紅邊帶');

  const circleOverflowState = { citizenScam: true, citizenDrug: true, citizenChild: true, citizenEmergency: true, citizenGreen: true };
  const noSashOutfit = { ...outfit, sash: false };
  assert.equal(sashActive(scout, noSashOutfit, circleOverflowState), true, '第五枚積極公民圓章必須自動啟用紅邊章帶；不能要求使用者另外開帶而令它消失');
  assert.equal(sashActive(scout, noSashOutfit, { citizenScam: true }), false, '第一枚圓章仍留在左袖，不能錯誤啟用章帶');
  const circleOverflow = visible(placeFor(scout, noSashOutfit), circleOverflowState, { invested: true, sash: true });
  assert.equal(circleOverflow.filter((item) => item.slot?.name === 'scoutSleeveLCircles').length, 4, '前四枚積極公民圓章保留在左袖');
  const movedCircle = one(circleOverflow, 'citizenGreen');
  assert.equal(movedCircle.onSash, true, '第五枚積極公民圓章必須移到紅邊章帶而非省略');
  assert.deepEqual([movedCircle.w, movedCircle.h], [3, 3], '圓章在章帶亦保留原有尺寸');

  const allCitizenState = Object.fromEntries(['citizenScam', 'citizenDrug', 'citizenChild', 'citizenEmergency', 'citizenGreen', 'citizenEm', 'citizenNsa'].map((id) => [id, true]));
  assert.equal(sashActive(scout, noSashOutfit, allCitizenState), true, '七枚積極公民圓章時，超出的三枚都必須自動啟用紅邊章帶');
  const allCitizens = visible(placeFor(scout, noSashOutfit), allCitizenState, { invested: true, sash: true });
  assert.equal(allCitizens.filter((item) => item.slot?.name === 'scoutSleeveLCircles').length, 4, '來源左袖仍只保留前四枚積極公民章');
  assert.deepEqual(allCitizens.filter((item) => item.onSash).map((item) => item.id), ['citizenGreen', 'citizenEm', 'citizenNsa'], '第五至第七枚圓章不可省略，須按來源次序一併上紅邊章帶');

  // The supplied p.22 sleeve selection itself has three priority diamonds,
  // ten ordinary specialties and more than four Citizen circles.  Verify this
  // source-sized combination independently: all sleeve positions remain full,
  // while only the three excess circles auto-transfer to the red sash.
  const photoProficiencies = scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 10);
  const photoState = {
    ...Object.fromEntries(photoProficiencies.map((badge) => [badge.id, true])),
    ...allCitizenState,
  };
  const photoShown = visible(placeFor(scout, noSashOutfit), photoState, { invested: true, sash: sashActive(scout, noSashOutfit, photoState) });
  assert.equal(photoShown.filter((item) => item.slot?.name === 'scoutSleeveL2').length, 10, '相片的十枚普通專科章完整保留在建議左袖');
  assert.deepEqual(photoShown.filter((item) => item.onSash).map((item) => item.id), ['citizenGreen', 'citizenEm', 'citizenNsa'], '相片選擇中超過四枚的圓章必須自動上紅邊章帶');

  const cub = proposal('cub');
  const cubHoneycomb = cub.slots.proposalSleeveL.honeycomb;
  assert.deepEqual(cubHoneycomb, { origin: 'shoulder', rows: [4], spacingCm: 0.05, pitch: 0.75, topFirst: true, cellCm: 2.32, preserveSize: true, stagger: true, cellHCm: 2.6 });
  const cubCircles = cub.slots.proposalSleeveLCircles;
  assert.deepEqual(cubCircles.layers.map((layer) => [layer.id, layer.max, layer.cells, layer.cellCm]), [['wosm', 4, 4, 2.6], ['citizen', 4, 4, 2.6]]);
  const cubSash = cub.slots.proposalSleeveL.sash;
  assert.equal(cubSash.edge, 'yellow');
  assert.equal(cubSash.autoEquip, true);
  assert.equal(cubSash.layout, 'compactHoneycomb');
  assert.equal(cubCircles.sash.id, cubSash.id, '圓章與六角章只會共用同一條黃邊章帶');

  const allCub = allOn(cub);
  const cubOutfit = { ...outfit, sash: false };
  assert.equal(sashActive(cub, cubOutfit, allCub), true, '真正溢出時黃邊章帶自動出現');
  const cubShown = visible(placeFor(cub, cubOutfit), allCub, { invested: true, sash: true });
  const hexSleeve = cubShown.filter((item) => item.slot?.name === 'proposalSleeveL' && !item.onSash);
  const hexLayers = ['rowCore', 'act1', 'act2'];
  assert.deepEqual(hexLayers.map((layer) => hexSleeve.filter((item) => item.slot.layer === layer).length), [4, 4, 4]);
  const hexRow = (layer) => hexSleeve.filter((item) => item.slot.layer === layer).sort((a, b) => a.u - b.u);
  for (let i = 0; i < hexLayers.length; i++) {
    const items = hexRow(hexLayers[i]);
    for (let j = 1; j < items.length; j++) assert.ok(Math.abs(items[j].u - items[j - 1].u - 2.37) < 1e-9, '同一左袖六角行中心距離 = 原始闊度 + 0.05 cm');
    if (i) {
      assert.ok(Math.abs(items[0].v - hexRow(hexLayers[i - 1])[0].v - 2) < 1e-9, '相鄰左袖蜂巢行中心距離 = 原始高度的 3/4 + 0.05 cm');
      assert.ok(Math.abs(Math.abs(items[0].u - hexRow(hexLayers[i - 1])[0].u) - 1.185) < 1e-9, '相鄰六角行必須半格錯開');
    }
  }
  const circleSleeve = cubShown.filter((item) => item.slot?.name === 'proposalSleeveLCircles' && !item.onSash);
  const wosmRow = circleSleeve.filter((item) => item.slot.layer === 'wosm');
  const citizenRow = circleSleeve.filter((item) => item.slot.layer === 'citizen');
  assert.deepEqual([wosmRow.length, citizenRow.length], [4, 4]);
  assert.ok([...wosmRow, ...citizenRow].every((item) => item.shape === 'circle' && item.w === 2.6 && item.h === 2.6), '圓章維持圓形章面，按相片比例放大至 2.6 cm');
  assert.ok(Math.abs(wosmRow[0].v - 11.1) < 1e-9, '世界童軍組織圓章回到六角行下方的第四行高度');
  assert.ok(Math.abs(citizenRow[0].v - 13.8) < 1e-9, '積極公民圓章回到第五行，消除袖口前的過大留白');
  const lateOnly = { actSwimmer: 'gold' };
  assert.equal(sashActive(cub, cubOutfit, lateOnly), false, '只選一枚較後次序的興趣章不構成溢出');
  const late = visible(placeFor(cub, cubOutfit), lateOnly, { invested: true, sash: false }).find((item) => item.id === 'actSwimmer');
  assert.ok(late && !late.onSash && late.slot?.name === 'proposalSleeveL', '袖行分配必須按已選狀態，不能被未選較前章佔滿');

  const onYellowSash = cubShown.filter((item) => item.onSash);
  const geometry = sashLayout(layout('boy', 'cub'));
  assert.equal(onYellowSash.length, 16);
  for (const item of onYellowSash) {
    const dx = item.x - geometry.cTop;
    const dy = item.y - geometry.top;
    const along = dx * -Math.sin(geometry.theta) + dy * -Math.cos(geometry.theta);
    const across = dx * -Math.cos(geometry.theta) + dy * Math.sin(geometry.theta);
    assert.ok(along >= 9.9 && along <= 25.1, `${item.id} 必須在章帶長度範圍內`);
    assert.ok(Math.abs(across) + Math.max(item.w, item.h) / 2 <= geometry.full / 2, `${item.id} 必須完全留在黃邊章帶內`);
    assert.deepEqual([item.w, item.h], [2.32, 2.6]);
  }
});

test('三個支部的社區參與章保留各自的顏色、圓形章面及來源位置', () => {
  const expected = {
    scout: { art: '/badges/extra/scout_community.webp', v: 8.2 },
    venture: { art: '/badges/extra/venture_community.webp', v: 17.2 },
    rover: { art: '/badges/extra/rover_community.webp', v: 8.35 },
  };
  for (const [section, want] of Object.entries(expected)) {
    const rules = proposal(section);
    const badge = rules.badges.find((item) => item.id === 'community');
    assert.equal(badge.art.file, want.art, `${section} 必須保留自己的綠／紅／藍社參圖案`);
    assert.equal(badge.size.shape, 'circle', `${section} 社參章必須繪作圓形章面`);
    const item = one(visible(placeFor(rules, structuredClone(outfit)), { community: true }, { invested: true }), 'community');
    assert.equal(item.v, want.v, `${section} 社參章必須保留自己的來源位置`);
  }
});

test('童軍社區參與章按 P013/23 在現在及建議規則提供，固定在 8.2 cm 中心；只有建議來源行可覆蓋它', () => {
  for (const [mode, rules] of [['current', current('scout')], ['proposal', proposal('scout')]]) {
    const badge = rules.badges.find((item) => item.id === 'community');
    assert.ok(badge, '必須提供 Scout Community Involvement Badge 開關');
    assert.equal(badge.size.shape, 'circle');
    assert.deepEqual([badge.size.wCm, badge.size.hCm], [4, 4]);
    assert.ok(badge.sources.some((source) => source.ref === 'P013/23' && source.page === '6'));
    assert.ok(existsSync(new URL(`../public${badge.art.file}`, import.meta.url)), '社區參與章圖案必須已發佈');
    assert.equal(badge.anchor.fromShoulderCm, 6.2, '章頂離肩 6.2 cm，即章中心固定在 8.2 cm');
    assert.match(badge.zh.place, mode === 'current' ? /左袖.*中央空位/ : /左袖.*可與此章重疊/);
  }

  // Current Scout intentionally has seven real source positions, not the
  // obsolete full-sleeve 18-badge grid that collided with Community.
  const oldRules = current('scout');
  const full = visible(placeFor(oldRules, structuredClone(outfit)), allOn(oldRules), { invested: true });
  const community = one(full, 'community');
  const profs = full.filter((item) => item.slot?.name === 'profL');
  assert.equal(profs.length, 7, '目前版不可為湊成 18 個而令社參章與專科章重疊');
  assert.equal(community.v, 8.2);
  for (const parent of ['profServiceFirstAider', 'profServiceLifesaver']) {
    const paired = visible(placeFor(oldRules, structuredClone(outfit)), { [parent]: true, community: true }, { invested: true });
    assert.ok(paired.some((item) => item.id === parent), `${parent} 必須仍可與社參章一同顯示`);
    assert.ok(paired.some((item) => item.id === 'community'), '社參章必須保留固定中央位置，不因同時選章而被推移');
  }
});

test('比較側欄使用目前與建議規則的聯集，並露出建議幼童軍黃邊章帶控制', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /comparisonRules = null/, 'BadgesTab 必須可收到另一邊規則');
  assert.match(app, /new Map\(\[\.\.\.comparisonRules\.badges, \.\.\.rules\.badges\]/, '比較側欄必須合併兩套 badge availability');
  assert.match(app, /comparisonRules=\{badgePanelComparisonRules\}/, '比較模式必須把現在規則傳入右欄');
  assert.match(app, /badges\.sashCub/, '建議幼童軍黃邊章帶必須有明確右欄控制標籤');
});

test('領袖的現在及建議配置均不提供寰宇童軍章', () => {
  for (const rules of [current('leader'), proposal('leader')]) {
    assert.equal(rules.badges.some((item) => item.id === 'worldScout'), false);
    const shown = visible(placeFor(rules, structuredClone(outfit)), { worldScout: true }, { invested: true });
    assert.equal(shown.some((item) => item.id === 'worldScout'), false);
  }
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
    cub: /^(proposalSleeveL(?:Circles)?|proposalSleeveR)$/,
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
          assert.equal(badge.anchor.fromShoulderCm, 6.2, '童軍來源圖把綠色社區參與章置於優先章組下方的中央空位');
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
