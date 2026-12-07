// 新建議規則的獨立佩戴排法回歸測試 — 2026-12-07 · © SCOUT SYSTEM
//
// 現在（Figure 1）保留鎖定資料；建議（Figure 2）用自己的 slot／anchor。
// 不可為了塞進同一行而把不同尺寸的右袖章縮小，也不可把服務年星拆成直行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { placeFor, visible, sashActive } from '../src/three/badgeLayout.js';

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

test('建議樂行的社區參與、ATAS、急救與拯溺章均可顯示', () => {
  const rules = proposal('rover');
  const state = { community: true, firstAid: true, lifesaving: true, atas: true };
  const shown = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
  for (const id of Object.keys(state)) assert.ok(shown.some((p) => p.id === id), `${id} 不可被 proposal 行容量錯誤隱藏`);
  // V3 建議把急救／拯溺移到第三行；社區參與章必須隨之直接接在其下，
  // 不可沿用舊座標而壓住第三行。
  const oldState = { ...state, airCrew: 'advanced', hkayp: 'gold', helmsman: true };
  const oldCommunity = visible(placeFor(current('rover'), structuredClone(outfit)), oldState, { invested: true }).find((p) => p.id === 'community');
  const newCommunity = shown.find((p) => p.id === 'community');
  assert.ok(newCommunity.v > oldCommunity.v, '建議社區參與章必須移到新第三行急救／拯溺章下方');
  for (const id of ['firstAid', 'lifesaving']) {
    const badge = one(shown, id);
    assert.ok(newCommunity.v - newCommunity.h / 2 >= badge.v + badge.h / 2 + 0.79, `${id} 不可與建議社區參與章重疊`);
  }
  assert.deepEqual(rules.badges.find((b) => b.id === 'atas').anchor, current('rover').badges.find((b) => b.id === 'atas').anchor, 'ATAS 沒有在 V3 指定新位置，保留現在位置');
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

test('建議深資與樂行的機電先鋒／國家安全大使章與其他積極公民章同置右袖', () => {
  for (const section of ['venture', 'rover']) {
    const rules = proposal(section);
    const green = rules.badges.find((badge) => badge.id === 'citizenGreen');
    for (const [id, rank] of [['citizenEm', 12], ['citizenNsa', 13]]) {
      const badge = rules.badges.find((item) => item.id === id);
      const currentBadge = current(section).badges.find((item) => item.id === id);
      assert.deepEqual(badge.anchor, currentBadge.anchor, `${section}/${id} 沒有 V3 紅字移位，保留現在位置`);
      assert.equal(badge.anchor.slot, green.anchor.slot, `${section}/${id} 要與積極公民章同一右袖行`);
      assert.equal(badge.anchor.layer, green.anchor.layer, `${section}/${id} 要與積極公民章同一右袖行`);
      assert.equal(badge.anchor.rank, rank, `${section}/${id} 接在既有積極公民章後面`);
    }
  }
});

test('建議深資的社區參與章保留現在的實際左袖位置', () => {
  const state = { airCrew: 'advanced', seaBadge: 'helmsman', hkayp: 'gold', firstAid: true, lifesaving: true, community: true };
  const oldCommunity = visible(placeFor(current('venture'), structuredClone(outfit)), state, { invested: true }).find((p) => p.id === 'community');
  const newCommunity = visible(placeFor(proposal('venture'), structuredClone(outfit)), state, { invested: true }).find((p) => p.id === 'community');
  assert.ok(newCommunity, '社區參與章必須仍在建議深資制服上');
  assert.ok(Math.abs(oldCommunity.v - newCommunity.v) < 1e-9, 'V3 未指定社區參與章移位，不能因其他章改 slot 而被推到肩膊');
});

test('建議童軍第六、七行圓章各自上限四個：世界童軍與積極公民不可混成中間行', () => {
  const rules = proposal('scout');
  const wosm = ['earthTribe', 'plasticTide', 'natureChampions', 'goSolar'];
  const citizen = ['citizenScam', 'citizenDrug', 'citizenChild', 'citizenEmergency'];
  const ids = [...wosm, ...citizen];
  const state = Object.fromEntries(ids.map((id) => [id, true]));
  const circles = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true })
    .filter((item) => ids.includes(item.id))
    .sort((a, b) => a.v - b.v || a.u - b.u);
  assert.equal(circles.length, 8);
  assert.ok(circles.every((item) => item.slot?.name === 'scoutSleeveLCircles'), '圓章必須共用 proposal 專用行');
  assert.ok(circles.filter((item) => wosm.includes(item.id)).every((item) => item.slot.layer === 'wosm'), '第六行必須獨立為世界童軍組織章，最多四個');
  assert.ok(circles.filter((item) => citizen.includes(item.id)).every((item) => item.slot.layer === 'citizen'), '第七行必須獨立為積極公民章，最多四個');
  assert.deepEqual(rules.slots.scoutSleeveLCircles.layers.map((layer) => [layer.id, layer.max]), [['wosm', 4], ['citizen', 4]]);
  const wosmRow = circles.filter((item) => wosm.includes(item.id));
  const citizenRow = circles.filter((item) => citizen.includes(item.id));
  assert.equal(new Set(wosmRow.map((item) => item.v)).size, 1, '四枚世界童軍章必須同屬第六行');
  assert.equal(new Set(citizenRow.map((item) => item.v)).size, 1, '四枚積極公民章必須同屬第七行');
  assert.ok(wosmRow[0].v < citizenRow[0].v, '第六行必須在第七行上方');
  const face = { cuffSeam: 20 };
  for (const item of circles) assert.ok(item.v + item.h / 2 <= face.cuffSeam, `${item.id} 不可跌出袖口`);
});

