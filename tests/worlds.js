// Checks for world settings, lakes, the eight peoples, the challenge levels and the old chronicle.
// Run: node tests/worlds.js
const assert = require('assert'), path = require('path');
for (const f of ['data', 'lore', 'engine', 'ai']) require(path.join(__dirname, '..', 'src', f + '.js'));
const K = globalThis.K, count = (S) => { const o = {}; S.t.forEach((t) => { const k = K.TERRAIN[t].key; o[k] = (o[k] || 0) + 1; }); return o; };
const make = (o) => K.newGame({ rivals: 3, size: 'standard', seed: 4242, spectate: true, ...o });

// the same number and settings make the same world, whoever leads it; a different setting makes a different one
{ const a = make({}).t.join(), b = make({ faction: 5 }).t.join(), c = make({ world: { wet: 2 } }).t.join(); assert.equal(a, b); assert.notEqual(a, c); }
// every setting pushes the land the way it says
{ const land = (S) => S.t.filter((t) => !K.TERRAIN[t].water).length, n = (w) => count(make({ world: w }));
  assert(land(make({ world: { land: 0 } })) < land(make({})) && land(make({})) < land(make({ world: { land: 2 } })), 'land');
  assert((n({ temp: 0 }).frost || 0) > (n({ temp: 2 }).frost || 0), 'warmth'); assert(n({ age: 0 }).peak > n({ age: 2 }).peak, 'ground');
  assert(n({ wet: 2 }).lake > n({ wet: 0 }).lake && (n({ wet: 2 }).grove || 0) > (n({ wet: 0 }).grove || 0) && n({ wet: 0 }).dune > (n({ wet: 2 }).dune || 0), 'rain');
  const finds = (w) => make({ world: w }).f.filter(Boolean).length; assert(finds({ finds: 0 }) < finds({}) && finds({}) < finds({ finds: 2 }), 'riches');
  const isles = (w) => { make({ world: w }); return K.landmasses().size.filter((s) => s >= 4).length; }; assert(isles({ shape: 0, land: 0 }) > isles({ shape: 2, land: 2 }), 'shape'); }
// lakes: fresh water inland, crossed by boats, no place for a fleet, and a river may end in one
{ let lakes = 0; for (let seed = 1; seed <= 8; seed++) { const S = make({ seed }), id = K.TERRAIN.findIndex((t) => t.key === 'lake');
    S.t.forEach((t, i) => { if (t !== id) return; lakes++; assert(K.nb(i).every((j) => K.isLand(j) || S.t[j] === id), 'a lake touches no sea'); assert(!S.f[i], 'nothing lies in a lake'); }); }
  assert(lakes > 30, 'worlds have lakes');
  const S = make({}), P = S.players[0], lake = S.t.findIndex((t) => K.TERRAIN[t].key === 'lake'), shore = K.nb(lake).find((i) => K.isLand(i) && !K.ter(i).block);
  const w = K.spawn('warden', 0, shore); P.techs = []; assert(!K.canEnter(w, lake), 'no crossing without boats'); P.techs = ['keelcraft']; assert(K.canEnter(w, lake));
  const f = K.spawn('founders', 0, shore); S.own.fill(-1); S.cities.length = 0; const c = K.found(f); if (c) assert(K.nb(c.x).some((i) => K.ter(i).water && !K.ter(i).lake) === K.coastal(c), 'only the sea makes a harbor'); }
// every size seats its full table of rivals, on any shape of world, and each people gets its gift and its story
{ for (const [size, n] of Object.entries(K.RIVALS)) for (let seed = 1; seed <= 6; seed++) for (const world of [{}, { shape: 0, land: 0 }, { shape: 2, land: 2 }]) {
    const S = K.newGame({ rivals: n, size, seed, world, faction: seed % K.FACTIONS.length }), real = S.players.filter((p) => !p.gloam);
    assert.equal(real.length, n + 1); assert.equal(new Set(real.map((p) => p.f)).size, n + 1, 'no people sits twice'); assert.equal(S.players[0].f, seed % K.FACTIONS.length);
    for (const p of real) { const g = K.FACTIONS[p.f].start; assert(S.units.some((u) => u.p === p.id && u.ty === 'founders')); assert.deepEqual(p.techs, g.tech ? [g.tech] : []); assert.equal(p.embers, 20 + (g.embers || 0)); assert.equal(S.units.filter((u) => u.p === p.id).length, 3 + (g.units || []).length); } }
  for (const f of K.FACTIONS) { const l = K.LORE.peoples[f.key]; assert(l && l.from && l.now && l.creed && l.kept, f.key + ' has a story'); const g = f.start, named = [g.tech && K.TECHS[g.tech].name, ...(g.units || []).map((t) => K.UNITS[t].name), g.embers && String(g.embers)].filter(Boolean); assert(named.every((w) => l.kept.includes(w)), f.key + ": the story of what it kept names its starting gift"); assert(f.towns.length >= 10 && (!f.start.tech || K.TECHS[f.start.tech].tier === 0)); }
  assert.equal(new Set(K.FACTIONS.flatMap((f) => f.towns)).size, K.FACTIONS.length * 10, 'town names are not shared'); assert.equal(new Set(K.FACTIONS.map((f) => f.color)).size, K.FACTIONS.length);
  assert.equal(K.LORE.pages.length, K.PAGES + 1); assert.equal(K.LORE.chapters.length, K.ERAS.length); for (const k of ['radiance', 'daystar', 'conquest', 'legacy', 'lost', 'fallen']) assert(K.LORE.endings[k].length); }
