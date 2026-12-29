// Kindlemark: computer players. They use the same public rules calls as the human.
(function (root) {
  const K = root.K, { ring, dist, U } = K;
  K.aiTurn = function (p) {
    const S = K.get(), P = S.players[p], mine = () => S.units.filter((u) => u.p === p), towns = () => S.cities.filter((c) => c.p === p);
    if (!P.cur) {
      const o = Object.keys(K.TECHS).filter((t) => K.canLearn(p, t));
      o.sort((a, b) => K.TECHS[a].cost - K.TECHS[b].cost);
      if (o.length) K.setResearch(p, o[Math.floor(K.rnd() * Math.min(3, o.length))]);
    }
    diplomacy(S, P, p, towns());
    govern(S, P, p, towns());
    for (const u of mine()) {
      if (!S.units.includes(u)) continue;
      if (u.ty === 'founders') settle(S, u);
      else if (u.ty === 'tender') K.autoTender(u);
      else if (U(u).role === 'scout') explore(S, P, u);
      else if (u.ty === 'envoy') parley(S, u);
      else if (u.ty === 'packtrain') { u.auto = true; K.autoTrade(u); }   // computer peoples run trade routes too
      if (S.over) return;
    }
    const wars = S.players.filter((q) => q.alive && !q.gloam && K.atWar(p, q.id)).map((q) => q.id);
    const goals = S.cities.filter((c) => wars.includes(c.p));
    for (const u of mine().filter((u) => U(u).str && U(u).role !== 'scout').sort((a, b) => (U(b).rng || 0) - (U(a).rng || 0))) {
      if (S.units.includes(u)) fight(S, u, towns(), goals);
      if (S.over) return;
    }
    for (const c of towns()) if (!c.q || (c.q[0] === 'x' && S.turn % 4 === 0)) choose(S, P, c, towns(), wars.length > 0);
    const rich = towns().filter((c) => c.q && c.q[0] !== 'x' && c.q !== 'w:daystar' && c.lab < K.item(c.q, c.p).cost).sort((a, b) => K.buyCost(a) - K.buyCost(b))[0];
    if (rich && P.embers > K.buyCost(rich) + 40) K.buy(rich);
  };

  function govern(S, P, p, towns) {
    const war = S.players.some((q) => !q.gloam && q.alive && K.atWar(p, q.id));
    const want = (war ? ['dawn', 'crown', 'league'] : ['league', 'creed', 'assembly', 'crown']).find((k) => k === P.ch || K.has(p, K.CHARTERS[k].tech));
    if (want && want !== P.ch && S.turn - (P.chAt || 0) > 25) K.setCharter(p, want);
    const angry = towns.filter((c) => K.cityYield(c).mood.total < 0).length, max = K.CHARTERS[P.ch].max;
    let feast = P.rate.feast; if (angry) feast = Math.min(0.4, feast + 0.1); else if (feast > 0 && K.rnd() < 0.3) feast -= 0.1;
    const study = Math.min(max, 1 - feast, P.embers < 15 ? 0.1 : P.embers > 120 ? 0.6 : 0.4);
    K.setRates(p, study, feast);
    for (const u of S.units) if (u.p === p) { const r = K.refit(u); if (r && r.ok && P.embers > r.cost + 30) K.doRefit(u); }
  }

  function diplomacy(S, P, p, towns) {
    for (const Q of S.players) {
      if (Q.id === p || Q.gloam || !Q.alive) continue;
      const q = Q.id;
      if (K.atWar(p, q)) {
        if (!Q.human && K.wantsPeace(p, q) && K.wantsPeace(q, p)) K.peace(p, q);
        else if (Q.human && K.wantsPeace(p, q) && (P.sued || (P.sued = {}))[q] !== P.warAt[q]) { P.sued[q] = P.warAt[q]; K.say(`The ${K.fac(p).name} send word that they would accept peace. You can offer it under Peoples.`, q, null, 'news'); }   // said once in each war
        continue;
      }
      const theirs = S.cities.filter((c) => c.p === q);
      const gap = Math.min(99, ...towns.flatMap((a) => theirs.map((b) => dist(a.x, b.x))));
      P.op[q] = Math.max(-60, Math.min(60, P.op[q] + (gap <= 6 ? -0.5 : 0.15) + (P.pact[q] ? 0.4 : 0)));
      const calm = S.turn - (P.warAt[q] || 0) > 18;
      if (S.turn > 40 && calm && gap < 13 && P.op[q] < -8 && !P.pact[q] && K.might(p) > K.might(q) * 1.35 && K.rnd() < 0.14 * K.LEVELS[S.level].war) K.declare(p, q);
      if (!Q.human && K.rnd() < 0.04) K.swap(p, q);
      else if (!Q.human && P.op[q] > 30 && Q.op[p] > 30 && !P.pact[q]) K.pact(p, q);
    }
  }

  // On the easier levels a computer people founds nothing close to a player's towns, or to where the player's first Founders stand.
  function kept(S, p, i) {
    const r = K.LEVELS[S.level].room; if (!r) return false;
    return S.players.some((H) => H.human && H.id !== p && (S.cities.some((c) => c.p === H.id && dist(c.x, i) <= r) || (S.turn < 30 && S.units.some((u) => u.p === H.id && u.ty === 'founders' && dist(u.x, i) <= r))));
  }
  function settle(S, u) {
    const cand = [], { id } = K.landmasses();
    for (let i = 0; i < S.t.length; i++) {
      const d = dist(u.x, i);
      if (d > 11 || !K.siteOk(i) || kept(S, u.p, i) || (id[i] !== id[u.x] && !K.has(u.p, 'keelcraft'))) continue;
      if (S.units.some((v) => v.x === i && (v.p !== u.p || (v !== u && U(v).civ)))) continue;
      cand.push([i, K.siteScore(i) - d * (S.turn < 4 ? 14 : 3.5)]);
    }
    const best = cand.sort((a, b) => b[1] - a[1]).slice(0, 8).map((a) => a[0]).find((i) => i === u.x || K.path(u, i));   // the best site it can actually get to
    if (best == null) {                    // nowhere left to settle: go home and join the town, so the next Founders are not held up
      const home = S.cities.filter((c) => c.p === u.p).sort((a, b) => dist(u.x, a.x) - dist(u.x, b.x))[0]; if (!home) return;
      if (u.x !== home.x) K.move(u, home.x); if (u.x === home.x) K.join(u); return;
    }
    if (u.x !== best) K.move(u, best);
    if (u.x === best) K.found(u);
  }

  // An envoy walks to the nearest town of a people it is at peace with, and parleys there.
  function parley(S, u) {
    if (K.parley(u)) return;
    const c = S.cities.filter((c) => c.p !== u.p && !K.atWar(u.p, c.p)).sort((a, b) => dist(u.x, a.x) - dist(u.x, b.x))[0];
    if (!c) return;
    K.stepNear(u, c.x); if (S.units.includes(u)) K.parley(u);
  }

  function explore(S, P, u) {
    let best = null, bs = -1e9;
    for (let i = 0; i < S.t.length; i++) {
      if (!K.canEnter(u, i) || !K.roomFor(u, i)) continue;
      if (S.f[i] !== 'ruin' && (P.seen[i] || !K.nb(i).some((j) => P.seen[j]))) continue;
      const s = (S.f[i] === 'ruin' && P.seen[i] ? 6 : 0) - dist(u.x, i) + ((i * 7 + u.id) % 5) * 0.3;
      if (s > bs) { bs = s; best = i; }
    }
    if (best == null || !K.move(u, best)) { const o = [...K.reach(u)]; if (o.length) K.move(u, o[Math.floor(K.rnd() * o.length)]); }
  }
  K.explore = (u) => explore(K.get(), K.get().players[u.p], u);
  // The player's standing order. Go to the cheapest place to reach from which unseen land comes into view, taking
  // sunken archives on the way. Says 'moved', 'done' when no such place is left, or 'stuck' when the way is shut.
  K.autoExplore = function (u) {
    const S = K.get(), P = S.players[u.p], sight = U(u).sight || 2;
    for (let turn = 0; turn < 4; turn++) {
      let best = null, bs = -1e9;
      for (const [i, c] of K.costs(u)) {
        if (i === u.x || !K.roomFor(u, i)) continue;
        let n = 0; for (const j of K.ring(i, sight)) if (!P.seen[j]) n++;
        const ruin = S.f[i] === 'ruin' ? 7 : 0;
        if (!n && !ruin) continue;
        const s = Math.min(n, 9) * 0.5 + ruin - (c / K.fullMv(u)) * 4 + ((i * 7 + u.id) % 5) * 0.05;
        if (s > bs) { bs = s; best = i; }
      }
      if (best == null) return turn ? 'moved' : 'done';
      if (!K.move(u, best)) return turn ? 'moved' : 'stuck';
      if (u.mv <= 0 || !S.units.includes(u)) break;
    }
    return 'moved';
  };

  function strike(u) {
    let best = null, bs = 0;
    for (const i of ring(u.x, U(u).rng || 1)) {
      const f = K.forecast(u, i); if (!f) continue;
      const hp = f.t.city ? f.t.city.hp : f.t.unit.hp;
      if (f.take >= u.hp && f.deal < hp) continue;
      if (f.t.city && U(u).rng && f.t.city.hp <= 1) continue;
      const s = f.deal - f.take * 0.75 + (f.deal >= hp ? 50 : 0) + (f.t.city ? 12 : 0);
      if (s > bs) { bs = s; best = i; }
    }
    return best != null && K.attack(u, best);
  }

  function fight(S, u, towns, goals) {
    if (strike(u)) return;
    if (K.pillageHere(u) && K.rnd() < 0.5) { K.pillage(u); return; }
    const near = (a, b) => dist(u.x, a.x) - dist(u.x, b.x);
    if (U(u).sea) {                        // ships hunt whatever is on the water, then go for towns on the coast
      const prey = S.units.filter((v) => K.atWar(u.p, v.p) && !K.isLand(v.x) && dist(u.x, v.x) <= 7).sort(near)[0], at = prey ? prey.x : goals.filter((c) => K.coastal(c)).sort(near)[0]?.x;
      if (at == null) { u.fort = true; return; }
      K.stepNear(u, at); if (S.units.includes(u) && u.mv > 0) strike(u); return;
    }
    const home = K.cityAt(u.x), guards = (c) => S.units.filter((v) => v.x === c.x && v.p === u.p && !U(v).civ && !U(v).sea && !U(v).fly).length;
    if (home && home.p === u.p && guards(home) === 1 && !(goals.length && home.pop < 3 && towns.length > 2)) { u.fort = true; return; }
    if (u.hp < 45) { const c = towns.filter((t) => K.roomFor(u, t.x)).sort((a, b) => dist(u.x, a.x) - dist(u.x, b.x))[0]; if (c) K.move(u, c.x); return; }
    const bare = towns.filter((c) => !guards(c)).sort((a, b) => dist(u.x, a.x) - dist(u.x, b.x))[0];
    if (bare && dist(u.x, bare.x) < 9) { K.move(u, bare.x); return; }
    let goal = null;
    if (goals.length) goal = [...goals].sort((a, b) => dist(u.x, a.x) + a.hp / 25 - dist(u.x, b.x) - b.hp / 25)[0].x;
    else {                                 // clear nearby shades in peacetime
      const g = S.units.filter((v) => S.players[v.p].gloam && towns.some((c) => dist(c.x, v.x) <= 5)).sort((a, b) => dist(u.x, a.x) - dist(u.x, b.x))[0];
      if (g && dist(u.x, g.x) < 8) goal = g.x;
    }
    if (goal == null) { u.fort = true; return; }
    const path = K.path(u, goal);
    if (path && path.length > 1) { K.move(u, path[path.length - 2]) || K.stepNear(u, goal); } else K.stepNear(u, goal);
    if (S.units.includes(u) && u.mv > 0) strike(u);
  }

  // Lets a computer steward run one of the player's towns. It never makes Founders.
  K.autoTown = (c) => { const S = K.get(), P = S.players[c.p]; choose(S, P, c, S.cities.filter((d) => d.p === c.p), S.players.some((q) => !q.gloam && q.alive && K.atWar(c.p, q.id)), true); };

  function choose(S, P, c, towns, war, steward) {
    const p = c.p, mine = S.units.filter((u) => u.p === p), n = (ty) => mine.filter((u) => u.ty === ty).length + towns.filter((t) => t.q === 'u:' + ty).length;
    const army = mine.filter((u) => U(u).str && U(u).role !== 'scout' && !U(u).sea).length, navy = mine.filter((u) => U(u).sea && U(u).role !== 'scout').length + towns.filter((t) => t.q && K.item(t.q).sea).length, ports = towns.filter((t) => K.coastal(t)).length,
      teach = S.players.some((Q) => Q.id !== p && !Q.gloam && Q.alive && !K.atWar(p, Q.id) && Q.techs.some((t) => K.canLearn(p, t))), opt = K.options(c).filter((s) => !steward || (s !== 'u:founders' && s[0] !== 'w')), score = {}, mood = K.cityYield(c).mood.total;
    const LV = K.LEVELS[S.level], room = ring(c.x, 8).some((i) => K.siteOk(i) && !kept(S, p, i) && (P.seen[i] || !P.seen.length));
    for (const s of opt) {
      const it = K.item(s, p); let v = 0;
      if (it.kind === 'u') {
        if (it.id === 'founders') { const have = towns.length + n('founders'); v = room && n('founders') < (LV.pace < 12 ? 2 : 1) && have < LV.towns && S.turn >= LV.pace * (have - 1) + 8 && c.pop >= 2 ? 95 : -999; }   // the challenge level sets how fast and how far it spreads; never by default
        else if (it.id === 'tender') v = n('tender') < Math.ceil(towns.length * 0.7) ? 80 : 0;
        else if (it.id === 'packtrain') v = towns.length > 1 && n('packtrain') < Math.min(2, Math.floor(towns.length / 2)) && !war && towns.some((t) => dist(t.x, c.x) >= 4) ? 46 : 0;
        else if (it.id === 'wayfarer') v = S.turn < 30 && !n('wayfarer') ? 60 : 0;
        else if (it.id === 'envoy') v = teach && !n('envoy') && S.turn % 3 === 0 ? 58 : 0;
        else if (it.role === 'scout') v = 0;
        else if (it.sea) v = navy < Math.min(3, ports) + (war ? 1 : 0) && S.turn > 30 ? 38 + it.str * 0.6 + (war ? 20 : 0) : 0;
        else { const want = towns.length * (war ? 2.6 : 1.4) + 1, worth = it.str * (it.guard ? 1.2 : 1) * (it.siege && war ? 1.25 : 1) * (it.fly ? 0.9 : 1); v = army < want ? 50 + worth * 1.1 + (war ? 35 : 0) + (army < towns.length ? 40 : 0) + (it.rng ? 3 : 0) : 0; }
      } else if (it.kind === 'b') v = 78 - it.cost * 0.22 + (it.cheer ? (mood < 1 ? 40 : -30) : 0) + (it.id === 'cistern' && c.pop >= 6 ? 30 : 0) + (it.def ? (war ? 15 : -25) : 0) + (it.id === 'drill' ? -20 : 0) + (it.id === 'infirmary' && c.pop < 12 ? -25 : 0) + (it.wide && towns.length < 8 ? -30 : 0);
      else if (it.kind === 'x') { score[s] = 16; continue; }   // coalmaking beats making something nobody wants
      else v = it.id === 'daystar' ? 200 : c.pop >= 5 ? 62 : 0;
      score[s] = v + K.rnd() * 14;
    }
    const best = opt.sort((a, b) => score[b] - score[a])[0];
    if (best) K.setBuild(c, best);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
