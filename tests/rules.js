// Small direct checks of single rules. Run: node tests/rules.js
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const K = globalThis.K, assert = require('assert');
const S = K.newGame({ faction: 0, rivals: 1, size: 'small', seed: 5 }), P = S.players[0];
const c = K.found(S.units.find((u) => u.p === 0 && u.ty === 'founders')), flat = K.nb(c.x).filter((i) => K.isLand(i) && !K.ter(i).block);
// treasury split and its limit
const before = K.cityYield(c).y; assert(K.setRates(0, 0.6, 0.2)); const after = K.cityYield(c).y;
assert(after[2] > before[2] && after[3] < before[3]); assert(!K.setRates(0, 0.9, 0), 'above the charter limit'); assert(!K.setRates(0, 0.6, 0.5), 'more than everything');
// crowding causes unrest, and a hearth hall settles it
c.pop = 7; S.units = S.units.filter((u) => u.x !== c.x); K.setRates(0, 0.3, 0); assert.equal(K.cityYield(c).mood.total, -2); assert.equal(K.cityYield(c).y[1], 0);
c.b.push('hearth'); assert.equal(K.cityYield(c).mood.total, 0); assert(K.cityYield(c).y[1] > 0);
// roads cost one third
const w = K.spawn('warden', 0, c.x); const by = flat.find((i) => !K.unitsAt(i).length); S.road[by] = 1; K.move(w, by); assert.equal(w.mv, K.fullMv(w) - 1);
// the queue moves on by itself
c.q = null; K.enqueue(c, 'u:tender'); K.enqueue(c, 'u:warden'); c.lab = 26; S.players[1].war[0] = false; K.endTurn(); assert.equal(c.q, 'u:warden');
// locked tiles are worked first
const worst = K.ring(c.x, 2).filter((i) => i !== c.x && S.own[i] === c.id).sort((a, b) => K.tileYield(a, 0).reduce((x, y) => x + y) - K.tileYield(b, 0).reduce((x, y) => x + y))[0];
c.pop = 1; c.lock = [worst]; assert.deepEqual(K.worked(c), [worst]);
// packtrain, refit, charter, swap
const T = K.spawn('packtrain', 0, c.x); T.home = -1; const e = P.embers; assert(K.trade(T)); assert(P.embers > e && S.units.includes(T) && T.empty && !K.tradeHere(T), 'a Packtrain that has sold is empty, not gone');
K.kill ? K.kill(T) : S.units.splice(S.units.indexOf(T), 1);
P.techs.push('kilnwork', 'masonry', 'alloying'); P.embers = 500; const v = K.spawn('warden', 0, c.x); assert(K.doRefit(v)); assert.equal(v.ty, 'pikeguard');
assert(!K.setCharter(0, 'league')); assert(K.setCharter(0, 'crown')); assert.equal(P.turmoil, 2); assert.equal(K.cityYield(c).y[2], 0);
S.players[1].techs = ['starcharts']; S.players[1].op[0] = 10; assert(K.swap(0, 1)); assert(P.techs.includes('starcharts'));
// a town holds any number of its own units, an open tile only one fighter
{ const a = K.spawn('warden', 0, flat[0]), b = K.spawn('warden', 0, flat[1]); assert(K.unitsAt(c.x).some((u) => !K.U(u).civ), 'the town has a garrison');
  assert(K.reach(a).has(c.x) && K.move(a, c.x) && a.x === c.x, 'a second fighter can enter its own town'); assert(!K.roomFor(v, flat[1]) && K.roomFor(v, c.x)); S.units = S.units.filter((u) => u !== a && u !== b); }
// a fighter whose whole move is spent stepping onto a tile held by its own side squeezes past to the town beyond
{ const ok = (i) => K.isLand(i) && K.passable(0, i) && !K.cityAt(i) && !K.unitsAt(i).length && K.ter(i).mv === 1, mid = (x) => K.nb(x).filter((j) => K.nb(c.x).includes(j));
  const far = K.ring(c.x, 2).find((x) => K.dist(x, c.x) === 2 && ok(x) && mid(x).length && mid(x).every(ok)); assert(far != null, 'a tile two steps from the town');
  const a = K.spawn('warden', 0, far), hold = mid(far).map((j) => K.spawn('warden', 0, j)); a.mv = 1; hold.forEach((h) => { h.fort = true; });
  assert(K.reach(a).has(c.x), 'the town counts as within reach'); assert(!K.reach(a).has(hold[0].x), 'it cannot stop on the held tile');
  assert(K.move(a, c.x) && a.x === c.x && a.mv === 0, 'it passes its own people and enters the town'); assert(hold.every((h) => h.fort && mid(far).includes(h.x)), 'the ones it passed stay put');
  S.units = S.units.filter((u) => u !== a && !hold.includes(u)); }
