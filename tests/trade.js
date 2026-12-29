// Checks of Packtrains: one load per trip, markets that need time between visits, and the automatic route.
// Run: node tests/trade.js
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const K = globalThis.K, assert = require('assert');
const S = K.newGame({ faction: 0, rivals: 1, size: 'standard', seed: 9, level: 'gentle' }), P = S.players[0];
const home = K.found(S.units.find((u) => u.p === 0 && u.ty === 'founders'));
// a second town of the player's, 5 to 8 tiles off and reachable on foot
const probe = K.spawn('packtrain', 0, home.x); probe.home = home.id;
const site = [...S.own.keys()].filter((i) => K.isLand(i) && !K.ter(i).block && K.dist(i, home.x) >= 5 && K.dist(i, home.x) <= 8 && K.path(probe, i)).find((i) => { const f = K.spawn('founders', 0, i); if (K.siteOk(i)) return true; S.units.splice(S.units.indexOf(f), 1); return false; });
assert(site != null, 'the test world has room for a second town');
const far = K.found(S.units.find((u) => u.ty === 'founders' && u.x === site)), T = probe;
S.units = S.units.filter((u) => u.p === 0 || u.ty === 'founders');          // nobody to wake it or fight it; the rival keeps its Founders, or it would be out of the game
const quiet = () => { S.units = S.units.filter((u) => u.p === 0 || u.ty === 'founders'); for (const q of S.players) if (q.id) { q.war[0] = false; P.war[q.id] = false; } };

// by hand: full price, then empty until it has been home, and the market pays less for a while
T.x = far.x; T.mv = 3; const t1 = K.tradeHere(T); assert(t1 && t1.c === far && t1.full, 'a fresh market pays full price');
const e0 = P.embers; assert(K.trade(T)); assert.equal(P.embers - e0, t1.n); assert(T.empty && S.units.includes(T) && T.mv === 0);
T.mv = 3; assert(!K.tradeHere(T) && !K.helpHere(T), 'an empty Packtrain has nothing to sell or give');
T.x = home.x; assert(K.loaded(T), 'it loads again at home'); T.x = far.x;
const t2 = K.tradeHere(T); assert(t2 && !t2.full && t2.n < t1.n && t2.wait === K.GLUT, 'a market just supplied pays less');
S.turn += K.GLUT; assert.equal(K.tradeHere(T).n, t1.n, 'and full price again after the wait'); S.turn -= K.GLUT;

// by itself: it runs the route turn after turn, and earns about one full sale each K.GLUT turns
T.x = home.x; T.mv = 3; T.auto = true; far.sold = {}; let sales = 0, seenEmpty = false, earned = 0;
const start = S.turn;
for (let n = 0; n < 60; n++) { quiet(); const was = far.sold[0], e = P.embers; K.autoTrade(T); if (far.sold[0] !== was) { sales++; earned += t1.n; } if (T.empty) seenEmpty = true; assert(S.units.includes(T) && T.auto, 'still trading on turn ' + S.turn); K.endTurn(); }
assert(seenEmpty && sales >= 3 && sales <= Math.ceil(60 / K.GLUT) + 1, 'sales in 60 turns: ' + sales);
// it never sells into a glut by itself
assert(sales * K.GLUT <= S.turn - start + K.GLUT, 'automatic sales wait for full price');

// two automatic Packtrains do not head for the same market
const T2 = K.spawn('packtrain', 0, home.x); T2.home = home.id; T2.auto = true; T.x = home.x; T.empty = false; T.to = null; T.mv = 3; far.sold = {}; quiet();
K.autoTrade(T); K.autoTrade(T2); assert(T.to === far.id && T2.to !== far.id, 'the second waits or goes elsewhere');

// an enemy nearby stops it, with a message
const g = S.players.findIndex((q) => q.gloam); P.war[g] = S.players[g].war[0] = true; K.spawn('shade', g, K.nb(T.x).find((i) => K.isLand(i))); T.mv = 3; K.autoTrade(T); assert(!T.auto, 'an enemy stops automatic trading');
console.log('trade checks passed:', sales, 'sales in 60 turns,', t1.n, 'embers each');