test('建議童軍是無中央空隙的七行排列：第一行、四組專章、世界童軍、積極公民', () => {
  const rules = proposal('scout');
  const profByArea = (area) => rules.badges.filter((item) => item.group === 'proficiency' && item.area === area).slice(0, area === 'interest' ? 1 : 3);
  const state = {
    airCrew: 'elementary', seaBadge: 'boatswain', hkayp: 'bronze',
    ...Object.fromEntries(['instructor', 'service', 'pursuit', 'interest'].flatMap(profByArea).map((item) => [item.id, true])),
    earthTribe: true, plasticTide: true, natureChampions: true, goSolar: true,
    citizenScam: true, citizenDrug: true, citizenChild: true, citizenEmergency: true,
  };
  const shown = visible(placeFor(rules, structuredClone(outfit)), state, { invested: true });
  const row1 = shown.filter((item) => item.slot?.name === 'scoutSleeveL1');
  const rows2to5 = shown.filter((item) => item.slot?.name === 'scoutSleeveL2');
  const circles = shown.filter((item) => item.slot?.name === 'scoutSleeveLCircles');
  assert.equal(row1.length, 3, '第一行必須是海、空及香港青年獎勵計劃');
  assert.deepEqual(row1.sort((a, b) => a.u - b.u).map((item) => item.id), ['seaBadge', 'airCrew', 'hkayp'], '第一行必須依 V3 次序：海、空、香港青年獎勵計劃');
  assert.equal(rows2to5.length, 10, '第二至五行合共最多十枚專章');
  assert.equal(rules.slots.scoutSleeveL2.maxTotal, 10);
  assert.equal(rules.slots.scoutSleeveL2.honeycomb.layerRows, true);
  assert.deepEqual(rules.slots.scoutSleeveL2.layers.map((layer) => layer.id), ['instructor', 'service', 'pursuit', 'interest']);
  for (const area of ['instructor', 'service', 'pursuit', 'interest']) {
    const row = rows2to5.filter((item) => item.slot.layer === area);
    assert.ok(row.length, `${area} 必須保留自己的行`);
    assert.equal(new Set(row.map((item) => item.v)).size, 1, `${area} 不可與別組混行`);
  }
  const row1Bottom = Math.max(...row1.map((item) => item.v + item.h / 2));
  const row2Top = Math.min(...rows2to5.map((item) => item.v - item.h / 2));
  assert.ok(Math.abs(row2Top - row1Bottom) <= 0.01, `第二行必須貼住第一行（row 1 bottom ${row1Bottom}; row 2 top ${row2Top}）`);
  const profBottom = Math.max(...rows2to5.map((item) => item.v + item.h / 2));
  const circleTop = Math.min(...circles.map((item) => item.v - item.h / 2));
  assert.ok(Math.abs(circleTop - profBottom) <= 0.01, `第六行必須直接接第五行（proficiency bottom ${profBottom}; WOSM top ${circleTop}）`);
});