// explore is a standing order: it carries on turn after turn, and an enemy coming near stops it
{ S.units = S.units.filter((u) => u.p === 0); const x = K.spawn('wayfarer', 0, c.x), count = () => P.seen.reduce((n, q) => n + q, 0), n0 = count();
  assert.equal(K.autoExplore(x), 'moved'); x.ex = true; const n1 = count(), at = x.x; assert(n1 > n0);
  K.endTurn(); K.endTurn(); assert(x.ex && x.x !== at && count() > n1, 'it kept exploring without new orders');
  const g = S.players.findIndex((q) => q.gloam), near = K.nb(x.x).find((i) => K.isLand(i) && !K.ter(i).block && !K.unitsAt(i).length && !K.cityAt(i)); const foe = K.spawn('shade', g, near);
  K.endTurn(); assert(!x.ex, 'an enemy next to it stops the exploring');
  // sleep lasts until an enemy comes near; hold lasts until the unit is moved
  S.units = S.units.filter((u) => u !== foe && u.p === 0); x.sleep = true; x.fort = true; K.endTurn(); assert(x.sleep && x.fort); K.spawn('shade', g, K.nb(x.x).find((i) => K.isLand(i) && !K.ter(i).block && !K.unitsAt(i).length && !K.cityAt(i))); K.endTurn(); assert(!S.units.includes(x) || !x.sleep, 'an enemy wakes a sleeper');
  S.units = S.units.filter((u) => u.p === 0); }
// research can aim at something further off: each discovery starts the next step, and a direct choice drops the aim
{ const P0 = S.players[0]; P0.techs = []; P0.cur = null; P0.goal = null;
  const way = K.pathTo(0, 'optics'); assert.equal(way[way.length - 1], 'optics'); assert(way.length > 4);
  way.forEach((t, k) => assert(K.TECHS[t].req.every((r) => way.indexOf(r) < k), t + ' comes after what it needs'));
  K.setGoal(0, 'optics'); assert.equal(P0.goal, 'optics'); assert.equal(P0.cur, way[0]);
  for (const step of way) { assert.equal(P0.cur, step); P0.prog = 9999; S.players[1].war[0] = false; K.endTurn(); assert(K.has(0, step), step); P0.prog = 0; }
  assert.equal(P0.goal, null); assert.equal(P0.cur, null);
  K.setGoal(0, 'guilds'); assert.equal(P0.cur, K.pathTo(0, 'guilds')[0]); K.setResearch(0, 'slingcraft'); assert.equal(P0.goal, null); assert.equal(P0.cur, 'slingcraft');
  K.setGoal(0, 'keelcraft'); assert.equal(P0.cur, 'keelcraft'); assert.equal(P0.goal, null); }
// the content tables hang together: eight discoveries to a tier, each needing only earlier tiers, each giving something
{ const T = K.TECHS, ks = Object.keys(T), per = new Array(8).fill(0); ks.forEach((k) => per[T[k].tier]++); assert.deepEqual(per, new Array(8).fill(8));
  for (const k of ks) { assert(T[k].req.length <= 2 && T[k].req.every((r) => T[r] && T[r].tier < T[k].tier), k + ' needs only earlier tiers'); assert(K.unlocks(k).length || T[k].d, k + ' gives something'); assert(T[k].tier === 7 || ks.some((x) => T[x].req.includes(k)), k + ' leads somewhere'); }
  for (const tab of [K.UNITS, K.BUILDINGS, K.WORKS, K.IMPROVE, K.CHARTERS]) for (const k in tab) assert(!tab[k].tech || T[tab[k].tech], k + ' names a real discovery');
  assert.equal(Object.values(K.UNITS).filter((u) => !u.gloam && !u.only).length, 28); assert.equal(Object.values(K.BUILDINGS).filter((b) => !b.only).length, 21); assert.equal(Object.values(K.UNITS).filter((u) => u.only).length, 8); assert.equal(Object.values(K.BUILDINGS).filter((b) => b.only).length, 8); assert.equal(Object.keys(K.WORKS).length, 21); }
