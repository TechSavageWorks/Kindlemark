// Checks added by the full review: each people's own unit and building, coalmaking, joining a town, wrecking improvements,
// garrisons, the Gloam's numbers, moves that end where they were promised, ways past other people's units, and elimination.
// Run: node tests/review.js
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const K = globalThis.K, assert = require('assert');
const fresh = (o = {}) => { const S = K.newGame({ faction: 0, rivals: 2, size: 'standard', seed: 31, level: 'steady', ...o }); return S; };
const learnAll = (S, p) => { S.players[p].techs = Object.keys(K.TECHS); K.dirty(); };
const town = (S, p) => K.found(S.units.find((u) => u.p === p && u.ty === 'founders'));

// --- each people has one unit and one building of its own, in place of a common one
for (let f = 0; f < K.FACTIONS.length; f++) {
  const S = fresh({ faction: f, foes: [(f + 1) % 8, (f + 2) % 8] }), key = K.FACTIONS[f].key, c = town(S, 0), rival = town(S, 1); learnAll(S, 0); learnAll(S, 1);
  const ownU = Object.keys(K.UNITS).filter((k) => K.UNITS[k].only === key), ownB = Object.keys(K.BUILDINGS).filter((k) => K.BUILDINGS[k].only === key);
  assert(ownU.length === 1 && ownB.length === 1, key + ' has one unit and one building of its own');
  const u = K.UNITS[ownU[0]], b = K.BUILDINGS[ownB[0]];
  assert(K.UNITS[u.for] && K.UNITS[u.for].tech === u.tech && K.BUILDINGS[b.for] && K.BUILDINGS[b.for].tech === b.tech, key + ': own makes come with the same discovery as what they replace');
  const coast = (k) => (K.UNITS[k]?.sea || K.BUILDINGS[k]?.coast) && !K.coastal(c);
  if (!coast(ownU[0])) { assert(K.canBuild(c, 'u:' + ownU[0]), key + ' can make its ' + u.name); assert(!K.canBuild(c, 'u:' + u.for), key + ' does not make the common ' + u.for); }
  if (!coast(ownB[0])) { assert(K.canBuild(c, 'b:' + ownB[0]), key + ' can raise its ' + b.name); assert(!K.canBuild(c, 'b:' + b.for), key + ' does not raise the common ' + b.for); }
  assert(!K.canBuild(rival, 'u:' + ownU[0]) && !K.canBuild(rival, 'b:' + ownB[0]), 'nobody else can make them');
  assert.equal(K.mine(0, 'u', u.for), ownU[0]); assert.equal(K.mine(1, 'u', u.for), u.for);
  // the building does what the common one does, and the common one cannot be raised beside it
  c.b.push(ownB[0]); assert(K.hasB(c, b.for) && !K.canBuild(c, 'b:' + ownB[0])); c.p = 1; assert(!K.canBuild(c, 'b:' + b.for), 'a captured town keeps it, and the new owner cannot double it'); c.p = 0;
  // research cards list a people's own makes and leave out what they replace
  const names = K.unlocks(u.tech, 0).map((o) => o.key); assert(names.includes(ownU[0]) && !names.includes(u.for), 'unlock list for ' + key);
  assert(!K.unlocks(u.tech, 1).some((o) => o.key === ownU[0]));
  // refits lead into and out of a people's own unit
  const up = Object.keys(K.UPGRADE).find((k) => K.UPGRADE[k] === u.for);
  if (up) { S.players[0].techs = S.players[0].techs.filter((t) => { for (let k = K.UPGRADE[u.for]; k; k = K.UPGRADE[k]) if (K.UNITS[k].tech === t) return false; return true; }); K.dirty(); const v = K.spawn(up, 0, c.x); assert.equal(K.refit(v).to, ownU[0], up + ' refits to ' + ownU[0]); learnAll(S, 0); }
  if (K.UPGRADE[u.for]) { const v = K.spawn(ownU[0], 0, c.x); const r = K.refit(v); assert(r && K.UNITS[r.to] && r.to !== ownU[0], ownU[0] + ' can be refitted onward'); }
}
{ // a Brake stalker is not slowed by rough ground
  const S = fresh({ faction: 7 }), c = town(S, 0), g = [...S.own.keys()].find((i) => K.ter(i).key === 'grove' && K.nb(i).some((j) => K.isLand(j) && !K.ter(j).block && !K.cityAt(j) && !S.road[j]));
  if (g != null) { const from = K.nb(g).find((j) => K.isLand(j) && !K.ter(j).block && !K.cityAt(j) && !S.road[j]); S.units = []; const a = K.spawn('stalker', 0, from), b = K.spawn('warden', 0, from); K.move(a, g); assert.equal(a.mv, K.fullMv(a) - K.MV, 'a stalker crosses a grove at the open-ground price'); S.units = [b]; K.move(b, g); assert.equal(b.mv, K.fullMv(b) - 2 * K.MV); }
}