test('建議童軍恢復紅邊專章帶；建議幼童軍獨有黃邊章帶，核心章不會被移走', () => {
  const scout = proposal('scout');
  assert.deepEqual(scout.slots.scoutSleeveL2.sash, { max: 16, min: 12, edge: 'red' });
  const prof = scout.badges.filter((badge) => badge.group === 'proficiency').slice(0, 12);
  const scoutState = Object.fromEntries(prof.map((badge) => [badge.id, true]));
  const sashOutfit = { ...outfit, sash: true };
  assert.equal(sashActive(scout, sashOutfit, scoutState), true, '12 個童軍專章時建議版必須可戴專章帶');
  assert.equal(visible(placeFor(scout, sashOutfit), scoutState, { invested: true, sash: true }).filter((item) => item.onSash).length, 12);

  const cub = proposal('cub');
  assert.equal(cub.slots.proposalSleeveL.sash.edge, 'yellow');
  const cubState = { coreSkills: 'gold', actCamper: true, earthTribe: true };
  assert.equal(sashActive(cub, sashOutfit, cubState), true, '建議幼童軍有已選可上帶徽章時必須可戴黃邊章帶');
  const cubShown = visible(placeFor(cub, sashOutfit), cubState, { invested: true, sash: true });
  assert.ok(cubShown.some((item) => item.id === 'actCamper' && item.onSash), '興趣範疇章要上黃邊章帶');
  assert.ok(cubShown.some((item) => item.id === 'earthTribe' && item.onSash), '世界童軍組織章要上黃邊章帶');
  assert.ok(cubShown.some((item) => item.id === 'coreSkills' && !item.onSash), '核心範疇章必須留在左袖第一行');
});

test('童軍社區參與章按 P013/23／V3 圖 3 在左袖上半、菱形專章之前提供', () => {
  for (const rules of [current('scout'), proposal('scout')]) {
    const badge = rules.badges.find((item) => item.id === 'community');
    assert.ok(badge, '必須提供 Scout Community Involvement Badge 開關');
    assert.equal(badge.size.shape, 'circle');
    assert.deepEqual([badge.size.wCm, badge.size.hCm], [4, 4]);
    assert.ok(badge.sources.some((source) => source.ref === 'P013/23' && source.page === '6'));
    assert.ok(existsSync(new URL(`../public${badge.art.file}`, import.meta.url)), '社區參與章圖案必須已發佈');
    assert.match(badge.zh.place, /左袖.*菱形專章上方/);
    assert.equal(badge.anchor.fromShoulderCm, 5.5, 'V3 圖 3 的社區參與章在上半左袖，不可跌到袖口');
  }
  assert.deepEqual(proposal('scout').badges.find((item) => item.id === 'community').anchor, current('scout').badges.find((item) => item.id === 'community').anchor, '現在與建議依同一張 V3 圖 3 放置社區參與章');

  for (const [kind, rules, slot] of [['現在', current('scout'), 'profL'], ['建議', proposal('scout'), 'scoutSleeveL2']]) {
    const parent = rules.badges.find((item) => item.group === 'proficiency' && item.area === 'instructor');
    const paired = visible(placeFor(rules, structuredClone(outfit)), { [parent.id]: true, community: true }, { invested: true });
    const support = one(paired, parent.id);
    const community = one(paired, 'community');
    assert.equal(support.slot.name, slot);
    assert.ok(support.v - support.h / 2 >= community.v + community.h / 2 - 1e-9, `${kind} 專章必須直接在社參章下方，不可留下中央空位或壓住社參章`);
  }
});

test('樂行童軍社區參與章在 V3 圖 3 的固定第三行；建議版則接在第三行急救／拯溺下方', () => {
  const rover = current('rover').badges.find((item) => item.id === 'community');
  const newRover = proposal('rover').badges.find((item) => item.id === 'community');
  assert.equal(rover.anchor.fromShoulderCm, 10.6, '現在版不可因缺少上行而向肩膊補位');
  assert.equal(newRover.anchor.fromShoulderCm, 14.4, '建議版必須在新第三行急救／拯溺章下方，不能重疊');
  const state = { firstAid: true, lifesaving: true, community: true };
  const shown = visible(placeFor(proposal('rover'), structuredClone(outfit)), state, { invested: true });
  const community = one(shown, 'community');
  for (const id of ['firstAid', 'lifesaving']) {
    const badge = one(shown, id);
    assert.ok(community.v - community.h / 2 >= badge.v + badge.h / 2 + 0.79, `${id} 必須在樂行社參章上方`);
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
    venture: /^proposalSleeveL$/,
    rover: /^proposalSleeveL$/,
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
          assert.equal(badge.anchor.fromShoulderCm != null, true, `${section}/community 必須保留現在的實際位置，不可因新 slot 補位而上移`);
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