// ships keep to the water and need a town on the coast; fliers cross land and water; rafts are weak
{ S.units = S.units.filter((u) => u.p === 0 && K.U(u).civ); const P0 = S.players[0]; P0.techs = Object.keys(K.TECHS); K.dirty();
  const free = flat.filter((i) => !K.unitsAt(i).length), sea = free[0], land = free[1], was = S.t[sea]; assert(!K.coastal(c) && !K.canBuild(c, 'u:' + K.mine(0, 'u', 'wavecutter')) && !K.canBuild(c, 'b:' + K.mine(0, 'b', 'dock')), 'no ships inland');
  S.t[sea] = 1; { assert(K.coastal(c) && K.canBuild(c, 'u:' + K.mine(0, 'u', 'wavecutter')) && K.canBuild(c, 'b:' + K.mine(0, 'b', 'dock'))); const b = K.spawn('wavecutter', 0, c.x); assert(K.canEnter(b, sea) && !K.canEnter(b, land) && K.canEnter(b, c.x)); assert(K.move(b, sea) && b.x === sea);
    const raft = K.spawn('warden', 0, sea); assert(K.strength(b, true) / 14 > (K.strength(raft, true) / 10) * 1.5, 'a ship fights at full strength on water, a raft does not'); S.units = S.units.filter((u) => u !== b && u !== raft); S.t[sea] = was; }
  const k = K.spawn('kite', 0, c.x), far = K.ring(c.x, 5).find((i) => K.dist(i, c.x) === 5 && !K.ter(i).block && !K.unitsAt(i).length && !K.cityAt(i)); assert(K.reach(k).has(far), 'a kite covers five tiles of any ground'); assert(K.ring(c.x, 9).every((i) => !K.ter(i).block || !K.canEnter(k, i)), 'but not the peaks');
  S.units = S.units.filter((u) => u !== k); }
// a defender's shield, a blade against the Gloam, and a refit that follows the whole line
{ const g = S.players.findIndex((q) => q.gloam), spot = flat.filter((i) => !K.unitsAt(i).length), a = K.spawn('hearthguard', 0, spot[0]), b = K.spawn('emberblade', 0, spot[1]), foe = K.spawn('shade', g, spot[0]), man = K.spawn('warden', 1, spot[0]);
  assert(K.strength(a, true) >= K.strength(a, false) * 1.49, 'a shield counts when defending');
  assert(Math.abs(K.strength(b, false, foe) / K.strength(b, false, man) - 1.5) < 0.01, 'bane'); S.units = S.units.filter((u) => u !== foe && u !== man);
  const P0 = S.players[0]; P0.embers = 2000; const sl = K.spawn('slinger', 0, c.x); assert.equal(K.refit(sl).to, 'sunlance'); P0.techs = P0.techs.filter((t) => t !== 'focusedfire'); assert.equal(K.refit(sl).to, 'stormglass'); P0.techs = P0.techs.filter((t) => t !== 'bowyery'); assert.equal(K.refit(sl).to, 'stormglass', 'a gap in the line is skipped');
  S.units = S.units.filter((u) => u !== a && u !== b && u !== sl); }
// great works reach every town, and buildings add up
{ const P0 = S.players[0]; c.pop = 3; const m0 = K.cityYield(c).mood.total, y0 = K.cityYield(c).y, d0 = K.cityStrength(c), r0 = K.lightRadius(c), free0 = K.upkeep(0) - 0;
  S.works.choir = c.id; S.works.kilns = c.id; S.works.wardstones = c.id; S.works.stair = c.id; K.dirty();
  assert.equal(K.cityYield(c).mood.total, m0 + 2); assert(K.cityYield(c).y[1] >= y0[1] + 2); assert.equal(K.cityStrength(c), d0 + 6); assert.equal(K.lightRadius(c), r0 + 1);
  c.b.push('bastion'); assert.equal(K.cityStrength(c), d0 + 22); c.b.pop(); delete S.works.choir; delete S.works.kilns; delete S.works.wardstones; delete S.works.stair; K.dirty();
  assert.equal(K.jobTurns('road', 0), 1); P0.techs = P0.techs.filter((t) => t !== 'roadcraft'); assert.equal(K.jobTurns('road', 0), 2); }
// an envoy is received in a foreign town, and brings a discovery home
{ const P0 = S.players[0], Q = S.players[1]; P0.techs = ['terracing']; Q.techs = ['terracing', 'herding', 'kilnwork']; P0.war[1] = Q.war[0] = false; K.dirty();
  let d = S.cities.find((t) => t.p === 1); if (!d) { const f = S.units.find((u) => u.p === 1 && u.ty === 'founders'); d = f && K.found(f); }
  assert(d, 'the other people has a town'); { const at = K.nb(d.x).find((i) => K.isLand(i) && !K.ter(i).block), e = K.spawn('envoy', 0, at), op = Q.op[0]; assert(K.parleyHere(e)); assert(K.parley(e)); assert(P0.techs.length === 2 && Q.op[0] > op && !S.units.includes(e)); } }
// an old save still loads
const old = JSON.parse(JSON.stringify(S)); old.v = 1; delete old.road; delete old.river; old.players.forEach((p) => { delete p.ch; delete p.rate; delete p.turmoil; }); old.cities.forEach((d) => { delete d.queue; delete d.lock; }); old.units.forEach((u) => (u.mv = 1));
K.load(old); K.endTurn(); assert.equal(K.get().v, 2);
console.log('single-rule checks passed');