// traits: cheap buildings for the Cindral, cheap great works for the Auric, richer poor land for the Skarn, working woods for the Brakewood
{ const ix = (k) => K.FACTIONS.findIndex((f) => f.key === k), S = K.newGame({ faction: ix('cindral'), foes: [ix('auric'), ix('skarn'), ix('brake')], rivals: 3, seed: 9 });
  assert.deepEqual(S.players.slice(0, 4).map((p) => K.fac(p.id).key), ['cindral', 'auric', 'skarn', 'brake']);
  assert.equal(K.item('b:granary', 0).cost, Math.round(K.BUILDINGS.granary.cost * 0.8)); assert.equal(K.item('b:granary', 1).cost, K.BUILDINGS.granary.cost); assert.equal(K.item('w:cairn', 1).cost, Math.round(K.WORKS.cairn.cost * 0.8)); assert.equal(K.item('u:warden', 0).cost, K.UNITS.warden.cost);
  const tile = (k) => S.t.findIndex((t, i) => K.TERRAIN[t].key === k && !S.f[i] && S.river[i] < 0), st = tile('steppe'), gr = tile('grove');
  assert.equal(K.tileYield(st, 2)[0], K.tileYield(st, 0)[0] + 1); assert.equal(K.tileYield(gr, 3)[1], K.tileYield(gr, 0)[1] + 1); }
// the challenge sets how fast the computer peoples spread, and how much room they leave a player
{ const run = (level, turns) => { const S = K.newGame({ rivals: 3, size: 'standard', seed: 31, level, spectate: true }); for (let t = 0; t < turns && !S.over; t++) K.endTurn(); return K.get(); };
  const founded = (S) => S.players.filter((p) => !p.gloam).map((p) => p.named), most = (level) => Math.max(...founded(run(level, 70)));
  const g = most('gentle'), s = most('steady'), m = most('merciless'); assert(g <= K.LEVELS.gentle.towns && s <= K.LEVELS.steady.towns, 'no more towns than the level allows'); assert(g < s && s < m, `gentle ${g} < steady ${s} < merciless ${m}`);
  // a player who founds one town and then only passes: on Gentle nobody settles within 8 tiles of it
  for (const level of ['gentle', 'calm']) { const S = K.newGame({ rivals: 3, size: 'standard', seed: 31, level }), f = S.units.find((u) => u.p === 0 && u.ty === 'founders'), home = K.found(f); assert(home);
    for (let t = 0; t < 90 && !S.over; t++) K.endTurn();
    const near = K.get().cities.filter((c) => c.p !== 0 && K.dist(c.x, home.x) <= K.LEVELS[level].room); assert.equal(near.length, 0, level + ': a rival settled ' + near.map((c) => K.dist(c.x, home.x)) + ' tiles from the player'); }
  const S = K.newGame({ rivals: 1, seed: 3, level: 'gentle' }), f = S.units.find((u) => u.p === 0 && u.ty === 'founders'), c = K.found(f); assert(K.cityYield(c).mood.parts.some((p) => /Gentle/.test(p[0])), 'easier levels cheer the player');
  for (const k in K.LEVELS) for (const key of ['ai', 'towns', 'pace', 'room', 'war', 'you', 'cheer', 'gloam', 'd', 'name']) assert(K.LEVELS[k][key] != null, k + '.' + key); }
// pages of the old chronicle: one from each sunken archive, never more than can be found, and none for the Gloam
{ const S = K.newGame({ rivals: 1, seed: 12 }), got = []; K.emit = (k, e) => { if (k === 'page') got.push(e); };
  const u = S.units.find((v) => v.p === 0 && v.ty === 'wayfarer'), ruins = S.f.map((f, i) => (f === 'ruin' ? i : -1)).filter((i) => i >= 0); assert(ruins.length, 'this world has archives');
  S.f[u.x] = null; const to = K.nb(u.x).find((i) => K.canEnter(u, i) && !K.unitsAt(i).length); S.f[to] = 'ruin'; K.move(u, to);
  assert.deepEqual(got, [{ p: 0, n: 1 }]); assert.equal(S.players[0].pages, 1); assert.equal(S.f[to], null);
  S.players[0].pages = K.PAGES; S.f[u.x] = null; const back = K.nb(to).find((i) => K.canEnter(u, i) && !K.unitsAt(i).length); S.f[back] = 'ruin'; u.mv = 9; K.move(u, back); assert.equal(S.players[0].pages, K.PAGES, 'the last page is never found'); K.emit = () => {}; }
console.log('world, people, challenge and chronicle checks passed');
