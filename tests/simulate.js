// Plays whole computer-only games and checks the rules never break. Run: node tests/simulate.js [games] [first game]
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const K = globalThis.K, games = +process.argv[2] || 12, first = +process.argv[3] || 1, assert = require('assert'), tally = {}, sizes = ['small', 'standard', 'large'];
for (let g = first; g < first + games; g++) {
  const size = sizes[g % 3], t0 = Date.now();
  let S = K.newGame({ faction: g % K.FACTIONS.length, rivals: g % 5 === 0 ? 1 : Math.min(K.RIVALS[size], 3 + (g % 3)), size, level: 'steady', seed: g * 7919, spectate: true });
  let wars = 0; const calm = { n: 0, bad: 0 }; K.emit = (k, e) => { if (k === 'log' && /declared war/.test(e.msg)) wars++; };
  while (!S.over) {
    K.endTurn();
    if (S.turn === 60) { K.load(JSON.parse(JSON.stringify(S))); S = K.get(); K.dirty(); }  // saves must survive a round trip
    const spots = new Set();
    for (const u of S.units) {
      const key = u.x + (K.U(u).civ ? 'c' : 'm'); assert(!spots.has(key) || K.cityAt(u.x), `two units share ${key} outside a town`); spots.add(key);
      assert(u.hp > 0 && u.hp <= 100, 'unit hp ' + u.hp); assert(!K.ter(u.x).block, 'unit on a peak'); assert(S.players[u.p].alive, 'unit of a fallen people');
      const c = K.cityAt(u.x); assert(!c || c.p === u.p, 'unit inside a foreign town');
      if (K.U(u).sea) assert(K.ter(u.x).water || c, 'ship on dry land'); else if (K.ter(u.x).water && !K.U(u).fly) assert(K.has(u.p, 'keelcraft'), 'raft without keelcraft');
    }
    for (const c of S.cities) { assert(c.pop >= 1 && c.hp > 0 && Number.isFinite(c.food + c.lab), 'town state'); assert(S.own[c.x] === c.id, 'town owns its tile'); }
    for (const P of S.players) assert(P.rate.study >= 0 && P.rate.feast >= 0 && P.rate.study + P.rate.feast <= 1.001 && P.rate.study <= K.CHARTERS[P.ch].max + 0.001, 'rates');
    if (S.turn % 10 === 0) for (const c of S.cities) { calm.n++; if (K.cityYield(c).mood.total < 0) calm.bad++; }
    for (const P of S.players) assert(Number.isFinite(P.embers) && P.embers >= 0, 'embers ' + P.embers);
  }
  tally[S.over.how] = (tally[S.over.how] || 0) + 1;
  console.log(`game ${g} ${size}: ${S.over.how} by ${K.fac(S.over.p).name}, turn ${S.over.turn}, wars ${wars}, roads ${S.road.filter(Boolean).length}, unrest ${Math.round((calm.bad / calm.n) * 100)}%, ${Date.now() - t0} ms |`,
    S.players.filter((p) => !p.gloam).map((p) => `${K.fac(p.id).key} ${S.cities.filter((c) => c.p === p.id).length}t ${p.techs.length}k ${Math.round(K.lightShare(p.id) * 100)}%`).join(', '));
}
console.log('all rules checks passed', tally);