// --- coalmaking turns labor into embers and builds nothing
{ const S = fresh(), c = town(S, 0); K.setBuild(c, 'u:warden'); const a = K.cityYield(c).y; assert(K.canBuild(c, 'x:coal')); K.setBuild(c, 'x:coal'); const b = K.cityYield(c).y;
  assert.equal(b[1], 0); assert(Math.abs(b[3] - (a[3] + a[1] * 0.5)) < 0.11, 'half the labor comes out as embers'); assert.equal(K.buyCost(c), 0); assert(!K.buy(c));
  const lab = c.lab, n = S.units.length; for (let k = 0; k < 5; k++) K.endTurn(); assert.equal(c.q, 'x:coal'); assert.equal(c.lab, lab); assert(K.item('x:coal', 0).name);
  K.enqueue(c, 'u:warden'); assert.equal(c.q, 'u:warden', 'choosing real work replaces coalmaking'); }

// --- Founders can join a town
{ const S = fresh(), c = town(S, 0), f = K.spawn('founders', 0, c.x); assert(K.joinHere(f) === c); assert(K.join(f)); assert.equal(c.pop, 2); assert(!S.units.includes(f));
  const g = K.spawn('founders', 0, K.nb(c.x).find((i) => K.isLand(i))); assert(!K.joinHere(g) && !K.join(g), 'only inside one of your own towns'); c.pop = K.popCap(c); g.x = c.x; assert(!K.joinHere(g), 'a full town has no room'); }

// --- a fighting unit can wreck an enemy's improvement, then its road
{ const S = fresh(), c = town(S, 0), d = town(S, 1), i = K.nb(d.x).find((j) => K.isLand(j) && !K.ter(j).block && S.own[j] === d.id); S.units = S.units.filter((u) => u.ty === 'founders');
  S.im[i] = 'terrace'; S.road[i] = 1; const w = K.spawn('warden', 0, i); assert(!K.pillageHere(w), 'not in peacetime'); K.declare(0, 1); const e = S.players[0].embers;
  assert.equal(K.pillageHere(w).k, 'terrace'); assert(K.pillage(w)); assert(S.im[i] == null && S.road[i] === 1 && w.mv === 0 && S.players[0].embers === e + 4); assert(!K.pillage(w), 'it takes the rest of the turn');
  w.mv = 6; assert.equal(K.pillageHere(w).k, 'road'); K.pillage(w); assert(!S.road[i]); w.mv = 6; assert(!K.pillageHere(w));
  const t = K.spawn('tender', 0, i); assert(!K.pillageHere(t), 'working people wreck nothing'); }

// --- a town's garrison counts for what it would really be worth defending
{ const S = fresh(), c = town(S, 0); S.units = S.units.filter((u) => u.ty === 'founders'); const bare = K.cityStrength(c), w = K.spawn('warden', 0, c.x), one = K.cityStrength(c);
  assert(one > bare + 4); w.fort = true; const dug = K.cityStrength(c); assert(dug > one, 'fortifying in a town raises its defense'); w.hp = 40; assert(K.cityStrength(c) < dug, 'a hurt garrison defends worse'); w.hp = 100;
  S.players[0].techs.push('shieldcraft'); const h = K.spawn('hearthguard', 0, c.x); h.fort = true; assert(K.cityStrength(c) > dug, 'a shield unit is the better garrison');
  S.units = S.units.filter((u) => u.ty === 'founders'); const empty = K.cityStrength(c); K.spawn('kite', 0, c.x); assert.equal(K.cityStrength(c), empty, 'a kite overhead is no garrison'); }

// --- the Gloam pays no upkeep, so it can gather
{ const S = fresh(), g = S.players.findIndex((p) => p.gloam); assert.equal(K.upkeep(g), 0); town(S, 0); town(S, 1); town(S, 2); let most = 0; for (let k = 0; k < 150 && !S.over; k++) { K.endTurn(); most = Math.max(most, S.units.filter((u) => u.p === g).length); } assert(most >= 5, 'the Gloam gathered ' + most); }

// --- every tile offered as reachable is where the unit ends up
{ let n = 0; for (const seed of [3, 8, 21]) { const S = fresh({ seed }); town(S, 0); S.players[0].techs.push('keelcraft'); K.dirty();
    for (const u of S.units.filter((u) => u.p === 0)) for (const i of K.reach(u)) { const x = u.x, mv = u.mv, f = S.f[i]; if (f === 'ruin') continue; assert(K.move(u, i) && u.x === i, `${u.ty} offered ${i} from ${x} but stopped at ${u.x}`); u.x = x; u.mv = mv; n++; } }
  assert(n > 60); }

