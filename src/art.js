// Kindlemark: every picture is drawn here with canvas shapes, styled as layered cut paper. No image files.
(function (root) {
  const K = root.K, A = (K.art = {});
  const R = (A.R = 40), SQ = (A.SQ = 0.8), DX = (A.DX = R * Math.sqrt(3)), DY = (A.DY = R * 1.5 * SQ);
  const PT = [30, 90, 150, 210, 270, 330].map((d) => [Math.cos((d * Math.PI) / 180) * R, Math.sin((d * Math.PI) / 180) * R * SQ]);
  A.PT = PT; A.grid = true; A.LS = 1.75;
  const lift = { deep: 0, shoal: 0, lake: 0, hill: 15, peak: 15 }, key = (i) => K.ter(i).key;
  A.lift = (i) => lift[key(i)] ?? 8;
  A.pos = (i) => { const W = K.get().W, c = i % W, r = (i / W) | 0; return { x: DX * (c + 0.5 * (r & 1)) + DX / 2 + 10, y: DY * r + R + 10 }; };
  A.top = (i) => { const p = A.pos(i); p.y -= A.lift(i); return p; };
  A.size = () => { const S = K.get(); return { w: DX * (S.W + 0.5) + 20, h: DY * (S.H - 1) + R * 2 + 20 }; };
  const hsh = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  A.hash = hsh;
  A.hex = (g, x, y, s = 1) => { g.beginPath(); PT.forEach(([a, b], k) => (k ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s))); g.closePath(); };
  // neighbor across each hex edge k (PT[k] to PT[k+1]), or -1 at the rim of the world
  A.across = (i) => { const S = K.get(), W = S.W, c = i % W, r = (i / W) | 0, o = r & 1; return [[c + o, r + 1], [c - 1 + o, r + 1], [c - 1, r], [c - 1 + o, r - 1], [c + o, r - 1], [c + 1, r]].map(([x, y]) => (x < 0 || y < 0 || x >= W || y >= S.H ? -1 : y * W + x)); };

  // ---------- paper ----------
  // Every solid shape is a piece of paper: it throws a short hard shadow down and to the right.
  let SH = 0;                              // shadow length; 0 switches shadows off
  const INK = 'rgba(38,24,48,.27)', solid = (c) => SH > 0 && c[0] === '#';
  const paper = (n, f) => { const was = SH; SH = n; try { return f(); } finally { SH = was; } };
  const trace = (g, p, dx, dy) => { g.beginPath(); for (let k = 0; k < p.length; k += 2) k ? g.lineTo(p[k] + dx, p[k + 1] + dy) : g.moveTo(p[k] + dx, p[k + 1] + dy); };
  const blob = (g, x, y, rx, ry, c) => { if (solid(c)) { g.fillStyle = INK; g.beginPath(); g.ellipse(x + SH * 0.6, y + SH, rx, ry, 0, 0, 7); g.fill(); } g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
  const poly = (g, c, ...p) => { if (solid(c)) { g.fillStyle = INK; trace(g, p, SH * 0.6, SH); g.closePath(); g.fill(); } g.fillStyle = c; trace(g, p, 0, 0); g.closePath(); g.fill(); };
  const line = (g, c, w, ...p) => { g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; if (solid(c)) { g.strokeStyle = INK; trace(g, p, SH * 0.6, SH); g.stroke(); } g.strokeStyle = c; trace(g, p, 0, 0); g.stroke(); };
  const strip = (g, c, w, f) => { g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; if (solid(c)) { g.strokeStyle = INK; g.beginPath(); f(SH * 0.6, SH); g.stroke(); } g.strokeStyle = c; g.beginPath(); f(0, 0); g.stroke(); };
  // A tile of paper grain: speckle, soft mottling and loose fibers. It repeats without seams.
  // The panels use it without the mottling, which would show as a pattern on a big plain sheet.
  const grainCv = {};
  function grain(plain) {
    const id = plain ? 'plain' : 'map'; if (grainCv[id]) return grainCv[id];
    const N = 320, c = (grainCv[id] = document.createElement('canvas')); c.width = c.height = N;
    const g = c.getContext('2d'), im = g.createImageData(N, N); let s = 99;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 8) / 16777216;
    for (let i = 0; i < N * N; i++) { const v = rnd() - 0.5, o = i * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v > 0 ? 255 : 36; im.data[o + 3] = Math.abs(v) * (v > 0 ? 44 : 34); }
    g.putImageData(im, 0, 0);
    const wrap = (f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
    for (let n = 0; n < 50; n++) { if (plain) break; const x = rnd() * N, y = rnd() * N, r = 18 + rnd() * 46, col = rnd() > 0.5 ? '255,255,255' : '44,28,54'; wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},.075)`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
    g.lineCap = 'round';
    for (let n = 0; n < 300; n++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 6.3, l = 5 + rnd() * 17, b = (rnd() - 0.5) * 9, col = rnd() > 0.38 ? `rgba(255,255,255,${0.1 + rnd() * 0.17})` : `rgba(44,28,54,${0.05 + rnd() * 0.08})`, w = 0.6 + rnd() * 0.5; wrap(() => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
    return c;
  }
  A.grain = grain;
  // Felt: a mat of short fibers lying every way, much denser than the grain of paper.
  let feltCv = null;
  A.felt = function () {
    if (feltCv) return feltCv;
    const c = (feltCv = document.createElement('canvas')); c.width = c.height = 192; const g = c.getContext('2d'); g.lineCap = 'round';
    for (let n = 0; n < 5200; n++) { const x = hsh(n, 201) * 192, y = hsh(n, 202) * 192, a = hsh(n, 203) * 6.3, l = 2 + hsh(n, 204) * 6, b = (hsh(n, 205) - 0.5) * 1.6; g.strokeStyle = hsh(n, 206) > 0.5 ? `rgba(255,255,255,${0.07 + hsh(n, 207) * 0.13})` : `rgba(24,30,20,${0.07 + hsh(n, 207) * 0.13})`; g.lineWidth = 0.6 + hsh(n, 208) * 0.6;
      for (const [ox, oy] of [[0, 0], [192, 0], [-192, 0], [0, 192], [0, -192]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a + b) * l * 0.5, y + oy + Math.sin(a + b) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
    return c;
  };                         // the panels in style.css use the same grain as the map
  // One hex as a hand-cut shape: each side bows in or out a little.
  const edgeTo = (g, i, k, x, y, s, seed, amp) => { const a = PT[k], b = PT[(k + 1) % 6], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(mx, my), w = (hsh(i, k + seed * 7 + 60) - 0.5) * amp; g.quadraticCurveTo(x + mx * s + (mx / l) * w, y + my * s + (my / l) * w, x + b[0] * s, y + b[1] * s); };
  const cutHex = (g, i, x, y, s, seed = 0, amp = 5.5) => { g.moveTo(x + PT[0][0] * s, y + PT[0][1] * s); for (let k = 0; k < 6; k++) edgeTo(g, i, k, x, y, s, seed, amp); g.closePath(); };
  // A sheet is many hexes cut from one piece of paper, with one shadow under the whole piece.
  function sheet(g, items, s, c, sh, seed, amp) {
    if (!items.length) return;
    if (sh) { g.fillStyle = 'rgba(22,16,44,.27)'; g.beginPath(); for (const [i, x, y] of items) cutHex(g, i, x + sh * 0.6, y + sh, s, seed, amp); g.fill(); }
    g.fillStyle = c; g.beginPath(); for (const [i, x, y] of items) cutHex(g, i, x, y, s, seed, amp); g.fill();
  }

  // ---------- land and sea ----------
  const COL = { // face, spare, cliff side
    deep: ['#1a5b78', '#1a5a72'], shoal: ['#35979f', '#43a2a9'], lake: ['#58b3c7', '#63bccf'], meadow: ['#93c163', '#93ba5d', '#7a6242'], steppe: ['#d2c06d', '#cbb96a', '#87683c'],
    grove: ['#699f58', '#689b54', '#655238'], hill: ['#b99c67', '#b19663', '#7a5e3e'], marsh: ['#76a385', '#779d82', '#56604c'], dune: ['#efd18e', '#e7c986', '#ad8149'],
    frost: ['#e8f0f3', '#e0e9ec', '#8c9fac'], peak: ['#a69a93', '#a0948b', '#6c615c'],
  };
  A.tileColor = (i) => COL[key(i)][0];
  const WATER = ['#124660', '#175572', '#1e6783', '#35979f'], LAND = ['marsh', 'dune', 'steppe', 'meadow', 'frost', 'grove'], HIGH = ['hill', 'peak'], RANK = {};
  ['deep', 'shoal', 'lake', ...LAND, ...HIGH].forEach((k, n) => (RANK[k] = n));

  function sides(g, i) {                   // the thick edge of the board: a stack of sheets
    const c = COL[key(i)], p = A.pos(i), l = A.lift(i), y = p.y - l, nb = A.across(i);
    for (const k of [0, 1]) {
      const j = nb[k], d = l - (j < 0 ? 0 : A.lift(j)); if (d <= 0) continue;
      const a = PT[k], b = PT[k + 1], face = () => { g.beginPath(); g.moveTo(p.x + a[0], y + a[1]); g.lineTo(p.x + b[0], y + b[1]); g.lineTo(p.x + b[0], y + b[1] + d + 1); g.lineTo(p.x + a[0], y + a[1] + d + 1); g.fill(); };
      g.fillStyle = c[2]; face(); g.fillStyle = k ? 'rgba(255,240,215,.17)' : 'rgba(30,18,40,.1)'; face();
      g.strokeStyle = 'rgba(255,248,232,.3)'; g.lineWidth = 0.9; g.beginPath(); const m = d > 8 ? 4 : 3;
      for (let t = 1; t < m; t++) { const o = (d * t) / m; g.moveTo(p.x + a[0], y + a[1] + o); g.lineTo(p.x + b[0], y + b[1] + o); } g.stroke();
    }
  }
  function litEdges(g, tiles) {            // the pale cut edge where a sheet sits on a lower one
    g.strokeStyle = 'rgba(255,253,240,.55)'; g.lineWidth = 1.2; g.beginPath();
    for (const i of tiles) { const p = A.top(i), nb = A.across(i), r = RANK[key(i)]; for (const k of [2, 3, 4]) { const j = nb[k]; if (j >= 0 && RANK[key(j)] >= r) continue; g.moveTo(p.x + PT[k][0] * 1.05, p.y + PT[k][1] * 1.05); edgeTo(g, i, k, p.x, p.y, 1.05, r - 2, 5.5); } }
    g.stroke();
  }
  const cross = (a, b) => { const p = A.top(a), q = A.top(b), dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy), o = (hsh(Math.min(a, b) * 131 + Math.max(a, b), 5) - 0.5) * 16; return { x: (p.x + q.x) / 2 - (dy / l) * o, y: (p.y + q.y) / 2 + (dx / l) * o, dx: dx / l, dy: dy / l }; };
  let riv = null;
  function rivers() {
    const S = K.get(), id = [S.seed, Object.values(S.world || {}).join(''), S.W, S.H].join(); if (riv && riv.id === id) return riv;
    const n = S.t.length, flow = new Array(n).fill(0), ins = Array.from({ length: n }, () => []), segs = [], pts = {};
    for (let i = 0; i < n; i++) if (S.river[i] >= 0) ins[S.river[i]].push(i);
    const f = (i) => flow[i] || (flow[i] = 1 + ins[i].reduce((a, j) => a + f(j), 0)), wide = (i) => Math.min(10.5, 3.7 + 1.55 * Math.sqrt(f(i)));
    for (let i = 0; i < n; i++) {
      const to = S.river[i]; if (to < 0) continue;
      const w = wide(i), out = cross(i, to), L = 14 + hsh(i, 7) * 8, c = A.top(i), sea = K.ter(to).water;
      // each stretch is a ribbon of points [x, y, normal x, normal y, width] that swells from w0 to w
      const add = (b, w0, spring) => {
        const P = [], l = (pts[i] = pts[i] || []);
        for (let m = 0; m <= 12; m++) {
          const t = m / 12, u = 1 - t, x = u * u * u * b[0] + 3 * u * u * t * b[2] + 3 * u * t * t * b[4] + t * t * t * b[6], y = u * u * u * b[1] + 3 * u * u * t * b[3] + 3 * u * t * t * b[5] + t * t * t * b[7];
          const tx = 3 * u * u * (b[2] - b[0]) + 6 * u * t * (b[4] - b[2]) + 3 * t * t * (b[6] - b[4]), ty = 3 * u * u * (b[3] - b[1]) + 6 * u * t * (b[5] - b[3]) + 3 * t * t * (b[7] - b[5]), d = Math.hypot(tx, ty) || 1;
          P.push([x, y, -ty / d, tx / d, w0 + (w - w0) * t]); l.push([x, y]);
        }
        if (sea) for (let m = 1; m <= 4; m++) { const t = m / 4; P.push([out.x + out.dx * 15 * t, out.y + out.dy * 15 * t, -out.dy, out.dx, w * (1 + 0.9 * t * t)]); }   // fans out into the sea
        segs.push({ i, w, b, P, spring, sea: sea ? Math.atan2(out.dy, out.dx) : null });
      };
      if (ins[i].length) for (const j of ins[i]) { const a = cross(j, i); add([a.x, a.y, a.x + a.dx * L, a.y + a.dy * L, out.x - out.dx * L, out.y - out.dy * L, out.x, out.y], wide(j)); }
      else { const sx = c.x + (hsh(i, 8) - 0.5) * 18, sy = c.y + (hsh(i, 9) - 0.5) * 12; add([sx, sy, sx + (hsh(i, 10) - 0.5) * 26, sy + (hsh(i, 11) - 0.5) * 18, out.x - out.dx * L, out.y - out.dy * L, out.x, out.y], w * 0.3, true); }
    }
    return (riv = { id, segs, pts });
  }
  const nearRiver = (i, x, y, r) => { const l = rivers().pts[i]; return !!l && l.some((p) => Math.hypot(p[0] - x, p[1] - y) < r); };
  // ---------- yarn ----------
  // Yarn is a picture of real yarn laid along a line. yarnTex draws a short length of it once for each color and kind:
  // slanted plies, each rounded by a gradient from a dark groove to a pale crown, fine fibers running along the twist,
  // the whole strand darkened towards its edges, and a halo of loose fibers standing off it. lay then follows a line
  // and pastes that length down slice by slice, turned to the line's direction; shifting where the slices start makes
  // the yarn run. The length is kept at several sizes so that thin yarn is sampled from a small, clean copy.
  const LIGHT = [-0.6, -0.8], TEX = {};
  const tint = (h, to, f, a = 1) => `rgba(${[1, 3, 5].map((k) => { const v = parseInt(h.slice(k, k + 2), 16); return Math.round(v + (to - v) * f); }).join()},${a})`;
  // Wool is soft with a halo of fuzz; jute twine is coarse, uneven in color and hairy; cotton is tight, smooth and has a sheen.
  const KIND = { wool: { ply: 24, fuzz: 1, fib: 1, long: 1, crown: 0.16, vary: 0.1 }, jute: { ply: 22, fuzz: 1.2, fib: 1.6, long: 1.15, crown: 0.2, vary: 0.22 }, cotton: { ply: 21, fuzz: 0.22, fib: 0.5, long: 0.5, crown: 0.3, vary: 0.06 } };
  function yarnTex(col, kind) {
    const id = col + kind; if (TEX[id]) return TEX[id];
    const o = KIND[kind], D = 40, M = 15, H = D + M * 2, n = 8, L = n * o.ply, cy = H / 2, lw = o.ply * 0.8, r = lw / 2, sl = D * 0.34, ax = 2 * sl, ay = -(D - lw), al = Math.hypot(ax, ay), ux = ax / al, uy = ay / al, px = -uy, py = ux, ang = Math.atan2(uy, ux);
    const make = (lit) => {
      const c = document.createElement('canvas'); c.width = L * 2; c.height = H; const g = c.getContext('2d'); g.lineCap = 'round';
      for (let k = -2; k < n * 2 + 2; k++) {                 // the plies
        const x = k * o.ply + o.ply / 2, v = hsh(((k % n) + n) % n, 91) * o.vary, G = g.createLinearGradient(x - px * r, cy - py * r, x + px * r, cy + py * r);
        G.addColorStop(0, tint(col, 0, 0.66)); G.addColorStop(0.24, tint(col, 0, 0.26 - v * 0.5)); G.addColorStop(0.55, tint(col, 255, o.crown + v * 0.5)); G.addColorStop(0.84, tint(col, 0, 0.14 + v * 0.4)); G.addColorStop(1, tint(col, 0, 0.56));
        g.strokeStyle = G; g.lineWidth = lw; g.beginPath(); g.moveTo(x - sl, cy + D / 2 - r); g.lineTo(x + sl, cy - D / 2 + r); g.stroke();
      }
      g.globalCompositeOperation = 'source-atop';
      for (let q = 0; q < 1000 * o.fib; q++) {               // fibers lying along the twist
        const x = hsh(q, 71) * L, y = cy + (hsh(q, 72) - 0.5) * D, len = 5 + hsh(q, 73) * 15, a = ang + (hsh(q, 74) - 0.5) * 0.55, dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
        g.strokeStyle = hsh(q, 75) > 0.45 ? `rgba(255,255,255,${0.07 + hsh(q, 76) * 0.17})` : `rgba(0,0,0,${0.06 + hsh(q, 76) * 0.15})`; g.lineWidth = 0.5 + hsh(q, 77) * 0.8;
        for (const ox of [-L, 0, L, 2 * L]) { g.beginPath(); g.moveTo(x + ox - dx, y - dy); g.lineTo(x + ox + dx, y + dy); g.stroke(); }
      }
      const S = g.createLinearGradient(0, cy - D / 2, 0, cy + D / 2), st = [[0, 'rgba(0,0,0,.34)'], [0.34, 'rgba(255,255,255,.13)'], [0.58, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.44)']];   // round: darker to both edges, a little lighter on the lit side
      for (const [t, v] of st) S.addColorStop(lit ? t : 1 - t, v); g.fillStyle = S; g.fillRect(0, 0, L * 2, H);
      g.globalCompositeOperation = 'source-over';
      for (let q = 0; q < 300 * o.fuzz; q++) {               // loose fibers standing off the strand
        const x = hsh(q, 81) * L, top = hsh(q, 82) > 0.5 ? -1 : 1, y = cy + top * (D / 2 - 1 - hsh(q, 83) * 6), a = top * 1.57 + (hsh(q, 84) - 0.5) * 2.5, len = (3 + hsh(q, 85) * 10) * o.long, b = a + (hsh(q, 86) - 0.5) * 1.8;
        g.strokeStyle = tint(col, 255, 0.2 + hsh(q, 87) * 0.4, 0.28 + hsh(q, 88) * 0.4); g.lineWidth = 0.6 + hsh(q, 89) * 0.5;
        for (const ox of [-L, 0, L, 2 * L]) { g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + Math.cos(a) * len * 0.55, y + Math.sin(a) * len * 0.55, x + ox + Math.cos(b) * len, y + Math.sin(b) * len); g.stroke(); }
      }
      return c;
    };
    const lv = [{ k: 1, up: make(true), down: make(false) }];
    while (lv.length < 4) { const from = lv[lv.length - 1], half = (c) => { const d = document.createElement('canvas'); d.width = c.width / 2; d.height = c.height / 2; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.height); return d; }; lv.push({ k: from.k / 2, up: half(from.up), down: half(from.down) }); }
    return (TEX[id] = { D, H, L, lv });
  }
  function lay(g, T, pts, wide, off) {     // pts are [x, y, ...]; wide(a, b, u) is the strand's half width between two of them
    const base = g.getTransform(), zoom = Math.hypot(base.a, base.b); let run = off; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (let m = 1; m < pts.length; m++) {
      const a = pts[m - 1], b = pts[m], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (!l) continue;
      const w = wide(a, b, 0.5), co = dx / l, si = dy / l, lv = T.lv.find((v, q) => q === T.lv.length - 1 || T.lv[q + 1].k * T.D / 2 < w * zoom * 0.9), tex = si * LIGHT[0] - co * LIGHT[1] >= 0 ? lv.up : lv.down;
      const sc = (T.D / 2 / w) * lv.k, hh = (w * T.H) / T.D, n = Math.ceil(l / Math.max(0.8, Math.min(3, w * 0.5))), d = l / n, Lk = T.L * lv.k;
      g.setTransform(base); g.transform(co, si, -si, co, a[0], a[1]);
      for (let q = 0; q < n; q++) { let sx = ((run + q * d) * sc) % Lk; if (sx < 0) sx += Lk; g.drawImage(tex, sx, 0, d * sc + 0.75, T.H * lv.k, q * d - 0.3, -hh, d + 0.6, hh * 2); }
      run += l;
    }
    g.setTransform(base);
  }
  // Yarn throws a soft shadow, unlike the hard one under a sheet of paper.
  function shade(g, pts, w) {
    g.lineCap = g.lineJoin = 'round'; g.setLineDash([]);
    for (const [k, a] of [[3, 0.06], [2.4, 0.09], [1.8, 0.13]]) { g.strokeStyle = `rgba(24,14,40,${a})`; g.lineWidth = w * k; g.beginPath(); pts.forEach((p, m) => (m ? g.lineTo(p[0] + w * 0.45, p[1] + w * 0.85) : g.moveTo(p[0] + w * 0.45, p[1] + w * 0.85))); g.stroke(); }
  }
  // Yarn of one thickness along any lines: 'wool', 'jute' twine or smooth 'cotton'.
  A.yarn = function (g, lines, w, col, kind = 'wool') { const T = yarnTex(col, kind), wide = () => w; for (const l of lines) shade(g, l, w); for (const l of lines) lay(g, T, l, wide, 0); };
  const WOOL = '#3a94bd', half = (a, b, u) => Math.max(2.7, (a[4] + (b[4] - a[4]) * u) * 0.66);

  // ---------- rivers ----------
  // A river crosses each hex side at a point both hexes agree on, heading straight across it, so the bends join smoothly.
  function drawRivers(g, only) {           // what lies still: each river's shadow and the tack at its spring
    const list = rivers().segs.filter((s) => only == null || s.i === only); if (!list.length) return;
    for (const s of list) { const p = s.pl || (s.pl = s.P.slice(0, 13)); shade(g, p, (half(p[0], p[12], 0) + half(p[0], p[12], 1)) / 2); }
    const T = yarnTex(WOOL, 'wool');
    if (only != null) for (const s of list) lay(g, T, s.pl, half, 0);   // a patch redrawn over a town clearing
    for (const s of list) if (s.spring) A.tack(g, s.b[0], s.b[1], 3.8, ['#d8503c', '#e0a21b', '#f6efe0'][Math.floor(hsh(s.i, 14) * 3)]);
  }
  // ---------- emblems and the rosette for a discovery ----------
  // Each discovery has its own emblem, cut from a few sheets of colored paper. Every piece throws a small hard
  // shadow on the one below, which is what makes it read as layered paper and not as a flat drawing.
  // An emblem is drawn in a box 100 wide with its center at 0,0.
  const EM = { ink: '#2d2440', red: '#d8503c', gold: '#e0a21b', sun: '#ffd56b', teal: '#2f9e9a', sea: '#3a94bd', leaf: '#5d9c4a', moss: '#3f7f3c', wood: '#8a5a36', bark: '#59401f', clay: '#b5653a', stone: '#b9b3c4', slate: '#8a8296', bone: '#fbf4e2', sand: '#ecd9a8', rope: '#c8974f' };
  const EMBLEM = {
    terracing(c, l) {
      c(EM.moss, (p) => p.roundRect(-34, 12, 68, 15, 6)); c(EM.leaf, (p) => p.roundRect(-26, -1, 52, 15, 6)); c('#86bd5c', (p) => p.roundRect(-17, -14, 34, 15, 6));
      l('rgba(251,244,226,.75)', 1.6, (p) => { for (const [y, n, w] of [[16, 6, 9.5], [3, 4, 10], [-10, 2, 12]]) for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * w; p.moveTo(x, y); p.lineTo(x, y + 6); } });
      l(EM.bark, 2.2, (p) => { p.moveTo(0, -14); p.lineTo(0, -27); }); c(EM.moss, (p) => p.ellipse(-7, -29, 8, 4, 0.5, 0, 7)); c(EM.leaf, (p) => p.ellipse(7, -31, 8, 4, -0.5, 0, 7));
    },
    kilnwork(c, l, f) {
      c('#f3ead4', (p) => { p.arc(2, -37, 5, 0, 7); p.moveTo(13, -42); p.arc(9, -43, 3.6, 0, 7); });
      c(EM.clay, (p) => { p.moveTo(-26, 24); p.lineTo(-26, 0); p.bezierCurveTo(-26, -40, 26, -40, 26, 0); p.lineTo(26, 24); p.closePath(); });
      l('rgba(70,30,18,.32)', 1.2, (p) => { for (const y of [-12, 0, 12]) { p.moveTo(-25, y); p.lineTo(25, y); } for (const [x, y] of [[-12, -12], [12, -12], [0, -24], [-18, 0], [18, 0], [-13, 12], [13, 12]]) { p.moveTo(x, y); p.lineTo(x, y + 12); } });
      c('#7d4528', (p) => p.roundRect(-32, 22, 64, 9, 3));
      c('#33202c', (p) => { p.moveTo(-11, 22); p.lineTo(-11, 9); p.bezierCurveTo(-11, -7, 11, -7, 11, 9); p.lineTo(11, 22); p.closePath(); }, 0.4);
      c('#f0a020', (p) => f(p, 0, 22, 8, 19), 0.3); c(EM.sun, (p) => f(p, 0.5, 22, 4.4, 11), 0.2);
    },
    starcharts(c, l, f, g, star) {
      c('#2c3566', (p) => p.arc(0, 0, 34, 0, 7)); l('rgba(160,176,236,.6)', 1.1, (p) => { p.arc(0, 0, 27, 0, 7); p.moveTo(-34, 0); p.lineTo(34, 0); p.moveTo(0, -34); p.lineTo(0, 34); });
      const pts = [[-21, 14], [-9, -1], [4, 6], [15, -11], [23, -22]];
      l(EM.bone, 1.4, (p) => pts.forEach((q, k) => (k ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))));
      pts.forEach((q, k) => c(k === 3 ? EM.sun : EM.bone, (p) => star(p, q[0], q[1], k === 3 ? 8.5 : 4.2, k === 3 ? 3.4 : 1.8, 4), 0.5));
      c(EM.bone, (p) => { p.arc(-14, -19, 1.5, 0, 7); p.moveTo(19, 14); p.arc(18, 14, 1.4, 0, 7); p.moveTo(-3, 22); p.arc(-4, 22, 1.2, 0, 7); }, 0.3);
    },
    slingcraft(c, l) {
      l('rgba(45,36,64,.3)', 1.7, (p) => { p.arc(-2, 2, 33, 2.5, 4.1); p.moveTo(-28, 22); p.arc(-2, 2, 26, 2.45, 3.7); });
      l(EM.rope, 2.6, (p) => { p.moveTo(25, -29); p.quadraticCurveTo(-4, -22, -19, 6); p.moveTo(25, -29); p.quadraticCurveTo(10, 0, -1, 19); });
      c(EM.clay, (p) => p.ellipse(-10, 13, 15, 8.5, -0.62, 0, 7)); c(EM.stone, (p) => p.arc(-11, 9, 7.6, 0, 7)); c('#dcd7e4', (p) => p.arc(-13, 7, 2.6, 0, 7), 0);
      c(EM.bark, (p) => p.arc(25, -29, 4.2, 0, 7));
    },
    keelcraft(c, l) {
      l(EM.bark, 2.8, (p) => { p.moveTo(0, 8); p.lineTo(0, -33); });
      c(EM.bone, (p) => { p.moveTo(3, -31); p.quadraticCurveTo(22, -14, 27, 3); p.lineTo(3, 3); p.closePath(); }); c(EM.red, (p) => { p.moveTo(-3, -25); p.quadraticCurveTo(-15, -10, -19, 3); p.lineTo(-3, 3); p.closePath(); });
      c(EM.wood, (p) => { p.moveTo(-31, 7); p.lineTo(31, 7); p.quadraticCurveTo(23, 24, 10, 24); p.lineTo(-10, 24); p.quadraticCurveTo(-23, 24, -31, 7); }); l('rgba(40,20,10,.3)', 1.2, (p) => { p.moveTo(-26, 13); p.lineTo(26, 13); });
      l(EM.sea, 2.6, (p) => { p.moveTo(-34, 31); for (let x = -34; x < 34; x += 17) p.quadraticCurveTo(x + 4.25, 26, x + 8.5, 31), p.quadraticCurveTo(x + 12.75, 36, x + 17, 31); });
    },
    beaconry(c, l, f) {
      l(EM.gold, 2.2, (p) => { for (const a of [-2.6, -2.05, -1.1, -0.55]) { p.moveTo(Math.cos(a) * 13, -22 + Math.sin(a) * 13); p.lineTo(Math.cos(a) * 21, -22 + Math.sin(a) * 21); } });
      c(EM.slate, (p) => p.roundRect(-17, 25, 34, 7, 3)); c('#efe6cf', (p) => { p.moveTo(-10, 26); p.lineTo(10, 26); p.lineTo(6.5, -8); p.lineTo(-6.5, -8); p.closePath(); });
      c(EM.red, (p) => { p.moveTo(-8.6, 12); p.lineTo(8.6, 12); p.lineTo(7.8, 4); p.lineTo(-7.8, 4); p.closePath(); }, 0); c(EM.ink, (p) => p.roundRect(-9.5, -12, 19, 5, 1.5));
      c('#f0a020', (p) => f(p, 0, -12, 7, 17), 0.4); c(EM.sun, (p) => f(p, 0.4, -12, 3.8, 10), 0.2);
    },
    barter(c, l) {
      l(EM.bark, 3.2, (p) => { p.moveTo(0, -25); p.lineTo(0, 24); }); c(EM.bark, (p) => p.roundRect(-15, 22, 30, 8, 3));
      l(EM.wood, 3.2, (p) => { p.moveTo(-27, -17); p.lineTo(27, -23); });
      l(EM.bark, 1.2, (p) => { p.moveTo(-27, -17); p.lineTo(-36, 7); p.moveTo(-27, -17); p.lineTo(-18, 7); p.moveTo(27, -23); p.lineTo(18, 1); p.moveTo(27, -23); p.lineTo(36, 1); });
      c(EM.sun, (p) => { p.arc(-30, 3, 4, 0, 7); p.moveTo(-19, 4); p.arc(-23, 4, 4, 0, 7); }, 0.5); c(EM.red, (p) => { p.moveTo(21, 1); p.quadraticCurveTo(20, -9, 25, -10); p.lineTo(29, -10); p.quadraticCurveTo(34, -9, 33, 1); p.closePath(); }, 0.5);
      c(EM.gold, (p) => { p.moveTo(-38, 7); p.lineTo(-16, 7); p.quadraticCurveTo(-27, 19, -38, 7); }); c(EM.gold, (p) => { p.moveTo(16, 1); p.lineTo(38, 1); p.quadraticCurveTo(27, 13, 16, 1); }); c(EM.gold, (p) => p.arc(0, -26, 4.4, 0, 7));
    },
    scripts(c, l) {
      c(EM.sand, (p) => p.roundRect(-22, -25, 40, 50, 3)); c('#c9a878', (p) => p.roundRect(-26, -30, 48, 9, 4.5)); c('#c9a878', (p) => p.roundRect(-26, 21, 48, 9, 4.5));
      l(EM.ink, 1.8, (p) => { for (const [y, w] of [[-13, 26], [-5, 20], [3, 26], [11, 13]]) { p.moveTo(-15, y); p.lineTo(-15 + w, y); } });
      c(EM.red, (p) => { p.moveTo(35, -36); p.bezierCurveTo(20, -32, 9, -16, 9, -2); p.bezierCurveTo(22, -8, 33, -20, 35, -36); }); l(EM.ink, 1.5, (p) => { p.moveTo(32, -32); p.quadraticCurveTo(14, -12, 5, 9); });
    },
    masonry(c, l) {
      c(EM.stone, (p) => { for (const x of [-30, -6, 18]) p.rect(x, -25, 12, 12); p.rect(-30, -14, 60, 41); });
      l('rgba(45,36,64,.3)', 1.2, (p) => { for (const y of [-4, 6, 16]) { p.moveTo(-30, y); p.lineTo(30, y); } for (const [x, y] of [[-15, -14], [15, -14], [-22, -4], [0, -4], [22, -4], [-15, 6], [15, 6], [-22, 16], [22, 16]]) { p.moveTo(x, y); p.lineTo(x, y + 10); } });
      c('#3a2f4a', (p) => { p.moveTo(-11, 27); p.lineTo(-11, 10); p.bezierCurveTo(-11, -6, 11, -6, 11, 10); p.lineTo(11, 27); p.closePath(); }, 0.4);
      c(EM.gold, (p) => { p.moveTo(-4.5, -8); p.lineTo(4.5, -8); p.lineTo(3, 0); p.lineTo(-3, 0); p.closePath(); }, 0.5);
    },
    taming(c, l) {
      l(EM.rope, 3.2, (p) => p.arc(0, 0, 33, -0.9, 4.05)); c(EM.bark, (p) => p.arc(21, -26, 4.4, 0, 7));
      c(EM.wood, (p) => { p.moveTo(-15, 14); p.bezierCurveTo(-17, -1, -6, -4, 0, -4); p.bezierCurveTo(6, -4, 17, -1, 15, 14); p.bezierCurveTo(13, 23, 5, 18, 0, 19); p.bezierCurveTo(-5, 18, -13, 23, -15, 14); });
      c(EM.wood, (p) => { for (const [x, y, r] of [[-18, -6, 6], [-7, -17, 6.6], [7, -17, 6.6], [18, -6, 6]]) { p.moveTo(x + r, y); p.ellipse(x, y, r * 0.86, r, x * 0.02, 0, 7); } });
    },
    waterworks(c, l) {
      c(EM.sea, (p) => { p.roundRect(-35, -21, 70, 7, 3); p.rect(29, -16, 6, 42); });
      c(EM.stone, (p) => { p.moveTo(-35, -14); p.lineTo(28, -14); p.lineTo(28, 26); p.lineTo(21, 26); p.lineTo(21, 4); p.bezierCurveTo(21, -9, 7, -9, 7, 4); p.lineTo(7, 26); p.lineTo(0, 26); p.lineTo(0, 4); p.bezierCurveTo(0, -9, -14, -9, -14, 4); p.lineTo(-14, 26); p.lineTo(-21, 26); p.lineTo(-21, 4); p.bezierCurveTo(-21, -9, -35, -9, -35, 4); p.closePath(); });
      l('rgba(45,36,64,.28)', 1.1, (p) => { p.moveTo(-35, -9); p.lineTo(28, -9); });
      l(EM.sea, 2.4, (p) => { p.moveTo(18, 31); p.quadraticCurveTo(23, 26, 28, 31); p.quadraticCurveTo(33, 36, 38, 31); }); c('#9fd8ea', (p) => { p.arc(24, 22, 2, 0, 7); p.moveTo(40, 22); p.arc(39, 23, 1.7, 0, 7); }, 0.3);
    },
    alloying(c, l, f, g, star) {
      c('#4a4460', (p) => { p.moveTo(-35, -6); p.lineTo(-12, -13); p.lineTo(27, -13); p.lineTo(27, -3); p.lineTo(11, -1); p.lineTo(7, 12); p.lineTo(19, 17); p.lineTo(19, 26); p.lineTo(-19, 26); p.lineTo(-19, 17); p.lineTo(-7, 12); p.lineTo(-11, -1); p.lineTo(-21, -1); p.closePath(); });
      l('rgba(255,255,255,.22)', 1.4, (p) => { p.moveTo(-11, -10); p.lineTo(25, -10); });
      c('#f0a020', (p) => p.roundRect(-7, -19, 19, 6, 2), 0.5); c(EM.sun, (p) => p.roundRect(-5, -18, 9, 2.4, 1), 0);
      l(EM.wood, 4, (p) => { p.moveTo(13, -27); p.lineTo(33, -41); });
      g.save(); g.translate(11, -26); g.rotate(-0.61); c(EM.slate, (p) => p.roundRect(-8, -7, 12, 16, 2.5)); g.restore();
      c(EM.sun, (p) => { star(p, -17, -24, 5.5, 2, 4); star(p, -7, -33, 3.6, 1.4, 4); }, 0.4);
    },
    guilds(c, l, f, g, star) {
      l(EM.bark, 3.2, (p) => { p.moveTo(-29, -31); p.lineTo(29, -31); }); l(EM.bark, 1.6, (p) => { p.moveTo(-15, -31); p.lineTo(-15, -24); p.moveTo(15, -31); p.lineTo(15, -24); });
      c('#5b5fb0', (p) => { p.moveTo(-23, -24); p.lineTo(23, -24); p.lineTo(23, 4); p.quadraticCurveTo(22, 22, 0, 30); p.quadraticCurveTo(-22, 22, -23, 4); p.closePath(); });
      l('rgba(255,255,255,.3)', 1.3, (p) => { p.moveTo(-18, -19); p.lineTo(18, -19); p.lineTo(18, 4); p.quadraticCurveTo(17, 18, 0, 24.5); p.quadraticCurveTo(-17, 18, -18, 4); p.closePath(); });
      c(EM.gold, (p) => { for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832 + 0.2, r = k % 2 ? 9.2 : 13.2, b = 0.13; p.lineTo(Math.cos(a - b) * r, 1 + Math.sin(a - b) * r); p.lineTo(Math.cos(a + b) * r, 1 + Math.sin(a + b) * r); } p.closePath(); }, 0.5);
      c('#5b5fb0', (p) => p.arc(0, 1, 4.2, 0, 7), 0);
    },
    optics(c, l, f, g, star) {
      g.save(); g.rotate(-0.5);
      c(EM.rope, (p) => p.roundRect(-36, -6, 27, 12, 2)); c(EM.wood, (p) => p.roundRect(-11, -8.5, 24, 17, 2)); c(EM.rope, (p) => p.roundRect(11, -11, 20, 22, 2));
      c(EM.bark, (p) => { p.rect(-12, -9.5, 3.4, 19); p.rect(10, -12, 3.4, 24); p.rect(28.5, -12, 3.4, 24); }, 0.3); c('#9fd8ea', (p) => p.ellipse(33, 0, 3.6, 10.5, 0, 0, 7), 0.4);
      g.restore(); c(EM.sun, (p) => star(p, 31, -31, 7.5, 2.6, 4), 0.4); c(EM.bone, (p) => star(p, 17, -36, 3.6, 1.3, 4), 0.3);
    },
    deepkeels(c, l) {
      l(EM.bark, 2.6, (p) => { p.moveTo(-11, 6); p.lineTo(-11, -34); p.moveTo(13, 6); p.lineTo(13, -29); });
      c(EM.red, (p) => { p.moveTo(-10, -37); p.lineTo(1, -33.5); p.lineTo(-10, -30); p.closePath(); }, 0.4);
      c(EM.bone, (p) => { p.moveTo(-24, -27); p.lineTo(1, -27); p.quadraticCurveTo(6, -16, 2, -5); p.lineTo(-25, -5); p.quadraticCurveTo(-20, -16, -24, -27); }); c(EM.bone, (p) => { p.moveTo(4, -22); p.lineTo(25, -22); p.quadraticCurveTo(30, -12, 27, -2); p.lineTo(3, -2); p.quadraticCurveTo(8, -12, 4, -22); });
      l(EM.red, 2.2, (p) => { p.moveTo(-22, -16); p.lineTo(3, -16); p.moveTo(6.5, -12); p.lineTo(27.5, -12); });
      c(EM.wood, (p) => { p.moveTo(-37, 0); p.lineTo(-27, 7); p.lineTo(27, 7); p.lineTo(38, -3); p.quadraticCurveTo(34, 22, 22, 23); p.lineTo(-22, 23); p.quadraticCurveTo(-33, 20, -37, 0); }); l('rgba(40,20,10,.3)', 1.2, (p) => { p.moveTo(-30, 13); p.lineTo(31, 13); });
      for (const [y, o] of [[29, 0], [35, 8]]) l(o ? '#7dc0da' : EM.sea, 2.4, (p) => { p.moveTo(-36 + o, y); for (let x = -36 + o; x < 28; x += 16) p.quadraticCurveTo(x + 4, y - 4.5, x + 8, y), p.quadraticCurveTo(x + 12, y + 4.5, x + 16, y); });
    },
    physic(c, l) {
      l(EM.bark, 6.5, (p) => { p.moveTo(7, -4); p.lineTo(27, -35); }); c(EM.wood, (p) => p.arc(27.5, -36, 5.2, 0, 7), 0.4);
      l(EM.moss, 2, (p) => { p.moveTo(-10, -6); p.quadraticCurveTo(-16, -22, -24, -32); });
      c(EM.leaf, (p) => { p.ellipse(-25, -21, 7.5, 3.8, 0.3, 0, 7); p.moveTo(-5, -24); p.ellipse(-11, -26, 7.5, 3.8, -0.9, 0, 7); p.moveTo(-18, -36); p.ellipse(-25, -35, 6.5, 3.4, 0.9, 0, 7); });
      c(EM.slate, (p) => { p.moveTo(-27, -4); p.lineTo(27, -4); p.bezierCurveTo(26, 30, -26, 30, -27, -4); }); c(EM.stone, (p) => p.roundRect(-31, -9, 62, 8.5, 4)); c('#6a637a', (p) => p.roundRect(-15, 23, 30, 7, 3));
    },
    resonance(c, l) {
      l(EM.teal, 2.3, (p) => { for (const r of [32, 39]) { p.moveTo(Math.cos(-0.62) * r, -2 + Math.sin(-0.62) * r); p.arc(0, -2, r, -0.62, 0.62); p.moveTo(Math.cos(2.52) * r, -2 + Math.sin(2.52) * r); p.arc(0, -2, r, 2.52, 3.76); } });
      l(EM.bark, 3, (p) => p.arc(0, -31, 4.4, 0, 7)); c(EM.bark, (p) => p.arc(0, 23, 5.4, 0, 7));
      c(EM.gold, (p) => { p.moveTo(-23, 16); p.quadraticCurveTo(-15, 9, -14.5, -8); p.bezierCurveTo(-14, -31, 14, -31, 14.5, -8); p.quadraticCurveTo(15, 9, 23, 16); p.closePath(); });
      l('rgba(255,255,255,.4)', 2.2, (p) => { p.moveTo(-8, -18); p.quadraticCurveTo(-10, -6, -11, 6); }); c('#c2850f', (p) => p.roundRect(-26, 14, 52, 7, 3.5));
    },
    statecraft(c, l) {
      c('#9d96aa', (p) => p.rect(-38, 25, 76, 6)); c(EM.stone, (p) => p.rect(-33, 19, 66, 7));
      c('#ded8e6', (p) => { for (const x of [-28, -12.5, 5, 20.5]) p.rect(x, -6, 7.5, 26); }); l('rgba(45,36,64,.22)', 1, (p) => { for (const x of [-24.2, -8.7, 8.8, 24.3]) { p.moveTo(x, -4); p.lineTo(x, 18); } });
      c(EM.stone, (p) => p.rect(-32, -12, 64, 7)); c(EM.red, (p) => { p.moveTo(-35, -12); p.lineTo(0, -34); p.lineTo(35, -12); p.closePath(); }); c(EM.sun, (p) => p.arc(0, -20, 4.4, 0, 7), 0.4);
    },
    heliology(c, l, f, g, star) {
      c(EM.gold, (p) => star(p, 0, 0, 35, 21, 12)); c(EM.sun, (p) => p.arc(0, 0, 17.5, 0, 7)); l('rgba(255,255,255,.55)', 2, (p) => p.arc(0, 0, 12, 3.4, 4.6));
      l(EM.ink, 1.5, (p) => p.ellipse(0, 0, 40, 13, -0.42, 0.5, 5.9)); c(EM.sea, (p) => p.arc(33, -21, 5, 0, 7), 0.6);
    },
    herding(c, l) {
      l(EM.wood, 3.6, (p) => { p.moveTo(-27, 32); p.lineTo(-27, -20); p.bezierCurveTo(-27, -38, -8, -36, -11, -22); });
      l(EM.ink, 3.4, (p) => { for (const x of [-9, -1, 9, 17]) { p.moveTo(x, 14); p.lineTo(x, 28); } });
      c(EM.bone, (p) => { p.arc(-6, 2, 11, 0, 7); p.moveTo(18, 4); p.arc(6, 4, 12, 0, 7); p.moveTo(26, 0); p.arc(16, 0, 10, 0, 7); p.moveTo(14, -7); p.arc(4, -7, 10, 0, 7); });
      c('#4b3a44', (p) => p.ellipse(26, -8, 7, 8.5, 0.3, 0, 7)); c('#4b3a44', (p) => p.ellipse(19, -13, 5, 2.4, -0.5, 0, 7), 0.4); c(EM.bone, (p) => p.arc(28, -9, 1.5, 0, 7), 0);
    },
    weaving(c, l) {
      c(EM.bone, (p) => p.rect(-24, -26, 48, 28)); l('rgba(138,90,54,.55)', 1.3, (p) => { for (let x = -20; x <= 20; x += 5) { p.moveTo(x, -26); p.lineTo(x, 2); } });
      c(EM.red, (p) => p.rect(-24, 2, 48, 9), 0.4); c(EM.gold, (p) => p.rect(-24, 11, 48, 6), 0); c(EM.teal, (p) => p.rect(-24, 17, 48, 9), 0);
      l(EM.wood, 5, (p) => p.rect(-27, -29, 54, 58)); c(EM.bark, (p) => p.ellipse(4, -10, 15, 4.2, -0.3, 0, 7)); c(EM.gold, (p) => p.ellipse(4, -10, 6, 2, -0.3, 0, 7), 0);
    },
    trailcraft(c, l) {
      l(EM.rope, 3, (p) => { p.setLineDash?.([]); for (const [x, y] of [[-32, 30], [-22, 22], [-30, 12], [-34, 0]]) { p.moveTo(x, y); p.lineTo(x + 3, y - 3); } });
      c(EM.slate, (p) => p.ellipse(4, 22, 25, 10, 0, 0, 7)); c(EM.stone, (p) => p.ellipse(2, 8, 18, 9, 0.08, 0, 7)); c('#d9d3e0', (p) => p.ellipse(5, -6, 13, 8, -0.1, 0, 7)); c(EM.stone, (p) => p.ellipse(3, -18, 8, 6, 0.1, 0, 7));
      l(EM.bark, 2.2, (p) => { p.moveTo(3, -23); p.lineTo(3, -40); }); c(EM.red, (p) => { p.moveTo(3, -40); p.lineTo(20, -35); p.lineTo(3, -29); p.closePath(); }, 0.6);
    },
    herblore(c, l) {
      c(EM.leaf, (p) => p.ellipse(-13, -19, 11, 5.4, -0.8, 0, 7)); c(EM.moss, (p) => p.ellipse(-25, -8, 10, 4.6, -0.25, 0, 7)); c('#86bd5c', (p) => p.ellipse(-2, -26, 9, 4.2, -1.3, 0, 7));
      l(EM.wood, 6.5, (p) => { p.moveTo(6, -2); p.lineTo(25, -31); });
      c(EM.stone, (p) => { p.moveTo(-27, -3); p.lineTo(27, -3); p.bezierCurveTo(27, 29, -27, 29, -27, -3); p.closePath(); }); c(EM.slate, (p) => p.roundRect(-13, 21, 26, 8, 3)); l('rgba(255,255,255,.4)', 2, (p) => p.arc(0, -3, 20, 0.5, 1.2));
    },
    mustering(c, l) {
      l(EM.wood, 4.2, (p) => { p.moveTo(-31, -36); p.lineTo(-8, -15); p.moveTo(31, -36); p.lineTo(8, -15); }); c(EM.bone, (p) => { p.arc(-31, -36, 4, 0, 7); p.moveTo(35, -36); p.arc(31, -36, 4, 0, 7); }, 0.5);
      c(EM.red, (p) => p.rect(-23, -8, 46, 30)); l(EM.bone, 1.8, (p) => { p.moveTo(-23, -6); for (let k = 0; k < 6; k++) { p.lineTo(-19 + k * 7.7, k % 2 ? -6 : 20); } p.lineTo(23, -6); });
      c(EM.gold, (p) => p.roundRect(-26, -14, 52, 9, 4)); c(EM.gold, (p) => p.roundRect(-26, 19, 52, 9, 4)); c(EM.bone, (p) => p.ellipse(0, -13, 21, 3.4, 0, 0, 7), 0);
    },
    bronzework(c, l) {
      l(EM.wood, 6, (p) => { p.moveTo(-17, 34); p.lineTo(7, -30); });
      c(EM.gold, (p) => { p.moveTo(1, -32); p.bezierCurveTo(30, -42, 42, -8, 20, 8); p.bezierCurveTo(22, -6, 14, -14, 0, -12); p.closePath(); }); l('rgba(255,255,255,.5)', 2, (p) => { p.moveTo(12, -29); p.bezierCurveTo(26, -27, 31, -12, 25, -3); });
      c(EM.bark, (p) => p.roundRect(-4, -25, 12, 7, 2), 0.4);
    },
    hearthrites(c, l, f) {
      c(EM.slate, (p) => p.ellipse(0, 20, 32, 11, 0, 0, 7)); c('#33202c', (p) => p.ellipse(0, 18, 23, 7, 0, 0, 7), 0);
      c(EM.red, (p) => f(p, 0, 20, 17, 50)); c(EM.gold, (p) => f(p, 1, 20, 10.5, 33), 0.5); c(EM.sun, (p) => f(p, 1, 20, 5.5, 18), 0);
      c(EM.stone, (p) => { for (const [x, y] of [[-25, 24], [-12, 28], [2, 29], [15, 27], [26, 23]]) { p.moveTo(x + 6, y); p.ellipse(x, y, 6, 4, 0, 0, 7); } }, 0.6);
    },
    shieldcraft(c, l) {
      c(EM.red, (p) => { p.moveTo(-25, -29); p.lineTo(25, -29); p.lineTo(25, 2); p.bezierCurveTo(25, 22, 9, 30, 0, 35); p.bezierCurveTo(-9, 30, -25, 22, -25, 2); p.closePath(); });
      c(EM.bone, (p) => { p.rect(-4.5, -29, 9, 62); p.rect(-25, -9, 50, 9); }, 0.4); c(EM.gold, (p) => p.arc(0, -4.5, 8.5, 0, 7)); c(EM.sun, (p) => p.arc(-2, -6.5, 3, 0, 7), 0);
    },
    tallies(c, l) {
      for (const [y, col, n] of [[-24, EM.wood, 7], [-6, EM.rope, 5], [12, EM.wood, 9]]) { c(col, (p) => p.roundRect(-30, y, 60, 12, 4)); l(EM.ink, 1.8, (p) => { for (let k = 0; k < n; k++) { const x = -23 + k * 5.6; p.moveTo(x, y + 2); p.lineTo(x, y + 8); } }); }
      l(EM.red, 2.6, (p) => { p.moveTo(-34, -27); p.lineTo(-34, 27); p.moveTo(33, -27); p.lineTo(33, 27); });
    },
    netcraft(c, l) {
      c(EM.sea, (p) => { p.ellipse(-4, 0, 23, 12, 0, 0, 7); }); c(EM.sea, (p) => { p.moveTo(16, 0); p.lineTo(33, -12); p.lineTo(29, 0); p.lineTo(33, 12); p.closePath(); }, 0.6); c('#7cc4dd', (p) => p.ellipse(-6, 3, 15, 5, 0, 0, 7), 0); c(EM.bone, (p) => p.arc(-17, -3, 3.2, 0, 7), 0); c(EM.ink, (p) => p.arc(-17.6, -3, 1.4, 0, 7), 0);
      l(EM.rope, 1.7, (p) => { for (let k = -5; k <= 5; k++) { p.moveTo(k * 12 - 30, -32); p.lineTo(k * 12 + 30, 32); p.moveTo(k * 12 + 30, -32); p.lineTo(k * 12 - 30, 32); } });
    },
    roadcraft(c, l) {
      c(EM.rope, (p) => { p.moveTo(-36, 34); p.bezierCurveTo(-8, 22, -32, -2, -2, -9); p.bezierCurveTo(18, -14, 6, -28, 16, -38); p.lineTo(27, -38); p.bezierCurveTo(20, -26, 36, -8, 10, 2); p.bezierCurveTo(-12, 9, 8, 24, -12, 34); p.closePath(); });
      l(EM.bone, 1.8, (p) => { p.setLineDash?.([5, 5]); p.moveTo(-24, 33); p.bezierCurveTo(4, 22, -20, 2, 4, -4); p.bezierCurveTo(26, -10, 14, -26, 21, -37); });
      c(EM.stone, (p) => p.roundRect(-31, -22, 15, 24, [7, 7, 2, 2])); l(EM.ink, 1.5, (p) => { p.moveTo(-27, -12); p.lineTo(-20, -12); p.moveTo(-27, -7); p.lineTo(-20, -7); });
    },
    papermaking(c, l) {
      c(EM.sand, (p) => p.roundRect(-30, 14, 60, 13, 2)); c(EM.bone, (p) => p.roundRect(-27, 4, 56, 13, 2)); c('#fffaf0', (p) => p.roundRect(-29, -6, 54, 13, 2));
      c(EM.bone, (p) => p.rect(-15, -34, 34, 22), 0.5); l('rgba(138,90,54,.4)', 1, (p) => { for (let x = -11; x <= 15; x += 4) { p.moveTo(x, -34); p.lineTo(x, -12); } }); l(EM.wood, 4.2, (p) => p.rect(-17, -36, 38, 26));
    },
    bowyery(c, l) {
      l(EM.bone, 1.6, (p) => { p.moveTo(-12, -35); p.lineTo(-12, 35); }); l(EM.wood, 5.5, (p) => { p.moveTo(-12, -35); p.bezierCurveTo(18, -22, 18, 22, -12, 35); });
      l(EM.bark, 3, (p) => { p.moveTo(-30, 0); p.lineTo(26, 0); }); c(EM.stone, (p) => { p.moveTo(24, -7); p.lineTo(40, 0); p.lineTo(24, 7); p.closePath(); }); c(EM.red, (p) => { p.moveTo(-22, 0); p.lineTo(-34, -8); p.lineTo(-38, -8); p.lineTo(-30, 0); p.lineTo(-38, 8); p.lineTo(-34, 8); p.closePath(); }, 0.5);
    },
    sailcloth(c, l) {
      l(EM.bark, 5, (p) => { p.moveTo(0, -38); p.lineTo(0, 36); });
      c(EM.bone, (p) => { p.moveTo(-27, -29); p.lineTo(27, -29); p.bezierCurveTo(35, -10, 35, 4, 27, 22); p.lineTo(-27, 22); p.bezierCurveTo(-19, 4, -19, -10, -27, -29); p.closePath(); });
      c(EM.red, (p) => { p.moveTo(-21, -12); p.lineTo(32, -12); p.lineTo(33, -2); p.lineTo(-20, -2); p.closePath(); }, 0); c(EM.red, (p) => { p.moveTo(-21, 8); p.lineTo(31, 8); p.lineTo(28, 18); p.lineTo(-25, 18); p.closePath(); }, 0);
      l(EM.wood, 4.4, (p) => { p.moveTo(-31, -30); p.lineTo(31, -30); });
    },
    greatkilns(c, l, f) {
      const dome = (p, x, w, h) => { p.moveTo(x - w, 28); p.lineTo(x - w, 28 - h * 0.35); p.bezierCurveTo(x - w, 28 - h * 1.3, x + w, 28 - h * 1.3, x + w, 28 - h * 0.35); p.lineTo(x + w, 28); p.closePath(); };
      c('#f3ead4', (p) => { p.arc(-3, -37, 6, 0, 7); p.moveTo(12, -41); p.arc(7, -41, 4.4, 0, 7); });
      c('#9c5330', (p) => dome(p, -22, 14, 34)); c('#9c5330', (p) => dome(p, 22, 14, 34)); c(EM.clay, (p) => dome(p, 0, 19, 56));
      c('#33202c', (p) => { for (const [x, w, h] of [[-22, 6, 13], [22, 6, 13], [0, 9, 20]]) dome(p, x, w, h); }, 0); c(EM.gold, (p) => f(p, 0, 28, 6, 16), 0); c('#7d4528', (p) => p.roundRect(-38, 26, 76, 7, 3));
    },
    siegecraft(c, l) {
      l(EM.bark, 4.4, (p) => { p.moveTo(-27, 33); p.lineTo(-9, -29); p.lineTo(9, 33); p.moveTo(-9, -29); p.lineTo(12, -29); }); l(EM.rope, 1.8, (p) => { p.moveTo(-14, -27); p.lineTo(-14, -1); p.moveTo(8, -27); p.lineTo(8, -1); });
      c(EM.wood, (p) => p.roundRect(-36, -2, 60, 16, 7)); c(EM.gold, (p) => { p.rect(-24, -2, 5, 16); p.rect(0, -2, 5, 16); }, 0);
      c(EM.slate, (p) => { p.moveTo(20, -6); p.lineTo(40, 6); p.lineTo(20, 18); p.closePath(); });
    },
    wardcraft(c, l) {
      c(EM.slate, (p) => p.ellipse(-25, 26, 10, 6, 0, 0, 7)); c(EM.slate, (p) => p.ellipse(25, 27, 9, 5, 0, 0, 7));
      c(EM.stone, (p) => { p.moveTo(-15, 30); p.lineTo(-18, -8); p.bezierCurveTo(-17, -32, -4, -38, 4, -36); p.bezierCurveTo(16, -32, 18, -10, 16, 30); p.closePath(); });
      l(EM.teal, 3.4, (p) => { p.moveTo(-6, -20); p.lineTo(6, -8); p.lineTo(-6, 4); p.lineTo(6, 16); p.moveTo(-6, -8); p.lineTo(6, -20); }); l('rgba(255,255,255,.4)', 2, (p) => { p.moveTo(-12, -14); p.bezierCurveTo(-11, -26, -6, -31, 0, -32); });
    },
    scribing(c, l) {
      c(EM.bone, (p) => { p.moveTo(-8, 4); p.bezierCurveTo(-8, -20, 14, -36, 34, -38); p.bezierCurveTo(32, -18, 16, 2, -4, 8); p.closePath(); }); l(EM.gold, 1.8, (p) => { p.moveTo(-16, 16); p.lineTo(30, -34); });
      l('rgba(45,36,64,.25)', 1.2, (p) => { for (const [x, y] of [[2, -10], [10, -19], [18, -27]]) { p.moveTo(x, y); p.lineTo(x + 8, y + 1); p.moveTo(x, y); p.lineTo(x - 1, y - 8); } });
      c(EM.ink, (p) => p.roundRect(-33, 8, 28, 23, 6)); c(EM.slate, (p) => p.roundRect(-28, 2, 18, 8, 2)); l('rgba(255,255,255,.35)', 2, (p) => { p.moveTo(-29, 15); p.lineTo(-29, 25); });
    },
    heraldry(c, l, f, g, star) {
      l(EM.bark, 4.4, (p) => { p.moveTo(-23, -37); p.lineTo(-23, 36); }); c(EM.gold, (p) => p.arc(-23, -38, 4.4, 0, 7), 0.5);
      c(EM.red, (p) => { p.moveTo(-21, -32); p.lineTo(31, -32); p.lineTo(20, -13); p.lineTo(31, 6); p.lineTo(-21, 6); p.closePath(); }); c(EM.bone, (p) => p.rect(-21, -32, 8, 38), 0); c(EM.sun, (p) => star(p, 4, -13, 11, 4.6, 5), 0.5);
    },
    coinage(c, l, f) {
      for (let k = 0; k < 4; k++) c(k % 2 ? EM.sun : EM.gold, (p) => p.ellipse(-10, 24 - k * 7, 23, 8.5, 0, 0, 7), k ? 0.5 : 1);
      c(EM.gold, (p) => p.arc(15, -14, 19, 0, 7)); c(EM.sun, (p) => p.arc(15, -14, 14, 0, 7), 0.4); c(EM.gold, (p) => f(p, 15, -5, 6, 18), 0);
    },
    waystations(c, l) {
      l(EM.bark, 5, (p) => { p.moveTo(0, 36); p.lineTo(0, -24); });
      c(EM.wood, (p) => { p.moveTo(2, -19); p.lineTo(28, -19); p.lineTo(36, -12.5); p.lineTo(28, -6); p.lineTo(2, -6); p.closePath(); }); c(EM.rope, (p) => { p.moveTo(-2, 1); p.lineTo(-26, 1); p.lineTo(-34, 7.5); p.lineTo(-26, 14); p.lineTo(-2, 14); p.closePath(); });
      c(EM.red, (p) => { p.moveTo(-15, -23); p.lineTo(0, -38); p.lineTo(15, -23); p.closePath(); }); c(EM.sun, (p) => p.arc(15, 22, 5.5, 0, 7)); l(EM.ink, 1.4, (p) => { p.moveTo(15, 16); p.lineTo(15, 2); p.lineTo(2, 2); });
    },
    tidetables(c, l) {
      c(EM.sand, (p) => p.arc(10, -18, 16, 0, 7)); c('#d8c48e', (p) => { p.arc(5, -22, 3.4, 0, 7); p.moveTo(18, -12); p.arc(15, -12, 2.6, 0, 7); }, 0);
      const wave = (p, y, a) => { p.moveTo(-38, y); for (let k = 0; k < 4; k++) p.quadraticCurveTo(-28.5 + k * 19, y - a, -19 + k * 19, y); p.lineTo(38, 34); p.lineTo(-38, 34); p.closePath(); };
      c(EM.sea, (p) => wave(p, 8, 12)); c('#2c6f8f', (p) => wave(p, 20, 9)); l('rgba(255,255,255,.55)', 1.6, (p) => { for (let k = 0; k < 4; k++) { p.moveTo(-34 + k * 19, 7); p.quadraticCurveTo(-28.5 + k * 19, 0, -23 + k * 19, 5); } });
    },
    stirrups(c, l) {
      c(EM.wood, (p) => p.roundRect(-6, -40, 12, 20, 2)); l(EM.slate, 6.5, (p) => { p.moveTo(-17, 20); p.lineTo(-17, -2); p.bezierCurveTo(-17, -29, 17, -29, 17, -2); p.lineTo(17, 20); });
      c(EM.slate, (p) => p.roundRect(-24, 17, 48, 10, 4)); l('rgba(255,255,255,.45)', 2, (p) => { p.moveTo(-17, 14); p.lineTo(-17, -2); p.bezierCurveTo(-17, -14, -11, -20, -5, -22); }); c(EM.gold, (p) => p.arc(0, -24, 3.4, 0, 7), 0);
    },
    bulwarks(c, l) {
      c(EM.stone, (p) => { for (const x of [-35, -11, 13]) p.rect(x, -24, 16, 16); }); c(EM.slate, (p) => p.rect(-35, -10, 70, 40));
      l('rgba(45,36,64,.25)', 1.2, (p) => { for (const y of [2, 14]) { p.moveTo(-35, y); p.lineTo(35, y); } for (const [x, y] of [[-18, -10], [6, -10], [-28, 2], [-4, 2], [24, 2], [-18, 14], [18, 14]]) { p.moveTo(x, y); p.lineTo(x, y + 12); } });
      c('#33202c', (p) => { p.moveTo(-9, 30); p.lineTo(-9, 14); p.bezierCurveTo(-9, 2, 9, 2, 9, 14); p.lineTo(9, 30); p.closePath(); }, 0); c(EM.red, (p) => { p.moveTo(21, -24); p.lineTo(21, -40); p.lineTo(34, -36); p.lineTo(22.5, -32); p.lineTo(22.5, -24); p.closePath(); }, 0.5);
    },
    mootlaw(c, l) {
      l(EM.bark, 4.4, (p) => { p.moveTo(0, -30); p.lineTo(0, 28); }); l(EM.rope, 1.4, (p) => { for (const x of [-27, 27]) { p.moveTo(x, -23); p.lineTo(x - 11, 4); p.moveTo(x, -23); p.lineTo(x + 11, 4); } });
      l(EM.gold, 4.4, (p) => { p.moveTo(-29, -23); p.lineTo(29, -23); }); c(EM.gold, (p) => { for (const x of [-27, 27]) { p.moveTo(x - 13, 4); p.lineTo(x + 13, 4); p.bezierCurveTo(x + 11, 16, x - 11, 16, x - 13, 4); p.closePath(); } });
      c(EM.wood, (p) => p.roundRect(-17, 26, 34, 8, 3)); c(EM.gold, (p) => p.arc(0, -31, 5, 0, 7), 0.5);
    },
    festivals(c, l) {
      l(EM.bark, 2, (p) => { p.moveTo(-38, -30); p.quadraticCurveTo(0, -8, 38, -30); });
      [-28, -14, 0, 14, 28].forEach((x, k) => { const y = -30 + (1 - (x / 38) ** 2) * 11; c([EM.red, EM.gold, EM.teal, EM.gold, EM.red][k], (p) => { p.moveTo(x - 6, y); p.lineTo(x + 6, y); p.lineTo(x, y + 13); p.closePath(); }, 0.5); });
      l(EM.ink, 1.4, (p) => { p.moveTo(0, -6); p.lineTo(0, 0); }); c(EM.red, (p) => p.ellipse(0, 15, 16, 17, 0, 0, 7)); c('#f08a6c', (p) => p.ellipse(0, 15, 8, 17, 0, 0, 7), 0); c(EM.gold, (p) => { p.roundRect(-9, -3, 18, 5, 2); p.roundRect(-9, 29, 18, 5, 2); }, 0.5); l(EM.gold, 2, (p) => { p.moveTo(0, 34); p.lineTo(0, 40); });
    },
    almanacs(c, l, f, g, star) {
      c(EM.teal, (p) => p.roundRect(-37, -22, 74, 48, 4)); c(EM.bone, (p) => { p.moveTo(0, -17); p.bezierCurveTo(-10, -24, -24, -24, -33, -18); p.lineTo(-33, 20); p.bezierCurveTo(-24, 14, -10, 14, 0, 21); p.closePath(); }, 0.5);
      c('#fffaf0', (p) => { p.moveTo(0, -17); p.bezierCurveTo(10, -24, 24, -24, 33, -18); p.lineTo(33, 20); p.bezierCurveTo(24, 14, 10, 14, 0, 21); p.closePath(); }, 0.5);
      c(EM.gold, (p) => star(p, -17, -2, 10, 5.4, 8), 0); c(EM.slate, (p) => p.arc(17, -2, 7.5, 0, 7), 0); c('#fffaf0', (p) => p.arc(20, -4, 6, 0, 7), 0);
    },
    tempering(c, l, f, g, star) {
      c(EM.slate, (p) => { p.moveTo(-28, 6); p.lineTo(20, 6); p.lineTo(34, 11); p.lineTo(20, 16); p.lineTo(-28, 16); p.closePath(); }); c(EM.slate, (p) => { p.moveTo(-12, 16); p.lineTo(8, 16); p.lineTo(16, 33); p.lineTo(-20, 33); p.closePath(); }, 0.5);
      c('#ff9d3c', (p) => { p.moveTo(-34, -7); p.lineTo(14, -13); p.lineTo(30, -8); p.lineTo(14, -2); p.closePath(); }); c(EM.sun, (p) => { p.moveTo(-30, -7.4); p.lineTo(14, -10.5); p.lineTo(22, -8); p.lineTo(14, -5); p.closePath(); }, 0);
      c(EM.bark, (p) => p.roundRect(-40, -11, 9, 7, 2), 0.4); c(EM.gold, (p) => { star(p, 4, -27, 7, 2.6, 4); star(p, 22, -24, 5, 2, 4); star(p, -14, -24, 4, 1.6, 4); }, 0.4);
    },
    drillbooks(c, l) {
      const chev = (p, y) => { p.moveTo(-27, y); p.lineTo(0, y - 17); p.lineTo(27, y); p.lineTo(27, y + 10); p.lineTo(0, y - 7); p.lineTo(-27, y + 10); p.closePath(); };
      c(EM.red, (p) => chev(p, 24)); c(EM.gold, (p) => chev(p, 6)); c(EM.red, (p) => chev(p, -12));
    },
    lightkeeping(c, l, f) {
      l(EM.ink, 3, (p) => p.arc(0, -34, 5, 0, 7)); c(EM.ink, (p) => { p.moveTo(-20, -14); p.lineTo(0, -30); p.lineTo(20, -14); p.closePath(); });
      c(EM.ink, (p) => p.roundRect(-17, -15, 34, 42, 4)); c(EM.sun, (p) => p.roundRect(-12, -10, 24, 31, 3), 0); c(EM.red, (p) => f(p, 0, 19, 7, 22), 0); c(EM.gold, (p) => f(p, 0, 19, 4, 13), 0);
      l(EM.ink, 2, (p) => { p.moveTo(0, -10); p.lineTo(0, 21); }); c(EM.ink, (p) => p.roundRect(-21, 25, 42, 7, 3), 0.5);
    },
    ledgers(c, l) {
      c('#17605e', (p) => p.roundRect(-26, -31, 52, 62, 4)); c(EM.bone, (p) => p.roundRect(-21, -27, 44, 54, 2), 0.4);
      l('rgba(45,36,64,.3)', 1.4, (p) => { for (let y = -18; y <= 20; y += 7.5) { p.moveTo(-15, y); p.lineTo(17, y); } }); l(EM.red, 1.4, (p) => { p.moveTo(6, -27); p.lineTo(6, 27); });
      c(EM.red, (p) => { p.moveTo(11, -31); p.lineTo(20, -31); p.lineTo(20, -5); p.lineTo(15.5, -11); p.lineTo(11, -5); p.closePath(); }, 0.6); c(EM.gold, (p) => p.arc(-13, 31, 7, 0, 7));
    },
    windcraft(c, l) {
      l(EM.wood, 4.4, (p) => { p.moveTo(0, -4); p.lineTo(0, 38); });
      [EM.red, EM.gold, EM.teal, EM.sea].forEach((col, k) => { const a = k * 1.5708 - 0.3; c(col, (p) => { p.moveTo(0, -4); p.lineTo(Math.cos(a) * 33, -4 + Math.sin(a) * 33); p.lineTo(Math.cos(a + 1.05) * 19, -4 + Math.sin(a + 1.05) * 19); p.closePath(); }); });
      c(EM.ink, (p) => p.arc(0, -4, 4.6, 0, 7), 0.5); c(EM.bone, (p) => p.arc(0, -4, 1.8, 0, 7), 0);
    },
    boltdecks(c, l) {
      l(EM.bone, 1.6, (p) => { p.moveTo(-33, -6); p.lineTo(0, 12); p.lineTo(33, -6); }); l(EM.bark, 5.5, (p) => { p.moveTo(-33, -6); p.quadraticCurveTo(0, -32, 33, -6); });
      c(EM.wood, (p) => p.roundRect(-5, -26, 10, 60, 3)); c(EM.stone, (p) => { p.moveTo(-7, -22); p.lineTo(0, -41); p.lineTo(7, -22); p.closePath(); }); c(EM.gold, (p) => p.roundRect(-8, 10, 16, 6, 2), 0.4);
    },
    glassblowing(c, l) {
      l(EM.slate, 4.4, (p) => { p.moveTo(-36, -32); p.lineTo(-7, -7); }); c(EM.wood, (p) => p.roundRect(-40, -36, 10, 9, 3), 0.4);
      c('#a9ecf4', (p) => p.arc(9, 9, 22, 0, 7)); c('#d9f7fb', (p) => p.arc(9, 9, 15, 0, 7), 0); c(EM.gold, (p) => p.arc(11, 12, 7.5, 0, 7), 0); c('#fff', (p) => p.ellipse(-1, -1, 4.4, 8.5, 0.7, 0, 7), 0);
    },
    mirrorcraft(c, l, f, g, star) {
      c(EM.gold, (p) => p.roundRect(-5, 14, 10, 25, 4)); c(EM.gold, (p) => p.arc(0, -7, 25, 0, 7)); c('#cfeef4', (p) => p.arc(0, -7, 19.5, 0, 7), 0.4);
      l('#fff', 3.2, (p) => { p.moveTo(-10, -16); p.lineTo(3, -3); p.moveTo(-3, -19); p.lineTo(8, -8); }); c(EM.sun, (p) => star(p, 16, -23, 11, 3.6, 4), 0.5);
    },
    starforts(c, l, f, g, star) {
      c(EM.moss, (p) => p.arc(0, 0, 38, 0, 7), 0.6); c(EM.slate, (p) => star(p, 0, 0, 36, 17, 5)); c(EM.stone, (p) => star(p, 0, 0, 26, 12.5, 5), 0.5); c(EM.sand, (p) => p.arc(0, 0, 10, 0, 7), 0); c(EM.red, (p) => p.rect(-4, -4, 8, 8), 0.4);
    },
    stormriding(c, l) {
      c(EM.slate, (p) => { p.arc(-15, -16, 13, 0, 7); p.moveTo(21, -22); p.arc(4, -22, 17, 0, 7); p.moveTo(33, -14); p.arc(22, -14, 11, 0, 7); p.rect(-15, -15, 37, 12); });
      c(EM.gold, (p) => { p.moveTo(4, -9); p.lineTo(-13, 14); p.lineTo(-1, 14); p.lineTo(-9, 38); p.lineTo(16, 6); p.lineTo(4, 6); p.lineTo(13, -9); p.closePath(); }); l(EM.sea, 2.2, (p) => { for (const x of [-27, 25]) { p.moveTo(x, 4); p.lineTo(x - 5, 16); } });
    },
    plating(c, l) {
      const rivets = (p, x, y, w, h) => { for (const [a, b] of [[4, 4], [w - 4, 4], [4, h - 4], [w - 4, h - 4]]) { p.moveTo(x + a + 1.7, y + b); p.arc(x + a, y + b, 1.7, 0, 7); } };
      for (const [x, y, w, h, col] of [[-32, -30, 38, 34, EM.slate], [-8, -16, 40, 34, EM.stone], [-28, 4, 40, 28, EM.slate]]) { c(col, (p) => p.roundRect(x, y, w, h, 4)); c(EM.ink, (p) => rivets(p, x, y, w, h), 0); l('rgba(255,255,255,.35)', 1.6, (p) => { p.moveTo(x + 9, y + 3); p.lineTo(x + w - 9, y + 3); }); }
    },
    carnival(c, l) {
      l(EM.rope, 2, (p) => { p.moveTo(0, 26); p.bezierCurveTo(10, 30, -8, 34, 4, 40); });
      c(EM.red, (p) => { p.moveTo(0, -39); p.lineTo(25, -10); p.lineTo(0, 26); p.lineTo(-25, -10); p.closePath(); }); c(EM.gold, (p) => { p.moveTo(0, -39); p.lineTo(25, -10); p.lineTo(0, -10); p.closePath(); }, 0); c(EM.teal, (p) => { p.moveTo(0, -10); p.lineTo(0, 26); p.lineTo(-25, -10); p.closePath(); }, 0);
      l(EM.bone, 1.4, (p) => { p.moveTo(0, -39); p.lineTo(0, 26); p.moveTo(-25, -10); p.lineTo(25, -10); }); c(EM.gold, (p) => { p.moveTo(-5, 30); p.lineTo(5, 34); p.lineTo(5, 28); p.lineTo(-5, 34); p.closePath(); }, 0.4);
    },
    banishing(c, l) {
      l(EM.teal, 2.6, (p) => { for (const r of [34, 42]) { p.moveTo(Math.cos(2.5) * r, 2 + Math.sin(2.5) * r); p.arc(0, 2, r, 2.5, 3.6); p.moveTo(Math.cos(-0.46) * r, 2 + Math.sin(-0.46) * r); p.arc(0, 2, r, -0.46, 0.64); } });
      l(EM.bark, 3.4, (p) => p.arc(0, -32, 5, 0, 7)); c(EM.gold, (p) => { p.moveTo(-26, 21); p.bezierCurveTo(-14, 14, -19, -26, 0, -28); p.bezierCurveTo(19, -26, 14, 14, 26, 21); p.closePath(); });
      l('rgba(255,255,255,.5)', 2.2, (p) => { p.moveTo(-9, -16); p.bezierCurveTo(-11, -4, -11, 6, -15, 14); }); c('#b98312', (p) => p.roundRect(-27, 19, 54, 6, 3), 0.4); c(EM.ink, (p) => p.arc(0, 30, 5, 0, 7), 0.5);
    },
    concord(c, l, f, g, star) {
      [EM.red, EM.teal, EM.gold, '#6a5fc0', EM.sea, EM.leaf].forEach((col, k) => { const a = (k / 6) * 6.2832 - 1.5708; c(col, (p) => p.arc(Math.cos(a) * 31, Math.sin(a) * 31, 7.5, 0, 7)); });
      c(EM.wood, (p) => p.arc(0, 0, 22, 0, 7)); c(EM.rope, (p) => p.arc(0, 0, 17, 0, 7), 0); c(EM.sun, (p) => star(p, 0, 0, 11, 4.6, 6), 0.4);
    },
    focusedfire(c, l, f, g, star) {
      l(EM.gold, 2.6, (p) => { for (const y of [-22, 0, 22]) { p.moveTo(-38, y); p.lineTo(-10, y); p.lineTo(28, 0); } });
      c('#a9ecf4', (p) => p.ellipse(-10, 0, 9, 29, 0, 0, 7)); c('#fff', (p) => p.ellipse(-13, -9, 2.4, 10, 0, 0, 7), 0); c(EM.red, (p) => star(p, 28, 0, 12, 5, 8)); c(EM.sun, (p) => p.arc(28, 0, 4.4, 0, 7), 0);
    },
    aegis(c, l, f, g, star) {
      c(EM.slate, (p) => p.arc(0, 0, 34, 0, 7)); c('#cfeef4', (p) => p.arc(0, 0, 28, 0, 7), 0.5); c(EM.gold, (p) => star(p, 0, 0, 19, 8, 8), 0.5); c(EM.bone, (p) => p.arc(0, 0, 5.5, 0, 7), 0.4);
      l('rgba(255,255,255,.75)', 3, (p) => p.arc(0, 0, 23.5, 3.5, 4.5));
    },
    skycraft(c, l) {
      l(EM.bark, 1.6, (p) => { p.moveTo(-17, 6); p.lineTo(-8, 25); p.moveTo(17, 6); p.lineTo(8, 25); p.moveTo(0, 14); p.lineTo(0, 25); });
      c(EM.red, (p) => p.ellipse(0, -11, 27, 25, 0, 0, 7)); c(EM.bone, (p) => p.ellipse(0, -11, 15, 25, 0, 0, 7), 0); c(EM.red, (p) => p.ellipse(0, -11, 5, 25, 0, 0, 7), 0); l('rgba(255,255,255,.4)', 2.2, (p) => p.arc(0, -11, 21, 3.5, 4.3));
      c(EM.wood, (p) => p.roundRect(-10, 24, 20, 12, 3)); l(EM.bark, 1.4, (p) => { p.moveTo(-10, 28); p.lineTo(10, 28); });
    },
    broadsides(c, l) {
      c('#f3ead4', (p) => { p.arc(-20, -26, 8, 0, 7); p.moveTo(10, -30); p.arc(2, -30, 7, 0, 7); p.moveTo(31, -25); p.arc(24, -25, 8, 0, 7); });
      l(EM.ink, 5, (p) => { for (const x of [-20, 2, 24]) { p.moveTo(x, -2); p.lineTo(x, -14); } });
      c(EM.bark, (p) => { p.moveTo(-38, -6); p.lineTo(38, -6); p.lineTo(29, 26); p.lineTo(-29, 26); p.closePath(); }); c(EM.red, (p) => p.rect(-37, -4, 74, 7), 0); c('#33202c', (p) => { for (const x of [-25, -3, 19]) p.rect(x, 8, 10, 9); }, 0); l('rgba(251,244,226,.3)', 1.2, (p) => { p.moveTo(-33, 21); p.lineTo(33, 21); });
    },
    charter(c, l) {
      c(EM.bone, (p) => p.rect(-22, -28, 44, 56)); l('rgba(45,36,64,.3)', 1.5, (p) => { for (let y = -17; y <= 4; y += 7) { p.moveTo(-14, y); p.lineTo(14, y); } });
      c(EM.sand, (p) => p.roundRect(-27, -35, 54, 11, 5.5)); c(EM.sand, (p) => p.roundRect(-27, 24, 54, 11, 5.5)); c(EM.red, (p) => p.arc(9, 14, 8, 0, 7)); c('#f08a6c', (p) => p.arc(9, 14, 4, 0, 7), 0);
    },
    building(c, l) { c(EM.sand, (p) => p.rect(-22, -4, 44, 30)); c(EM.red, (p) => { p.moveTo(-30, -3); p.lineTo(0, -29); p.lineTo(30, -3); p.closePath(); }); c(EM.bark, (p) => p.roundRect(-6, 8, 12, 18, [6, 6, 0, 0]), 0.3); c('#9fd8ea', (p) => { p.rect(-17, 3, 7, 7); p.rect(10, 3, 7, 7); }, 0.2); },
    'great work'(c, l, f, g, star) { c(EM.slate, (p) => p.rect(-24, 22, 48, 8)); c(EM.stone, (p) => { p.moveTo(-10, 23); p.lineTo(-6, -16); p.lineTo(0, -26); p.lineTo(6, -16); p.lineTo(10, 23); p.closePath(); }); c(EM.sun, (p) => star(p, 0, -31, 9, 3.6, 5), 0.5); l(EM.leaf, 2.4, (p) => { p.arc(0, 4, 26, 0.5, 1.35); p.moveTo(Math.cos(1.79) * 26, 4 + Math.sin(1.79) * 26); p.arc(0, 4, 26, 1.79, 2.64); }); },
    improvement(c, l) { c(EM.leaf, (p) => p.roundRect(-30, -4, 60, 30, 6)); l('rgba(251,244,226,.7)', 1.8, (p) => { for (let x = -20; x <= 20; x += 10) { p.moveTo(x, 2); p.lineTo(x, 20); } }); l(EM.wood, 3.2, (p) => { p.moveTo(-14, -6); p.lineTo(18, -32); }); c(EM.slate, (p) => { p.moveTo(8, -36); p.quadraticCurveTo(22, -40, 30, -28); p.lineTo(25, -25); p.quadraticCurveTo(19, -33, 11, -31); p.closePath(); }, 0.5); },
    effect(c, l, f, g, star) { c(EM.gold, (p) => star(p, 0, 0, 30, 12, 4)); c(EM.sun, (p) => star(p, 0, 0, 17, 7, 4), 0.4); c(EM.teal, (p) => { star(p, 23, -23, 8, 3, 4); star(p, -24, 22, 6, 2.3, 4); }, 0.4); },
  };
  A.emblem = function (g, key, size) {
    g.save(); g.scale(size / 100, size / 100); g.lineJoin = g.lineCap = 'round';
    const cut = (col, draw, lift = 1) => { const p = new Path2D(); draw(p); if (lift) { g.save(); g.translate(1.5 * lift, 2.6 * lift); g.fillStyle = 'rgba(40,24,52,.27)'; g.fill(p); g.restore(); } g.fillStyle = col; g.fill(p); };
    const line = (col, w, draw) => { const p = new Path2D(); draw(p); g.strokeStyle = col; g.lineWidth = w; g.stroke(p); };
    const flame = (p, x, y, w, h) => { p.moveTo(x, y); p.bezierCurveTo(x - w * 1.25, y - h * 0.1, x - w * 0.75, y - h * 0.62, x - w * 0.1, y - h); p.bezierCurveTo(x + w * 0.1, y - h * 0.62, x + w * 1.25, y - h * 0.42, x, y); };
    const star = (p, x, y, R, r, n) => { for (let k = 0; k < n * 2; k++) { const a = (k / (n * 2)) * 6.2832 - 1.5708, q = k % 2 ? r : R; k ? p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); };
    (EMBLEM[key] || EMBLEM.effect)(cut, line, flame, g, star); g.restore();
  };
  // A prize rosette: a ring of pleated paper folded from one long strip, with a cream disc sewn on for the emblem.
  // pleats() and face() are drawn on separate canvases so the pleats can be turned while the emblem stays upright.
  A.rosette = {
    pleats(g, R, col, dark) {
      const n = 22, w = 6.2832 / n, pt = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      for (let k = 0; k < n; k++) {
        const a = k * w, tip = pt(a + w / 2, R), lo = pt(a, R * 0.92), hi = pt(a + w, R * 0.92), lit = Math.cos(a + w / 2 + 2.2) * 0.5 + 0.5;
        for (const [from, to, shade] of [[lo, tip, 0.1 + lit * 0.2], [tip, hi, -0.06 - (1 - lit) * 0.22]]) { g.fillStyle = shade > 0 ? tint(col, 255, shade) : tint(col, 0, -shade); g.beginPath(); g.moveTo(0, 0); g.lineTo(from[0], from[1]); g.lineTo(to[0], to[1]); g.closePath(); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.6; g.stroke(); }
      }
      g.strokeStyle = dark; g.lineWidth = R * 0.012; g.globalAlpha = 0.35; g.beginPath(); for (let k = 0; k < n; k++) { const q = pt(k * w, R * 0.92); g.moveTo(0, 0); g.lineTo(q[0], q[1]); } g.stroke(); g.globalAlpha = 1;
    },
    face(g, R) {
      g.fillStyle = 'rgba(30,18,44,.3)'; g.beginPath(); g.arc(R * 0.03, R * 0.05, R * 0.665, 0, 7); g.fill();
      g.fillStyle = '#f6eedb'; g.beginPath(); g.arc(0, 0, R * 0.66, 0, 7); g.fill();
      g.save(); g.clip(); g.globalAlpha = 0.5; const gr = grain(true); g.drawImage(gr, -R, -R, gr.width * 0.75, gr.height * 0.75); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = R * 0.014; g.beginPath(); g.arc(0, 0, R * 0.648, 2.6, 5.2); g.stroke();
      g.strokeStyle = 'rgba(90,64,40,.5)'; g.lineWidth = R * 0.016; g.setLineDash([R * 0.05, R * 0.045]); g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R * 0.585, 0, 7); g.stroke(); g.setLineDash([]);
    },
  };

  // A thumb tack seen from above, with a domed head that catches the light, and a round-headed pin stuck in at a slant.
  A.tack = (g, x, y, r, c) => {
    const disc = (col, ox, oy, k) => { g.fillStyle = col; g.beginPath(); g.arc(x + ox * r, y + oy * r, r * k, 0, 7); g.fill(); };
    disc('rgba(30,18,44,.2)', 0.5, 0.72, 1.12); disc('rgba(30,18,44,.26)', 0.36, 0.52, 1); disc(c, 0, 0, 1);
    const sheen = g.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.04, x, y, r); sheen.addColorStop(0, 'rgba(255,255,255,.9)'); sheen.addColorStop(0.22, 'rgba(255,255,255,.22)'); sheen.addColorStop(0.62, 'rgba(0,0,0,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.42)');
    disc(sheen, 0, 0, 1); g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r * 0.64, 0, 7); g.stroke();
  };
  A.pin = (g, x, y, c) => { g.fillStyle = 'rgba(30,18,44,.26)'; g.beginPath(); g.ellipse(x + 3.5, y + 1.6, 4.6, 1.8, 0, 0, 7); g.fill(); g.lineCap = 'round'; for (const [col, w, o] of [['#8f8a84', 1.7, 0], ['#f4f1ea', 0.7, -0.35]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + 4 + o, y - 14); g.stroke(); } A.tack(g, x + 4.6, y - 16.5, 4.7, c); };

  // ---------- what grows and stands on the land ----------
  function tree(g, px, py, s, v) {         // a folded fir, or a round tree of three discs
    line(g, '#6b5138', 2.6, px, py + 2, px, py - 5 * s);
    if (v < 0.28) for (const [o, w, c1, c2] of [[0, 9, '#2c6042', '#3d7b50'], [-7, 7.2, '#356f49', '#498c5a'], [-13.5, 5.2, '#41845a', '#5ba067']]) { const b = py - 2 * s + o * s; poly(g, c1, px - w * s, b, px, b - 11 * s, px + w * s, b); paper(0, () => poly(g, c2, px - w * s, b, px, b - 11 * s, px, b)); }
    else { const f = v < 0.66 ? ['#2f6545', '#478a52', '#79b566'] : ['#4a7a3a', '#6fa048', '#a8c765']; blob(g, px + 1, py - 10 * s, 8.6 * s, 9.6 * s, f[0]); blob(g, px - 1.2, py - 12 * s, 6.4 * s, 7.2 * s, f[1]); blob(g, px - 2.8, py - 14.5 * s, 3.5 * s, 3.7 * s, f[2]); }
  }
  const mound = (g, px, py, s) => { blob(g, px, py + 2, 21 * s, 12.5 * s, '#a88b58'); blob(g, px - 1.5 * s, py - 2.6 * s, 14.5 * s, 8.6 * s, '#c0a46e'); blob(g, px - 3 * s, py - 6.6 * s, 8 * s, 4.8 * s, '#dbc590'); };
  function crag(g, px, py, s) {            // a folded paper peak with a snow cap
    poly(g, 'rgba(38,24,48,.2)', px - 4 * s, py, px + 19 * s, py, px + 34 * s, py + 7 * s, px + 9 * s, py + 5 * s);
    poly(g, '#847974', px - 19 * s, py, px, py - 42 * s, px + 19 * s, py); poly(g, '#b6aba2', px - 19 * s, py, px, py - 42 * s, px + 3 * s, py - 14 * s, px - 3 * s, py);
    poly(g, '#fdfcf7', px, py - 42 * s, px + 7.6 * s, py - 25 * s, px + 2 * s, py - 28 * s, px - 2 * s, py - 23 * s, px - 7.6 * s, py - 25 * s);
  }
  function decor(g, i, x, y) {
    const k = key(i), h = (n) => hsh(i, n), dry = (a, b, r = 11) => !nearRiver(i, a, b, r);
    if (k === 'grove') return;             // trees stand up off the board and sway, so A.grove draws them every frame
    if (k === 'hill') [[-12, 2, 1], [14, -5, 0.8], [3, 13, 0.64]].forEach(([a, b, s]) => dry(x + a, y + b, 15) && mound(g, x + a, y + b, s));
    else if (k === 'peak') [[-11, 6, 0.8], [12, 4, 0.9], [0, 13, 1.15]].forEach(([a, b, s]) => crag(g, x + a, y + b, s));
    else if (k === 'dune') for (let n = 0; n < 3; n++) { const a = x - 20 + n * 8 + h(n) * 6, b = y - 12 + n * 12; if (dry(a + 11, b - 3)) strip(g, '#d6ae69', 2.6, (dx, dy) => { g.moveTo(a + dx, b + dy); g.quadraticCurveTo(a + 9 + dx, b - 8 + dy, a + 22 + dx, b + dy); }); }
    else if (k === 'marsh') {
      paper(0, () => [[-9, -5, 14, 6], [11, 9, 12, 5]].forEach(([a, b, rx, ry]) => { if (!dry(x + a, y + b, 14)) return; blob(g, x + a, y + b, rx, ry, '#3d7d86'); blob(g, x + a + 1, y + b + 1.5, rx - 1.6, ry - 1.4, '#62a7aa'); }));
      for (let n = 0; n < 6; n++) { const a = x - 22 + n * 9, b = y + (n % 2 ? -2 : 13); if (!dry(a, b - 5)) continue; line(g, '#4c6b45', 1.9, a, b, a - 2, b - 11); line(g, '#5b7d4f', 1.9, a + 3, b, a + 5, b - 9); blob(g, a - 2, b - 12, 1.9, 3.3, '#8a5a35'); }
    } else {
      const c = k === 'frost' ? '#b7c9d3' : k === 'steppe' ? '#a8934a' : '#6f9a43';
      for (let n = 0; n < 7; n++) { const a = x - 24 + h(n) * 48, b = y - 14 + h(n + 30) * 30; if (dry(a, b, 9)) line(g, c, 1.7, a - 2, b - 4, a, b, a + 2, b - 5); }
      if (k === 'meadow') for (let n = 0; n < 3; n++) { const a = x - 20 + h(n + 50) * 40, b = y - 10 + h(n + 60) * 24; if (dry(a, b, 9)) blob(g, a, b, 1.9, 1.9, n % 2 ? '#fff6dd' : '#f0a35e'); }
      if (k === 'frost') for (let n = 0; n < 2; n++) { const a = x - 18 + h(n + 70) * 36, b = y - 4 + h(n + 80) * 18; if (dry(a, b, 10)) { poly(g, '#ffffff', a - 3.4, b, a, b - 9, a + 3.4, b); paper(0, () => poly(g, '#cddfe8', a, b - 9, a + 3.4, b, a, b)); } }
      if (k === 'steppe' && h(90) > 0.55) { const a = x - 14 + h(91) * 28, b = y + h(92) * 12; if (dry(a, b, 10)) { poly(g, '#b9ab90', a - 5, b, a - 2, b - 5, a + 4, b - 4, a + 6, b); paper(0, () => poly(g, '#d5c9b0', a - 5, b, a - 2, b - 5, a + 1, b - 4.5, a, b)); } }
    }
  }
  function find(g, f, x, y) {
    x += 17; y += 9;
    if (f === 'sunfruit') { [[-5, 0], [5, 0], [0, -7]].forEach(([a, b]) => { blob(g, x + a, y + b, 5.5, 5.5, '#d9542f'); paper(0, () => blob(g, x + a - 1.5, y + b - 1.5, 2, 2, '#ffd08a')); }); line(g, '#3f7a4c', 2, x, y - 11, x + 5, y - 15); }
    if (f === 'ironroot') { poly(g, '#54423f', x - 9, y + 5, x - 5, y - 8, x + 3, y - 11, x + 9, y + 5); paper(0, () => poly(g, '#b4705a', x - 5, y - 8, x + 3, y - 11, x, y + 1, x - 4, y + 2)); }
    if (f === 'glowstone') { blob(g, x, y, 14, 9, 'rgba(170,240,255,.35)'); poly(g, '#5cc6d8', x - 7, y + 5, x - 4, y - 9, x, y + 5); poly(g, '#d6fbff', x - 1, y + 5, x + 3, y - 15, x + 8, y + 5); }
    if (f === 'amber') { poly(g, '#e39a1f', x - 7, y, x, y - 9, x + 7, y, x, y + 7); paper(0, () => poly(g, '#ffe08d', x - 7, y, x, y - 9, x, y)); }
  }
  function ruin(g, x, y) { blob(g, x, y + 8, 22, 8, 'rgba(40,30,40,.25)'); [-15, -4, 8].forEach((a, n) => { const h = [16, 26, 12][n]; poly(g, '#e8dfd0', x + a, y + 7, x + a, y + 7 - h, x + a + 6, y + 5 - h, x + a + 6, y + 7); paper(0, () => poly(g, '#a79b92', x + a + 4, y + 7, x + a + 4, y + 6 - h, x + a + 7, y + 5 - h, x + a + 7, y + 7)); }); poly(g, '#cfc4b6', x - 20, y + 11, x + 19, y + 11, x + 16, y + 6, x - 17, y + 6); }
  function improve(g, im, x, y) {
    if (im === 'terrace') for (let n = 0; n < 4; n++) { const b = y - 13 + n * 8; strip(g, n % 2 ? '#c98f3a' : '#658c37', 4, (dx, dy) => { g.moveTo(x - 23 + n + dx, b + 3 + dy); g.quadraticCurveTo(x - 4 + dx, b - 6 + dy, x + 13 - n + dx, b + 3 + dy); }); }
    if (im === 'quarry') { paper(0, () => { blob(g, x - 8, y + 3, 16, 9, '#49372a'); blob(g, x - 7, y + 5, 13.5, 7, '#6b523a'); blob(g, x - 6, y + 7, 9.5, 4.6, '#8a6c4c'); }); line(g, '#e4cfa0', 2.6, x - 18, y + 1, x - 4, y - 19, x + 5, y - 11); line(g, '#4b3a34', 1.4, x + 5, y - 11, x + 5, y - 2); }
    if (im === 'lodge') { poly(g, '#8c5a35', x - 14, y + 11, x - 14, y, x + 8, y, x + 8, y + 11); poly(g, '#d08b4c', x - 18, y + 1, x - 3, y - 12, x + 12, y + 1); paper(0, () => poly(g, '#ffd98a', x - 6, y + 11, x - 6, y + 4, x, y + 4, x, y + 11)); }
    if (im === 'paddock') { [-17, -7, 3, 13].forEach((a) => line(g, '#8a5b36', 2.2, x + a, y - 2, x + a, y + 11)); line(g, '#b9905f', 1.8, x - 17, y + 2, x + 13, y + 2); line(g, '#b9905f', 1.8, x - 17, y + 7, x + 13, y + 7); paper(0.8, () => { blob(g, x - 3, y - 7, 6.5, 4, '#f4ead6'); blob(g, x + 3.5, y - 9.5, 2.6, 2.4, '#5a4132'); }); }
    if (im === 'sail') { line(g, '#6b4a32', 2.8, x, y + 11, x, y - 9); for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.35; poly(g, k % 2 ? '#fbf1de' : '#e0a21b', x, y - 9, x + Math.cos(a) * 15, y - 9 + Math.sin(a) * 15, x + Math.cos(a + 0.75) * 9, y - 9 + Math.sin(a + 0.75) * 9); } blob(g, x, y - 9, 2, 2, '#4b3428'); }
    if (im === 'beacon') { blob(g, x, y + 10, 14, 6, 'rgba(40,30,40,.3)'); poly(g, '#efe4d2', x - 8, y + 10, x - 4, y - 18, x + 4, y - 18, x + 8, y + 10); paper(0, () => poly(g, '#b8a794', x + 1, y + 10, x + 1, y - 18, x + 4, y - 18, x + 8, y + 10)); poly(g, '#6a4a3c', x - 8, y - 17, x - 5, y - 21, x + 5, y - 21, x + 8, y - 17); }   // its flame is A.flames
  }

  // ---------- things that move ----------
  // Nothing here fades or glows. Each thing is a cut piece that slides, rocks on its foot or swaps between a few
  // poses, and the board steps time about twelve times a second, the way paper is animated by hand.
  let amb = null, ambKey = '', sprites = null, live = null, liveKey = null;
  function ambient() {
    const S = K.get(), id = [S.seed, Object.values(S.world || {}).join(''), S.W, S.H].join(); if (amb && id === ambKey) return amb; ambKey = id; live = null;
    const n = S.t.length, far = new Array(n).fill(99), q = [], sea = [[], [], []], trees = [];
    for (let i = 0; i < n; i++) if (!K.ter(i).water) { far[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) for (const j of K.nb(q[k])) if (far[j] > far[q[k]] + 1) { far[j] = far[q[k]] + 1; q.push(j); }
    for (let i = 0; i < n; i++) {
      const row = (i / S.W) | 0;
      if (K.ter(i).water) {                  // a few scalloped strips on every sea tile, paler near the shore
        if (far[i] > 1 && hsh(i, 20) < 0.4) continue;
        const p = A.pos(i);
        for (let m = 0; m < (far[i] > 1 ? 1 : 2); m++) sea[far[i] > 3 ? 2 : far[i] > 1 ? 1 : 0].push({ i, x: p.x - 20 + hsh(i, m) * 26, y: p.y - 10 + m * 14 + hsh(i, m + 5) * 6, dir: (row + m) % 2 ? 1 : -1, ph: p.x * 0.011 + hsh(i, m + 9) * 1.4 });
      } else if (key(i) === 'grove') {
        const p = A.top(i);
        [[-17, -8], [2, -14], [18, -6], [-8, 2], [11, 6], [-20, 9], [-1, 15]].forEach(([a, b], m) => { const x = p.x + a + hsh(i, m) * 5, y = p.y + b + hsh(i, m + 9) * 3; if (!nearRiver(i, x, y - 4, 12)) trees.push({ i, x, y, s: 0.85 + hsh(i, m + 20) * 0.35, v: hsh(i, m + 40) < 0.28 ? 0 : hsh(i, m + 40) < 0.66 ? 1 : 2, ph: x * 0.009 + y * 0.006 + hsh(i, m + 60) * 1.2 }); });
      }
    }
    return (amb = { sea, trees });
  }
  // Paper waves, as on a toy theater: rows of scalloped strips sliding from side to side, each row against the next.
  A.sea = function (g, t, show) {
    const { sea } = ambient(); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 1.9;
    sea.forEach((list, k) => {
      const path = new Path2D();
      for (const w of list) {
        if (!show(w.i)) continue;
        const a = w.x + Math.sin(t / 1500 + w.ph) * 6 * w.dir, b = w.y + Math.cos(t / 1500 + w.ph) * 1.5;
        path.moveTo(a, b); path.quadraticCurveTo(a + 5, b - 4, a + 10, b); path.quadraticCurveTo(a + 15, b + 4, a + 20, b);
      }
      g.save(); g.translate(0.54, 0.9); g.strokeStyle = INK; g.stroke(path); g.restore(); g.strokeStyle = ['#c4efe8', '#2b7a96', '#1c5f7d'][k]; g.stroke(path);
    });
  };
  // The river itself: blue wool laid on its shadow, sliding downstream.
  A.mouths = () => rivers().segs.filter((s) => s.sea != null).map((s) => s.i);
  A.flow = function (g, t, show) {
    const T = yarnTex(WOOL, 'wool');
    for (const s of rivers().segs) if (show(s.i)) lay(g, T, s.pl || (s.pl = s.P.slice(0, 13)), half, -t * 0.011);
    // Where a river meets the sea the yarn itself comes apart into its three plies. They start side by side across
    // the river's full width, a little way back so no cut end shows, and carry on in the river's own direction before
    // they spread. A wave runs down each one, so the root stays put and the tip, which thins out, swings the most.
    const thin = (a, b, u) => a[2] + (b[2] - a[2]) * u;
    for (const s of rivers().segs) if (s.sea != null && show(s.i)) {
      const A0 = s.P[11], B0 = s.P[12], dl = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) || 1, tx = (B0[0] - A0[0]) / dl, ty = (B0[1] - A0[1]) / dl, w = half(B0, B0, 0), side = B0[2] * -ty + B0[3] * tx >= 0 ? 1 : -1, base = Math.atan2(ty, tx), l = w * 3.2 + 12, all = [];
      for (const k of [-1, 0, 1]) {
        const ph = t * 0.0036 + hsh(s.i, 16 + k) * 6.28, e = base + k * side * 0.5 + Math.sin(ph * 0.55) * 0.1, x0 = B0[0] + B0[2] * k * w * 0.62 - tx * w * 1.1, y0 = B0[1] + B0[3] * k * w * 0.62 - ty * w * 1.1, len = l * (0.86 + hsh(s.i, 26 + k) * 0.3);
        const x3 = B0[0] + Math.cos(e) * len, y3 = B0[1] + Math.sin(e) * len, x1 = x0 + tx * len * 0.42, y1 = y0 + ty * len * 0.42, x2 = x3 - Math.cos(e) * len * 0.34, y2 = y3 - Math.sin(e) * len * 0.34, pts = [];
        for (let m = 0; m <= 12; m++) { const v = m / 12, u = 1 - v, sw = Math.sin(ph - v * 3.4) * (0.8 + len * 0.09) * v * v; pts.push([u * u * u * x0 + 3 * u * u * v * x1 + 3 * u * v * v * x2 + v * v * v * x3 - Math.sin(e) * sw, u * u * u * y0 + 3 * u * u * v * y1 + 3 * u * v * v * y2 + v * v * v * y3 + Math.cos(e) * sw, w * 0.4 * (v < 0.7 ? 1 : 1 - (v - 0.7) * 1.3)]); }
        all.push(pts);
      }
      for (const p of all) shade(g, p.slice(3), w * 0.34);
      all.forEach((p, k) => lay(g, T, p, thin, k * 11 - t * 0.011));
    }
    for (const s of rivers().segs) if (s.spring && show(s.i)) A.tack(g, s.b[0], s.b[1], 3.8, ['#d8503c', '#e0a21b', '#f6efe0'][Math.floor(hsh(s.i, 14) * 3)]);
  };
  // What stands on the land right now, worked out again only when the land layer is repainted (ver changes).
  function standing(ver) {
    if (live && liveKey === ver) return live;
    const S = K.get(), town = new Set(S.cities.map((c) => c.x)), { trees } = ambient(), near = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, u = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(px - ax - vx * u, py - ay - vy * u); };
    const keep = trees.filter((tr) => {       // no tree on a town, on a road, or on top of what was built or found there
      const i = tr.i, c = A.top(i); if (town.has(i)) return false;
      if ((S.im[i] || S.f[i]) && Math.abs(tr.x - c.x) < 16 && Math.abs(tr.y - 5 - c.y) < 15) return false;
      if (S.road[i]) for (const j of K.nb(i)) if (S.road[j]) { const q = A.top(j); if (near(tr.x, tr.y, c.x, c.y, (c.x + q.x) / 2, (c.y + q.y) / 2) < 9) return false; }
      return true;
    });
    const fires = []; for (let i = 0; i < S.t.length; i++) if (S.im[i] === 'beacon') fires.push(i);
    liveKey = ver; return (live = { trees: keep, fires });
  }
  // Trees are cut-outs standing on a folded foot. They rock on that foot as the wind crosses the map.
  A.grove = function (g, t, show, ver) {
    if (!sprites) sprites = [0.1, 0.5, 0.8].map((v) => { const c = document.createElement('canvas'); c.width = 132; c.height = 156; const x = c.getContext('2d'); x.setTransform(3, 0, 0, 3, 0, 0); paper(1.5, () => tree(x, 22, 44, 1, v)); x.globalCompositeOperation = 'source-atop'; x.setTransform(2.4, 0, 0, 2.4, 0, 0); x.fillStyle = x.createPattern(grain(), 'repeat'); x.fillRect(0, 0, 60, 70); return c; });
    for (const tr of standing(ver).trees) {
      if (!show(tr.i)) continue;
      const a = t ? 0.05 * Math.sin(t / 1300 + tr.ph) + 0.022 * Math.sin(t / 430 + tr.ph * 3.1) : 0, c = Math.cos(a) * tr.s, s = Math.sin(a) * tr.s, m = g.getTransform();
      g.transform(c, s, -s, c, tr.x, tr.y); g.drawImage(sprites[tr.v], -22, -44, 44, 52); g.setTransform(m);
    }
  };
  // A beacon's flame is two cut tongues of paper that swap between four poses.
  A.flames = function (g, t, show, ver) {
    for (const i of standing(ver).fires) {
      if (!show(i)) continue;
      const p = A.top(i), k = (Math.floor(t / 168) + Math.floor(hsh(i, 3) * 4)) % 4, lean = [-2.4, 0.7, 2.4, -0.7][k], h = [15, 12.5, 15.5, 13][k];
      poly(g, '#ff9d3c', p.x - 5, p.y - 21, p.x + lean, p.y - 21 - h, p.x + 5, p.y - 21); poly(g, '#fff0b5', p.x - 2.5, p.y - 21, p.x + lean * 0.55, p.y - 21 - h * 0.53, p.x + 2.5, p.y - 21);
    }
  };
  // Folded paper birds cross the map now and then, a few at a time, each with its shadow on the ground.
  A.birds = function (g, t) {
    const sz = A.size(), span = sz.w + 700;
    for (let f = 0; f < 3; f++) {
      const d = t * 0.07 + f * span * 0.37, lap = Math.floor(d / span), along = (d % span) - 350, dir = hsh(f * 7 + lap, 5) > 0.5 ? 1 : -1, x0 = dir > 0 ? along : sz.w - along, y0 = sz.h * (0.1 + 0.8 * hsh(f * 13 + lap, 3)), count = 3 + (hsh(f + lap, 9) > 0.5 ? 2 : 0);
      for (let k = 0; k < count; k++) {
        const row = Math.ceil(k / 2), x = x0 - dir * row * 16, y = y0 + (k % 2 ? 1 : -1) * row * 11 + Math.sin(t / 1100 + k * 2 + f) * 4, w = [1, 0.78, 0.5, 0.78][(Math.floor(t / 126) + k) % 4] * 10;
        const bird = (ox, oy, k1, k2) => { for (const [side, col] of [[-1, k1], [1, k2]]) { g.fillStyle = col; g.beginPath(); g.moveTo(x + ox + dir * 7, y + oy); g.lineTo(x + ox - dir * 5, y + oy); g.lineTo(x + ox - dir * 3, y + oy + side * w); g.closePath(); g.fill(); } };
        bird(12, 34, 'rgba(26,18,54,.17)', 'rgba(26,18,54,.17)'); bird(0, 0, '#fdf8ec', '#d6ccc0');
      }
    }
  };

  // The map itself never changes, so it is painted once and kept.
  function paintBase(g, S) {
    const n = S.t.length, all = Array.from({ length: n }, (_, i) => i), by = (k) => all.filter((i) => key(i) === k), sz = A.size();
    const P = (tiles, f) => tiles.map((i) => { const p = f(i); return [i, p.x, p.y]; });
    g.lineCap = g.lineJoin = 'round'; g.fillStyle = WATER[0]; g.fillRect(0, 0, sz.w, sz.h);
    const far = new Array(n).fill(99), q = [];                // steps from the nearest land
    for (const i of all) if (!K.ter(i).water) { far[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) for (const j of K.nb(q[k])) if (far[j] > far[q[k]] + 1) { far[j] = far[q[k]] + 1; q.push(j); }
    sheet(g, P(all.filter((i) => far[i] >= 1 && far[i] <= 3), A.pos), 1.1, WATER[1], 3.5, 21);
    sheet(g, P(all.filter((i) => far[i] >= 1 && far[i] <= 2), A.pos), 1.1, WATER[2], 3.5, 22);
    sheet(g, P(by('shoal'), A.pos), 1.07, WATER[3], 3.5, 23);
    const land = all.filter((i) => !K.ter(i).water), rim = [...P(land, A.pos), ...P(land, A.top)];
    sheet(g, rim, 1.25, '#a6dbd5', 3, 24, 13); sheet(g, rim, 1.13, '#f3fbf4', 2.5, 25, 10);   // surf
    // A lake is layered tissue: three torn sheets, each smaller and paler, with a few glints of foil showing through.
    const lakes = by('lake');
    if (lakes.length) {
      sheet(g, P(lakes, A.pos), 1.12, '#3f97b3', 0, 30, 4); sheet(g, P(lakes, A.pos), 0.9, '#62b9cc', 1.6, 31, 7); sheet(g, P(lakes, A.pos), 0.6, '#93d5df', 1.3, 32, 7);
      for (const i of lakes) { const p = A.pos(i); for (let m = 0; m < 3; m++) { const x = p.x + (hsh(i, 50 + m) - 0.5) * 34, y = p.y + (hsh(i, 60 + m) - 0.5) * 24, r = 2.2 + hsh(i, 70 + m) * 2.4; g.fillStyle = m ? 'rgba(255,255,255,.8)' : 'rgba(255,244,200,.9)'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.32, y - r * 0.32); g.lineTo(x + r, y); g.lineTo(x + r * 0.32, y + r * 0.32); g.lineTo(x, y + r); g.lineTo(x - r * 0.32, y + r * 0.32); g.lineTo(x - r, y); g.lineTo(x - r * 0.32, y - r * 0.32); g.fill(); } }
    }
    for (const i of land) sides(g, i);
    [...LAND, ...HIGH].forEach((k, m) => sheet(g, P(by(k), A.top), 1.05, COL[k][0], m < LAND.length ? 2.6 : 4, m));
    for (const i of land) { const p = A.top(i); A.hex(g, p.x, p.y, 0.99); g.fillStyle = hsh(i, 3) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(40,26,50,.04)'; g.fill(); }
    litEdges(g, land);
    // Meadows and groves are patches of felt sewn onto the paper: matted fibers, and a running stitch just inside the edge.
    const soft = (i) => key(i) === 'meadow' || key(i) === 'grove', felt = land.filter(soft);
    if (felt.length) {
      g.save(); g.beginPath(); for (const i of felt) { const p = A.top(i); cutHex(g, i, p.x, p.y, 1.05, RANK[key(i)], 5.5); } g.clip(); g.scale(0.5, 0.5); g.fillStyle = g.createPattern(A.felt(), 'repeat'); g.fillRect(0, 0, sz.w * 2, sz.h * 2); g.restore();
      g.save(); g.lineCap = 'round'; g.lineWidth = 1.3; g.setLineDash([3.6, 4.4]); g.strokeStyle = 'rgba(246,250,226,.5)'; g.beginPath();
      for (const i of felt) { const p = A.top(i); A.across(i).forEach((j, k) => { if (j >= 0 && soft(j)) return; const a = PT[k], b = PT[(k + 1) % 6]; g.moveTo(p.x + a[0] * 0.8, p.y + a[1] * 0.8); g.lineTo(p.x + b[0] * 0.8, p.y + b[1] * 0.8); }); }
      g.stroke(); g.restore();
    }
    if (A.grid) for (const i of all) { const p = A.top(i); A.hex(g, p.x, p.y); g.strokeStyle = K.ter(i).water ? 'rgba(255,255,255,.07)' : 'rgba(45,35,45,.13)'; g.lineWidth = 1; g.stroke(); }
    drawRivers(g);
    paper(1.5, () => { for (const i of land) { const p = A.top(i); decor(g, i, p.x, p.y); } });
  }
  let baseCv = null, baseKey = '';
  A.base = function (scale) {
    const S = K.get(), id = [S.seed, Object.values(S.world || {}).join(''), S.W, S.H, A.grid, scale].join();
    if (baseCv && id === baseKey) return baseCv;
    const s = A.size(), c = (baseCv = baseCv || document.createElement('canvas')); c.width = Math.ceil(s.w * scale); c.height = Math.ceil(s.h * scale); baseKey = id;
    const g = c.getContext('2d'); g.setTransform(scale, 0, 0, scale, 0, 0); paintBase(g, S);
    g.setTransform(scale * 0.8, 0, 0, scale * 0.8, 0, 0); g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect(0, 0, s.w / 0.8 + 2, s.h / 0.8 + 2);
    return c;
  };
  // Everything that changes during play: town clearings, roads, improvements and finds.
  A.detail = function (g) {
    const S = K.get(), n = S.t.length; g.lineCap = g.lineJoin = 'round';
    for (const c of S.cities) {
      const i = c.x, p = A.top(i); g.save(); g.beginPath(); cutHex(g, i, p.x, p.y, 0.97, RANK[key(i)] - 2); g.fillStyle = COL[key(i)][0]; g.fill(); g.clip();
      g.scale(0.8, 0.8); g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect((p.x - 45) / 0.8, (p.y - 40) / 0.8, 115, 100); g.restore(); drawRivers(g, i);
    }
    // Roads are jute twine. Where a road passes straight through a tile it bends through the middle in one piece.
    const tw = [], mid = (c, j) => { const q = A.top(j); return [(c.x + q.x) / 2, (c.y + q.y) / 2]; };
    for (let i = 0; i < n; i++) if (S.road[i]) {
      const c = A.top(i), e = K.nb(i).filter((j) => S.road[j]);
      if (e.length === 2) { const a = mid(c, e[0]), b = mid(c, e[1]), l = []; for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; l.push([u * u * a[0] + 2 * u * t * c.x + t * t * b[0], u * u * a[1] + 2 * u * t * c.y + t * t * b[1]]); } tw.push(l); }
      else if (e.length) for (const j of e) tw.push([[c.x, c.y], mid(c, j)]);
      else if (!K.cityAt(i)) tw.push([[c.x - 7, c.y], [c.x + 7, c.y]]);
    }
    if (tw.length) A.yarn(g, tw, 3.4, '#c8974f', 'jute');
    paper(1.4, () => { for (let i = 0; i < n; i++) { const p = A.top(i); if (S.im[i]) improve(g, S.im[i], p.x, p.y); if (S.f[i] === 'ruin') ruin(g, p.x, p.y); else if (S.f[i] && !K.cityAt(i)) find(g, S.f[i], p.x, p.y); } });
  };
  A.terrain = function (g, scale = A.LS) { const b = A.base(scale); g.drawImage(b, 0, 0, b.width / scale, b.height / scale); A.detail(g); };

  // Plain mist, used only where the cloud shader in fog.js cannot run.
  const MIST = '#3b3562';
  A.mist = function (g, vis, seen) {
    const S = K.get();
    for (let i = 0; i < S.t.length; i++) if (seen[i] && !vis[i]) { const p = A.top(i); A.hex(g, p.x, p.y, 1.03); g.fillStyle = 'rgba(46,40,84,.45)'; g.fill(); }
    for (let i = 0; i < S.t.length; i++) if (!seen[i]) { const p = A.pos(i); g.fillStyle = MIST; A.hex(g, p.x, p.y - 7, 1.1); g.fill(); A.hex(g, p.x, p.y, 1.1); g.fill(); }
  };
  const puffs = [['rgba(104,93,160,.55)', 'rgba(104,93,160,0)'], ['rgba(28,23,56,.5)', 'rgba(28,23,56,0)']].map((c) => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), q = x.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return k; });
  A.puff = function (g, i, t) { const p = A.pos(i); for (let n = 0; n < 2; n++) { const w = 78 + hsh(i, n) * 60, h = w * 0.42, a = t / 5200 + hsh(i, n + 3) * 6.3; g.drawImage(puffs[n], p.x - w / 2 + (hsh(i, n + 5) - 0.5) * 40 + Math.sin(a) * 9, p.y - h / 2 - 8 + (hsh(i, n + 7) - 0.5) * 30 + Math.cos(a * 0.8) * 4, w, h); } };

  // ---------- people and towns ----------
  const cloak = (g, c, d, w = 1) => { poly(g, c, -5 * w, -17, 5 * w, -17, 11 * w, 6, -11 * w, 6); poly(g, d, 1 * w, -17, 5 * w, -17, 11 * w, 6, 3 * w, 6); };
  const head = (g, y = -22, c = '#f0c9a0') => blob(g, 0, y, 5.6, 5.8, c);
  const SPR = {
    wayfarer(g, c, d) { line(g, '#6b4a32', 2.6, 12, 7, 12, -28); blob(g, 12, -28, 9, 9, 'rgba(255,205,110,.35)'); blob(g, 12, -28, 4.2, 5, '#ffd76e'); cloak(g, c, d, 0.9); head(g); poly(g, d, -9, -23, 0, -34, 9, -23); },
    founders(g, c, d) { poly(g, '#8a5b36', -20, 1, 14, 1, 11, -8, -18, -8); g.fillStyle = '#fbf1de'; g.beginPath(); g.moveTo(-18, -8); g.quadraticCurveTo(-18, -29, -3, -29); g.quadraticCurveTo(11, -29, 11, -8); g.fill(); poly(g, c, -8, -8, -9, -28, -1, -29, 1, -8); [-11, 7].forEach((a) => { blob(g, a, 3, 6.5, 6.5, '#4b3428'); blob(g, a, 3, 2.6, 2.6, '#d6a468'); }); line(g, '#6b4a32', 2, 11, -8, 11, -36); poly(g, c, 11, -36, 23, -32, 11, -27); },
    tender(g, c, d) { cloak(g, c, d); head(g); poly(g, '#f2dfb0', -11, -23, 11, -23, 6, -27, 3, -32, -3, -32, -6, -27); line(g, '#6b4a32', 2.6, 14, 7, 9, -20); poly(g, '#cfd6d8', 3, -20, 16, -24, 17, -18, 8, -17); },
    packtrain(g, c, d) { [-13, -6, 7, 13].forEach((a) => line(g, '#6d5644', 4, a, -2, a, 8)); blob(g, 0, -8, 18, 9, '#a98a6a'); blob(g, -2, -11, 14, 5, '#bfa07e'); line(g, '#a98a6a', 6.5, 15, -11, 21, -25); blob(g, 24, -27, 7, 4.6, '#a98a6a'); poly(g, '#6d5644', 19, -30, 20, -38, 24, -31); blob(g, 25, -28, 1.3, 1.3, '#1f1512'); poly(g, c, -13, -12, 9, -12, 7, -27, -11, -27); poly(g, d, 0, -12, 9, -12, 7, -27, 1, -27); poly(g, '#f2dfb0', -9, -27, -6, -36, 3, -36, 5, -27); line(g, '#6b4a32', 1.6, -13, -19, 9, -19); blob(g, -14, -9, 5.5, 6.5, '#d9a441'); },
    warden(g, c, d) { line(g, '#6b4a32', 2.4, 12, 7, 12, -32); poly(g, '#eef2f2', 8.5, -31, 12, -41, 15.5, -31); cloak(g, c, d); head(g); g.fillStyle = '#c9ccd2'; g.beginPath(); g.arc(0, -23, 6.6, Math.PI, 0); g.fill(); blob(g, -7, -6, 8, 9, '#f4ead6'); blob(g, -7, -6, 5.6, 6.5, d); blob(g, -7, -6, 2, 2.3, '#f4ead6'); },
    slinger(g, c, d) { cloak(g, c, d, 0.9); head(g); poly(g, d, -6.5, -22, 0, -33, 6.5, -22, 0, -26); g.strokeStyle = '#7a4d2c'; g.lineWidth = 2.8; g.beginPath(); g.arc(7, -11, 14, -1.25, 1.25); g.stroke(); line(g, '#f4ead6', 1.2, 11.4, -24.3, 5, -11, 11.4, 2.3); line(g, '#4b3428', 1.8, 2, -11, 23, -11); },
    ridgeback(g, c, d) { blob(g, 0, -4, 19, 10, '#7a5a45'); [-12, -4, 6, 13].forEach((a) => line(g, '#5a4132', 4.4, a, 1, a, 8)); for (let n = 0; n < 5; n++) poly(g, '#d9b06a', -17 + n * 5, -9, -14 + n * 5, -18, -11 + n * 5, -10); blob(g, 19, -12, 8, 6.4, '#8d6a52'); blob(g, 22, -13.5, 1.4, 1.4, '#1f1512'); poly(g, '#fbf1de', 24, -9, 31, -14, 25, -6); g.save(); g.translate(2, -10); g.scale(0.8, 0.8); cloak(g, c, d, 0.8); head(g); g.restore(); line(g, '#6b4a32', 2, -8, -14, 26, -31); },
    pikeguard(g, c, d) { line(g, '#6b4a32', 2.4, 13, 7, 13, -38); poly(g, '#eef2f2', 9, -37, 13, -48, 17, -37); cloak(g, '#b9c0c8', '#8a929e', 1.12); poly(g, c, -4, -16, 4, -16, 5, 6, -5, 6); head(g); poly(g, '#d5dade', -7, -19, -7, -26, 0, -31, 7, -26, 7, -19, 3, -21, 0, -25, -3, -21); poly(g, c, -2, -30, 0, -40, 6, -33, 2, -29); poly(g, d, -16, -14, -4, -14, -4, 0, -10, 6, -16, 0); poly(g, '#f4ead6', -12, -10, -8, -10, -8, 0, -10, 2, -12, 0); },
    stormglass(g, c, d) { blob(g, -10, 3, 7, 7, '#4b3428'); blob(g, 10, 3, 7, 7, '#4b3428'); blob(g, -10, 3, 2.6, 2.6, '#d6a468'); blob(g, 10, 3, 2.6, 2.6, '#d6a468'); poly(g, c, -15, 0, 15, 0, 10, -9, -10, -9); line(g, '#c98f3a', 5, -4, -9, 6, -24); g.save(); g.translate(7, -25); g.rotate(-0.55); blob(g, 0, 0, 9, 13, '#c98f3a'); blob(g, 0, 0, 6.5, 10.5, '#a9ecf4'); blob(g, -2, -3, 2.4, 4.6, '#fff'); g.restore(); },
    colossus(g, c, d) { poly(g, '#8f5f31', -13, 8, -11, -10, -2, -10, -3, 8); poly(g, '#8f5f31', 3, 8, 2, -10, 11, -10, 13, 8); poly(g, '#d08f45', -15, -9, -19, -32, 19, -32, 15, -9); poly(g, '#a86d33', 3, -9, 4, -32, 19, -32, 15, -9); blob(g, 0, -21, 6.5, 6.5, '#fff0b5'); blob(g, 0, -21, 4, 4, '#ff9d3c'); line(g, '#8f5f31', 7, -20, -29, -24, -8); line(g, '#8f5f31', 7, 20, -29, 24, -8); poly(g, c, -9, -32, -7, -45, 7, -45, 9, -32); poly(g, '#ffe9a8', -5, -39, 5, -39, 4, -36, -4, -36); poly(g, d, -7, -45, 0, -54, 7, -45); },
    envoy(g, c, d) { line(g, '#6b4a32', 2.2, 13, 7, 13, -37); poly(g, c, 13, -37, 26, -34, 20, -31, 26, -27, 13, -25); cloak(g, '#f4ead6', '#d9cdb4', 1.05); poly(g, c, -3.5, -17, 3.5, -17, 5, 6, -5, 6); head(g); poly(g, d, -8, -24, 8, -24, 5.5, -30, -5.5, -30); line(g, '#e0a21b', 1.6, 4, -30, 9, -38); poly(g, '#fbf1de', -13, -11, -6, -11, -6, -4, -13, -4); blob(g, -9.5, -7.5, 1.6, 1.6, '#d8503c'); },
    hearthguard(g, c, d) { line(g, '#6b4a32', 2.4, 12, 7, 12, -31); poly(g, '#eef2f2', 9, -30, 12, -39, 15, -30); cloak(g, c, d); head(g); g.fillStyle = '#c9ccd2'; g.beginPath(); g.arc(0, -23, 6.6, Math.PI, 0); g.fill(); poly(g, d, -17, -20, 0, -20, 0, 1, -8.5, 8, -17, 1); poly(g, '#f4ead6', -14.5, -17.5, -2.5, -17.5, -2.5, 0, -8.5, 5, -14.5, 0); poly(g, c, -10.5, -14, -6.5, -14, -6.5, -2, -8.5, 0, -10.5, -2); },
    billhook(g, c, d) { line(g, '#6b4a32', 2.6, 12, 7, 12, -37); poly(g, '#d9a441', 11, -34, 11, -48, 21, -43, 15.5, -40, 22, -35, 14, -32); cloak(g, c, d); poly(g, '#d9a441', -6.5, -17, 6.5, -17, 4.5, -11.5, -4.5, -11.5); head(g); poly(g, d, -7.5, -21, 0, -32, 7.5, -21, 0, -25); },
    archer(g, c, d) { poly(g, '#8a5b36', -11, -21, -5.5, -21, -7, -5, -11.5, -6); line(g, '#eef2f2', 1.2, -9.5, -21, -10.5, -27); line(g, '#eef2f2', 1.2, -7, -21, -7, -28); cloak(g, c, d, 0.9); head(g); poly(g, d, -7, -23, 7, -23, 9.5, -27, 0, -32.5); g.strokeStyle = '#7a4d2c'; g.lineWidth = 2.6; g.beginPath(); g.arc(1, -13, 21, -1.15, 1.15); g.stroke(); line(g, '#f4ead6', 1.1, 9.6, -32.2, 3, -13, 9.6, 6.2); line(g, '#4b3428', 1.7, 2, -13, 26, -13); poly(g, '#eef2f2', 25, -16, 31, -13, 25, -10); },
    gatebreaker(g, c, d) { line(g, '#6b4a32', 6.5, -13, -5, 25, -5); poly(g, '#c9ccd2', 23, -10, 33, -5, 23, 0); [-12, 12].forEach((a) => { blob(g, a, 3, 6.8, 6.8, '#4b3428'); blob(g, a, 3, 2.6, 2.6, '#d6a468'); }); poly(g, '#8a5b36', -19, -1, 19, -1, 17, -8, -17, -8); line(g, '#6b4a32', 2.4, -14, -8, -11, -21); line(g, '#6b4a32', 2.4, 14, -8, 11, -21); poly(g, c, -22, -11, 22, -11, 13, -26, -13, -26); poly(g, d, 0, -11, 22, -11, 13, -26, 0, -26); line(g, '#fbf1de', 1.2, -17, -15, 17, -15); },
    lancer(g, c, d) { blob(g, 0, -4, 19, 10, '#6f5140'); [-12, -4, 6, 13].forEach((a) => line(g, '#4f392c', 4.4, a, 1, a, 8)); poly(g, c, -13, -10, 11, -10, 9, 1, -11, 1); poly(g, d, 1, -10, 11, -10, 9, 1, 1, 1); line(g, '#fbf1de', 1.2, -12, -2, 10, -2); blob(g, 19, -12, 8, 6.4, '#84634d'); blob(g, 22, -13.5, 1.4, 1.4, '#1f1512'); poly(g, '#c9ccd2', 15, -17, 23, -19, 27, -12, 24, -9); g.save(); g.translate(1, -11); g.scale(0.8, 0.8); cloak(g, c, d, 0.8); head(g); poly(g, '#c9ccd2', -7, -20, -7, -26, 0, -31, 7, -26, 7, -20); g.restore(); line(g, '#6b4a32', 2.2, -14, -9, 31, -37); poly(g, '#eef2f2', 29, -39, 36, -42, 33, -35); poly(g, c, 20, -30, 26, -42, 30, -36); },
    bulwark(g, c, d) { line(g, '#6b4a32', 2.6, 14, 6, 14, -23); blob(g, 14, -27, 5.2, 5.2, '#8a929e'); blob(g, 12.6, -28.4, 1.6, 1.6, '#d5dade'); cloak(g, '#b9c0c8', '#8a929e', 1.15); head(g); poly(g, '#d5dade', -7, -18, -7, -27, 0, -32, 7, -27, 7, -18, 3, -20, 0, -24, -3, -20); poly(g, d, -20, -23, 4, -23, 4, 3, -8, 10, -20, 3); poly(g, c, -17.5, -20.5, 1.5, -20.5, 1.5, 2, -8, 7.5, -17.5, 2); blob(g, -8, -8, 3.6, 3.6, '#f4ead6'); [[-14, -17], [-2, -17], [-14, 0], [-2, 0]].forEach(([a, b]) => blob(g, a, b, 1.2, 1.2, '#f4ead6')); },
    emberblade(g, c, d) { poly(g, '#ff9d3c', 10.6, -12, 15.4, -12, 14.4, -44, 13, -49, 11.6, -44); poly(g, '#ffe9a8', 12.4, -14, 13.6, -14, 13.3, -42, 12.7, -42); line(g, '#4b3428', 3, 7.5, -11, 18.5, -11); line(g, '#4b3428', 2.6, 13, -11, 13, -4); blob(g, 19, -38, 1.5, 1.5, '#ffd56b'); blob(g, 7, -30, 1.2, 1.2, '#ffb347'); blob(g, 20, -24, 1.1, 1.1, '#ffb347'); cloak(g, c, d, 1.05); poly(g, '#4b3a44', -5, -17, 5, -17, 3, -9, -3, -9); head(g); poly(g, '#4b3a44', -7.5, -20, -7.5, -26, 0, -32, 7.5, -26, 7.5, -20, 0, -24); },
    stormrider(g, c, d) { line(g, '#44506b', 4, -12, -2, -20, 8); line(g, '#44506b', 4, -5, 0, -1, 8); line(g, '#44506b', 4, 8, 0, 5, 8); line(g, '#44506b', 4, 14, -3, 23, 7); blob(g, 0, -6, 20, 8, '#5c6b8a'); poly(g, '#6c7ba0', 12, -11, 23, -24, 30, -19, 21, -4); blob(g, 26, -20, 1.4, 1.4, '#fff'); line(g, '#f4ead6', 1.8, 23, -24, 20, -34); line(g, '#f4ead6', 1.8, 26, -23, 29, -33); poly(g, '#44506b', -19, -9, -30, -14, -20, -3); g.save(); g.translate(-1, -12); g.scale(0.8, 0.8); cloak(g, c, d, 0.8); head(g); g.restore(); poly(g, c, -5, -29, -25, -34, -18, -28, -27, -24, -6, -24); poly(g, '#ffd56b', 9, -30, 3, -19, 8, -19, 4, -9, 14, -22, 9, -22, 13, -30); },
    mirrorshield(g, c, d) { line(g, '#6b4a32', 2.4, 13, 7, 13, -36); poly(g, '#eef2f2', 9.5, -35, 13, -46, 16.5, -35); cloak(g, '#d5dade', '#9aa3b0', 1.1); poly(g, c, -4, -16, 4, -16, 5, 6, -5, 6); head(g); poly(g, '#eef2f2', -7, -19, -7, -26, 0, -31, 7, -26, 7, -19, 3, -21, 0, -25, -3, -21); poly(g, c, -3, -30, -1, -42, 5, -40, 3, -30); blob(g, -8, -7, 12, 13, d); blob(g, -8, -7, 10, 11, '#cfeef4'); blob(g, -11.5, -11.5, 3.2, 4.8, '#fff'); blob(g, -8, -7, 1.8, 1.8, '#e0a21b'); },
    sunlance(g, c, d) { [-11, 9].forEach((a) => { blob(g, a, 3, 7, 7, '#4b3428'); blob(g, a, 3, 2.6, 2.6, '#d6a468'); }); poly(g, c, -17, 0, 15, 0, 10, -9, -12, -9); blob(g, -13, -16, 5.5, 9, '#c98f3a'); blob(g, -12, -16, 3.6, 7, '#a9ecf4'); poly(g, '#c98f3a', -9, -10, -4, -15, 21, -37, 17, -40); line(g, '#8f5f31', 1.4, 0, -19, 4, -15); line(g, '#8f5f31', 1.4, 9, -27, 13, -23); blob(g, 21, -40, 7.5, 7.5, '#c98f3a'); blob(g, 21, -40, 5.4, 5.4, '#fff0b5'); blob(g, 21, -40, 2.6, 2.6, '#ff9d3c'); [[21, -51, 21, -55], [31, -46, 34, -49], [32, -38, 36, -37], [11, -47, 8, -50]].forEach((q) => line(g, '#ffd56b', 1.8, ...q)); },
    skiff(g, c, d) { line(g, '#6b4a32', 2.2, 1, 0, 1, -31); poly(g, '#fbf1de', 3, -29, 3, -5, 19, -6); poly(g, c, 3, -17, 3, -12, 14.5, -9.5, 12, -13.5); poly(g, c, 1, -31, -10, -28, 1, -25); blob(g, -9, -5, 3.3, 3.5, '#f0c9a0'); poly(g, d, -12.5, -2, -5.5, -2, -5, 3, -13, 3); poly(g, '#8a5b36', -20, -1, 20, -1, 13, 8, -13, 8); line(g, '#fbf1de', 1.6, -20, -1, 20, -1); line(g, '#d9c4a0', 1.6, -9, 1, -17, 10); },
    wavecutter(g, c, d) { line(g, '#6b4a32', 2.6, -1, -3, -1, -38); poly(g, c, -16, -34, 14, -34, 16, -12, -18, -12); poly(g, d, -1, -34, 14, -34, 16, -12, -1, -12); poly(g, '#fbf1de', -16.6, -27, 14.6, -27, 15.1, -21, -17.1, -21); line(g, '#6b4a32', 2, -18, -34, 16, -34); [-13, -6, 1, 8].forEach((a) => line(g, '#d9c4a0', 1.7, a, 1, a - 6, 12)); poly(g, '#7a4d2c', -23, -3, 19, -3, 27, -12, 23, 2, 15, 8, -17, 8); line(g, '#fbf1de', 1.6, -23, -3, 19, -3); blob(g, 21, -4, 1.8, 1.8, '#fbf1de'); [-15, -8, -1, 6, 13].forEach((a, k) => blob(g, a, -1, 2.6, 2.6, k % 2 ? '#f4ead6' : c)); },
    boltbarge(g, c, d) { line(g, '#6b4a32', 2.2, -17, -4, -17, -29); poly(g, c, -17, -29, -6, -26, -17, -22); line(g, '#6b4a32', 3.4, -5, -6, 13, -23); line(g, '#8a5b36', 2.8, 0, -29, 11, -24, 17, -12); line(g, '#f4ead6', 1.1, 0, -29, 3, -13, 17, -12); line(g, '#eef2f2', 2, -2, -9, 19, -29); poly(g, '#eef2f2', 16, -30, 23, -33, 20, -26); poly(g, '#6d5644', -25, -4, 25, -4, 19, 8, -19, 8); line(g, '#fbf1de', 1.6, -25, -4, 25, -4); [-17, -8.5, 0, 8.5, 17].forEach((a, k) => { blob(g, a, -3, 4, 4, k % 2 ? '#f4ead6' : c); blob(g, a, -3, 1.3, 1.3, d); }); },
    ironprow(g, c, d) { line(g, '#6b4a32', 2.4, -2, -15, -2, -40); poly(g, '#fbf1de', -14, -37, 10, -37, 11, -21, -15, -21); poly(g, c, -14.4, -31, 10.4, -31, 10.6, -27, -14.7, -27); poly(g, c, -12, -5, 9, -5, 7, -16, -10, -16); poly(g, d, -1, -5, 9, -5, 7, -16, -1, -16); poly(g, '#d9a441', 17, -3, 33, 1, 17, 6); poly(g, '#59606e', -24, -5, 19, -5, 26, 1, 19, 9, -19, 9); line(g, '#8a929e', 1.4, -22, 0, 22, 0); line(g, '#8a929e', 1.4, -20, 5, 20, 5); [-16, -8, 0, 8, 16].forEach((a) => { blob(g, a, -2.5, 1.2, 1.2, '#d5dade'); blob(g, a + 4, 2.5, 1.2, 1.2, '#d5dade'); }); },
    thunderhull(g, c, d) { line(g, '#6b4a32', 2.2, 0, -22, 0, -38); poly(g, c, 0, -38, 12, -35, 0, -31); line(g, '#c98f3a', 5.5, -6, -12, -21, -22); blob(g, -23, -23.5, 4.8, 4.8, '#c98f3a'); blob(g, -23, -23.5, 2.5, 2.5, '#2d2440'); line(g, '#c98f3a', 5.5, 6, -12, 21, -22); blob(g, 23, -23.5, 4.8, 4.8, '#c98f3a'); blob(g, 23, -23.5, 2.5, 2.5, '#2d2440'); poly(g, '#8a929e', -9, -6, 9, -6, 6.5, -23, -6.5, -23); poly(g, '#6f7683', 0, -6, 9, -6, 6.5, -23, 0, -23); blob(g, -3, -15, 1.6, 1.6, '#ffd56b'); blob(g, 3, -15, 1.6, 1.6, '#ffd56b'); poly(g, '#4b4f63', -26, -6, 26, -6, 20, 9, -20, 9); poly(g, c, -25.5, -4.5, 25.5, -4.5, 24.4, -1, -24.4, -1); line(g, '#8a929e', 1.4, -21, 4, 21, 4); },
    kite(g, c, d) { line(g, '#6b4a32', 1, -9, -31, -3, -7); line(g, '#6b4a32', 1, 9, -31, 3, -7); poly(g, c, 0, -54, 18, -37, 0, -20, -18, -37); poly(g, d, 0, -54, 18, -37, 0, -20); line(g, '#fbf1de', 1.2, 0, -54, 0, -20); line(g, '#fbf1de', 1.2, -18, -37, 18, -37); line(g, '#e0a21b', 1.6, 0, -20, -6, -15, -1, -11); poly(g, '#e0a21b', -8, -17, -3, -15, -7, -11); g.save(); g.translate(0, 6); g.scale(0.62, 0.62); cloak(g, c, d, 0.85); head(g); poly(g, '#8a5b36', -7, -23, 7, -23, 5, -29, -5, -29); g.restore(); },
    skybarge(g, c, d) { line(g, '#6b4a32', 1.1, -15, -25, -10, -7); line(g, '#6b4a32', 1.1, 15, -25, 10, -7); line(g, '#6b4a32', 1.1, 0, -20, 0, -7); blob(g, 0, -35, 22, 15, c); blob(g, 0, -35, 13.5, 15, '#fbf1de'); blob(g, 0, -35, 5, 15, c); poly(g, d, -4, -20.5, 4, -20.5, 3, -17, -3, -17); blob(g, 0, -13, 2.4, 3, '#ff9d3c'); poly(g, '#8a5b36', -15, -7, 15, -7, 11, 4, -11, 4); line(g, '#fbf1de', 1.4, -15, -7, 15, -7); [-8, 0, 8].forEach((a) => blob(g, a, -2, 2.2, 2.2, '#4b3428')); poly(g, d, -3, 4, 3, 4, 0, 10); },
    // each people's own unit
    reachrunner(g, c, d) { line(g, '#6b4a32', 2.6, -7, -3, -7, -47); line(g, '#6b4a32', 2.2, 9, -3, 9, -33); poly(g, c, -9, -42, -9, -11, -25, -13); poly(g, '#fbf1de', -5, -42, -5, -11, 6, -13); poly(g, d, 11, -31, 11, -10, 23, -12); poly(g, c, -7, -47, 8, -44, -7, -40); [-14, -7, 0, 7].forEach((a) => line(g, '#d9c4a0', 1.7, a, 1, a - 6, 12)); poly(g, '#7a4d2c', -27, -3, 21, -3, 34, -14, 27, 2, 16, 8, -19, 8); line(g, '#fbf1de', 1.6, -27, -3, 21, -3); blob(g, 25, -5, 1.8, 1.8, '#fbf1de'); [-18, -10, -2, 6, 14].forEach((a) => blob(g, a, 2.5, 1.3, 1.3, '#d9a441')); },
    starshot(g, c, d) { SPR.archer(g, c, d); poly(g, d, -7, -23, 7, -23, 3, -31, 0, -42, -3, -31); poly(g, '#ffd76e', 10, -46, 12, -40, 18, -38, 12, -36, 10, -30, 8, -36, 2, -38, 8, -40); blob(g, 10, -38, 1.6, 1.6, '#fffbe6'); },
    marchwarden(g, c, d) { line(g, '#6b4a32', 2.4, 13, 7, 13, -40); poly(g, '#eef2f2', 10, -39, 13, -49, 16, -39); poly(g, c, 13, -37, 27, -34, 21, -31, 27, -28, 13, -26); cloak(g, c, d, 1.05); head(g); g.fillStyle = '#c9ccd2'; g.beginPath(); g.arc(0, -23, 6.8, Math.PI, 0); g.fill(); poly(g, '#c9ccd2', -1.2, -29, 1.2, -29, 1.2, -19, -1.2, -19); poly(g, d, -21, -25, -1, -25, -1, 5, -11, 11, -21, 5); poly(g, '#f4ead6', -18.5, -22.5, -3.5, -22.5, -3.5, 4, -11, 8, -18.5, 4); poly(g, c, -18.5, -12, -11, -17, -3.5, -12, -3.5, -6, -11, -11, -18.5, -6); blob(g, -11, 0, 2, 2, d); },
    cantor(g, c, d) { line(g, '#6b4a32', 2.4, 13, 7, 13, -41); poly(g, '#d9a441', 10, -40, 13, -49, 16, -40); line(g, '#6b4a32', 2, 13, -36, 22, -36); poly(g, '#e0a21b', 18, -35, 26, -35, 28, -25, 16, -25); blob(g, 22, -24, 2, 2, '#8a5b36'); cloak(g, c, d, 1.08); poly(g, '#f4ead6', -3, -17, 3, -17, 4.5, 6, -4.5, 6); line(g, '#e0a21b', 1.4, -3, -6, 3, -6); head(g); poly(g, d, -8.5, -20, -7, -29, 0, -33, 7, -29, 8.5, -20, 5, -24, 0, -27, -5, -24); blob(g, 0, -19.5, 1.6, 2.2, '#7a3b2e'); },
    longrider(g, c, d) { blob(g, 0, -4, 20, 8.5, '#9a7556'); [-13, -5, 6, 14].forEach((a, k) => line(g, '#6a4c38', 3.8, a, 1, a + (k % 2 ? 3 : -3), 9)); line(g, '#9a7556', 6, 16, -8, 23, -22); blob(g, 26, -24, 7.5, 4.6, '#9a7556'); poly(g, '#6a4c38', 21, -27, 22, -35, 26, -28); blob(g, 28, -25, 1.3, 1.3, '#1f1512'); line(g, '#4b3428', 2.6, 14, -9, 20, -23); poly(g, '#4b3428', -19, -7, -31, -3, -20, -1); poly(g, c, -9, -10, 9, -10, 7, -3, -7, -3); g.save(); g.translate(0, -11); g.scale(0.8, 0.8); cloak(g, c, d, 0.8); head(g); poly(g, d, -7, -23, 0, -33, 7, -23, 0, -26); g.restore(); line(g, c, 2.6, -3, -26, -13, -29, -20, -25); line(g, '#6b4a32', 2, -12, -9, 30, -40); poly(g, '#eef2f2', 28, -37, 35, -45, 32, -35); poly(g, c, 24, -36, 10, -40, 15, -31); },
    firecart(g, c, d) { line(g, '#6b4a32', 6, -6, -5, 27, -5); poly(g, '#59606e', 24, -11, 34, -5, 24, 1); [-13, 11].forEach((a) => { blob(g, a, 3, 7, 7, '#4b3428'); blob(g, a, 3, 2.6, 2.6, '#d6a468'); }); poly(g, c, -21, -1, 19, -1, 17, -9, -19, -9); poly(g, d, 0, -1, 19, -1, 17, -9, 0, -9); g.fillStyle = '#231a24'; g.beginPath(); g.arc(-3 + SH * 0.6, -9 + SH, 13, Math.PI, 0); g.fill(); g.fillStyle = '#b5553a'; g.beginPath(); g.arc(-3, -9, 13, Math.PI, 0); g.fill(); line(g, '#8a3d2a', 1.2, -14, -13, 8, -13); line(g, '#8a3d2a', 1.2, -11, -18, 5, -18); blob(g, -3, -12, 4.6, 3.4, '#2d2030'); blob(g, -3, -12, 3, 2.2, '#ff9d3c'); poly(g, '#8a3d2a', -6, -21, 0, -21, -1, -29, -5, -29); blob(g, -3, -33, 4.4, 5.6, '#ff9d3c'); blob(g, -3, -32, 2.4, 3.4, '#ffe9a8'); blob(g, 2, -39, 1.6, 1.6, '#ffb347'); },
    lampwright(g, c, d) { [-12, 10].forEach((a) => { blob(g, a, 3, 7, 7, '#4b3428'); blob(g, a, 3, 2.6, 2.6, '#d6a468'); }); poly(g, c, -18, 0, 16, 0, 11, -9, -13, -9); poly(g, d, 0, 0, 16, 0, 11, -9, 0, -9); poly(g, '#8a5b36', -13, -9, -5, -9, -6, -30, -12, -30); poly(g, d, -15, -30, -3, -30, -5, -34, -13, -34); blob(g, -9, -39, 4.4, 5.6, '#ff9d3c'); blob(g, -9, -38, 2.4, 3.4, '#ffe9a8'); line(g, '#c98f3a', 3, -6, -22, 6, -27); g.save(); g.translate(11, -29); g.rotate(-0.3); blob(g, 0, 0, 8, 15, '#c98f3a'); blob(g, 0, 0, 5.6, 12.5, '#fff0b5'); blob(g, -1.4, -4, 2, 5, '#fff'); g.restore(); [[22, -37, 31, -42], [23, -29, 33, -29], [22, -21, 31, -16]].forEach(([a, b, e, f]) => line(g, '#ffd76e', 1.8, a, b, e, f)); },
    stalker(g, c, d) { poly(g, '#8a5b36', -12, -20, -6.5, -20, -8, -4, -12.5, -5); line(g, '#eef2f2', 1.2, -10.5, -20, -11.5, -27); line(g, '#eef2f2', 1.2, -8, -20, -8, -28); cloak(g, c, d, 0.9); poly(g, '#5f8a4a', -10, -16, -3, -18, -5, -8, -12, -4); poly(g, '#7aa35a', 4, -17, 10, -15, 12, -5, 6, -8); head(g); poly(g, '#5f8a4a', -8.5, -21, -5, -31, -1, -27, 2, -35, 5, -27, 8.5, -21, 0, -25); g.strokeStyle = '#231a24'; g.lineWidth = 2.4; g.beginPath(); g.arc(4 + SH * 0.6, -11 + SH, 15, -1.1, 1.1); g.stroke(); g.strokeStyle = '#7a4d2c'; g.beginPath(); g.arc(4, -11, 15, -1.1, 1.1); g.stroke(); line(g, '#f4ead6', 1.1, 10.8, -24.4, 5, -11, 10.8, 2.4); line(g, '#4b3428', 1.7, 3, -11, 24, -11); poly(g, '#7aa35a', 23, -14, 29, -11, 23, -8); },
    umbra(g, c, d, t = 0) { g.save(); g.scale(1.42, 1.42); SPR.shade(g, c, d, t); g.restore(); poly(g, '#b8a6e8', -16, -38, -25, -58, -8, -43); poly(g, '#b8a6e8', 16, -38, 25, -58, 8, -43); poly(g, '#b8a6e8', -4.5, -44, 0, -62, 4.5, -44); paper(0, () => blob(g, 0, -37, 2.4, 3.4, '#ff8fa3')); },
    shade(g, c, d, t = 0) { const w = Math.sin(t / 420) * 2; g.fillStyle = 'rgba(24,18,46,.9)'; g.beginPath(); g.moveTo(-14, 7); g.quadraticCurveTo(-17 + w, -28, 0, -31); g.quadraticCurveTo(17 + w, -28, 14, 7); g.quadraticCurveTo(9, 0, 5, 7); g.quadraticCurveTo(0, 0, -5, 7); g.quadraticCurveTo(-9, 0, -14, 7); g.fill(); paper(0, () => { blob(g, -5, -18, 2.6, 3.6, '#a9f0ff'); blob(g, 5, -18, 2.6, 3.6, '#a9f0ff'); }); },
    dread(g, c, d, t = 0) { g.save(); g.scale(1.25, 1.25); SPR.shade(g, c, d, t); g.restore(); poly(g, '#d7cfee', -13, -33, -20, -50, -6, -37); poly(g, '#d7cfee', 13, -33, 20, -50, 6, -37); },
  };
  A.sprite = (g, ty, p, t) => { const f = K.fac(p); SPR[ty](g, f.color, f.dark, t); };
  A.raft = (g) => { g.fillStyle = '#7a4d2c'; g.beginPath(); g.moveTo(-23, 2); g.quadraticCurveTo(0, 20, 23, 2); g.fill(); line(g, '#fbf1de', 2, -24, 2, 24, 2); };
  // Units are card cut-outs: painted once with a cream border and a shadow, then reused.
  const stamps = new Map(), BX = 46, BT = 68, BB = 20, RES = 3;
  A.stamp = function (g, ty, p, t) {
    const id = ty + K.fac(p).key; let c = stamps.get(id);
    if (!c) {
      const mk = () => { const k = document.createElement('canvas'); k.width = BX * 2 * RES; k.height = (BT + BB) * RES; return k; };
      const draw = (sh) => { const k = mk(), x = k.getContext('2d'); x.setTransform(RES, 0, 0, RES, BX * RES, BT * RES); paper(sh, () => A.sprite(x, ty, p, 0)); return k; };
      const flat = draw(0), art = draw(1.1);
      const grown = (col, r) => { const one = mk(), y = one.getContext('2d'); y.drawImage(flat, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, one.width, one.height); const k = mk(), x = k.getContext('2d'); for (let n = 0; n < 20; n++) x.drawImage(one, Math.cos((n * Math.PI) / 10) * r * RES, Math.sin((n * Math.PI) / 10) * r * RES); x.drawImage(one, 0, 0); return k; };
      const dark = grown('#241733', 2.9), card = grown('#fff7e8', 2.3); c = mk(); const z = c.getContext('2d');
      z.globalAlpha = 0.36; z.drawImage(dark, 1.9 * RES, 3.3 * RES); z.globalAlpha = 0.5; z.drawImage(dark, 0, 0); z.globalAlpha = 1; z.drawImage(card, 0, 0); z.drawImage(art, 0, 0);
      z.globalCompositeOperation = 'source-atop'; z.scale(2, 2); z.fillStyle = z.createPattern(grain(), 'repeat'); z.fillRect(0, 0, c.width, c.height);
      stamps.set(id, c);
    }
    const s = 1 + Math.sin(t / 460 + p) * 0.018; g.drawImage(c, -BX, -BT * s, BX * 2, (BT + BB) * s);
  };
  // size s, storeys n: one house with a lit front, shaded side and folded roof
  const house = (g, x, y, s, c, d, n, lit) => {
    const h = 9 * s * n, w = 7 * s; blob(g, x + 3 * s, y + 1, 12 * s, 4 * s, 'rgba(45,28,40,.3)');
    poly(g, '#fbf0dc', x - w, y, x - w, y - h, x + 2 * s, y - h, x + 2 * s, y + 1.5 * s); poly(g, '#c2ab97', x + 2 * s, y + 1.5 * s, x + 2 * s, y - h, x + 8.5 * s, y - h - 1.5 * s, x + 8.5 * s, y - 1.5 * s);
    poly(g, c, x - w - 1.8 * s, y - h + 1, x - 3 * s, y - h - 9 * s, x + 3.4 * s, y - h + 1.6 * s); poly(g, d, x + 3.4 * s, y - h + 1.6 * s, x - 3 * s, y - h - 9 * s, x + 4.5 * s, y - h - 10.5 * s, x + 10.4 * s, y - h - 1.4 * s); line(g, 'rgba(255,255,255,.45)', 1, x - w - 1 * s, y - h, x - 3 * s, y - h - 8.6 * s);
    for (let k = 0; k < n; k++) { const b = y - 2.4 * s - k * 8.5 * s; poly(g, lit ? 'rgba(255,178,62,1)' : 'rgba(123,106,120,1)', x - 4.4 * s, b, x - 4.4 * s, b - 4 * s, x - 1.4 * s, b - 4 * s, x - 1.4 * s, b); }
  };
  A.town = (g, c, x, y, t) => paper(1.2, () => {
    const f = K.fac(c.p), n = Math.min(10, 2 + Math.floor(c.pop * 0.7)), fl = 1 + Math.sin(t / 300 + c.id) * 0.06, tall = c.pop >= 11 ? 3 : c.pop >= 6 ? 2 : 1, S = K.get();
    blob(g, x, y + 4, 33, 21, 'rgba(70,45,35,.3)'); blob(g, x, y + 2, 30, 18, '#dccaa6'); blob(g, x - 1, y + 1, 24, 13.5, 'rgba(255,250,235,.3)');
    const wall = (a, b) => { for (const [o, w, col] of (hedge ? [[3, 7, 'rgba(52,74,44,1)'], [0, 6.5, 'rgba(96,134,74,1)'], [-2, 3, 'rgba(150,182,104,1)']] : [[3, 7, 'rgba(110,96,104,1)'], [0, 6, 'rgba(185,171,159,1)'], [-2, 3, 'rgba(239,230,216,1)']])) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(x, y + 3 + o, 33, 20, 0, a, b); g.stroke(); } };
    const hedge = c.b.includes('thornhedge'), walled = K.hasB(c, 'walls');
    if (walled) wall(Math.PI, Math.PI * 2);
    const sp = [[-15, -5], [14, -6], [-21, 6], [19, 6], [-9, 13], [9, 14], [-3, -12], [-26, -1], [26, -1], [8, -13]].slice(0, n).map((a, k) => [...a, k]).sort((a, b) => a[1] - b[1]);
    const smoke = (a, b) => { for (let k = 0; k < 3; k++) { const q = (t / 2600 + k / 3 + c.id * 0.37) % 1; const r = Math.min(1, q * 7 + 0.25, (1 - q) * 3.4); if (r > 0.12) blob(g, a + Math.sin(q * 5 + c.id) * 3 + q * 7, b - q * 24, (2 + q * 4.2) * r, (2 + q * 3.4) * r, '#f8f2e6'); } };   // paper puffs that swell, rise and shrink away
    const tower = () => {
      const h = (c.cap ? 40 : 30) + tall * 3; blob(g, x + 3, y + 5, 11, 4, 'rgba(45,28,40,.3)');
      poly(g, '#fbf1de', x - 6, y + 5, x - 4, y + 5 - h, x + 4, y + 5 - h, x + 6, y + 5); paper(0, () => { poly(g, '#c2ab97', x + 1, y + 6, x + 1, y + 5 - h, x + 4, y + 5 - h, x + 6, y + 5); poly(g, f.color, x - 5.2, y - h * 0.38, x - 4.8, y - h * 0.5, x + 4.8, y - h * 0.5, x + 5.2, y - h * 0.38);
        blob(g, x, y - h, 19 * fl, 19 * fl, 'rgba(255,196,92,.2)'); blob(g, x, y - h, 12 * fl, 12 * fl, 'rgba(255,206,110,.34)'); blob(g, x, y - h, 6, 7, '#ffd56b'); blob(g, x, y - h, 3, 4, '#fffbe6'); });
      poly(g, f.color, x - 9, y - h - 6, x, y - h - 18, x + 1, y - h - 6); poly(g, f.dark, x + 1, y - h - 6, x, y - h - 18, x + 9, y - h - 6);
      if (c.cap) { const w = Math.sin(t / 240) * 2; line(g, '#5a4030', 1.5, x, y - h - 17, x, y - h - 30); poly(g, f.color, x, y - h - 30, x + 13, y - h - 27 + w, x, y - h - 22); }
    };
    let done = false;
    sp.forEach(([a, b, k]) => { if (!done && b > 5) { tower(); done = true; } house(g, x + a, y + b, 0.92, f.color, f.dark, Math.max(1, tall - (k % 3)), !c.angry); if (k === 1 || k === 4) smoke(x + a - 2, y + b - 18 * Math.max(1, tall - (k % 3)) + 3); });
    if (!done) tower();
    const works = Object.keys(S.works).filter((k) => S.works[k] === c.id).length;
    for (let k = 0; k < works; k++) { const a = x - 31 + k * 9; poly(g, '#ffd76e', a - 4, y + 8, a, y - 20, a + 1, y + 8); poly(g, '#c98718', a + 1, y + 8, a, y - 20, a + 5, y + 7); }
    if (walled) wall(0, Math.PI);
    if (c.angry) paper(0, () => { blob(g, x, y - 56, 11, 11, '#b3261e'); line(g, '#fff', 3.4, x, y - 62, x, y - 55); blob(g, x, y - 50, 2, 2, '#fff'); });
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
