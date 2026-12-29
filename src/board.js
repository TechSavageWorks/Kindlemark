// Kindlemark: draws the board every frame and turns pointer input into tile clicks.
(function () {
  const A = K.art, B = (K.board = {}), cv = document.getElementById('board'), g = cv.getContext('2d'), MS = 0.3;
  let LS = 1.75;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let land, mist, painted = '', fresh = true, vis = null, me = 0, dpr = 1, stale = true, cam = { x: 0, y: 0, z: 1 }, glide = null, anim = new Map(), floats = [], fx = [], hover = -1, scraps = [], peels = [], marks = new Map(), settle = new Map(), born = new Map(), towns = null, drawn = new Map(), clock = 0;
  B.cam = cam; B.sel = null; B.reach = null; B.me = () => me;
  B.visible = (i) => !!(vis && vis[i]);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  B.start = function (p) { me = p; const s = A.size(); LS = A.LS = Math.min(1.75, Math.sqrt(11e6 / (s.w * s.h))); land = mk(Math.ceil(s.w * LS), Math.ceil(s.h * LS)); mist = mk(s.w * MS, s.h * MS); painted = ''; fresh = true; anim.clear(); floats = []; fx = []; scraps = []; peels = []; marks.clear(); settle.clear(); born.clear(); towns = null; drawn.clear(); B.sel = B.reach = null; B.refresh(); };
  B.refresh = () => { stale = true; };
  function layers(now0) {
    const S = K.get(); vis = K.look(me);
    // The land layer is costly, so redraw it only when something painted on it has changed.
    const now = JSON.stringify([A.grid, S.im, S.f, S.own, S.road, S.cities.map((c) => [c.x, c.p, K.lightRadius(c)])]), jobs = K.fog.ok ? [] : [[mist, (x) => A.mist(x, vis, S.players[me].seen), MS]];
    const torn = K.fog.ok ? K.fog.mask(S.players[me].seen, vis, fresh || calm.matches) : null;
    if (torn && torn.length && !calm.matches) rip(torn, now0);
    fresh = false;
    if (now !== painted) { painted = now; jobs.push([land, (x) => { A.terrain(x); borders(x, S); glows(x, S); }, LS]); }
    for (const [c, f, k] of jobs) { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, 0, 0); f(x); }
    stale = false; mini();
  }
  B.resize = () => { dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; };
  addEventListener('resize', B.resize); B.resize();
  const clamp = () => { const s = A.size(), vw = innerWidth / cam.z / 2, vh = innerHeight / cam.z / 2; const f = (v, half, full) => (half * 2 > full + 200 ? full / 2 : Math.max(half - 100, Math.min(full - half + 100, v))); cam.x = f(cam.x, vw, s.w); cam.y = f(cam.y, vh, s.h); };
  B.zoom = (k, sx = innerWidth / 2, sy = innerHeight / 2) => { const w = B.world(sx, sy); cam.z = Math.max(0.45, Math.min(2.2, cam.z * k)); cam.x = w.x - (sx - innerWidth / 2) / cam.z; cam.y = w.y - (sy - innerHeight / 2) / cam.z; clamp(); };
  B.world = (sx, sy) => ({ x: (sx - innerWidth / 2) / cam.z + cam.x, y: (sy - innerHeight / 2) / cam.z + cam.y });
  B.pan = (dx, dy) => { glide = null; cam.x += dx / cam.z; cam.y += dy / cam.z; clamp(); };
  B.goto = (i, now, side = 0, down = 0) => { const p = A.top(i); p.x += side / cam.z; p.y += down / cam.z; if (now || calm.matches) { glide = null; cam.x = p.x; cam.y = p.y; clamp(); } else glide = p; };
  B.pick = function (sx, sy) {
    const S = K.get(), w = B.world(sx, sy), r0 = Math.round((w.y - A.R) / A.DY); let best = -1, bd = A.R * 1.15;
    for (let r = Math.max(0, r0 - 1); r <= Math.min(S.H - 1, r0 + 2); r++) { const c0 = Math.round((w.x - 10) / A.DX - 0.5 - 0.5 * (r & 1)); for (let c = Math.max(0, c0 - 1); c <= Math.min(S.W - 1, c0 + 1); c++) { const p = A.top(r * S.W + c), d = Math.hypot(p.x - w.x, (p.y - w.y) / A.SQ); if (d < bd) { bd = d; best = r * S.W + c; } } }
    return best;
  };
  // A unit that has just won a fight waits for the loser's card to come apart before it steps onto the tile.
  B.moved = (u, from, route) => { if (!calm.matches) { const old = anim.get(u.id), won = fx.some((e) => e.u === u && !e.ranged); anim.set(u.id, { pts: [...(old ? old.pts : [A.top(from)]), ...route.map(A.top)], t: old ? old.t : performance.now() + (won ? 620 : 0) }); } };
  B.float = (i, text, color) => floats.push({ i, text, color, t: performance.now(), tilt: rnd(-0.13, 0.13), drift: rnd(-12, 12) });

  // What an attack does to paper depends on who strikes: blades cut, pikes and sling stones punch holes,
  // beasts and giants crumple, focused light burns, and the mist leaves paper sodden.
  const KIND = { warden: 'cut', wayfarer: 'cut', billhook: 'cut', skiff: 'cut', kite: 'cut', pikeguard: 'pierce', slinger: 'pierce', archer: 'pierce', hearthguard: 'pierce', lancer: 'pierce', mirrorshield: 'pierce', boltbarge: 'pierce', ridgeback: 'crush', colossus: 'crush', gatebreaker: 'crush', bulwark: 'crush', stormrider: 'crush', wavecutter: 'crush', ironprow: 'crush',
    stormglass: 'burn', emberblade: 'burn', sunlance: 'burn', thunderhull: 'burn', skybarge: 'burn', shade: 'wilt', dread: 'wilt', umbra: 'wilt' };
  const kindOf = (ty) => KIND[ty] || 'crush';
  function mark(id, k) { const l = marks.get(id) || []; l.push({ k, x: rnd(-10, 10), y: rnd(-38, -9), a: rnd(0, 3.14), s: rnd(0.85, 1.2) }); if (l.length > 5) l.shift(); marks.set(id, l); }
  B.fight = (e, from) => {
    const S = K.get(), v = K.cityAt(e.to) ? null : S.units.find((x) => x.x === e.to && x.p !== e.u.p), kind = kindOf(e.u.ty), back = v ? kindOf(v.ty) : 'crush', now = performance.now(), hit = now + (e.ranged ? 260 : 140);
    if (v && e.deal > 0) mark(v.id, kind);
    if (e.take > 0) mark(e.u.id, back);
    if (calm.matches) return;
    fx.push({ ...e, from, t: now, kind, back, v: v ? v.id : -1 });
    const a = A.top(from), b = A.top(e.to), w = Math.atan2(b.y - a.y, b.x - a.x);
    chads(b, kind, hit, w); if (e.take > 0) chads(a, back, hit + 70, w + Math.PI);
  };
  function lunge(u, now) { const e = fx.find((x) => x.u === u && !x.ranged); if (!e) return [0, 0]; const k = Math.min(1, (now - e.t) / 280), a = A.top(e.from), b = A.top(e.to), s = Math.sin(k * Math.PI) * 0.42; return [(b.x - a.x) * s, (b.y - a.y) * s]; }
  function effects(now) {
    fx = fx.filter((e) => now - e.t < 650);
    for (const e of fx) {
      const a = A.top(e.from), b = A.top(e.to), k = (now - e.t) / 1000, hit = e.ranged ? 0.26 : 0.14, q = Math.min(1, Math.max(0, (k - hit) / 0.22));
      if (e.ranged && k < hit) {
        const f = k / hit;
        if (e.kind === 'burn') {             // a flat strip of focused light
          const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, w = 5 * Math.sin(f * Math.PI) + 1.5;
          g.fillStyle = '#ffe9a8'; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(a.x + nx * 1.5, a.y - 22 + ny * 1.5); g.lineTo(b.x + nx * w, b.y - 20 + ny * w); g.lineTo(b.x - nx * w, b.y - 20 - ny * w); g.lineTo(a.x - nx * 1.5, a.y - 22 - ny * 1.5); g.fill(); g.globalAlpha = 1;
        } else {                             // a screwed-up paper pellet, thrown in an arc
          const x = a.x + (b.x - a.x) * f, gy = a.y + (b.y - a.y) * f, y = gy - 22 - Math.sin(f * Math.PI) * 28;
          g.fillStyle = 'rgba(25,18,34,.25)'; g.beginPath(); g.ellipse(x + 4, gy + 6, 5, 2.4, 0, 0, 7); g.fill();
          g.save(); g.translate(x, y); g.rotate(f * 9); g.fillStyle = '#f3e9d2'; g.beginPath(); for (let n = 0; n < 7; n++) { const w = n * 0.9, r = n % 2 ? 5.4 : 4; n ? g.lineTo(Math.cos(w) * r, Math.sin(w) * r) : g.moveTo(Math.cos(w) * r, Math.sin(w) * r); } g.fill();
          g.fillStyle = 'rgba(60,40,70,.25)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(5.4, 0); g.lineTo(2.5, 4); g.lineTo(-3, 3.4); g.fill(); g.restore();
        }
      }
      if (k >= hit && q < 1 && e.kind === 'cut') {   // the blade's path: a pale sliver that opens across the card
        const L = 24, x1 = -L + 2 * L * Math.min(1, q * 2.6), m = (x1 - L) / 2;
        g.save(); g.translate(b.x, b.y - 24); g.rotate(b.x >= a.x ? -0.75 : 0.75 - Math.PI); g.globalAlpha = 1 - q; g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(m, -4.5, x1, 0); g.quadraticCurveTo(m, 2.5, -L, 0); g.fill(); g.restore();
      }
      if (k >= hit && q < 1 && e.kind === 'burn') { g.globalAlpha = 0.65 * (1 - q); g.fillStyle = '#ffb347'; g.beginPath(); g.arc(b.x, b.y - 24, 7 + 11 * q, 0, 7); g.fill(); g.globalAlpha = 1; }
    }
  }
  // ---------- paper in motion ----------
  // A scrap is a loose piece of paper. It lifts at one edge and curls (each strip of it is a little further through
  // its flip than the next), then the wind takes it: it tumbles, slips sideways as it turns, falls slowly when flat.
  const MISTS = ['#998fd1', '#786eb3', '#594f91'], rnd = (a, b) => a + Math.random() * (b - a), fresh2 = [];
  function scrap(o) {
    // a ragged outline, and inside it the printed face: the gap between the two is the pale torn fiber
    const pts = [], inn = [], lobes = 2 + ((Math.random() * 3) | 0), ph = rnd(0, 6.28), q = o.squash || 1;
    if (!o.card) for (let k = 0, n = o.n || 22; k < n; k++) { const w = (k / n) * 6.283, r = o.R * (0.8 + 0.15 * Math.sin(w * lobes + ph) + rnd(-0.1, 0.1)), i = o.rim ? rnd(0.85, 0.98) : 1; pts.push(Math.cos(w) * r, Math.sin(w) * r * q); inn.push(Math.cos(w) * r * i, Math.sin(w) * r * q * i); }
    scraps.push({ inn, z: 0, vx: 0, vy: 0, vz: 0, f: 0, vf: 0, va: rnd(-0.9, 0.9), spin: rnd(6, 9), sway: rnd(380, 620), ph: rnd(0, 6), strips: 5, curl: 0.55, weight: 40, up: 150, life: 1.7, wx: 0, wy: 0, pts, ...o });
  }
  // Newly seen land is not uncovered by a fade. The piece of mist that lay over it comes off whole: gripped at the
  // edge nearest the land already known, peeled back over itself, and pulled away. The piece is not drawn to a
  // made-up outline. The mist shader works it out: whatever each of the five sheets of mist had there and no
  // longer has. So the torn edge of the piece and the tear line it leaves in the mist are the same line.
  function reach(grp) {                    // a loose line well outside a patch of tiles; it only keeps separate patches apart
    const path = new Path2D(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const e of grp) { const c = A.pos(e.i), y = (c.y + A.top(e.i).y) / 2; A.PT.forEach(([a, b], n) => (n ? path.lineTo(c.x + a * 2.5, y + b * 2.5) : path.moveTo(c.x + a * 2.5, y + b * 2.5))); path.closePath(); x0 = Math.min(x0, c.x - 100); x1 = Math.max(x1, c.x + 100); y0 = Math.min(y0, y - 82); y1 = Math.max(y1, y + 82); }
    return { path, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const tinted = (shape, col) => { const c = mk(shape.width, shape.height), q = c.getContext('2d'); q.fillStyle = col; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = 'destination-in'; q.drawImage(shape, 0, 0); q.globalCompositeOperation = 'source-over'; return c; };
  function rip(torn, now) {
    const left = new Map(torn.map((e) => [e.i, e])), groups = [], z = cam.z * dpr;
    for (const e of torn) { if (!left.has(e.i)) continue; const grp = [], todo = [e]; left.delete(e.i); while (todo.length) { const c = todo.pop(); grp.push(c); for (const j of K.nb(c.i)) { const o = left.get(j); if (o) { left.delete(j); todo.push(o); } } } groups.push(grp); }
    groups.sort((a, b) => b.length - a.length);
    let n = 0;
    for (const grp of groups.slice(0, 6)) {
      let dx = 0, dy = 0; for (const e of grp) if (e.depth === 1 && e.from >= 0) { const p = A.pos(e.i), q = A.pos(e.from); dx += p.x - q.x; dy += p.y - q.y; }
      const len = Math.hypot(dx, dy); if (len < 1) { dx = 0.8; dy = -0.6; } else { dx /= len; dy /= len; }
      const { path, x, y, w, h } = reach(grp), k = Math.min(1, 1800 / (Math.max(w, h) * z));
      const grab = (mode) => { const src = K.fog.draw(Math.ceil(w * z * k), Math.ceil(h * z * k), x + w / 2, y + h / 2, z * k, now, mode), c = mk(src.width, src.height), q = c.getContext('2d'); q.setTransform(c.width / w, 0, 0, c.height / h, (-x * c.width) / w, (-y * c.height) / h); q.clip(path); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(src, 0, 0); return c; };
      const img = grab(2), shape = grab(3), W = shape.width, H = shape.height, px = shape.getContext('2d').getImageData(0, 0, W, H).data;
      let sa = 1e9, sb = -1e9, ca = 1e9, cb = -1e9;                 // how far the piece really reaches, along and across the pull
      for (let b = 0; b < H; b += 3) for (let a = 0; a < W; a += 3) if (px[(b * W + a) * 4 + 3] > 96) { const wx = x + ((a + 0.5) * w) / W, wy = y + ((b + 0.5) * h) / H, sv = wx * dx + wy * dy, cv2 = wy * dx - wx * dy; if (sv < sa) sa = sv; if (sv > sb) sb = sv; if (cv2 < ca) ca = cv2; if (cv2 > cb) cb = cv2; }
      if (sb - sa < 8) continue;                                    // no mist lay there
      const r = Math.max(1.5, (3.2 * W) / w), core = mk(W, H), cq = core.getContext('2d'); cq.drawImage(shape, 0, 0); cq.globalCompositeOperation = 'destination-in';
      for (let a = 0; a < 8; a++) cq.drawImage(shape, Math.cos(a * 0.785) * r, Math.sin(a * 0.785) * r);   // the shape pulled in from its edge all round
      const face = new ImageData(W, H), fd = face.data;             // the back of the piece: the lowest sheet is the size of the hole, the sheets above it reach further
      for (let a = 0; a < px.length; a += 4) { const al = px[a + 3]; if (!al) continue; const t = px[a] / 255; fd[a] = 190 + 24 * t; fd[a + 1] = 181 + 26 * t; fd[a + 2] = 222 + 16 * t; fd[a + 3] = al; }
      const col = mk(W, H), oq = col.getContext('2d'); oq.putImageData(face, 0, 0); oq.globalCompositeOperation = 'destination-in'; oq.drawImage(core, 0, 0);
      const back = tinted(shape, '#f6f3ff'); back.getContext('2d').drawImage(col, 0, 0);                    // with white fiber along its torn edge
      sa -= 3; sb += 3; const dur = 380 + (sb - sa) * 0.75, kap = rnd(0.5, 0.58);
      peels.push({ img, back, lite: tinted(shape, '#fff'), dark: tinted(shape, '#120a28'), x, y, w, h, dx, dy, sa, sb, cm: (ca + cb) / 2, t0: now + 40 + n++ * 150, dur, kap, v: ((1 + kap) * 1.7 * (sb - sa)) / dur, turn: rnd(-0.12, 0.12) });
    }
    B.onTear(torn.length);
  }
  function peel(now) {
    peels = peels.filter((P) => now < P.t0 + P.dur + 440);
    const cl = (v) => Math.max(0, Math.min(1, v)), FAR = 6000;
    for (const P of peels) {
      const { dx, dy } = P, nx = -dy, ny = dx, k = cl((now - P.t0) / P.dur), p = P.sa + (P.sb - P.sa) * Math.pow(k, 1.7);   // the fold starts slowly, then rips across
      const part = (a, b, im, al) => { g.save(); g.beginPath(); for (const [s, c] of [[a, FAR], [b, FAR], [b, -FAR], [a, -FAR]]) g.lineTo(dx * s + nx * c, dy * s + ny * c); g.clip(); g.globalAlpha *= al; g.drawImage(im, P.x, P.y, P.w, P.h); g.restore(); };
      if (k < 1) {                            // the part still lying on the board
        part(p, FAR, P.img, 1);
        if (k > 0) { part(p, p + 20, P.dark, 0.16); part(p, p + 8, P.dark, 0.22); }   // the peeled part's shadow on it
      }
      if (now <= P.t0) continue;
      const t = Math.max(0, now - P.t0 - P.dur), u = cl(t / 400), al = 1 - u * u * (3 - 2 * u), fly = P.v * 240 * (1 - Math.exp(-t / 240));
      const kap = P.kap + (1 - P.kap) * 0.45 * u, q = 1 + kap, lift = 5 + 16 * u, ox = dx * fly, oy = dy * fly - lift, mx = dx * p + nx * P.cm, my = dy * p + ny * P.cm;
      const flap = (sx, sy) => {              // the peeled part: mirrored in the fold and foreshortened, because it stands up off the board
        g.translate(ox + sx + mx, oy + sy + my); g.rotate(P.turn * u); g.translate(-mx, -my);
        g.transform(1 - q * dx * dx, -q * dx * dy, -q * dx * dy, 1 - q * dy * dy, q * p * dx, q * p * dy);
      };
      g.save(); flap(7 + 12 * u, 11 + 18 * u); part(-FAR, p, P.dark, 0.3 * al); g.restore();
      g.save(); flap(0, 0); g.globalAlpha = al; part(-FAR, p, P.back, 1);
      part(p - 30 / kap, p, P.lite, 0.16); part(p - 12 / kap, p, P.lite, 0.3); part(p - 4 / kap, p, P.lite, 0.35);   // light along the rolled fold
      g.restore();
    }
  }
  function confetti(x, y, cols) { const now = performance.now(); for (let n = 0; n < 12; n++) { const a = rnd(0, 6.28), v = rnd(40, 120); scrap({ x, y: y - 12, a, R: rnd(3.5, 6.5), n: 5, strips: 2, curl: 0.3, t0: now + rnd(120, 260), col: cols[n % cols.length], back: '#fff7e8', vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: rnd(120, 210), f: 1.4, vf: 8, z: 14, free: 1, up: 60, weight: 230, sway: rnd(200, 420), falls: true, life: 3 }); } }
  function fly(now, dt) {
    for (const s of scraps) {
      const age = (now - s.t0) / 1000; if (age < 0 || s.down || s.mode) continue;
      s.vf += (s.spin - s.vf) * 3 * dt; s.f += s.vf * dt;
      const loose = Math.min(1, Math.max(s.free || 0, (s.f - 0.9) / 1.2)), px = -Math.sin(s.a), py = Math.cos(s.a), slip = Math.cos(s.f) * s.sway * dt * loose;
      s.vx += (s.wx - s.vx) * 1.5 * dt * loose + px * slip; s.vy += (s.wy - s.vy) * 1.5 * dt * loose + py * slip * 0.6;
      s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt * loose; if (s.card) s.rot += s.vr * dt;
      s.vz += (s.up * loose * (0.35 + 0.65 * Math.abs(Math.cos(s.f))) - s.weight * loose - s.vz * 1.3) * dt; s.z = Math.max(0, s.z + s.vz * dt);
      if (s.falls && s.z <= 0 && s.vz < 0 && age > 0.25) { s.down = now; s.f = Math.round(s.f / Math.PI) * Math.PI; }   // it lands and lies flat
    }
    scraps = scraps.filter((s) => (s.down ? now - s.down < 1300 : (now - s.t0) / 1000 < s.life));
    for (const s of scraps) {
      const age = (now - s.t0) / 1000; if (age < 0 && !s.card) continue;
      const k = 1 + s.z / 240, al = s.down ? Math.min(1, (1300 - (now - s.down)) / 600) : Math.min(1, Math.max(0, age) * 12 + (s.card ? 1 : 0)) * Math.min(1, (s.life - age) / (s.life * 0.4));
      const outline = (v = s.pts) => { g.beginPath(); for (let n = 0; n < v.length; n += 2) n ? g.lineTo(v[n], v[n + 1]) : g.moveTo(v[n], v[n + 1]); g.closePath(); };
      if (s.mode) { special(s, now, dt, age, Math.min(1, (s.life - age) / 0.4)); continue; }
      if (s.card) { card(s, k, al); continue; }
      g.save(); g.translate(s.x + s.z * 0.45 + 2, s.y + s.z * 0.3 + 3); g.rotate(s.a - Math.PI / 2); g.scale(k, k * Math.max(0.25, Math.abs(Math.cos(Math.max(0, s.f - s.curl))))); g.globalAlpha = (al * 0.3) / (1 + s.z / 50); g.fillStyle = '#170e2b'; outline(); g.fill(); g.restore();
      g.save(); g.translate(s.x, s.y - s.z * 0.85); g.rotate(s.a - Math.PI / 2); g.scale(k, k); g.globalAlpha = al;
      const N = s.strips, R = s.R * 1.08, h = (2 * R) / N, lag = s.curl * Math.exp(-Math.max(0, age) * 1.2) + 0.1; let Y = R;
      for (let j = 0; j < N; j++) {          // from the edge still attached to the edge that lifted first
        const fj = Math.max(0, s.f - (N - 1 - j) * lag), c = Math.cos(fj), yb = R - j * h;
        g.save(); g.transform(1, 0, 0, c, 0, Y - yb * c); g.beginPath(); g.rect(-R - 3, yb - h - 0.5, 2 * R + 6, h + 1); g.clip();
        outline(); g.fillStyle = c >= 0 ? s.rim || s.col : s.back; g.fill();
        if (c >= 0 && s.rim) { outline(s.inn); g.fillStyle = s.col; g.fill(); outline(); }
        g.fillStyle = `rgba(22,12,44,${(0.3 * Math.abs(Math.sin(fj))).toFixed(3)})`; g.fill();
        g.restore(); Y -= h * c;
      }
      g.restore();
    }
    g.globalAlpha = 1; for (const o of fresh2.splice(0)) scrap(o);
  }
  // Bits knocked off a card by a blow. What comes off depends on what hit it.
  function chads(p, kind, t0, w) {
    const o = { x: p.x, y: p.y - 4, z: 20, t0, free: 1, falls: true, strips: 2, curl: 0.3, back: '#e6dcc4', life: 2.4, up: 50, weight: 240 };
    const fling = (n, f) => { for (let k = 0; k < n; k++) { const a = w + rnd(-0.9, 0.9), v = rnd(50, 130); scrap({ ...o, a, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: rnd(60, 170), f: rnd(0, 3), vf: rnd(5, 9), ...f() }); } };
    if (kind === 'cut') fling(3, () => ({ R: rnd(5, 8), squash: 0.22, n: 6, col: '#fff7e8' }));                 // thin slivers
    else if (kind === 'pierce') fling(5, () => ({ R: 2.7, n: 8, col: '#fff7e8' }));                              // round chads, as from a hole punch
    else if (kind === 'crush') fling(4, () => ({ R: rnd(2.5, 4.5), n: 5, col: '#f1e7d0' }));                     // crumbs
    else if (kind === 'burn') fling(6, () => ({ R: rnd(1.8, 3.2), n: 5, col: '#2f2226', back: '#6b5a52', falls: false, up: 190, weight: 30, vz: rnd(30, 90), life: rnd(0.9, 1.4) }));   // ash rises on the heat
    else fling(4, () => ({ R: rnd(4, 7), squash: 0.6, n: 9, col: MISTS[(Math.random() * 3) | 0], back: '#dcd6f1', falls: false, up: 120, weight: 60, life: rnd(0.8, 1.2) }));          // wisps of mist
  }
  // The wear a card carries from the blows it has taken, until it is healed.
  function wear(u) {
    const l = marks.get(u.id); if (!l) return;
    if (u.hp >= 100) { marks.delete(u.id); return; }
    for (const m of l.slice(-Math.ceil((100 - u.hp) / 15))) {
      g.save(); g.translate(m.x, m.y); g.rotate(m.a); g.scale(m.s, m.s); g.lineCap = 'round'; g.lineJoin = 'round';
      if (m.k === 'cut') { g.strokeStyle = '#fffaf0'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-7, -1); g.quadraticCurveTo(0, -2.6, 7, -1); g.stroke(); g.strokeStyle = 'rgba(40,24,40,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(0, -1.4, 7, 0); g.stroke(); }
      else if (m.k === 'pierce') { g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(0.7, 0.9, 2.7, 0, 7); g.fill(); g.fillStyle = 'rgba(40,24,40,.85)'; g.beginPath(); g.arc(0, 0, 2.4, 0, 7); g.fill(); }
      else if (m.k === 'crush') { const z = () => { g.beginPath(); g.moveTo(-9, 2); g.lineTo(-3, -2); g.lineTo(2, 2); g.lineTo(9, -3); g.stroke(); }; g.lineWidth = 1.1; g.strokeStyle = 'rgba(255,255,255,.6)'; g.translate(0, -1); z(); g.strokeStyle = 'rgba(40,24,40,.32)'; g.translate(0, 1); z(); }
      else if (m.k === 'burn') { g.fillStyle = 'rgba(96,54,24,.55)'; g.beginPath(); g.ellipse(0, 0, 5, 4, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(30,18,16,.85)'; g.beginPath(); g.ellipse(0.4, 0.2, 2.3, 1.8, 0, 0, 7); g.fill(); }
      else { g.fillStyle = 'rgba(66,62,132,.3)'; g.beginPath(); g.ellipse(0, 0, 6, 4.6, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(58,54,120,.38)'; g.lineWidth = 0.9; g.stroke(); }
      g.restore();
    }
  }
  // A beaten unit is destroyed the way paper would be. One sheet holds the card, or one side of it along a line.
  const RIP = [2, -86, -4, -66, 3, -52, -3, -38, 4, -24, -2, -10, 3, 4, -2, 18, 1, 36], SLICE = [13, -86, -13, 36], work = mk(240, 244), wx = work.getContext('2d');
  function sheetOf(d, side, line, tint, holes) {
    const c = mk(240, 244), x = c.getContext('2d'), run = () => { for (let n = 0; n < line.length; n += 2) x.lineTo(line[n], line[n + 1]); };
    x.translate(120, 172); x.scale(2, 2);
    if (side) { x.beginPath(); x.moveTo(side * 60, line[1]); run(); x.lineTo(side * 60, line[line.length - 1]); x.closePath(); x.clip(); }
    A.stamp(x, d.ty, d.p, 0);
    if (holes) { x.globalCompositeOperation = 'destination-out'; for (let n = 0; n < holes; n++) { x.beginPath(); x.arc(rnd(-13, 13), rnd(-42, -6), rnd(2.6, 3.6), 0, 7); x.fill(); } }
    x.globalCompositeOperation = 'source-atop';
    if (tint) { x.fillStyle = tint; x.fillRect(-60, -86, 120, 122); }
    if (side) { x.strokeStyle = '#fffaf0'; x.lineWidth = line === RIP ? 2.6 : 1.1; x.lineJoin = 'round'; x.beginPath(); x.moveTo(line[0], line[1]); run(); x.stroke(); }   // the card's white core shows along the edge
    return c;
  }
  function card(s, k, al) {
    const c = Math.cos(s.f);
    g.save(); g.globalAlpha = (al * 0.3) / (1 + s.z / 40); g.fillStyle = '#170e2b'; g.beginPath(); g.ellipse(s.x + s.side * 9 * s.sc + s.z * 0.4, s.y + 7 + s.z * 0.2, (s.side ? 11 : 19) * s.sc, (s.side ? 5 : 8) * s.sc, 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(s.x, s.y - s.z * 0.85); g.rotate(s.rot); g.scale(s.sc * k, s.sc * k * Math.max(0.07, Math.abs(c))); g.globalAlpha = al;
    g.drawImage(c >= 0 ? s.img : s.rev, -60, -86, 120, 122); g.restore();
  }
  function perish(id, d, e) {
    const hit = e.t + (e.ranged ? 260 : 140), mine = e.v === id, kind = K.UNITS[d.ty].gloam ? 'shred' : mine ? e.kind : e.back, a = A.top(e.from), b = A.top(e.to), dir = (mine ? 1 : -1) * (b.x >= a.x ? 1 : -1);
    const base = { x: d.x, y: d.y, sc: d.sc, p: d.p, t0: hit, a: 0, rot: 0, side: 0, dir, card: true };
    if (kind === 'shred') for (let n = 0; n < 8; n++) scrap({ x: d.x + rnd(-9, 9), y: d.y - 24 + rnd(-16, 16), a: rnd(0, 6.28), R: rnd(7, 13), squash: rnd(0.5, 0.9), t0: hit, col: MISTS[n % 3], back: '#dcd6f1', rim: '#f4f0ff', free: 1, vx: rnd(-90, 90), vy: rnd(-50, 30), vz: rnd(60, 160), z: 10, life: rnd(1, 1.5) });   // mist comes apart like the mist it is
    else if (kind === 'pierce') scrap({ ...base, mode: 'tip', img: sheetOf(d, 0, null, null, 5), vf: 0, f: 0, life: 1.7 });                       // riddled with holes, it topples flat
    else if (kind === 'crush') scrap({ ...base, card: false, mode: 'ball', img: sheetOf(d, 0), R: 11, n: 9, vx: dir * rnd(70, 110), vz: 170, life: 2 });   // screwed up into a ball that bounces away
    else if (kind === 'burn') scrap({ ...base, card: false, mode: 'burn', img: sheetOf(d, 0), R: 1, n: 16, hx: 120 + rnd(-22, 22), hy: 172 + rnd(-80, -30), life: 1.9 });   // a hole burns outward from where the light struck
    else if (kind === 'wilt') scrap({ ...base, mode: 'wilt', img: sheetOf(d, 0, null, 'rgba(58,48,120,.4)'), life: 1.6 });                        // sodden, it sags and sinks
    else { const line = kind === 'cut' ? SLICE : RIP, slow = kind === 'cut' ? 0.5 : 1; for (const side of [-1, 1]) scrap({ ...base, side, img: sheetOf(d, side, line), rev: sheetOf(d, side, line, '#eadfc6'), vx: side * rnd(50, 80) * slow, vy: kind === 'cut' ? side * 16 : rnd(-14, 6), vz: rnd(110, 150) * slow, f: 0, vf: side * 1.5, spin: side * rnd(3, 4.5) * slow, va: 0, vr: side * rnd(0.5, 1.3), free: 1, up: 45, weight: 250, sway: 110, falls: true, life: 3 }); }   // sliced clean, or torn ragged
  }
  function special(s, now, dt, age, al) {
    if (age < 0) { g.save(); g.translate(s.x, s.y); g.scale(s.sc, s.sc); g.drawImage(s.img, -60, -86, 120, 122); g.restore(); return; }
    if (s.mode === 'tip') { s.vf += 15 * dt; s.f = Math.min(1.47, s.f + s.vf * dt); card(s, 1, al); }
    else if (s.mode === 'wilt') { const k = Math.min(1, age / 0.9), e = k * k * (3 - 2 * k); g.save(); g.translate(s.x, s.y); g.globalAlpha = al; g.transform(s.sc, 0, s.dir * 0.55 * e * s.sc, s.sc * (1 - 0.9 * e), 0, 0); g.drawImage(s.img, -60, -86, 120, 122); g.restore(); }
    else if (s.mode === 'ball') {
      const k = Math.min(1, age / 0.2);
      if (k < 1) { g.save(); g.translate(s.x, s.y - 24 * s.sc); g.rotate(Math.sin(age * 70) * 0.1); g.scale(s.sc * (1 - 0.62 * k), s.sc * (1 - 0.66 * k)); g.drawImage(s.img, -60, -62, 120, 122); g.restore(); return; }
      s.vz -= 640 * dt; s.z += s.vz * dt; if (s.z < 0) { s.z = 0; s.vz = -s.vz * 0.45; s.vx *= 0.7; if (s.vz < 30) s.vz = 0; }
      s.x += s.vx * dt; s.rot += (s.vx / 12) * dt;
      g.save(); g.globalAlpha = al * 0.3; g.fillStyle = '#170e2b'; g.beginPath(); g.ellipse(s.x + 3 + s.z * 0.3, s.y + 7, 11 * s.sc, 4.5 * s.sc, 0, 0, 7); g.fill(); g.restore();
      g.save(); g.translate(s.x, s.y - 4 * s.sc - s.z); g.rotate(s.rot); g.scale(s.sc, s.sc); g.globalAlpha = al; const P = s.pts, N = P.length / 2;
      g.beginPath(); for (let n = 0; n < N; n++) n ? g.lineTo(P[n * 2], P[n * 2 + 1]) : g.moveTo(P[0], P[1]); g.closePath(); g.fillStyle = '#f1e7d0'; g.fill();
      for (let n = 0; n < N; n++) { const m = (n + 1) % N; g.beginPath(); g.moveTo(1.5, -1); g.lineTo(P[n * 2], P[n * 2 + 1]); g.lineTo(P[m * 2], P[m * 2 + 1]); g.closePath(); g.fillStyle = n % 4 === 1 ? K.fac(s.p).color : `rgba(60,40,70,${[0.04, 0, 0.2, 0.1, 0.27][n % 5]})`; g.fill(); }   // crumpled facets, with a glimpse of the card's colors
      g.restore();
    } else if (s.mode === 'burn') {
      const r = 6 + age * 100, P = s.pts, blob = (q) => { wx.beginPath(); for (let n = 0; n < P.length; n += 2) wx.lineTo(s.hx + P[n] * q, s.hy + P[n + 1] * q); wx.closePath(); wx.fill(); };
      wx.setTransform(1, 0, 0, 1, 0, 0); wx.globalCompositeOperation = 'source-over'; wx.clearRect(0, 0, 240, 244); wx.drawImage(s.img, 0, 0);
      wx.globalCompositeOperation = 'source-atop'; wx.fillStyle = '#4a2a18'; blob(r + 17); wx.fillStyle = '#ff9a3c'; blob(r + 7); wx.fillStyle = '#ffe08a'; blob(r + 3);   // charred, glowing, white-hot
      wx.globalCompositeOperation = 'destination-out'; blob(r);
      g.save(); g.translate(s.x, s.y); g.scale(s.sc, s.sc); g.globalAlpha = al; g.drawImage(work, -60, -86, 120, 122); g.restore();
      if (now - (s.last || 0) > 60 && age < 1.1) { s.last = now; const w = rnd(0, 6.28), q = Math.min(r, 70) / 2; fresh2.push({ x: s.x + (s.hx - 120) / 2 * s.sc + Math.cos(w) * q * s.sc, y: s.y + 6, z: Math.max(0, -(s.hy - 172) / 2 - Math.sin(w) * q) * s.sc, a: w, R: rnd(1.6, 3), n: 5, strips: 2, curl: 0.3, t0: now, col: '#2f2226', back: '#6b5a52', free: 1, f: rnd(0, 3), vf: 6, vx: rnd(-14, 14), vz: rnd(40, 90), up: 190, weight: 30, life: rnd(0.8, 1.3) }); }
    }
  }

  // Where a unit stands, how high it is off the board and how far it leans. A piece is picked up, carried in a
  // hop and put down, and rocks for a moment where it lands.
  function spot(u, now) {
    const a = anim.get(u.id), base = A.top(u.x); base.h = 0; base.r = 0;
    if (a) {
      const f = Math.max(0, now - a.t) / 170, k = Math.floor(f);
      if (k >= a.pts.length - 1) { const p = a.pts[a.pts.length - 2], q = a.pts[a.pts.length - 1]; anim.delete(u.id); settle.set(u.id, { t: now, d: q.x >= p.x ? 1 : -1 }); }
      else { const p = a.pts[k], q = a.pts[k + 1], s = f - k, e = s * s * (3 - 2 * s), up = Math.sin(s * Math.PI); return { x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e, h: up * 11, r: (q.x >= p.x ? 1 : -1) * up * 0.17 }; }
    }
    const l = settle.get(u.id);
    if (l) { const d = now - l.t; if (d > 520) settle.delete(u.id); else { base.r = l.d * 0.15 * Math.exp(-d / 120) * Math.sin(d / 40); base.sq = 1 - 0.07 * Math.exp(-d / 70) * Math.cos(d / 36); } }
    for (const e of fx) if (e.to === u.x && e.u !== u) { const d = now - e.t - (e.ranged ? 260 : 140); if (d > 0 && d < 600) base.r += (A.top(e.to).x >= A.top(e.from).x ? 1 : -1) * 0.3 * Math.exp(-d / 130) * Math.cos(d / 46); }   // knocked back by a blow
    return base;
  }
  function bar(x, y, w, v, c) { g.fillStyle = 'rgba(28,20,36,.75)'; g.beginPath(); g.roundRect(x - w / 2 - 1, y - 1, w + 2, 6, 3); g.fill(); g.fillStyle = c; g.beginPath(); g.roundRect(x - w / 2, y, Math.max(2, w * v), 4, 2); g.fill(); }
  const hpc = (h) => (h > 60 ? '#7ccf6b' : h > 30 ? '#ffc04d' : '#ff6a55');
  function ringHex(i, stroke, fill, w = 3, s = 0.92) { const p = A.top(i); A.hex(g, p.x, p.y, s); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } }

  function glows(g, S) {
    g.save(); g.beginPath();               // keep the glow on the map itself
    for (let i = 0; i < S.t.length; i++) { const p = A.top(i); A.PT.forEach(([a, b], k) => (k ? g.lineTo(p.x + a, p.y + b) : g.moveTo(p.x + a, p.y + b))); g.closePath(); }
    g.clip();
    g.globalCompositeOperation = 'soft-light';
    const glow = (i, r) => { const p = A.top(i), q = g.createRadialGradient(p.x, p.y, 4, p.x, p.y, r); q.addColorStop(0, 'rgba(255,214,120,.75)'); q.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = q; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); };
    for (const c of S.cities) glow(c.x, K.lightRadius(c) * A.DX);
    S.im.forEach((m, i) => m === 'beacon' && glow(i, 2 * A.DX));
    g.restore();
  }
  function borders(g, S) {                // cotton yarn in each people's color, laid in one piece round its land
    const own = (i) => (i < 0 ? -1 : K.ownerOf(i)), done = new Set(), PT = A.PT; g.lineCap = 'round'; g.setLineDash([]);
    for (let i = 0; i < S.own.length; i++) {
      const o = own(i); if (o < 0) continue;
      const p = A.top(i), f = K.fac(o), nb = A.across(i); g.strokeStyle = f.color + '38'; g.lineWidth = 9; g.beginPath();   // a wash of its color just inside the yarn
      nb.forEach((j, k) => { if (own(j) === o) return; const a = PT[k], b = PT[(k + 1) % 6]; g.moveTo(p.x + a[0] * 0.76, p.y + a[1] * 0.76); g.lineTo(p.x + b[0] * 0.76, p.y + b[1] * 0.76); });
      g.stroke();
    }
    // Walk each border all the way round, tile edge by tile edge, then round its corners so it lies like laid yarn.
    for (let i = 0; i < S.own.length; i++) {
      const o = own(i); if (o < 0) continue;
      for (let k = 0; k < 6; k++) {
        if (own(A.across(i)[k]) === o || done.has(i * 6 + k)) continue;
        let pts = [], ci = i, ck = k, guard = 0;
        do {
          done.add(ci * 6 + ck); const p = A.top(ci), a = PT[ck], b = PT[(ck + 1) % 6], j = A.across(ci)[(ck + 1) % 6]; pts.push([p.x + a[0] * 0.93, p.y + a[1] * 0.93]);
          if (own(j) === o) { pts.push([p.x + b[0] * 0.93, p.y + b[1] * 0.93]); ci = j; ck = (ck + 5) % 6; } else ck = (ck + 1) % 6;
        } while ((ci !== i || ck !== k) && ++guard < 4000);
        for (let n = 0; n < 2; n++) { const q = []; pts.forEach((a, m) => { const b = pts[(m + 1) % pts.length]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }); pts = q; }
        pts.push(pts[0]); A.yarn(g, [pts], 3.2, K.fac(o).color, 'cotton');
      }
    }
  }
  const PIP = ['#7fce5a', '#e8895a', '#5cc6e8', '#ffc04d'];
  function pips(i, on, lock) {
    const p = A.top(i), y = K.tileYield(i, me).map(Math.round), w = y.filter(Boolean).length * 17;
    ringHex(i, on ? '#ffe08d' : 'rgba(255,255,255,.3)', on ? 'rgba(255,224,141,.24)' : 'rgba(30,20,50,.3)', on ? 3 : 1.2, 0.86);
    let x = p.x - w / 2 + 8.5; g.font = '800 11px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    y.forEach((v, k) => { if (!v) return; g.fillStyle = '#241a35'; g.beginPath(); g.arc(x, p.y + 17, 8.4, 0, 7); g.fill(); g.fillStyle = PIP[k]; g.beginPath(); g.arc(x, p.y + 17, 7, 0, 7); g.fill(); g.fillStyle = '#1d142c'; g.fillText(v, x, p.y + 17.5); x += 17; });
    if (lock) { g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y - 21, 5, 0, 7); g.fill(); g.fillStyle = '#c93f2c'; g.beginPath(); g.arc(p.x, p.y - 21, 3, 0, 7); g.fill(); }
  }
  function label(c, x, y) {
    const f = K.fac(c.p), mine = c.p === me; g.font = '600 13px "Alegreya Sans",sans-serif';
    const w = g.measureText(c.name).width + 34, top = y + 24;
    g.fillStyle = f.dark; g.beginPath(); g.roundRect(x - w / 2, top, w, 19, 9.5); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - w / 2 + 10, top + 9.5, 8, 0, 7); g.fill();
    g.fillStyle = f.dark; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.pop, x - w / 2 + 10, top + 10);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(c.name, x - w / 2 + 23, top + 10);
    if (c.hp < 100) bar(x, top - 8, 44, c.hp / 100, hpc(c.hp));
    if (mine && c.q) bar(x, top + 21, w - 18, Math.min(1, c.lab / K.item(c.q, c.p).cost), '#ffc04d');
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const began = performance.now(); paint(now); B.cost = performance.now() - began;
  }
  function paint(now) {
    const S = K.get(); if (!S || !land) return;
    if (stale) layers(now);
    if (glide) { cam.x += (glide.x - cam.x) * 0.16; cam.y += (glide.y - cam.y) * 0.16; if (Math.hypot(glide.x - cam.x, glide.y - cam.y) < 1) glide = null; const a = cam.x, b = cam.y; clamp(); if (Math.abs(a - cam.x) + Math.abs(b - cam.y) > 0.5) glide = null; }
    const z = cam.z * dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#3b3562'; g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(z, 0, 0, z, cv.width / 2 - cam.x * z, cv.height / 2 - cam.y * z);
    const t = calm.matches ? 0 : now, s = A.size();
    g.drawImage(land, 0, 0, s.w, s.h);
    const lo = B.world(0, 0), hi = B.world(innerWidth, innerHeight), inView = (p) => p.x > lo.x - 70 && p.x < hi.x + 70 && p.y > lo.y - 70 && p.y < hi.y + 70, known = S.players[me].seen;
    // The land moves a little: waves slide, rivers carry flecks, trees rock, flames flicker. Time is stepped about
    // twelve times a second so it reads as paper moved by hand, and it all holds still under reduced motion.
    const tq = calm.matches ? 0 : Math.floor(now / 84) * 84, show = (i) => inView(A.pos(i));
    A.sea(g, tq, show); A.flow(g, tq, show); A.grove(g, tq, show, painted); A.flames(g, tq, show, painted);
    for (let k = 0; k < 5; k++) { // cloud shadows
      const w = 420 + k * 60, x = ((t / 70 + k * 0.23 * s.w) % (s.w + w * 2)) - w, y = s.h * ((k * 0.37 + 0.12) % 1); g.fillStyle = 'rgba(30,24,60,.075)';
      for (const [a, b, r] of [[0, 0, 1], [0.32, 0.1, 0.7], [-0.3, 0.12, 0.62]]) { g.beginPath(); g.ellipse(x + a * w, y + b * w, w * 0.34 * r, w * 0.17 * r, 0, 0, 7); g.fill(); }
    }
    g.imageSmoothingQuality = 'high';
    if (K.fog.ok) { const f = K.fog.draw(cv.width, cv.height, cam.x, cam.y, z, t); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(f, 0, 0, cv.width, cv.height); g.restore(); peel(now); }
    else g.drawImage(mist, 0, 0, s.w, s.h);
    if (!K.fog.ok) for (let i = 0; i < S.t.length; i++) if (!known[i] && inView(A.pos(i))) A.puff(g, i, t);
    if (B.reach) for (const i of B.reach) ringHex(i, 'rgba(255,255,255,.75)', 'rgba(255,255,255,.2)', 1.6, 0.86);
    if (B.hits) for (const i of B.hits) ringHex(i, '#ff4f3d', 'rgba(255,79,61,.28)', 3, 0.88);
    if (B.townTiles) for (const i of B.townTiles.all) pips(i, B.townTiles.on.includes(i), B.townTiles.lock.includes(i));
    if (hover >= 0) ringHex(hover, 'rgba(255,255,255,.55)', null, 2);
    if (B.route) {                           // the way ahead is a run of white stitches, with a pin where it ends
      g.lineCap = g.lineJoin = 'round'; for (const [col, w, o] of [['rgba(38,24,48,.35)', 3, 1.5], ['#fffaf0', 2.6, 0]]) { g.strokeStyle = col; g.lineWidth = w; g.setLineDash([7, 7]); g.beginPath(); B.route.forEach((i, k) => { const p = A.top(i); k ? g.lineTo(p.x + o * 0.6, p.y + o) : g.moveTo(p.x + o * 0.6, p.y + o); }); g.stroke(); }
      g.setLineDash([]); if (B.route.length > 1) { const e = A.top(B.route[B.route.length - 1]); A.pin(g, e.x, e.y, '#ff4f3d'); }
    }
    const seen = S.players[me].seen, items = [], dt = Math.min(0.05, Math.max(0, (now - clock) / 1000)), before = drawn; clock = now; drawn = new Map();
    if (towns) for (const c of S.cities) { if (!towns.has(c.id) && seen[c.x] && !calm.matches) { born.set(c.id, now); const q = A.top(c.x); confetti(q.x, q.y, [K.fac(c.p).color, '#fff7e8', '#ffd76e']); } }
    towns = new Set(S.cities.map((c) => c.id));
    for (const c of S.cities) if (seen[c.x]) items.push({ y: A.top(c.x).y - 1, c });
    for (const u of S.units) if (vis[u.x]) { const p = spot(u, now); items.push({ y: p.y + (K.U(u).civ ? 0.5 : 0), u, p }); }
    items.sort((a, b) => a.y - b.y);
    for (const { c, u, p } of items) {
      if (c) {                              // a new town stands up like a page in a pop-up book
        const q = A.top(c.x), b = born.get(c.id), k = b ? (now - b) / 1000 : 9;
        if (k > 1.1) { born.delete(c.id); A.town(g, c, q.x, q.y, tq); }
        else { g.save(); g.translate(q.x, q.y + 9); g.scale(1 + 0.05 * Math.exp(-6 * k) * Math.sin(9.5 * k), Math.max(0.03, 1 - Math.exp(-6.5 * k) * Math.cos(9.5 * k))); A.town(g, c, 0, -9, tq); g.restore(); }
        continue;
      }
      const inTown = K.cityAt(u.x), pair = S.units.some((v) => v !== u && v.x === u.x), civ = K.U(u).civ;
      const k = inTown ? Math.min(3, S.units.filter((v) => v.x === u.x && !!K.U(v).civ === !!civ).indexOf(u)) : 0;   // several units in one town stand in a short fanned row
      const push = lunge(u, now), x = push[0] + p.x + (inTown ? (civ ? -26 - 9 * k : 26 + 9 * k) : pair ? (civ ? -13 : 13) : 0), y = push[1] + p.y + (inTown ? 12 - 4 * k : 8), sc = inTown ? 0.72 : 1, on = B.sel === u.id;
      const held = on && !calm.matches, h = (p.h || 0) + (held ? 4 + Math.sin(t / 480) * 1.3 : 0), lean = (p.r || 0) + (held ? Math.sin(t / 690) * 0.035 : 0);
      drawn.set(u.id, { x, y, ty: u.ty, p: u.p, sc, tile: u.x });
      g.save(); g.translate(x, y); g.scale(sc, sc);
      g.fillStyle = `rgba(25,18,34,${(0.35 / (1 + h / 14)).toFixed(3)})`; g.beginPath(); g.ellipse(h * 0.45, 7 + h * 0.15, 19 * (1 - h / 60), 8 * (1 - h / 60), 0, 0, 7); g.fill();
      if (on) { g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.beginPath(); g.ellipse(0, 7, 23 + Math.sin(t / 220) * 1.6, 10.5, 0, 0, 7); g.stroke(); }
      else { g.strokeStyle = K.fac(u.p).color; g.lineWidth = 2.5; g.beginPath(); g.ellipse(0, 7, 20, 8.5, 0, 0, 7); g.stroke(); }
      if (u.p === me && u.mv <= 0 && !on) g.globalAlpha = 0.78;
      g.save(); g.translate(0, 7 - h); g.rotate(lean); g.scale(1, p.sq || 1); g.translate(0, -7); A.stamp(g, u.ty, u.p, t); wear(u); if (!K.isLand(u.x) && !K.U(u).sea && !K.U(u).fly) A.raft(g); g.restore(); g.globalAlpha = 1;
      if (u.hp < 100) bar(0, 17, 32, u.hp / 100, hpc(u.hp));
      const rank = K.rank(u); g.fillStyle = '#ffd56b'; for (let n = 0; n < rank; n++) { g.beginPath(); g.arc(-15 + n * 7, 13, 2.6, 0, 7); g.fill(); }
      if (u.p === me && (u.fort || u.job || u.auto || u.go != null)) { g.fillStyle = '#fff'; g.beginPath(); g.arc(-17, -26, 7.5, 0, 7); g.fill(); g.fillStyle = K.fac(u.p).dark; g.font = '700 10px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(u.job ? u.job.n : u.go != null ? 'G' : u.auto ? 'A' : 'F', -17, -25.5); }
      g.restore();
    }
    if (!calm.matches) { const alive = new Set(S.units.map((u) => u.id)); for (const [id, d] of before) if (!alive.has(id)) { const e = fx.find((e) => e.v === id || e.u.id === id); if (e) perish(id, d, e); } }
    if (!calm.matches) A.birds(g, tq);
    fly(now, dt);
    for (const c of S.cities) if (seen[c.x]) { const q = A.top(c.x); label(c, q.x, q.y); }
    effects(now);
    floats = floats.filter((f) => now - f.t < 1100);
    for (const f of floats) {               // damage is a paper tag flicked up from the card, which flutters back down
      const p = A.top(f.i), k = (now - f.t) / 1100, still = calm.matches, rise = still ? 26 : 38 * (1 - Math.exp(-10 * k)) - 20 * k * k;
      g.save(); g.translate(p.x + (still ? 0 : f.drift * k), p.y - 36 - rise); g.rotate(still ? 0 : f.tilt * (1 - 0.6 * k) + Math.sin(k * 11 + f.drift) * 0.07 * k); g.globalAlpha = Math.min(1, (1 - k) * 3.3);
      g.font = '800 19px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(f.text).width + 16, r = [8, 3, 7, 3];
      g.fillStyle = 'rgba(28,18,40,.34)'; g.beginPath(); g.roundRect(-w / 2 + 2, -9, w, 24, r); g.fill(); g.fillStyle = f.color; g.beginPath(); g.roundRect(-w / 2, -12, w, 24, r); g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-w / 2 + 4, -11, w - 9, 1.2); g.fillStyle = '#2a1c38'; g.fillText(f.text, 0, 1); g.restore();
    }
    view();
  }

  // ---------- minimap ----------
  const mc = document.getElementById('mini'), mg = mc.getContext('2d'), back = mk(mc.width, mc.height);
  function mini() {
    const S = K.get(), x = back.getContext('2d'), w = mc.width / (S.W + 0.5), h = mc.height / S.H, seen = S.players[me].seen;
    x.fillStyle = '#3b3562'; x.fillRect(0, 0, back.width, back.height);
    for (let i = 0; i < S.t.length; i++) if (seen[i]) { const c = i % S.W, r = (i / S.W) | 0, o = K.ownerOf(i); x.fillStyle = K.cityAt(i) ? '#fff' : o >= 0 && K.isLand(i) ? K.fac(o).color : A.tileColor(i); x.fillRect((c + 0.5 * (r & 1)) * w, r * h, w + 0.6, h + 0.6); }
  }
  function view() { const s = A.size(), kx = mc.width / s.w, ky = mc.height / s.h; mg.drawImage(back, 0, 0); mg.strokeStyle = '#fff'; mg.lineWidth = 2; const w = innerWidth / cam.z, h = innerHeight / cam.z; mg.strokeRect((cam.x - w / 2) * kx, (cam.y - h / 2) * ky, w * kx, h * ky); }
  const jump = (e) => { const r = mc.getBoundingClientRect(), s = A.size(); glide = null; cam.x = ((e.clientX - r.left) / r.width) * s.w; cam.y = ((e.clientY - r.top) / r.height) * s.h; clamp(); };
  mc.addEventListener('pointerdown', (e) => { mc.setPointerCapture(e.pointerId); jump(e); }); mc.addEventListener('pointermove', (e) => e.buttons && jump(e));

  // ---------- pointer ----------
  const pts = new Map(); let drag = 0, pinch = 0, downAt = 0;
  B.onTile = B.onHover = B.onTear = () => {};
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { drag = 0; downAt = performance.now(); } pinch = 0; });
  cv.addEventListener('pointermove', (e) => {
    const o = pts.get(e.pointerId);
    if (!o) { const i = K.get() ? B.pick(e.clientX, e.clientY) : -1; if (i !== hover) { hover = i; B.onHover(i); } return; }
    const dx = e.clientX - o[0], dy = e.clientY - o[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) B.zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; drag = 99; return; }
    drag += Math.abs(dx) + Math.abs(dy); if (drag > 7) B.pan(-dx, -dy);
  });
  const up = (e) => { if (pts.delete(e.pointerId) && drag <= 7 && e.type === 'pointerup' && K.get()) { const i = B.pick(e.clientX, e.clientY); if (i >= 0) B.onTile(i, e.button === 2 || e.shiftKey || (e.pointerType !== 'mouse' && performance.now() - downAt > 480)); } };   // right-click, Shift + click or a long press: move there even if one of your units stands on it
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { hover = -1; B.onHover(-1); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (K.get()) B.zoom(Math.exp(-e.deltaY * 0.0013), e.clientX, e.clientY); }, { passive: false });
  requestAnimationFrame(frame);
})();
