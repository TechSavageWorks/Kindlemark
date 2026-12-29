// Kindlemark: rules engine. No DOM access, so it also runs in Node for tests.
(function (root) {
  const K = root.K;
  let S = null, W = 0, H = 0, NB = [], cache = {};
  K.get = () => S;
  K.emit = () => {};                       // the UI replaces this to animate events
  const has = (p, t) => S.players[p].techs.includes(t);
  K.has = has;

  // ---------- grid ----------
  function setup(state) {
    S = state; migrate(S); W = S.W; H = S.H; cache = {}; NB = [];
    for (let i = 0; i < W * H; i++) {
      const c = i % W, r = (i / W) | 0, o = r & 1;
      NB.push([[c + 1, r], [c - 1, r], [c - 1 + o, r - 1], [c + o, r - 1], [c - 1 + o, r + 1], [c + o, r + 1]]
        .filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H).map(([x, y]) => y * W + x));
    }
  }
  function migrate(s) {                    // older saves lack roads, rivers, charters and cheer
    const n = s.t.length;
    if (!s.road) s.road = new Array(n).fill(0);
    if (!s.river) s.river = new Array(n).fill(-1);
    if (!K.LEVELS[s.level]) s.level = 'steady';
    s.world = s.world || {}; for (const k in K.WORLD) if (s.world[k] == null) s.world[k] = 1;
    for (const p of s.players) { p.ch = p.ch || 'circle'; p.rate = p.rate || { study: 0.3, feast: 0 }; p.turmoil = p.turmoil || 0; }
    for (const c of s.cities) { c.queue = c.queue || []; c.lock = c.lock || []; s.road[c.x] = 1; }
    if (s.v === 1) for (const u of s.units) u.mv *= K.MV;
    s.v = 2;
  }
  K.load = setup;
  K.nb = (i) => NB[i];
  const dist = (a, b) => {
    const ar = (a / W) | 0, br = (b / W) | 0;
    const aq = (a % W) - ((ar - (ar & 1)) >> 1), bq = (b % W) - ((br - (br & 1)) >> 1);
    return (Math.abs(aq - bq) + Math.abs(ar - br) + Math.abs(aq + ar - bq - br)) / 2;
  };
  K.dist = dist;
  function ring(i, n) {                    // every tile within n steps
    const seen = new Set([i]); let edge = [i];
    while (n-- > 0) {
      const next = [];
      for (const a of edge) for (const b of NB[a]) if (!seen.has(b)) { seen.add(b); next.push(b); }
      edge = next;
    }
    return [...seen];
  }
  K.ring = ring;
  function rnd() {                         // seeded generator kept in the save, so reloads replay the same
    S.rng = (S.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  K.rnd = rnd;
  const T = (i) => K.TERRAIN[S.t[i]];
  K.ter = T;
  const isLand = (i) => !T(i).water;
  K.isLand = isLand;

  // ---------- world ----------
  K.newGame = function ({ faction = 0, rivals = 3, size = 'standard', level = 'steady', seed = 1, spectate = false, world = {}, foes = null }) {
    const [w, h] = K.SIZES[size];
    const n = w * h;
    setup({ v: 1, seed, rng: seed | 0, turn: 1, W: w, H: h, level, world: Object.fromEntries(Object.keys(K.WORLD).map((k) => [k, [0, 1, 2].includes(world[k]) ? world[k] : 1])), t: new Array(n).fill(0), f: new Array(n).fill(null), im: new Array(n).fill(null),
      own: new Array(n).fill(-1), players: [], units: [], cities: [], nid: 1, works: {}, log: [], over: null });
    // Rivals are drawn by lot from the other peoples, unless the caller names them. The draw always takes the same number of
    // rolls, so a world number makes the same land whoever is in it.
    const lot = K.FACTIONS.map((_, x) => [x, rnd()]).filter(([x]) => x !== faction).sort((a, b) => a[1] - b[1]).map(([x]) => x);
    genMap();
    const order = [faction, ...(foes ? foes.filter((x) => x !== faction && K.FACTIONS[x]) : lot)].slice(0, Math.min(rivals, K.FACTIONS.length - 1) + 1);
    const starts = pickStarts(order.length);
    order.forEach((f, p) => {
      S.players.push({ id: p, f, human: p === 0 && !spectate, ch: 'circle', rate: { study: 0.3, feast: 0 }, turmoil: 0, alive: true, embers: 20, techs: [], cur: null, prog: 0, war: {}, op: {}, pact: {}, warAt: {}, seen: new Array(n).fill(0), named: 0 });
    });
    S.players.push({ id: order.length, f: -1, gloam: true, alive: true, ch: 'circle', rate: { study: 0, feast: 0 }, turmoil: 0, embers: 0, techs: ['keelcraft'], war: {}, op: {}, pact: {}, warAt: {}, seen: [], named: 0 });
    for (const a of S.players) for (const b of S.players) if (a !== b) { a.war[b.id] = !!(a.gloam || b.gloam); a.op[b.id] = Math.floor(rnd() * 21) - 8; }
    starts.forEach((s, p) => {
      spawn('founders', p, s); spawn('warden', p, s);
      const free = NB[s].filter((i) => isLand(i) && !T(i).block);
      spawn('wayfarer', p, free[0]);
      const gift = K.FACTIONS[order[p]].start || {}, P = S.players[p];   // what this people begins with
      if (gift.tech) learn(p, gift.tech); if (gift.embers) P.embers += gift.embers;
      for (const ty of gift.units || []) spawn(ty, p, free.find((i) => !S.units.some((v) => v.x === i)) ?? free[0] ?? s);
      look(p);
    });
    return S;
  };
  K.fac = (p) => (S.players[p].gloam ? K.GLOAM : K.FACTIONS[S.players[p].f]);

  function noise(scale) {
    const gw = Math.ceil(W / scale) + 2, gh = Math.ceil(H / scale) + 2, g = Array.from({ length: gw * gh }, rnd);
    const s = (x) => x * x * (3 - 2 * x);
    return (c, r) => {
      const x = c / scale, y = r / scale, x0 = x | 0, y0 = y | 0, fx = s(x - x0), fy = s(y - y0), a = (i, j) => g[(y0 + j) * gw + x0 + i];
      return (a(0, 0) * (1 - fx) + a(1, 0) * fx) * (1 - fy) + (a(0, 1) * (1 - fx) + a(1, 1) * fx) * fy;
    };
  }
  function genMap() {
    const a = noise(9), b = noise(4.5), c = noise(2.2), m1 = noise(7), m2 = noise(3), rough = noise(2.6), n = W * H, e = [], o = S.world;
    const mix = [[0.22, 0.45, 0.33], [0.55, 0.3, 0.15], [0.6, 0.28, 0.12]][o.shape], pull = o.shape === 2 ? 0.5 : 0;   // islands lean on the fine noise; one great land is drawn toward the middle
    for (let i = 0; i < n; i++) {
      const x = i % W, y = (i / W) | 0, ex = Math.min(x, W - 1 - x) / 4, ey = Math.min(y, H - 1 - y) / 3, mid = Math.hypot((x / (W - 1) - 0.5) * 2, (y / (H - 1) - 0.5) * 2);
      e.push(a(x, y) * mix[0] + b(x, y) * mix[1] + c(x, y) * mix[2] - 0.45 * (1 - Math.min(1, ex)) - 0.45 * (1 - Math.min(1, ey)) - pull * mid * mid);
    }
    const sea = [...e].sort((p, q) => p - q)[Math.floor(n * [0.63, 0.52, 0.41][o.land])];
    const id = (k) => K.TERRAIN.findIndex((t) => t.key === k), frost = [0.68, 0.84, 0.97][o.temp], warm = [0.38, 0.55, 0.75][o.temp], rain = [-0.11, 0, 0.1][o.wet], hills = [0.62, 0.7, 0.78][o.age], peaks = [0.78, 0.84, 0.91][o.age], wetAt = [];
    for (let i = 0; i < n; i++) {
      if (e[i] <= sea) { S.t[i] = 0; continue; }
      const x = i % W, y = (i / W) | 0, wet = m1(x, y) * 0.65 + m2(x, y) * 0.35 + rain, cold = Math.abs(y / (H - 1) - 0.5) * 2, ro = rough(x, y);
      let k = wet > 0.6 ? 'grove' : wet > 0.42 ? 'meadow' : 'steppe';
      if (wet > 0.7 && ro < 0.45) k = 'marsh';
      if (wet < 0.33 && cold < warm) k = 'dune';
      if (cold > frost) k = 'frost';
      if (ro > hills) k = 'hill';
      if (ro > peaks) k = 'peak';
      S.t[i] = id(k); wetAt[i] = wet;
    }
    for (let i = 0; i < n; i++) if (S.t[i] === 0 && NB[i].some(isLand)) S.t[i] = 1;
    // Lakes gather in the wettest ground well away from the sea: one tile, or a few side by side.
    const lake = id('lake'), inland = (i) => isLand(i) && NB[i].length === 6 && ring(i, 2).every((j) => !T(j).water || T(j).lake), spots = [];
    for (let i = 0; i < n; i++) if (inland(i) && !T(i).block) spots.push([i, wetAt[i] + rnd() * 0.3]);
    spots.sort((p, q) => q[1] - p[1]);
    let lakes = 0; const want = Math.round((n / 150) * [0.45, 1, 1.7][o.wet]);
    for (const [i] of spots) {
      if (lakes >= want) break;
      if (ring(i, 3).some((j) => T(j).lake)) continue;
      const grow = NB[i].filter((j) => inland(j) && !T(j).block && NB[j].every((q) => isLand(q))), size = Math.floor(rnd() * 3.4);   // 0 to 3 more tiles
      S.t[i] = lake; lakes++;
      for (let k = 0, at = i; k < size && grow.length; k++) { const j = grow.splice(Math.floor(rnd() * grow.length), 1)[0]; if (NB[j].some((q) => q === at || T(q).lake)) { S.t[j] = lake; at = j; } }
    }
    // rivers start beside high ground and follow the shortest way to the sea or to a lake
    const toSea = new Array(n).fill(-1), q = [];
    for (let i = 0; i < n; i++) if (T(i).water) { toSea[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) for (const j of NB[q[k]]) if (toSea[j] < 0 && !T(j).block) { toSea[j] = toSea[q[k]] + 1; q.push(j); }
    const heads = []; for (let i = 0; i < n; i++) if (toSea[i] >= 2 && NB[i].some((j) => T(j).block || T(j).key === 'hill')) heads.push([i, rnd() + toSea[i] * 0.12]);
    heads.sort((a, b) => b[1] - a[1]);
    let made = 0;
    for (const [h] of heads) {
      if (made >= (n / 75) * [0.55, 1, 1.5][o.wet]) break;
      if (S.river[h] >= 0 || NB[h].some((j) => S.river[j] >= 0)) continue;
      for (let at = h; !T(at).water && S.river[at] < 0;) { const o = NB[at].filter((j) => toSea[j] >= 0 && toSea[j] < toSea[at]); S.river[at] = o[Math.floor(rnd() * o.length)]; at = S.river[at]; }
      made++;
    }
    const rich = [0.05, 0.09, 0.14][o.finds], old = [0.987, 0.978, 0.966][o.finds];
    for (let i = 0; i < n; i++) {
      const v = rnd(), k = T(i).key;
      if (T(i).block || k === 'deep' || k === 'lake') continue;
      if (v < rich) S.f[i] = k === 'shoal' ? (rnd() < 0.5 ? 'amber' : 'sunfruit') : k === 'hill' || k === 'frost' ? (rnd() < 0.5 ? 'ironroot' : 'glowstone')
        : k === 'dune' || k === 'marsh' ? (rnd() < 0.5 ? 'glowstone' : 'amber') : rnd() < 0.65 ? 'sunfruit' : 'ironroot';
      else if (v > old && isLand(i)) S.f[i] = 'ruin';
    }
  }
  function landmasses() {
    const id = new Array(W * H).fill(-1), size = [];
    for (let i = 0; i < W * H; i++) {
      if (id[i] >= 0 || !isLand(i) || T(i).block) continue;
      const q = [i]; id[i] = size.length;
      for (let k = 0; k < q.length; k++) for (const b of NB[q[k]]) if (id[b] < 0 && isLand(b) && !T(b).block) { id[b] = size.length; q.push(b); }
      size.push(q.length);
    }
    return { id, size };
  }
  function siteScore(i) {
    let s = 0;
    for (const j of ring(i, 2)) { const y = tileYield(j, null); s += y[0] * 1.3 + y[1] * 1.2 + y[2] + y[3]; }
    return s;
  }
  function pickStarts(n) {
    const { id, size } = landmasses(), c = [], big = [...size].sort((a, b) => b - a), need = Math.min(28, big[Math.min(n, big.length) - 1] || 1);   // on a world of small islands, the largest ones will do
    for (let i = 0; i < W * H; i++) {
      if (id[i] < 0 || size[id[i]] < need || NB[i].length < 6 || S.f[i] === 'ruin') continue;
      if (NB[i].filter((j) => isLand(j) && !T(j).block).length < 3) continue;
      c.push([i, siteScore(i)]);
    }
    c.sort((a, b) => b[1] - a[1]);
    const pool = c.slice(0, Math.max(n * 12, Math.ceil(c.length * 0.45))), out = [pool[0][0]];
    while (out.length < n) {
      let best = null, bs = -1;
      for (const [i, s] of pool) { const v = Math.min(9999, Math.min(...out.map((o) => dist(o, i)))) * 5 + s * 0.5; if (!out.includes(i) && v > bs) { bs = v; best = i; } }
      out.push(best);
    }
    return out;
  }

  // ---------- lookups ----------
  const cityAt = (i) => S.cities.find((c) => c.x === i);
  const unitsAt = (i) => S.units.filter((u) => u.x === i);
  const U = (u) => K.UNITS[u.ty];
  K.cityAt = cityAt; K.unitsAt = unitsAt; K.U = U;
  K.unit = (id) => S.units.find((u) => u.id === id);
  K.city = (id) => S.cities.find((c) => c.id === id);
  const atWar = (a, b) => a !== b && !!S.players[a].war[b];
  K.atWar = atWar;
  function spawn(ty, p, x) {
    const u = { id: S.nid++, ty, p, x, mv: K.UNITS[ty].mv * K.MV, hp: 100, xp: 0 };
    S.units.push(u); return u;
  }
  K.spawn = spawn;
  const kill = (u) => { S.units = S.units.filter((x) => x !== u); };
  function log(msg, p, x, tone) {
    S.log.push({ t: S.turn, msg, p, x, tone });
    if (S.log.length > 120) S.log.shift();
    K.emit('log', { msg, p, x, tone });
  }
  K.say = log;
  const dirty = () => { cache = {}; };
  K.dirty = dirty;

  // ---------- what a whole people has ----------
  // Great works and discoveries that work across a realm are added up once and kept until something changes.
  function bonus(p) {
    const k = 'b' + p; if (cache[k]) return cache[k];
    const o = { y: [0, 0, 0, 0], pct: [0, 0, 0, 0], cheer: 0, def: 0, light: 0, sight: 0, heal: 1, xp: 0, beacon: 0, ward: 0, free: 0, im: {}, works: [] }, P = S.players[p];
    const add4 = (to, from) => from && from.forEach((v, n) => (to[n] += v));
    for (const w in S.works) {
      if (K.city(S.works[w])?.p !== p) continue;
      const d = K.WORKS[w], a = d.all || {}; o.works.push(w);
      add4(o.y, a.y); add4(o.pct, a.pct); o.cheer += a.cheer || 0; o.def += a.def || 0; o.light += a.light || 0;
      o.sight += d.sight || 0; o.xp += d.xp || 0; o.beacon += d.beacon || 0; o.ward += d.ward || 0; o.free += d.free || 0; if (d.heal) o.heal *= d.heal;
    }
    o.tcheer = 0;
    if (!P.gloam) for (const t of P.techs) {
      const d = K.TECHS[t]; if (!d) continue;
      add4(o.y, d.town); o.tcheer += d.cheer || 0;
      for (const m in d.im || {}) add4((o.im[m] = o.im[m] || [0, 0, 0, 0]), d.im[m]);
    }
    return (cache[k] = o);
  }
  K.bonus = bonus;
  const coastal = (c) => NB[c.x].some((i) => T(i).water && !T(i).lake);   // a lake is no place for a fleet
  K.coastal = coastal;

  // ---------- light and sight ----------
  K.lightRadius = (c) => 2 + c.b.reduce((a, b) => a + (K.BUILDINGS[b].light || 0), 0) + (K.fac(c.p).key === 'venn' ? 1 : 0) + bonus(c.p).light + (K.CHARTERS[S.players[c.p].ch].light || 0);
  function light(p) {
    const k = 'l' + p;
    if (cache[k]) return cache[k];
    const a = new Uint8Array(W * H);
    for (const c of S.cities) if (c.p === p) for (const j of ring(c.x, K.lightRadius(c))) a[j] = 1;
    for (let i = 0; i < W * H; i++) if (S.im[i] === 'beacon' && ownerOf(i) === p) for (const j of ring(i, 2 + bonus(p).beacon)) a[j] = 1;
    return (cache[k] = a);
  }
  K.light = light;
  const ownerOf = (i) => (S.own[i] < 0 ? -1 : K.city(S.own[i])?.p ?? -1);
  K.ownerOf = ownerOf;
  const anyLight = (i) => S.players.some((p) => !p.gloam && p.alive && light(p.id)[i]);
  K.lightShare = (p) => {
    const l = light(p); let a = 0, n = 0;
    for (let i = 0; i < W * H; i++) if (isLand(i)) { n++; a += l[i]; }
    return a / n;
  };
  function look(p) {                       // recompute sight and remember what was seen
    const v = Uint8Array.from(light(p));
    for (const c of S.cities) if (c.p === p) for (const j of ring(c.x, 3)) v[j] = 1;
    for (const u of S.units) if (u.p === p) for (const j of ring(u.x, K.sight(u))) v[j] = 1;
    const seen = S.players[p].seen;
    for (let i = 0; i < v.length; i++) if (v[i]) seen[i] = 1;
    return v;
  }
  K.look = look;
  K.sight = (u) => (U(u).sight || 2) + (S.players[u.p].gloam ? 0 : bonus(u.p).sight);

  // ---------- economy ----------
  function tileYield(i, p) {
    const t = T(i), y = t.y.slice(), f = S.f[i], im = S.im[i];
    if (f) K.FIND[f].y.forEach((v, k) => (y[k] += v));
    if (im) K.IMPROVE[im].y.forEach((v, k) => (y[k] += v));
    if (S.river[i] >= 0) y[3]++;
    if (p != null) {
      const more = im && bonus(p).im[im]; if (more) more.forEach((v, k) => (y[k] += v));
      const fk = K.fac(p).key;
      if (t.water && fk === 'tessari') y[3]++;
      if (fk === 'skarn' && (t.key === 'steppe' || t.key === 'dune')) y[0]++;
      if (fk === 'brake' && (t.key === 'grove' || t.key === 'marsh')) y[1]++;
    }
    return y;
  }
  K.tileYield = tileYield;
  function worked(c) {                     // the best tiles for this town's focus
    const w = K.FOCUS[c.focus || 'balanced'], busy = new Set(S.units.filter((u) => atWar(c.p, u.p)).map((u) => u.x));
    return ring(c.x, 2).filter((i) => i !== c.x && S.own[i] === c.id && !busy.has(i))
      .map((i) => { const y = tileYield(i, c.p); return [i, y[0] * w[0] + y[1] * w[1] + y[2] * w[2] + y[3] * w[3]]; })
      
      .sort((a, b) => c.lock.includes(b[0]) - c.lock.includes(a[0]) || b[1] - a[1]).slice(0, c.pop).map((a) => a[0]);
  }
  K.worked = worked;
  K.cityYield = function (c) {
    const y = [2, 2, 1, 2], pct = [1, 1, 1, 1], tiles = worked(c), add = (o) => { if (o.y) o.y.forEach((v, k) => (y[k] += v)); if (o.pct) o.pct.forEach((v, k) => (pct[k] += v)); };
    for (const i of tiles) tileYield(i, c.p).forEach((v, k) => (y[k] += v));
    y[2] += c.pop * 0.5; y[3] += c.pop * 0.3;
    c.b.forEach((b) => add(K.BUILDINGS[b]));
    for (const k in S.works) if (S.works[k] === c.id) add(K.WORKS[k]);
    add(bonus(c.p));
    const P = S.players[c.p], ch = K.CHARTERS[P.ch], pool = y[3];
    ch.pct.forEach((v, k) => (pct[k] += v));
    // the treasury split: some embers become insight, some become feasts, the rest are kept
    y[2] += pool * P.rate.study; y[3] = pool * (1 - P.rate.study - P.rate.feast);
    const mood = K.mood(c, pool * P.rate.feast);
    if (mood.total >= 3 && c.pop >= 4) { pct[1] += 0.15; pct[3] += 0.15; }
    if (K.fac(c.p).key === 'oru') pct[2] += 0.2;
    if (Object.keys(P.pact).some((q) => P.pact[q] && S.players[q].alive)) pct[2] += 0.1;
    const lv = P.human ? K.LEVELS[S.level].you : K.LEVELS[S.level].ai;
    const out = y.map((v, k) => Math.round(v * pct[k] * (k ? lv : 1) * 10) / 10);
    let lab = out[1];                      // the labor the town would have for real work
    if (c.q === 'x:coal') { out[3] = Math.round((out[3] + out[1] * 0.5) * 10) / 10; out[1] = 0; }   // coalmaking: labor becomes embers
    if (mood.total < 0) out[1] = out[3] = lab = 0;
    if (P.turmoil) out[2] = 0;
    return { y: out, eat: c.pop * 2, tiles, mood, lab };
  };
  // Cheer against crowding. Below zero the town is in unrest and stops working.
  K.mood = function (c, feast) {
    const P = S.players[c.p], ch = K.CHARTERS[P.ch], n = S.cities.filter((d) => d.p === c.p).length, parts = [['Settled life', 5]];
    const add = (name, v) => { if (v) parts.push([name, v]); };
    if (P.human) add(`${K.LEVELS[S.level].name} challenge`, K.LEVELS[S.level].cheer);
    add('Buildings', c.b.reduce((a, b) => a + (K.BUILDINGS[b].cheer || 0), 0));
    add('Great works', bonus(c.p).cheer + Object.keys(S.works).reduce((a, w) => a + (S.works[w] === c.id ? K.WORKS[w].cheer || 0 : 0), 0));
    add('Discoveries', bonus(c.p).tcheer);
    add('Feasts', Math.floor(feast));
    add('Garrison', Math.min(ch.garrison, S.units.filter((u) => u.x === c.x && U(u).str).length));
    add(ch.name, ch.cheer - (ch.weary && S.players.some((q) => !q.gloam && q.alive && atWar(c.p, q.id)) ? 1 : 0));
    add('Wide realm', c.b.some((b) => K.BUILDINGS[b].wide) ? 0 : -Math.floor(Math.max(0, n - 5) / 3));
    add('Crowding', -c.pop);
    return { parts, total: parts.reduce((a, b) => a + b[1], 0) };
  };
  K.setRates = function (p, study, feast) {
    const P = S.players[p], r = (v) => Math.round(v * 10) / 10; study = r(study); feast = r(feast);
    if (study < 0 || feast < 0 || study + feast > 1.001 || study > K.CHARTERS[P.ch].max) return false;
    P.rate = { study, feast }; return true;
  };
  K.canCharter = (p, k) => { const c = K.CHARTERS[k]; return S.players[p].ch !== k && !S.players[p].turmoil && (!c.tech || has(p, c.tech)); };
  K.setCharter = function (p, k) {
    if (!K.canCharter(p, k)) return false;
    const P = S.players[p]; P.ch = k; P.turmoil = 2; P.chAt = S.turn; P.rate.study = Math.min(P.rate.study, K.CHARTERS[k].max);
    log(`${K.CHARTERS[k].name} is proclaimed. Research pauses for 2 turns.`, p, null, 'news'); return true;
  };
  K.growNeed = (c) => 10 + c.pop * 5;
  K.popCap = (c) => (hasB(c, 'infirmary') && hasB(c, 'cistern') ? 20 : hasB(c, 'cistern') ? 13 : 7);
  K.upkeep = (p) => (S.players[p].gloam ? 0 : Math.max(0, S.units.filter((u) => u.p === p).length - 3 - K.CHARTERS[S.players[p].ch].free - bonus(p).free - 2 * S.cities.filter((c) => c.p === p).length));   // the Gloam keeps nothing and pays nothing
  const allKnown = (p) => !S.players[p].gloam && Object.keys(K.TECHS).every((t) => has(p, t));
  K.allKnown = allKnown;
  K.income = function (p) {
    let e = -K.upkeep(p), s = 0;
    for (const c of S.cities) if (c.p === p) { const { y } = K.cityYield(c); e += y[3]; s += y[2]; }
    if (allKnown(p)) { e += s * 0.5; s = 0; }
    return { embers: Math.round(e * 10) / 10, insight: Math.round(s * 10) / 10 };
  };
  K.techCost = (p, t) => Math.round(K.TECHS[t].cost * K.TECH_PACE * (1 + 0.06 * Math.max(0, S.cities.filter((c) => c.p === p).length - 1)));
  K.canLearn = (p, t) => !has(p, t) && K.TECHS[t].req.every((r) => has(p, r));
  K.setResearch = (p, t) => { if (K.canLearn(p, t)) { S.players[p].cur = t; S.players[p].goal = null; } };
  // Research can aim at something further off. pathTo lists what is still to learn, in an order that works, and
  // each discovery along the way starts the next step by itself until the goal is known.
  K.pathTo = (p, t) => { const out = [], walk = (x) => { if (has(p, x) || out.includes(x)) return; K.TECHS[x].req.forEach(walk); out.push(x); }; walk(t); return out; };
  K.setGoal = (p, t) => { const P = S.players[p], path = K.pathTo(p, t); if (!path.length) return; P.goal = path.length > 1 ? t : null; if (!path.includes(P.cur) || path.length === 1) P.cur = path[0]; };
  const onward = (p) => { const P = S.players[p]; if (!P.goal) return; const path = K.pathTo(p, P.goal); if (!P.cur && path.length) P.cur = path[0]; if (path.length < 2) P.goal = null; };
  K.unlocks = function (t, p) {          // given a player, their own makes are listed and the ones they replace are left out
    const o = [], f = fkey(p);
    for (const [tab, kind] of [[K.UNITS, 'unit'], [K.BUILDINGS, 'building'], [K.IMPROVE, 'improvement'], [K.WORKS, 'great work'], [K.CHARTERS, 'charter']]) for (const k in tab) if (tab[k].tech === t && (p == null ? !tab[k].only : (!tab[k].only || tab[k].only === f) && !((kind === 'unit' || kind === 'building') && K.mine(p, kind[0], k) !== k))) o.push({ kind, key: k, name: tab[k].name });
    return o;
  };

  // Each people's own unit and building, by the common one it takes the place of.
  const OWN = {}; for (const [tab, k] of [[K.UNITS, 'u'], [K.BUILDINGS, 'b']]) for (const id in tab) if (tab[id].only) (OWN[tab[id].only] = OWN[tab[id].only] || {})[k + ':' + tab[id].for] = id;
  const fkey = (p) => (p != null && S && S.players[p] && !S.players[p].gloam ? K.fac(p).key : '');
  K.mine = (p, k, id) => (OWN[fkey(p)] || {})[k + ':' + id] || id;   // what this people makes where others make the common one
  const hasB = (c, key) => c.b.some((b) => b === key || K.BUILDINGS[b].for === key);   // the building, or a people's own make of it
  K.hasB = hasB;
  // production items look like "u:warden", "b:granary", "w:loom", and "x:coal" for work that builds nothing
  // What a town can make. Given a player, the cost is that people's own: Cindral build cheaply, the Auric raise great works cheaply.
  K.item = (s, p) => { const [k, id] = s.split(':'); if (k === 'x') return { kind: k, id, ...K.TASKS[id] }; const it = { kind: k, id, ...({ u: K.UNITS, b: K.BUILDINGS, w: K.WORKS }[k][id]) }, f = p != null && S && S.players[p] && !S.players[p].gloam ? K.fac(p).key : '';
    if ((k === 'b' && f === 'cindral') || (k === 'w' && f === 'auric')) it.cost = Math.round(it.cost * 0.8); return it; };
  K.canBuild = function (c, s) {
    const it = K.item(s, c.p);
    if (it.kind === 'x') return true;
    if ((it.only && it.only !== fkey(c.p)) || (it.kind !== 'w' && K.mine(c.p, it.kind, it.id) !== it.id)) return false;
    if (it.gloam || (it.tech && !has(c.p, it.tech)) || ((it.coast || it.sea) && !coastal(c))) return false;
    if (it.kind === 'b') return !hasB(c, it.for || it.id);
    if (it.kind === 'w') return !S.works[it.id] && !S.cities.some((d) => d !== c && d.p === c.p && d.q === s);
    return !(it.id === 'founders' && c.pop < 2);
  };
  K.options = (c) => [...Object.keys(K.UNITS).map((k) => 'u:' + k), ...Object.keys(K.BUILDINGS).map((k) => 'b:' + k), ...Object.keys(K.WORKS).map((k) => 'w:' + k), ...Object.keys(K.TASKS).map((k) => 'x:' + k)].filter((s) => K.canBuild(c, s));
  K.setBuild = (c, s) => { if (K.canBuild(c, s)) c.q = s; };
  K.buyCost = (c) => (c.q && c.q[0] !== 'x' ? Math.ceil(Math.max(0, K.item(c.q, c.p).cost - c.lab) * 2.5) + 10 : 0);
  K.buy = function (c) {
    const P = S.players[c.p], n = K.buyCost(c);
    if (!c.q || c.q[0] === 'x' || c.q === 'w:daystar' || P.embers < n || c.lab >= K.item(c.q, c.p).cost) return false;
    P.embers -= n; c.lab = K.item(c.q, c.p).cost; return true;
  };

  function claim(c) {
    for (const j of ring(c.x, c.pop >= 4 ? 2 : 1)) if (S.own[j] < 0 || !K.city(S.own[j])) S.own[j] = c.id;
  }
  K.siteOk = (i) => isLand(i) && !T(i).block && S.cities.every((c) => dist(c.x, i) >= 4) && (S.own[i] < 0);
  K.found = function (u) {
    if (u.ty !== 'founders' || !K.siteOk(u.x)) return null;
    const P = S.players[u.p], names = K.fac(u.p).towns, k = P.named++;
    const c = { id: S.nid++, name: names[k % names.length] + (k >= names.length ? ' ' + (1 + ((k / names.length) | 0)) : ''), p: u.p, x: u.x, pop: 1, food: 0, lab: 0, q: null, b: [], hp: 100, hit: -9, cap: k === 0, from: u.p, focus: 'balanced', queue: [], lock: [] };
    S.cities.push(c); S.im[u.x] = null; if (S.f[u.x] === 'ruin') S.f[u.x] = null;
    S.own[c.x] = c.id; S.road[c.x] = 1; claim(c); kill(u); dirty();
    log(k ? `A kindlemark is set. ${c.name} is founded.` : `You strike a fire on bare stone. The kindlemark is set, and ${c.name} is founded.`, u.p, c.x, 'good');   // the scorched first stone of a town, which the game is named for
    return c;
  };

  const freeSpot = (ty, p, x) => x;        // a new unit always appears in its town, which holds any number
  function nextInLine(c) { while (!c.q && c.queue.length) { const s = c.queue.shift(); if (K.canBuild(c, s)) c.q = s; } }
  K.enqueue = (c, s) => { if (!c.q || c.q[0] === 'x') return K.setBuild(c, s); if (c.queue.length < 8 && K.canBuild(c, s) && !(s[0] !== 'u' && (c.q === s || c.queue.includes(s)))) c.queue.push(s); };
  function runCity(c) {
    const { y, eat, mood } = K.cityYield(c), need = K.growNeed(c), angry = mood.total < 0;
    if (angry !== !!c.angry) { c.angry = angry; log(angry ? `Unrest in ${c.name}! Work has stopped.` : `Order returns to ${c.name}.`, c.p, c.x, angry ? 'bad' : 'good'); }
    c.food += y[0] - eat;
    if (c.food >= need) {
      if (c.pop < K.popCap(c)) { c.pop++; c.food = hasB(c, 'granary') ? need * 0.4 : 0; claim(c); dirty(); K.emit('grow', { c }); }
      else c.food = need;
    } else if (c.food < 0) { c.food = 0; if (c.pop > 1) { c.pop--; log(`${c.name} is going hungry and shrinks.`, c.p, c.x, 'bad'); } }
    if (S.turn - c.hit > 1) c.hp = Math.min(100, c.hp + 12);
    c.lab += y[1];
    if (c.q && !K.canBuild(c, c.q)) { if (c.q[0] === 'w' && S.works[c.q.slice(2)]) log(`${K.item(c.q, c.p).name} was completed elsewhere. ${c.name} keeps its labor for other work.`, c.p, c.x, 'bad'); c.q = null; c.idle = 0; }
    if (!c.q) nextInLine(c);
    if (c.q && c.lab >= K.item(c.q, c.p).cost) {
      const it = K.item(c.q, c.p);
      if (it.kind === 'u') {
        const at = freeSpot(it.id, c.p, c.x);
        if (at == null) return y;          // wait for room
        const u = spawn(it.id, c.p, at);
        u.home = c.id;
        if (it.str) u.xp = (hasB(c, it.sea ? 'dock' : 'drill') ? 20 : 0) + bonus(c.p).xp;
        if (it.id === 'founders') c.pop--;
      } else if (it.kind === 'b') { c.b.push(it.id); dirty(); }
      else {
        S.works[it.id] = c.id; dirty(); page(c.p);
        S.players.forEach((q) => !q.gloam && q.id !== c.p && log(`${K.fac(c.p).name} completed ${it.name}.`, q.id, c.x, 'news'));
        if (it.id === 'daystar') win(c.p, 'daystar');
      }
      log(`${c.name} completed ${it.name}.`, c.p, c.x, 'good');
      c.lab -= it.cost; c.last = c.q;
      c.q = null; nextInLine(c);
    } else if (!c.q) { if (c.idle) c.lab = Math.min(c.lab, 40); c.idle = 1; }   // a town with no work wastes its labor from the second turn on
    if (c.q) c.idle = 0;
    return y;
  }

  // ---------- movement ----------
  K.passable = (p, i) => { const t = T(i); return !t.block && (!t.water || has(p, t.water === 2 ? 'deepkeels' : 'keelcraft')); };
  // Where one unit may go. Ships keep to the water and to their own towns, fliers cross everything but the peaks,
  // and everyone else walks, taking to rafts once their people know how.
  function canEnter(u, i) {
    const t = T(i), d = u.ty ? U(u) : null; if (t.block) return false;
    if (d && d.fly) return true;
    if (d && d.sea) { if (t.water) return t.water <= d.sea; const c = cityAt(i); return !!c && c.p === u.p; }
    return !t.water || has(u.p, t.water === 2 ? 'deepkeels' : 'keelcraft');
  }
  K.canEnter = canEnter;
  const stepCost = (u, a, b) => { const d = u.ty ? U(u) : null; return d && (d.fly || d.sea) ? K.MV : S.road[a] && S.road[b] ? 1 : K.MV * (isLand(a) !== isLand(b) ? 2 : d && d.wild && isLand(b) ? 1 : T(b).mv); };
  K.fullMv = (u) => U(u).mv * K.MV;
  function blocked(u, i) {                 // someone else is standing there
    const c = cityAt(i);
    return (c && c.p !== u.p) || S.units.some((v) => v.x === i && v.p !== u.p);
  }
  // Dijkstra with integer buckets. maxCost limits reach; goal stops early.
  function search(u, goal, maxCost, avoid) {
    const cost = new Map([[u.x, 0]]), prev = new Map(), B = [[u.x]];
    const shut = new Set(S.cities.filter((c) => c.p !== u.p).map((c) => c.x)), foes = new Set(S.units.filter((v) => v.p !== u.p).map((v) => v.x)), late = K.MV * 4;
    // Someone else's town is never a way through. Someone else's unit will not stand there for ever, so a long route may
    // count on passing it, at the price of a few tiles: the walker waits in front of it or finds another way.
    for (let d = 0; d < B.length && d <= maxCost; d++) for (const a of B[d] || []) {
      if (cost.get(a) !== d) continue;
      if (a === goal) return { cost, prev };
      if (avoid && a !== u.x && foes.has(a)) continue;
      for (const b of NB[a]) {
        if (!canEnter(u, b) || b !== goal && (shut.has(b) || (avoid && foes.has(b)))) continue;
        const n = d + stepCost(u, a, b) + (b !== goal && foes.has(b) ? late : 0);
        if (n < (cost.get(b) ?? 1e9)) { cost.set(b, n); prev.set(b, a); (B[n] = B[n] || []).push(b); }
      }
    }
    return { cost, prev };
  }
  K.path = function (u, goal) {
    const { prev } = search(u, goal, 1500);
    if (!prev.has(goal)) return null;
    const o = [goal]; while (o[0] !== u.x) o.unshift(prev.get(o[0]));
    return o.slice(1);
  };
  // A tile holds one fighter and one civilian. A town holds any number of its own people.
  const roomFor = (u, i) => { if (blocked(u, i)) return false; const c = cityAt(i); return !!(c && c.p === u.p) || !S.units.some((v) => v !== u && v.x === i && !!U(v).civ === !!U(u).civ); };
  K.costs = (u) => search(u, -1, 1500, true).cost;   // what it costs this unit to reach every tile it can get to
  // Tiles reachable this turn: a unit may always take a step while it has any movement left. It cannot stop on a
  // tile that has no room for it, so when its movement runs out on one held by its own people it squeezes past them
  // to the first tile with room. Without that, one unit standing in a narrow pass would shut the pass to its own side.
  function reachMap(u) {
    const left = new Map([[u.x, u.mv]]), prev = new Map(), q = [u.x], out = new Set();
    while (q.length) {
      const a = q.shift(), m = left.get(a);
      if (m <= 0 && (a === u.x || roomFor(u, a))) continue;
      for (const b of NB[a]) {
        if (!canEnter(u, b) || blocked(u, b)) continue;
        const n = Math.max(0, m - stepCost(u, a, b));
        if (n > (left.get(b) ?? -1)) { left.set(b, n); prev.set(b, a); q.push(b); if (roomFor(u, b)) out.add(b); }
      }
    }
    return { out, prev };
  }
  K.reach = (u) => reachMap(u).out;
  // Walk toward goal as far as movement allows. Returns true if the unit moved.
  K.move = function (u, goal) {
    const r = reachMap(u); let p = null;   // within this turn's reach, go the way that reach found: the cheapest way overall can run out of movement one tile short
    if (r.out.has(goal)) { p = []; for (let a = goal; a !== u.x && a != null; a = r.prev.get(a)) p.unshift(a); } else p = K.path(u, goal);
    if (!p || !p.length) return false;
    let mv = u.mv, at = u.x, stop = -1, mvAt = 0;
    for (let k = 0; k < p.length && (mv > 0 || (at !== u.x && !roomFor(u, at))); k++) {   // out of movement on a tile with no room: squeeze on
      if (blocked(u, p[k])) break;
      mv = Math.max(0, mv - stepCost(u, at, p[k])); at = p[k];
      if (roomFor(u, at)) { stop = k; mvAt = mv; }
    }
    if (stop < 0) return false;
    const route = p.slice(0, stop + 1);
    K.emit('move', { u, from: u.x, route });
    u.x = p[stop]; u.mv = mvAt; u.fort = false; u.job = null; u.sleep = false;
    if (S.f[u.x] === 'ruin') ruin(u);
    if (!S.players[u.p].gloam) look(u.p);
    return true;
  };
  // Pages of the old chronicle turn up in sunken archives, at foreign courts and under great works. They change no rule.
  function page(p) { const P = S.players[p]; if (P.gloam || (P.pages || 0) >= K.PAGES) return; P.pages = (P.pages || 0) + 1; K.emit('page', { p, n: P.pages }); }
  // What a sunken archive holds is drawn by lot: embers, insight, old maps that teach a rank, a whole early craft, survivors who
  // join you, a survey of the land around, or, later in the game, a Shade that had made its den there.
  function ruin(u) {
    const P = S.players[u.p]; if (P.gloam) return;
    S.f[u.x] = null; page(u.p);
    const r = rnd(), d = U(u), coin = () => { const n = 25 + Math.floor(rnd() * 30); P.embers += n; log(`A sunken archive held ${n} embers.`, u.p, u.x, 'good'); };
    const craft = Object.keys(K.TECHS).filter((t) => K.canLearn(u.p, t) && K.TECHS[t].tier <= 2).sort((a, b) => K.TECHS[a].cost - K.TECHS[b].cost)[0];
    if (r < 0.3) coin();
    else if (r < 0.5) { P.prog += 18; log('A sunken archive yields 18 insight.', u.p, u.x, 'good'); }
    else if (r < 0.62) { u.xp += 20; u.hp = 100; log(`Old maps teach your ${d.name} a rank.`, u.p, u.x, 'good'); }
    else if (r < 0.72 && craft && S.turn > 8) { learn(u.p, craft); log(`A sunken archive held a whole craft: ${K.TECHS[craft].name}.`, u.p, u.x, 'good'); K.emit('tech', { p: u.p, t: craft }); }
    else if (r < 0.84) {                   // a tile has room for one fighter and one company of working people
      const ty = d.civ ? 'warden' : 'tender';
      if (S.units.some((v) => v !== u && v.x === u.x && !!U(v).civ === !d.civ)) coin();
      else { spawn(ty, u.p, u.x).mv = 0; log(`Survivors were living in the sunken archive. They join you as a ${K.UNITS[ty].name}.`, u.p, u.x, 'good'); }
    } else if (r < 0.94 || S.turn < 20 || !d.str) { for (const j of ring(u.x, 5)) P.seen[j] = 1; log('A sunken archive held an old survey. The land around is on your Table.', u.p, u.x, 'good'); }
    else {
      const g = S.players.findIndex((q) => q.gloam), o = NB[u.x].filter((i) => isLand(i) && !T(i).block && !cityAt(i) && !unitsAt(i).length);
      if (g < 0 || !o.length) coin(); else { spawn('shade', g, o[Math.floor(rnd() * o.length)]); log(`The sunken archive was a Shade's den. It rises beside your ${d.name}.`, u.p, u.x, 'bad'); }
    }
  }

  // ---------- combat ----------
  K.rank = (u) => Math.min(4, Math.floor((u.xp || 0) / 20));
  K.strength = function (u, defending, foe) {
    const d = U(u); let m = 1 + K.rank(u) * 0.1;
    if (K.fac(u.p).key === 'halden') m += 0.15;
    m += K.CHARTERS[S.players[u.p].ch].war || 0;
    if (defending) { m += T(u.x).def; if (u.fort) m += 0.25; if (S.river[u.x] >= 0) m += 0.2; }   // high ground, a dug-in position and a river to cross all help the defender
    if (S.players[u.p].gloam) { if (anyLight(u.x)) m -= 0.25 + S.players.reduce((a, q) => (q.gloam || !q.alive || !light(q.id)[u.x] ? a : Math.max(a, bonus(q.id).ward)), 0); } else if (light(u.p)[u.x]) m += 0.2;
    if (T(u.x).water && !d.sea && !d.fly) m *= 0.6;
    if (defending && d.guard) m *= d.guard;
    if (foe && d.bane && S.players[foe.p].gloam) m *= d.bane;
    return d.str * Math.max(0.2, m) * (0.5 + u.hp / 200);
  };
  K.cityStrength = function (c) {
    // Half the strength of the best defender in the town, counted as it would really defend: its rank, health, shield and
    // whether it is fortified all matter, so the garrison you choose and the orders you give it show in the town's defense.
    const g = unitsAt(c.x).filter((u) => U(u).str && !U(u).sea && !U(u).fly).reduce((a, u) => Math.max(a, K.strength(u, true)), 0);
    return 9 + c.pop * 0.8 + Math.min(18, S.players[c.p].techs.length * 0.4) + c.b.reduce((a, b) => a + (K.BUILDINGS[b].def || 0), 0) + (S.players[c.p].gloam ? 0 : bonus(c.p).def) + g * 0.5;
  };
  K.targetAt = function (u, i) {           // what would this unit hit on that tile?
    if (!U(u).str || i === u.x) return null;
    const c = cityAt(i);
    if (c) return atWar(u.p, c.p) ? { city: c } : null;
    const v = unitsAt(i).filter((x) => atWar(u.p, x.p)).sort((a, b) => U(b).str - U(a).str)[0];
    return v ? { unit: v } : null;
  };
  K.canHit = function (u, i) {
    if (u.mv <= 0) return null;
    const t = K.targetAt(u, i); if (!t || dist(u.x, i) > (U(u).rng || 1)) return null;
    if (!U(u).rng && !canEnter(u, i) && !(U(u).sea && cityAt(i))) return null;   // a ship can ram a town on the coast, but not chase anyone inland
    return t;
  };
  const dmg = (a, d) => Math.max(4, Math.min(100, 30 * Math.pow(a / d, 1.35)));
  K.forecast = function (u, i) {
    const t = K.canHit(u, i); if (!t) return null;
    let a = K.strength(u, false, t.unit); if (t.city && U(u).siege) a *= U(u).siege;
    if (t.unit && !U(t.unit).str) return { t, deal: U(u).rng ? 60 : 100, take: 0 };
    const d = t.city ? K.cityStrength(t.city) : K.strength(t.unit, true, u);
    return { t, deal: Math.round(dmg(a, d)), take: U(u).rng ? 0 : Math.round(dmg(d, a)) };
  };
  K.attack = function (u, i) {
    const f = K.forecast(u, i); if (!f) return false;
    const roll = () => 0.85 + rnd() * 0.3, deal = Math.round(f.deal * roll()), take = Math.round(f.take * roll());
    const foe = f.t.city ? f.t.city.p : f.t.unit.p, me = u.p, ranged = !!U(u).rng;
    u.fort = false; u.job = null; u.go = null; u.sleep = false; u.ex = false;
    K.emit('fight', { u, to: i, deal, take, ranged });
    if (f.t.city) {
      const c = f.t.city;
      c.hp -= deal; c.hit = S.turn; u.hp -= take; u.xp += 5; u.mv = 0;
      if (u.hp <= 0) { log(`Your ${U(u).name} fell attacking ${c.name}.`, me, i, 'bad'); kill(u); c.hp = Math.max(1, c.hp); }
      else if (c.hp <= 0) { if (ranged || U(u).nocap || U(u).sea) c.hp = 1; else takeCity(u, c); }
      else log(`${c.name} is under attack!`, foe, i, 'bad');
    } else {
      const v = f.t.unit;
      if (U(v).str) { v.hp -= deal; u.hp -= take; u.xp += 5; v.xp += 4; } else v.hp -= f.deal;
      if (v.hp <= 0 && u.hp <= 0) u.hp = 1;
      if (v.hp <= 0) {
        kill(v); u.xp += 6;
        if (S.players[foe].gloam) S.players[me].embers += 6;
        log(`Your ${U(u).name} defeated a ${U(v).name}.`, me, i, 'good');
        log(`Your ${U(v).name} was lost.`, foe, i, 'bad');
        if (!ranged && roomFor(u, i) && canEnter(u, i)) { K.emit('move', { u, from: u.x, route: [i] }); u.x = i; if (S.f[i] === 'ruin') ruin(u); }
      } else if (u.hp <= 0) { kill(u); log(`Your ${U(u).name} was lost.`, me, i, 'bad'); log(`Your ${U(v).name} held its ground.`, foe, i, 'good'); }
      u.mv = 0;
    }
    if (!S.players[me].gloam) look(me);
    checkAlive();
    return true;
  };
  function takeCity(u, c) {
    const old = c.p, G = S.players[u.p];
    if (G.gloam) {                         // the Gloam robs a town, it never rules one
      const n = Math.min(40, Math.max(0, Math.floor(S.players[old].embers * 0.4)));
      S.players[old].embers -= n; c.pop = Math.max(1, c.pop - 1); c.hp = 50; kill(u);
      log(`The Gloam swept through ${c.name}, taking ${n} embers.`, old, c.x, 'bad'); return;
    }
    unitsAt(c.x).forEach(kill);
    K.emit('move', { u, from: u.x, route: [c.x] }); u.x = c.x;
    c.p = u.p; c.pop = Math.max(1, c.pop - 1); c.hp = 40; c.q = null; c.queue = []; c.lock = []; c.auto = false; c.angry = false; c.lab = 0; c.b = c.b.filter((b) => !K.BUILDINGS[b].def); c.focus = 'balanced';
    const spoils = S.players[old].techs.filter((t) => K.canLearn(u.p, t));
    if (spoils.length) { const t = spoils[Math.floor(rnd() * spoils.length)]; learn(u.p, t); K.emit('tech', { p: u.p, t }); log(`Its scholars teach you ${K.TECHS[t].name}.`, u.p, c.x, 'good'); }
    dirty();
    const O = S.players[old], all = S.cities.filter((d) => d.p === old).reduce((a, d) => a + d.pop, 0) + c.pop, loot = Math.floor(Math.max(0, O.embers) * (c.pop / all) * 0.6);   // the town's share of its people's embers, less what was carried off
    O.embers -= loot; G.embers += loot;
    log(`You captured ${c.name}!${loot ? ` Its stores held ${loot} embers.` : ''}`, u.p, c.x, 'good'); log(`${c.name} has fallen.`, old, c.x, 'bad');
    checkAlive();
  }
  function learn(p, t) { const P = S.players[p]; if (has(p, t)) return; P.techs.push(t); if (P.cur === t) P.cur = null; onward(p); dirty(); }
  function checkAlive() {
    for (const P of S.players) if (P.alive && !P.gloam && !S.cities.some((c) => c.p === P.id) && !S.units.some((u) => u.p === P.id && u.ty === 'founders')) {
      P.alive = false; S.units = S.units.filter((u) => u.p !== P.id); for (const Q of S.players) { Q.pact[P.id] = false; P.pact[Q.id] = false; } dirty();
      S.players.forEach((q) => q.id !== P.id && !q.gloam && log(`${K.fac(P.id).name} is no more.`, q.id, null, 'news'));
    }
    const left = S.players.filter((P) => P.alive && !P.gloam);
    const me = S.players.find((P) => P.human);
    if (me && !me.alive) win(left[0]?.id ?? 0, 'conquest');
    else if (left.length === 1 && S.players.length > 2) win(left[0].id, 'conquest');
  }
  function win(p, how) { if (!S.over) { S.over = { p, how, turn: S.turn }; K.emit('over', S.over); } }

  // ---------- tender work ----------
  K.jobs = function (u) {
    const x = u.x;
    if (u.ty !== 'tender' || cityAt(x) || !isLand(x)) return [];
    const road = !S.road[x] && (S.own[x] < 0 || ownerOf(x) === u.p) ? ['road'] : [];
    if (ownerOf(x) !== u.p) return road;
    return road.concat(Object.keys(K.IMPROVE).filter((k) => { const m = K.IMPROVE[k]; return m.on.includes(T(x).key) && has(u.p, m.tech) && S.im[x] !== k; }));
  };
  // Founders can join a town instead of founding one. The town gains the population they set out with.
  K.joinHere = (u) => { const c = cityAt(u.x); return u.ty === 'founders' && u.mv > 0 && c && c.p === u.p && c.pop < K.popCap(c) ? c : null; };
  K.join = function (u) { const c = K.joinHere(u); if (!c) return false; c.pop++; claim(c); kill(u); dirty(); log(`Your Founders settle in ${c.name}. It grows to ${c.pop}.`, u.p, c.x, 'good'); return true; };
  // A fighting unit on land can wreck what a people it is at war with has built on the tile it stands on: the
  // improvement first, then the road. It takes the rest of the unit's turn.
  K.pillageHere = function (u) {
    const d = U(u), o = ownerOf(u.x); if (!d.str || d.sea || d.fly || u.mv <= 0 || cityAt(u.x) || o < 0 || o === u.p || !atWar(u.p, o)) return null;
    return S.im[u.x] ? { k: S.im[u.x], name: K.IMPROVE[S.im[u.x]].name } : S.road[u.x] ? { k: 'road', name: 'Road' } : null;
  };
  K.pillage = function (u) {
    const t = K.pillageHere(u); if (!t) return false; const o = ownerOf(u.x), c = K.city(S.own[u.x]);
    if (t.k === 'road') S.road[u.x] = 0; else S.im[u.x] = null;
    u.mv = 0; u.fort = false; if (!S.players[u.p].gloam) S.players[u.p].embers += 4; dirty();
    log(`Your ${U(u).name} wrecked a ${t.name.toLowerCase()} of the ${K.fac(o).name}, and carried off 4 embers.`, u.p, u.x, 'good'); log(`A ${t.name.toLowerCase()} near ${c.name} was wrecked.`, o, u.x, 'bad'); K.emit('wreck', { x: u.x, k: t.k });
    return true;
  };
  K.jobName = (k) => (k === 'road' ? 'Road' : K.IMPROVE[k].name);
  K.jobTurns = (k, p) => (k === 'road' ? (p != null && has(p, 'roadcraft') ? 1 : 2) : K.IMPROVE[k].turns);
  // Tiles still needing a road to join each town to its nearest older neighbor.
  function roadPlan(p) {
    if (cache['r' + p]) return cache['r' + p];
    const mine = S.cities.filter((c) => c.p === p), out = new Set();
    mine.forEach((c, k) => {
      const to = mine.slice(0, k).sort((a, b) => dist(a.x, c.x) - dist(b.x, c.x))[0];
      if (!to || dist(to.x, c.x) > 9) return;
      const way = K.path({ x: c.x, p }, to.x);
      if (way && way.every(isLand)) way.forEach((i) => { if (!S.road[i] && (S.own[i] < 0 || ownerOf(i) === p)) out.add(i); });
    });
    return (cache['r' + p] = [...out]);
  }
  K.startJob = (u, k) => { if (K.jobs(u).includes(k)) { u.job = { k, n: K.jobTurns(k, u.p) }; u.mv = 0; return true; } return false; };
  K.autoTender = function (u) {
    if (u.job || u.mv <= 0) return;
    let best = null, bs = 0;
    const lit = light(u.p);
    for (const c of S.cities) if (c.p === u.p) for (const i of ring(c.x, 2)) {
      if (ownerOf(i) !== u.p || cityAt(i) || !isLand(i) || T(i).block || S.units.some((v) => v !== u && v.x === i && (atWar(u.p, v.p) || U(v).civ))) continue;
      const worth = (k) => { const y = K.IMPROVE[k].y, m = bonus(u.p).im[k] || [0, 0, 0, 0]; return (y[0] + m[0]) * 1.2 + (y[1] + m[1]) * 1.15 + y[2] + m[2] + (y[3] + m[3]) * 0.7; };
      const k0 = Object.keys(K.IMPROVE).filter((k) => k !== 'beacon' && K.IMPROVE[k].on.includes(T(i).key) && has(u.p, K.IMPROVE[k].tech)).sort((a, b) => worth(b) - worth(a))[0];
      let k = null, s = 0;
      if (!S.im[i] && k0) { k = k0; s = 6 + (S.f[i] ? 3 : 0); }
      if (has(u.p, 'beaconry') && !S.im[i]) { const g = ring(i, 2).filter((j) => isLand(j) && !lit[j]).length; if (g >= 4 && 3 + g > s) { k = 'beacon'; s = 3 + g; } }
      if (!k) continue;
      s -= dist(u.x, i) * 0.9;
      if (s > bs) { bs = s; best = [i, k]; }
    }
    if (!best || bs < 6) {                // roads matter more than far-off fields
      const r = roadPlan(u.p).filter((i) => !S.road[i] && !S.units.some((v) => v !== u && v.x === i && (v.p !== u.p || U(v).civ))).sort((a, b) => dist(u.x, a) - dist(u.x, b))[0];
      if (r != null && (!best || 6 - dist(u.x, r) * 0.6 > bs)) best = [r, 'road'];
    }
    if (!best) return;
    if (u.x === best[0]) K.startJob(u, best[1]); else { K.move(u, best[0]); if (u.x === best[0] && u.mv > 0) K.startJob(u, best[1]); }
  };

  // ---------- diplomacy ----------
  K.might = (p) => S.units.filter((u) => u.p === p).reduce((a, u) => a + U(u).str * (u.hp / 100), 0) + 1;
  K.declare = function (a, b) {
    if (atWar(a, b)) return;
    const A = S.players[a], B = S.players[b];
    A.war[b] = B.war[a] = true; A.warAt[b] = B.warAt[a] = S.turn; A.pact[b] = B.pact[a] = false; B.op[a] = Math.min(B.op[a], 0) - 40; A.op[b] -= 15;
    log(`${K.fac(a).name} declared war on you.`, b, null, 'bad'); log(`You are at war with ${K.fac(b).name}.`, a, null, 'bad');
  };
  K.wantsPeace = (ai, q) => { const P = S.players[ai], long = S.turn - (P.warAt[q] || 0); return long >= 8 && (long > 28 || K.might(ai) < K.might(q) * 1.15); };
  K.peace = function (a, b) {
    const A = S.players[a], B = S.players[b];
    A.war[b] = B.war[a] = false; A.warAt[b] = B.warAt[a] = S.turn; A.op[b] = Math.max(A.op[b], -5); B.op[a] = Math.max(B.op[a], -5);
    log(`Peace with ${K.fac(b).name}.`, a, null, 'good'); log(`Peace with ${K.fac(a).name}.`, b, null, 'good');
  };
  K.gift = (a, b, n) => { const A = S.players[a]; if (A.embers < n) return false; A.embers -= n; S.players[b].embers += n; S.players[b].op[a] += Math.round(n * 0.3); return true; };
  K.pact = (a, b) => { if (atWar(a, b) || S.players[b].op[a] < 25) return false; S.players[a].pact[b] = S.players[b].pact[a] = true; return true; };

  // Swap one discovery each. Returns the fairest pair, or null.
  K.swapOffer = function (a, b) {
    if (atWar(a, b) || S.players[b].op[a] < 0) return null;
    const c = (t) => K.TECHS[t].cost, get = S.players[b].techs.filter((t) => K.canLearn(a, t)), give = S.players[a].techs.filter((t) => K.canLearn(b, t));
    let best = null, bs = -1;
    for (const g of get) for (const v of give) if (c(v) >= c(g) * 0.75 && c(g) - c(v) * 0.3 > bs) { bs = c(g) - c(v) * 0.3; best = { get: g, give: v }; }
    return best;
  };
  K.swap = function (a, b) {
    const o = K.swapOffer(a, b); if (!o) return false;
    learn(a, o.get); learn(b, o.give); K.emit('tech', { p: a, t: o.get }); K.emit('tech', { p: b, t: o.give }); S.players[a].op[b] += 4; S.players[b].op[a] += 4;
    log(`You swapped ${K.TECHS[o.give].name} for ${K.TECHS[o.get].name}.`, a, null, 'good'); log(`You swapped ${K.TECHS[o.get].name} for ${K.TECHS[o.give].name}.`, b, null, 'good');
    return true;
  };

  // ---------- packtrains and refits ----------
  // A Packtrain sells one load in a town at least 4 tiles from its home town, then has to load again at home. A market
  // that has just been supplied pays less: the price climbs back to full over K.GLUT turns, for each people separately.
  // So one route pays about the same however fast the road is, and more routes need more towns to sell in.
  K.GLUT = 16;
  const glut = (c, p, at = S.turn) => { const t = c.sold && c.sold[p]; return t == null ? 1 : Math.max(0.2, Math.min(1, (at - t) / K.GLUT)); };
  const homeOf = (u) => { const h = K.city(u.home); return h && h.p === u.p ? h : null; };
  function tradeVal(u, c, at = S.turn) {   // what a loaded Packtrain would get in this town
    if (!c || c.id === u.home || atWar(u.p, c.p)) return 0;
    const h = homeOf(u), far = h ? dist(h.x, c.x) : 4; if (far < 4) return 0;
    return Math.round((14 + far * 3.5) * (c.p === u.p ? 1 : 1.5) * glut(c, u.p, at));
  }
  K.loaded = function (u) {                // an empty Packtrain loads the moment it stands in its home town; one whose home is gone adopts the town it is in
    if (u.ty === 'packtrain' && u.empty) { const c = cityAt(u.x), h = homeOf(u); if (c && c.p === u.p && (!h || h === c)) { u.home = c.id; u.empty = false; } }
    return !u.empty;
  };
  K.tradeHere = function (u) {
    if (u.ty !== 'packtrain' || u.mv <= 0 || !K.loaded(u)) return null;
    const c = [u.x, ...NB[u.x]].map(cityAt).filter((c) => tradeVal(u, c) > 0).sort((a, b) => tradeVal(u, b) - tradeVal(u, a))[0];
    if (!c) return null;
    const g = glut(c, u.p); return { c, n: tradeVal(u, c), full: g >= 1, wait: g >= 1 ? 0 : Math.ceil(K.GLUT - (S.turn - c.sold[u.p])) };
  };
  K.trade = function (u) {
    const t = K.tradeHere(u); if (!t) return false;
    const P = S.players[u.p], h = homeOf(u); P.embers += t.n; P.prog += Math.round(t.n / 3);
    if (t.c.p !== u.p) S.players[t.c.p].op[u.p] += t.full ? 5 : 2;
    (t.c.sold = t.c.sold || {})[u.p] = S.turn; u.empty = true; u.mv = 0; u.to = null;
    log(`Your Packtrain traded in ${t.c.name}: ${t.n} embers and ${Math.round(t.n / 3)} insight.${u.auto ? '' : h ? ` It loads again in ${h.name}.` : ''}`, u.p, t.c.x, 'good'); return true;
  };
  // Trade automatically: pick the best market that will pay full price, walk there, sell, walk home, load, and go again.
  // It waits at home while every market is glutted, and stops only for an enemy or when there is nowhere to trade at all.
  K.autoTrade = function (u) {
    if (!u.auto || u.ty !== 'packtrain' || u.mv <= 0 || !S.units.includes(u)) return;
    const stop = (why, kind) => { u.auto = false; u.to = null; log(`Your Packtrain stopped trading: ${why}.`, u.p, u.x, kind || 'news'); };
    if (K.threat(u)) return stop('an enemy is near', 'bad');
    const mine = S.cities.filter((c) => c.p === u.p); if (!mine.length) return stop('it has no town to load in');
    if (!K.loaded(u)) {                    // sold out: home for more
      let h = homeOf(u); if (!h) { h = mine.slice().sort((a, b) => dist(a.x, u.x) - dist(b.x, u.x))[0]; u.home = h.id; }
      if (u.x !== h.x && !K.path(u, h.x)) return stop(`it cannot find a way home to ${h.name}`);
      if (u.x !== h.x) K.move(u, h.x);
      if (!K.loaded(u) || u.mv <= 0) return;
    }
    const P = S.players[u.p], spd = U(u).mv, taken = new Set(S.units.filter((v) => v !== u && v.p === u.p && v.auto && v.ty === 'packtrain' && v.to != null).map((v) => v.to));
    const stand = (c) => (c.p === u.p ? (c.x === u.x || K.path(u, c.x) ? c.x : undefined) : NB[c.x].filter((i) => canEnter(u, i) && !cityAt(i)).sort((a, b) => dist(a, u.x) - dist(b, u.x)).find((i) => i === u.x || K.path(u, i)));   // where it sells from: inside its own people's towns, beside anyone else's
    let c = K.city(u.to); if (c && (tradeVal(u, c) <= 0 || taken.has(c.id) || glut(c, u.p, S.turn + Math.ceil(dist(u.x, c.x) / spd)) < 1)) c = null;
    if (!c) {
      const all = S.cities.filter((c) => (c.p === u.p || P.seen[c.x]) && tradeVal(u, c, S.turn + K.GLUT) > 0);
      if (!all.length) return stop('there is no town to sell in. It needs one at least 4 tiles from its home town');
      const h = homeOf(u), open = all.filter((c) => !taken.has(c.id) && glut(c, u.p, S.turn + Math.ceil(dist(u.x, c.x) / spd)) >= 1)
        .map((c) => [c, tradeVal(u, c, S.turn + K.GLUT) / (dist(u.x, c.x) + (h ? dist(c.x, h.x) : 0) + 6 * spd)]).sort((a, b) => b[1] - a[1]);
      for (const [o] of open.slice(0, 6)) { const i = stand(o); if (i != null) { c = o; break; } }
      if (!c) { u.to = null; return; }     // every market is glutted or out of reach for now: wait
      u.to = c.id;
    }
    const sell = () => { const t = K.tradeHere(u); if (t && t.c === c && (t.full || glut(c, u.p) >= 1)) { K.trade(u); return true; } return false; };
    if (sell()) return;
    const i = stand(c); if (i == null) { u.to = null; return; }
    if (i !== u.x) K.move(u, i);
    if (S.units.includes(u) && u.mv > 0) sell();
  };
  K.helpHere = (u) => { const c = cityAt(u.x); return u.ty === 'packtrain' && c && c.p === u.p && c.q && c.q[0] === 'w' && K.loaded(u) ? c : null; };
  K.help = (u) => { const c = K.helpHere(u); if (!c) return false; c.lab += 38; log(`A Packtrain adds 38 labor to ${K.item(c.q, c.p).name}.`, u.p, c.x, 'good'); kill(u); return true; };
  K.refit = function (u) {
    let to = null; for (let k = K.UPGRADE[U(u).for || u.ty]; k; k = K.UPGRADE[k]) if (has(u.p, K.UNITS[k].tech)) to = K.mine(u.p, 'u', k);   // the newest in its line that this people can make
    if (!to) return null;
    const c = cityAt(u.x); return { to, cost: (K.UNITS[to].cost - U(u).cost) * 2, ok: !!c && c.p === u.p && u.mv > 0 };
  };
  // An envoy parleys in a foreign town: warmer relations, and one discovery they know that you could learn.
  K.parleyHere = function (u) {
    if (u.ty !== 'envoy' || u.mv <= 0) return null;
    const c = [u.x, ...NB[u.x]].map(cityAt).find((c) => c && c.p !== u.p && !S.players[c.p].gloam && !atWar(u.p, c.p)); if (!c) return null;
    const get = S.players[c.p].techs.filter((t) => K.canLearn(u.p, t)).sort((a, b) => K.TECHS[a].cost - K.TECHS[b].cost);
    return { c, t: get[0] || null };
  };
  K.parley = function (u) {
    const o = K.parleyHere(u); if (!o) return false;
    const q = o.c.p; S.players[q].op[u.p] = Math.min(60, S.players[q].op[u.p] + 14); S.players[u.p].op[q] = Math.min(60, S.players[u.p].op[q] + 6);
    if (o.t) { learn(u.p, o.t); K.emit('tech', { p: u.p, t: o.t }); }
    log(`Your Envoy was received in ${o.c.name}.${o.t ? ` Its scholars shared ${K.TECHS[o.t].name}.` : ' They had nothing new to teach.'}`, u.p, o.c.x, 'good'); log(`An Envoy of ${K.fac(u.p).name} was received in ${o.c.name}.`, q, o.c.x, 'news');
    page(u.p); kill(u); return true;
  };
  K.doRefit = function (u) {
    const r = K.refit(u), P = S.players[u.p]; if (!r || !r.ok || P.embers < r.cost) return false;
    P.embers -= r.cost; u.ty = r.to; u.mv = 0; log(`Your unit is now a ${U(u).name}.`, u.p, u.x, 'good'); return true;
  };

  // ---------- turn flow ----------
  function begin(p) {
    const P = S.players[p]; if (!P.alive) return;
    let e = -K.upkeep(p), s = 0;
    for (const c of S.cities.filter((c) => c.p === p)) { const y = runCity(c); e += y[3]; s += y[2]; }
    P.embers = Math.round((P.embers + e) * 10) / 10; P.prog += s;
    if (P.embers < 0) {
      P.embers = 0;
      const v = S.units.filter((u) => u.p === p && !U(u).civ).sort((a, b) => U(a).str - U(b).str)[0];
      if (v && e < 0) { kill(v); log(`No embers left to pay your ${v.ty === 'wayfarer' ? 'Wayfarer' : U(v).name}. It leaves.`, p, v.x, 'bad'); }
    }
    if (P.cur && P.prog >= K.techCost(p, P.cur)) {
      const t = P.cur; P.prog -= K.techCost(p, t); P.techs.push(t); P.cur = null; const aim = P.goal; onward(p); dirty();
      log(`Discovered ${K.TECHS[t].name}.${P.cur ? ` Now studying ${K.TECHS[P.cur].name}${aim && aim !== P.cur ? `, on the way to ${K.TECHS[aim].name}` : ''}.` : ''}`, p, null, 'good'); K.emit('tech', { p, t });
    } else if (!P.cur) { if (allKnown(p)) { P.embers = Math.round((P.embers + P.prog * 0.5) * 10) / 10; P.prog = 0; } else P.prog = Math.min(P.prog, 60); }   // with nothing left to learn, insight is worth half its weight in embers
    for (const u of S.units.filter((u) => u.p === p)) {
      const c = cityAt(u.x), rested = u.mv === K.fullMv(u);
      if (u.hp < 100 && (rested || u.fort || c)) u.hp = Math.min(100, u.hp + (c ? (hasB(c, 'infirmary') ? 100 : 25) : light(p)[u.x] ? 15 : u.p && P.gloam ? 5 : 6) * (P.gloam ? 1 : bonus(p).heal));
      if (u.job && --u.job.n <= 0) { if (u.job.k === 'road') S.road[u.x] = 1; else S.im[u.x] = u.job.k; if (!u.auto) log(`${K.jobName(u.job.k)} finished.`, p, u.x, 'good'); u.job = null; dirty(); }
      u.mv = u.job ? 0 : K.fullMv(u); u.skip = false; K.loaded(u);
      if ((u.sleep || u.ex) && K.threat(u)) { log(`Your ${U(u).name} ${u.ex ? 'stopped exploring' : 'woke'}: an enemy is near.`, p, u.x, 'bad'); u.sleep = u.ex = false; }
    }
    if (P.turmoil) P.turmoil--;
    if (P.human) for (const c of S.cities) if (c.p === p && c.auto && (!c.q || (c.q[0] === 'x' && S.turn % 4 === 0))) K.autoTown(c);   // a steward looks up from coalmaking now and then
    if (!P.gloam) { look(p); if (K.lightShare(p) >= K.LIGHT_GOAL) win(p, 'radiance'); }
  }
  function gloamTurn(g) {
    const lv = K.LEVELS[S.level].gloam, cap = Math.min(9, 1 + S.turn / 18) * lv, mine = S.units.filter((u) => u.p === g);
    if (S.turn > 8 && mine.length < cap && rnd() < 0.3 * lv) {
      const spots = [];
      for (let i = 0; i < W * H; i++) if (isLand(i) && !T(i).block && !anyLight(i) && !unitsAt(i).length && S.cities.every((c) => dist(c.x, i) >= 4)) spots.push(i);
      if (spots.length) spawn(S.turn > 170 && rnd() < 0.45 ? 'umbra' : S.turn > 80 && rnd() < 0.6 ? 'dread' : 'shade', g, spots[Math.floor(rnd() * spots.length)]);
    }
    for (const u of mine) {
      u.mv = K.fullMv(u);
      const near = ring(u.x, 4), prey = near.filter((i) => K.targetAt(u, i) && canEnter(u, i)).sort((a, b) => dist(u.x, a) - dist(u.x, b))[0], from = u.x;
      const drift = () => { const o = [...K.reach(u)].filter(isLand); if (o.length && rnd() < 0.7) K.move(u, o[Math.floor(rnd() * o.length)]); };
      if (prey != null && u.hp > 35) {
        if (dist(u.x, prey) > 1) stepNear(u, prey);
        if (S.units.includes(u) && u.mv > 0 && K.canHit(u, prey)) K.attack(u, prey);
        else if (S.units.includes(u) && u.x === from && dist(u.x, prey) > 1) drift();   // no way closer: move on
      } else drift();
    }
  }
  // Move toward a tile that is itself occupied, stopping beside it.
  function stepNear(u, i) {
    const r = [...K.reach(u)].sort((a, b) => dist(a, i) - dist(b, i))[0];
    if (r != null && dist(r, i) < dist(u.x, i)) return K.move(u, r);
    return false;
  }
  K.stepNear = stepNear;
  K.score = (p) => Math.round(S.cities.filter((c) => c.p === p).reduce((a, c) => a + 5 + c.pop * 3, 0) + S.players[p].techs.length * 4 + light(p).reduce((a, b) => a + b, 0) / 3 + Object.values(S.works).filter((id) => K.city(id)?.p === p).length * 15);
  K.threat = (u) => S.units.some((v) => atWar(u.p, v.p) && dist(u.x, v.x) <= 2);
  function roam(u) {                       // an explorer carries on by itself until something stops it
    if (!u.ex || u.mv <= 0 || !S.units.includes(u)) return;
    const r = K.threat(u) ? 'foe' : K.autoExplore(u);
    if (r !== 'moved') { u.ex = false; log(`Your ${U(u).name} ${r === 'foe' ? 'stopped exploring: an enemy is near' : r === 'done' ? 'has nothing left to explore' : 'cannot explore any further from here'}.`, u.p, u.x, r === 'foe' ? 'bad' : 'news'); }
  }
  K.standing = (u) => { // carry out standing orders at end of turn
    if (u.auto) (u.ty === 'packtrain' ? K.autoTrade : K.autoTender)(u);
    roam(u);
    if (u.go != null && u.mv > 0) {
      if (u.x === u.go) u.go = null;
      else if (K.move(u, u.go)) { u.held = 0; if (u.x === u.go) u.go = null; }
      else if (!K.path(u, u.go) || (u.held = (u.held || 0) + 1) > 3) { u.go = null; u.held = 0; log(`Your ${U(u).name} cannot get through, and has stopped.`, u.p, u.x, 'news'); }   // someone is standing in the way: wait a few turns for them to move
    }
  };
  K.endTurn = function () {
    if (S.over) return;
    for (const u of [...S.units]) if (S.players[u.p].human) K.standing(u);
    for (const P of S.players) {
      if (P.human || !P.alive || S.over) continue;
      if (P.gloam) { begin(P.id); gloamTurn(P.id); } else { begin(P.id); if (!S.over) K.aiTurn(P.id); }
    }
    checkAlive();
    if (S.over) return;
    S.turn++;
    for (const P of S.players) if (P.human) begin(P.id);
    if (!S.over) for (const u of [...S.units]) if (S.players[u.p].human) roam(u);   // explorers move first, so the new turn opens on what they found
    if (S.turn > K.MAX_TURNS) { const b = S.players.filter((p) => p.alive && !p.gloam).sort((a, c) => K.score(c.id) - K.score(a.id))[0]; win(b.id, 'legacy'); }
  };
  K.siteScore = siteScore; K.landmasses = landmasses; K.roomFor = roomFor;
})(typeof globalThis !== 'undefined' ? globalThis : window);