// --- another people's unit in a narrow way is a delay, not the end of the road
{ const S = fresh(), c = town(S, 0), u = S.units.find((v) => v.p === 0 && v.ty === 'warden'); let goal = null, way = null;
  for (const i of S.own.keys()) { if (!K.isLand(i) || K.ter(i).block || K.dist(i, u.x) < 4 || K.dist(i, u.x) > 7) continue; const p = K.path(u, i); if (p && p.length >= 4) { goal = i; way = p; break; } }
  assert(way); const mid = way[1]; S.units = S.units.filter((v) => v.p === 0); const other = K.spawn('warden', 1, mid);
  const p2 = K.path(u, goal); assert(p2, 'there is still a way'); K.move(u, goal); assert(u.x !== mid && !S.units.some((v) => v !== u && v.x === u.x && v.p !== 0), 'and nobody is walked through'); }

// --- a people with no town and no Founders is out, however that came about
{ const S = fresh({ rivals: 1 }), c = town(S, 0); S.units = S.units.filter((u) => u.p !== 1 || u.ty === 'founders'); const f = S.units.find((u) => u.p === 1), w = K.spawn('warden', 0, K.nb(f.x).find((i) => K.isLand(i) && !K.ter(i).block)) ; K.declare(0, 1); w.mv = 6;
  assert(K.attack(w, f.x)); assert(!S.players[1].alive && S.over && S.over.how === 'conquest' && S.over.p === 0, 'losing the last Founders in the field ends that people'); }
{ const S = fresh({ rivals: 2 }); town(S, 1); town(S, 2); S.units = S.units.filter((u) => u.p !== 0 || u.ty !== 'founders'); K.endTurn(); assert(S.over && S.over.p !== 0, 'a player with no town and no Founders has lost'); }

// --- the forecast for a strike on unarmed people is what happens
{ const S = fresh(), c = town(S, 0); S.units = []; const i = K.nb(c.x).filter((j) => K.isLand(j) && !K.ter(j).block)[0], j = K.ring(i, 2).find((q) => K.dist(q, i) === 2 && K.isLand(q) && !K.ter(q).block && !K.cityAt(q));
  S.players[0].techs.push('slingcraft'); const a = K.spawn('slinger', 0, j ?? c.x), t = K.spawn('tender', 1, i); K.declare(0, 1); const f = K.forecast(a, i); assert(f && f.deal === 60); K.attack(a, i); assert.equal(t.hp, 40); }

// --- sunken archives: every kind of find works, for fighters and for working people
{ const S = fresh(), c = town(S, 0), seen = new Set(); K.emit = (k, e) => { if (k === 'log') seen.add(e.msg.replace(/\d+/g, 'N').slice(0, 28)); };
  const spots = [...S.own.keys()].filter((i) => K.isLand(i) && !K.ter(i).block && !K.cityAt(i)); S.turn = 30;
  for (let n = 0; n < 400; n++) { const i = spots[n % spots.length]; S.units = S.units.filter((u) => u.p === 0 && u.ty === 'founders'); const u = K.spawn(n % 3 ? 'warden' : 'tender', 0, K.nb(i).find((j) => K.isLand(j) && !K.ter(j).block && !K.cityAt(j)) ?? i); if (u.x === i) continue; S.f[i] = 'ruin'; u.mv = 6; K.move(u, i); if (u.x === i) assert(S.f[i] !== 'ruin'); }
  K.emit = () => {}; assert(seen.size >= 7, 'kinds of find seen: ' + [...seen].join(' | ')); assert(S.units.every((u) => u.hp > 0)); }

// --- once everything is known, insight is not wasted
{ const S = fresh(), c = town(S, 0); learnAll(S, 0); const P = S.players[0]; P.cur = null; const inc = K.income(0); assert.equal(inc.insight, 0); const e = P.embers; K.endTurn(); assert(P.embers > e && P.prog === 0, 'insight became embers'); }

// --- computer peoples and stewards do not make units nobody wants, and computer Packtrains trade
{ const S = K.newGame({ faction: 0, rivals: 3, size: 'standard', seed: 5, level: 'steady', spectate: true }); let sold = 0; K.emit = (k, e) => { if (k === 'log' && /Packtrain traded/.test(e.msg)) sold++; };
  for (let k = 0; k < 200 && !S.over; k++) K.endTurn(); K.emit = () => {};
  for (const P of S.players) if (!P.gloam && P.alive) { const n = S.units.filter((u) => u.p === P.id).length, t = S.cities.filter((c) => c.p === P.id).length; assert(n <= 12 + t * 6, `${K.fac(P.id).name} keeps ${n} units for ${t} towns`); assert(!S.units.some((u) => u.p === P.id && u.ty === 'wayfarer' && S.units.filter((v) => v.p === P.id && v.ty === 'wayfarer').length > 3), 'no crowd of idle Wayfarers'); }
  assert(sold > 0, 'computer Packtrains traded'); console.log('  200 turns:', S.players.filter((p) => !p.gloam).map((P) => `${K.fac(P.id).key} ${S.cities.filter((c) => c.p === P.id).length}t ${S.units.filter((u) => u.p === P.id).length}u`).join(', '), '| gloam', S.units.filter((u) => S.players[u.p].gloam).length, '| trades', sold); }
console.log('review checks passed');
