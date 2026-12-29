// Paper: the painter. Draws every box the layout placed: cut-paper backgrounds, hard shadows, torn strips,
// text, small pictures, and the animations that drop, slip and flop sheets into place.
(function (root) {
  const P = root.Paper, { splitTop } = P.css, TAU = Math.PI * 2, RAD = Math.PI / 180;
  const memo = (fn, cap = 4000) => { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) { if (m.size > cap) m.clear(); v = fn(k); m.set(k, v); } return v; }; };
  const words = (v) => splitTop(v, ' \t\n').filter(Boolean);

  // ---------- colors ----------
  const NAMED = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 1], black: [0, 0, 0, 1], red: [255, 0, 0, 1], gray: [128, 128, 128, 1], gray: [128, 128, 128, 1], silver: [192, 192, 192, 1], gold: [255, 215, 0, 1], orange: [255, 165, 0, 1] };
  function rgba(s, cur) {
    s = s.trim(); const l = s.toLowerCase();
    if (l === 'currentcolor') return cur || [0, 0, 0, 1]; if (NAMED[l]) return NAMED[l];
    if (l[0] === '#') { const h = l.slice(1), f = (i, n) => parseInt(n === 1 ? h[i] + h[i] : h.slice(i, i + 2), 16); return h.length <= 4 ? [f(0, 1), f(1, 1), f(2, 1), h.length === 4 ? f(3, 1) / 255 : 1] : [f(0), f(2), f(4), h.length === 8 ? f(6) / 255 : 1]; }
    let m = /^rgba?\((.*)\)$/.exec(l); if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map((x, i) => (x.endsWith('%') ? (parseFloat(x) / 100) * (i < 3 ? 255 : 1) : parseFloat(x))); return [p[0], p[1], p[2], p[3] ?? 1]; }
    m = /^color-mix\(in srgb\s*,(.*)\)$/.exec(l);
    if (m) { const [a, b] = splitTop(m[1], ',').map((x) => { const t = words(x.trim()), pc = t.find((y) => y.endsWith('%')); return { c: rgba(t.find((y) => !y.endsWith('%')), cur), p: pc ? parseFloat(pc) / 100 : null }; }); let pa = a.p, pb = b.p; if (pa == null && pb == null) pa = pb = 0.5; else if (pa == null) pa = 1 - pb; else if (pb == null) pb = 1 - pa; const al = a.c[3] * pa + b.c[3] * pb; return al <= 0 ? [0, 0, 0, 0] : [0, 1, 2].map((i) => (a.c[i] * a.c[3] * pa + b.c[i] * b.c[3] * pb) / al).concat(al); }
    return [0, 0, 0, 1];
  }
  const css = (c) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${+c[3].toFixed(4)})`;
  const plain = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i, colMemo = new Map();
  function col(v, cur) { if (plain.test(v)) return v; const k = v + '|' + (cur || ''); let c = colMemo.get(k); if (!c) { c = css(rgba(v, cur ? rgba(cur) : null)); if (colMemo.size > 3000) colMemo.clear(); colMemo.set(k, c); } return c; }
  P.colors = { NAMED, rgba, css, col };

  // ---------- shapes ----------
  const L = (v, cs, pct) => P.layout.pxv(v, cs, pct);
  function radii(cs, w, h) {
    const r = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((c) => { const v = cs[`border-${c}-radius`]; if (v === '0' || v === '0 0') return [0, 0]; const [a, b] = v.split(' '); return [L(a, cs, w) || 0, L(b ?? a, cs, h) || 0]; });
    if (!r.some((c) => c[0] || c[1])) return null;
    const f = Math.min(1, w / (r[0][0] + r[1][0] || 1), w / (r[3][0] + r[2][0] || 1), h / (r[0][1] + r[3][1] || 1), h / (r[1][1] + r[2][1] || 1));
    if (f < 1) for (const c of r) { c[0] *= f; c[1] *= f; } return r;
  }
  // adds a rectangle, rounded if it has corner radii, to the current path; d shrinks it
  function shape(g, x, y, w, h, r, d = 0) {
    x += d; y += d; w -= 2 * d; h -= 2 * d; if (w <= 0 || h <= 0) return;
    if (!r) { g.rect(x, y, w, h); return; }
    const c = r.map(([a, b]) => [Math.max(0, a - d), Math.max(0, b - d)]), el = (cx, cy, rx, ry, a0) => { if (rx > 0.01 && ry > 0.01) g.ellipse(cx, cy, rx, ry, 0, a0, a0 + Math.PI / 2); else g.lineTo(cx, cy); };
    g.moveTo(x + c[0][0], y); g.lineTo(x + w - c[1][0], y); el(x + w - c[1][0], y + c[1][1], c[1][0], c[1][1], -Math.PI / 2);
    g.lineTo(x + w, y + h - c[2][1]); el(x + w - c[2][0], y + h - c[2][1], c[2][0], c[2][1], 0);
    g.lineTo(x + c[3][0], y + h); el(x + c[3][0], y + h - c[3][1], c[3][0], c[3][1], Math.PI / 2);
    g.lineTo(x, y + c[0][1]); el(x + c[0][0], y + c[0][1], c[0][0], c[0][1], Math.PI); g.closePath();
  }
  const polyParse = memo((s) => { const m = /^polygon\((.*)\)$/.exec(s.trim()); if (!m) return null; const pts = splitTop(m[1], ','); if (!/[%a-oq-wyz(]/i.test(m[1].replace(/px/g, ''))) return { flat: pts.map((p) => p.trim().split(/\s+/).map(parseFloat)) }; return { fn: pts.map((p) => words(p.trim()).map((t) => P.val.length(t))) }; }, 2500);
  const pc = { pct: 0, em: 16, vw: 0, vh: 0 };
  function polygon(s, cs, w, h) { const p = polyParse(s); if (!p) return null; if (p.flat) return p.flat; pc.em = cs.fs; pc.vw = P.env.vw; pc.vh = P.env.vh; return p.fn.map(([fx, fy]) => { pc.pct = w; const x = fx(pc); pc.pct = h; return [x, fy(pc)]; }); }
  function trace(g, pts, dx = 0, dy = 0) { g.moveTo(pts[0][0] + dx, pts[0][1] + dy); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + dx, pts[i][1] + dy); g.closePath(); }

  const shadows = memo((s) => (s === 'none' ? [] : splitTop(s, ',').map((x) => { const t = words(x.trim()), inset = t.includes('inset'), nums = [], rest = []; for (const k of t) { if (k === 'inset') continue; if (/^[+-]?(\d|\.\d)/.test(k)) nums.push(parseFloat(k)); else rest.push(k); } return { inset, x: nums[0] || 0, y: nums[1] || 0, blur: nums[2] || 0, spread: nums[3] || 0, color: rest.join(' ') || 'currentColor' }; })));
  const dropShadow = memo((s) => { const m = /drop-shadow\((.*)\)/.exec(s); if (!m) return null; const t = words(m[1]), nums = [], rest = []; for (const k of t) (/^[+-]?(\d|\.\d)/.test(k) ? nums.push(parseFloat(k)) : rest.push(k)); return { x: nums[0] || 0, y: nums[1] || 0, color: rest.join(' ') || '#000' }; });

  // ---------- backgrounds ----------
  const gradient = memo((s) => {
    const m = /^(repeating-)?(linear|radial)-gradient\((.*)\)$/.exec(s.trim()); if (!m) return null; const args = splitTop(m[3], ',').map((x) => x.trim()), g = { rep: !!m[1], kind: m[2], angle: 180, at: ['50%', '50%'] };
    if (g.kind === 'linear') { const a = args[0]; if (/deg$/.test(a)) { g.angle = parseFloat(a); args.shift(); } else if (/^to /.test(a)) { g.angle = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 }[a] ?? 180; args.shift(); } }
    else if (/^(circle|ellipse|closest|farthest|at )/.test(args[0])) { const at = /at (.*)$/.exec(args[0]); if (at) g.at = words(at[1]); args.shift(); }
    g.stops = args.map((x) => { const t = words(x); return { c: t[0], p: t.slice(1) }; }); return g;
  });
  const tiles = new Map();
  function tile(src, size, k) { const key = src + '@' + size + '@' + k; let t = tiles.get(key); const im = P.images[src]; if (!im || !im.width) return null; if (!t || t.from !== im) { const w = Math.max(1, Math.round(size * k)), h = Math.max(1, Math.round((size * k * im.height) / im.width)); t = P.platform.createCanvas(w, h); const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); t.from = im; t.pat = null; tiles.set(key, t); } return t; }
  // fills the current path's box (x, y, w, h) with one background layer; the caller has already clipped
  function layer(g, img, size, cs, x, y, w, h) {
    if (img === 'none' || !img) return;
    const u = /^url\(["']?(.*?)["']?\)$/.exec(img);
    if (u) { const k = P.paint.k, sz = L(size.split(' ')[0], cs, w), im = P.images[u[1]]; if (!im) return; const t = tile(u[1], isNaN(sz) ? im.width : sz, k); if (!t) return; if (!t.pat) t.pat = g.createPattern(t, 'repeat'); g.save(); g.translate(x, y); g.scale(1 / k, 1 / k); g.fillStyle = t.pat; g.fillRect(0, 0, w * k, h * k); g.restore(); return; }
    const gr = gradient(img); if (!gr) return; const cur = cs.color;
    if (gr.kind === 'radial') {
      const cx = x + L(gr.at[0], cs, w), cy = y + L(gr.at[1] ?? '50%', cs, h), r = Math.max(Math.hypot(cx - x, cy - y), Math.hypot(x + w - cx, cy - y), Math.hypot(cx - x, y + h - cy), Math.hypot(x + w - cx, y + h - cy));
      const cg = g.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, c] of stops(gr, cs, r, cur)) cg.addColorStop(o, c); g.fillStyle = cg; g.fillRect(x, y, w, h); return;
    }
    const a = gr.angle * RAD, dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(w * dx) + Math.abs(h * dy), cx = x + w / 2, cy = y + h / 2;
    const lg = g.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
    for (const [o, c] of stops(gr, cs, len, cur)) lg.addColorStop(o, c); g.fillStyle = lg; g.fillRect(x, y, w, h);
  }
  function stops(gr, cs, len, cur) {
    const out = []; let last = 0;
    for (const s of gr.stops) { const c = col(s.c, cur); if (!s.p.length) out.push([null, c]); else for (const p of s.p) { let v = L(p, cs, len); if (isNaN(v)) v = 0; v = Math.max(last, v); last = v; out.push([v, c]); } }
    if (out[0][0] == null) out[0][0] = 0; if (out[out.length - 1][0] == null) out[out.length - 1][0] = Math.max(len, last);
    for (let i = 1; i < out.length; i++) if (out[i][0] == null) { let j = i; while (out[j][0] == null) j++; for (let k = i; k < j; k++) out[k][0] = out[i - 1][0] + ((out[j][0] - out[i - 1][0]) * (k - i + 1)) / (j - i + 1); }
    if (gr.rep) { const first = out[0][0], per = out[out.length - 1][0] - first; if (per > 0.01) { const all = []; for (let k = Math.floor(-first / per); k * per + first < len && all.length < 600; k++) for (const [p, c] of out) all.push([p + k * per, c]); return all.map(([p, c]) => [Math.max(0, Math.min(1, p / len)), c]); } }
    return out.map(([p, c]) => [Math.max(0, Math.min(1, len ? p / len : 0)), c]);
  }
  function background(g, cs, x, y, w, h) {
    const bc = cs['background-color']; if (bc !== 'transparent') { g.fillStyle = col(bc, cs.color); g.fillRect(x, y, w, h); }
    const im = cs['background-image']; if (im === 'none') return; const imgs = splitTop(im, ','), sizes = splitTop(cs['background-size'], ',');
    for (let i = imgs.length - 1; i >= 0; i--) layer(g, imgs[i].trim(), (sizes[i] ?? sizes[sizes.length - 1]).trim(), cs, x, y, w, h);
  }
  const hasBg = (cs) => cs['background-color'] !== 'transparent' || cs['background-image'] !== 'none';

  // ---------- movement ----------
  const tfParse = memo((s) => (s === 'none' || !s ? [] : [...s.matchAll(/([a-zA-Z]+)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map((m) => ({ f: m[1].toLowerCase(), a: splitTop(m[2], ',').flatMap((x) => words(x.trim())) }))));
  function tfEval(s, cs, b) { return tfParse(s).map(({ f, a }) => ({ f, v: a.map((x, i) => { const n = L(x, cs, f.startsWith('translate') ? (f === 'translatey' || i === 1 ? b.h : b.w) : 0); return isNaN(n) ? 0 : n; }) })); }
  function tfApply(g, list) {
    for (const { f, v } of list) {
      if (f === 'translate') g.translate(v[0], v[1] || 0); else if (f === 'translatex') g.translate(v[0], 0); else if (f === 'translatey') g.translate(0, v[0]);
      else if (f === 'rotate' || f === 'rotatez') g.rotate(v[0] * RAD); else if (f === 'scale') g.scale(v[0], v[1] ?? v[0]); else if (f === 'scalex') g.scale(v[0], 1); else if (f === 'scaley') g.scale(1, v[0]);
      else if (f === 'rotatex') g.scale(1, Math.cos(v[0] * RAD)); else if (f === 'rotatey') g.scale(Math.cos(v[0] * RAD), 1);
    }
  }
  const ident = (f, like) => ({ f, v: f.startsWith('scale') ? like.map(() => 1) : f === 'perspective' ? like.slice() : like.map(() => 0) });
  function tfMix(A, B, t) {
    if (!A.length) A = B.map((x) => ident(x.f, x.v)); if (!B.length) B = A.map((x) => ident(x.f, x.v));
    if (A.length < B.length && A.every((x, i) => x.f === B[i].f)) A = A.concat(B.slice(A.length).map((x) => ident(x.f, x.v))); if (B.length < A.length && B.every((x, i) => x.f === A[i].f)) B = B.concat(A.slice(B.length).map((x) => ident(x.f, x.v)));
    if (A.length !== B.length || A.some((x, i) => x.f !== B[i].f)) return t < 0.5 ? A : B;
    return A.map((x, i) => ({ f: x.f, v: x.v.map((a, k) => a + ((B[i].v[k] ?? a) - a) * t) }));
  }
  const ease = memo((s) => {
    const m = /cubic-bezier\(([^)]*)\)/.exec(s), p = m ? m[1].split(',').map(Number) : { linear: [0, 0, 1, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] }[s] || [0.25, 0.1, 0.25, 1], [x1, y1, x2, y2] = p;
    const bz = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (bz(x1, x2, mid) < x) lo = mid; else hi = mid; } return bz(y1, y2, (lo + hi) / 2); };
  });
  // where an animation has got to: { tf, alpha }, or null when it is not running
  function animate(a, cs, b, now) {
    if (!a || a.done) return null;
    if (!a.tr) { const fr = P.keyframes[a.name]; a.dur = P.val.time(cs['animation-duration']); a.delay = P.val.time(cs['animation-delay']); a.fill = cs['animation-fill-mode']; a.ease = ease(cs['animation-timing-function']); a.tr = { o: [], t: [] }; for (const f of fr) for (const [k, v] of f.decl) { if (k === 'opacity') a.tr.o.push([f.at, +v]); else if (k === 'transform') a.tr.t.push([f.at, P.style.subst(v, cs.vars)]); } }
    const t = now - a.t0 - a.delay; let p;
    if (t < 0) { if (a.fill !== 'both' && a.fill !== 'backwards') return null; p = 0; } else if (t >= a.dur) { a.done = true; return null; } else p = t / a.dur;
    P.paint.moving = true; const out = { tf: null, alpha: null };
    const seg = (tr, lo, hi) => { let i = 0; while (i < tr.length && tr[i][0] <= p) i++; const A = i ? tr[i - 1] : [0, lo], B = i < tr.length ? tr[i] : [1, hi]; const span = B[0] - A[0]; return [A[1], B[1], span > 0 ? a.ease((p - A[0]) / span) : 1]; };
    if (a.tr.o.length) { const [x, y, k] = seg(a.tr.o, +cs.opacity, +cs.opacity); out.alpha = x + (y - x) * k; }
    if (a.tr.t.length) { const [x, y, k] = seg(a.tr.t, cs.transform, cs.transform); out.tf = tfMix(tfEval(x, cs, b), tfEval(y, cs, b), k); }
    return out;
  }
  function origin(cs, b) { const t = words(cs['transform-origin']), kw = { left: '0%', top: '0%', center: '50%', right: '100%', bottom: '100%' }; return [L(kw[t[0]] || t[0], cs, b.w) || 0, L(kw[t[1]] || t[1] || '50%', cs, b.h) || 0]; }

  // ---------- text ----------
  const tshadow = memo((s) => { if (s === 'none') return null; const t = words(s), nums = [], rest = []; for (const k of t) (/^[+-]?(\d|\.\d)/.test(k) ? nums.push(parseFloat(k)) : rest.push(k)); return { x: nums[0] || 0, y: nums[1] || 0, color: rest.join(' ') }; });
  function lines(g, b) {
    for (const ln of b.lines) for (const r of ln.runs) {
      if (r.s === ' ') continue; const cs = r.cs; if (g.font !== cs.font) g.font = cs.font;
      const ls = cs['letter-spacing'] === 'normal' ? 0 : L(cs['letter-spacing'], cs, 0) || 0, sh = tshadow(cs['text-shadow']);
      const tab = P.layout.tabular(cs, r.s), cell = tab ? P.layout.tnum(cs) : 0;
      const put = (dx, dy) => { if (tab && !ls) { let x = r.x + dx; for (const part of r.s.split(/(\d+)/)) { if (!part) continue; if (/\d/.test(part)) for (const d of part) { g.fillText(d, x + (cell - P.layout.measure(cs.font, d)) / 2, ln.base + dy); x += cell; } else { g.fillText(part, x, ln.base + dy); x += P.layout.measure(cs.font, part); } } return; }
        if (!ls) { g.fillText(r.s, r.x + dx, ln.base + dy); return; } let x = r.x + dx; for (const ch of r.s) { g.fillText(ch, x, ln.base + dy); x += P.layout.measure(cs.font, ch) + ls; } };
      if (sh) { g.fillStyle = col(sh.color, cs.color); put(sh.x, sh.y); }
      g.fillStyle = col(cs.color); put(0, 0);
    }
  }

  // ---------- small vector pictures ----------
  const pathCmds = memo((d) => { const out = []; for (const m of d.matchAll(/([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g)) out.push([m[1], (m[2].match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number)]); return out; }, 600);
  function arcTo(g, x0, y0, rx, ry, phi, large, sweep, x, y) {   // an elliptical arc in the SVG form, as curves
    if (!rx || !ry) { g.lineTo(x, y); return; } rx = Math.abs(rx); ry = Math.abs(ry); const c = Math.cos(phi * RAD), s = Math.sin(phi * RAD), dx = (x0 - x) / 2, dy = (y0 - y) / 2, x1 = c * dx + s * dy, y1 = -s * dx + c * dy;
    const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1) / (rx * rx * y1 * y1 + ry * ry * x1 * x1))) * (large === sweep ? -1 : 1), cx1 = (q * rx * y1) / ry, cy1 = (-q * ry * x1) / rx, cx = c * cx1 - s * cy1 + (x0 + x) / 2, cy = s * cx1 + c * cy1 + (y0 + y) / 2;
    const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; }, t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry); let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry); if (!sweep && dt > 0) dt -= TAU; if (sweep && dt < 0) dt += TAU;
    g.ellipse(cx, cy, rx, ry, phi * RAD, t1, t1 + dt, !sweep);
  }
  function path(g, d) {
    let x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = '';
    for (const [c, a] of pathCmds(d)) {
      const rel = c === c.toLowerCase(), C = c.toUpperCase(), n = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[C];
      if (C === 'Z') { g.closePath(); x = sx; y = sy; last = C; continue; }
      for (let i = 0; i + n <= a.length; i += n) {
        const v = a.slice(i, i + n), X = (k) => v[k] + (rel ? x : 0), Y = (k) => v[k] + (rel ? y : 0);
        if (C === 'M') { if (i === 0) { x = X(0); y = Y(1); g.moveTo(x, y); sx = x; sy = y; } else { x = X(0); y = Y(1); g.lineTo(x, y); } }
        else if (C === 'L') { x = X(0); y = Y(1); g.lineTo(x, y); } else if (C === 'H') { x = X(0); g.lineTo(x, y); } else if (C === 'V') { y = Y(0); g.lineTo(x, y); }
        else if (C === 'C') { g.bezierCurveTo(X(0), Y(1), X(2), Y(3), X(4), Y(5)); px = X(2); py = Y(3); x = X(4); y = Y(5); }
        else if (C === 'S') { const cx = last === 'C' || last === 'S' ? 2 * x - px : x, cy = last === 'C' || last === 'S' ? 2 * y - py : y; g.bezierCurveTo(cx, cy, X(0), Y(1), X(2), Y(3)); px = X(0); py = Y(1); x = X(2); y = Y(3); }
        else if (C === 'Q') { g.quadraticCurveTo(X(0), Y(1), X(2), Y(3)); px = X(0); py = Y(1); x = X(2); y = Y(3); }
        else if (C === 'T') { const cx = last === 'Q' || last === 'T' ? 2 * x - px : x, cy = last === 'Q' || last === 'T' ? 2 * y - py : y; g.quadraticCurveTo(cx, cy, X(0), Y(1)); px = cx; py = cy; x = X(0); y = Y(1); }
        else if (C === 'A') { const ex = X(5), ey = Y(6); arcTo(g, x, y, v[0], v[1], v[2], !!v[3], !!v[4], ex, ey); x = ex; y = ey; }
        last = C;
      }
    }
  }
  function svg(g, n, b) {
    const vb = (n.attrs.viewbox || '').split(/[\s,]+/).map(Number), w = b.w - b.bl - b.br - b.pl - b.pr, h = b.h - b.bt - b.bb - b.pt - b.pb; g.save(); g.translate(b.bl + b.pl, b.bt + b.pt);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { const k = Math.min(w / vb[2], h / vb[3]); g.translate((w - vb[2] * k) / 2, (h - vb[3] * k) / 2); g.scale(k, k); g.translate(-vb[0], -vb[1]); }
    const base = { fill: n.cs.fill, stroke: n.cs.stroke, sw: n.cs['stroke-width'], cap: n.cs['stroke-linecap'], join: n.cs['stroke-linejoin'] }, defs = {};
    const find = (k) => { for (const c of k.kids) if (c.nodeType === 1) { if (c.attrs.id) defs[c.attrs.id] = c; find(c); } }; find(n);
    const own = (k, st) => { const s = { ...st }, c = k.cs, p = k.parent && k.parent.cs; if (c && p) { if (c.fill !== p.fill) s.fill = c.fill; if (c.stroke !== p.stroke) s.stroke = c.stroke; if (c['stroke-width'] !== p['stroke-width']) s.sw = c['stroke-width']; } const a = k.attrs; if (a.fill != null) s.fill = a.fill; if (a.stroke != null) s.stroke = a.stroke; if (a['stroke-width'] != null) s.sw = a['stroke-width']; if (a['stroke-linecap'] != null) s.cap = a['stroke-linecap']; if (a['stroke-linejoin'] != null) s.join = a['stroke-linejoin']; return s; };
    const paintOf = (v, bb) => { const u = /^url\(#(.+)\)$/.exec(v); if (!u) return col(v, n.cs.color); const d = defs[u[1]]; if (!d || d.tag !== 'radialgradient') return 'transparent'; const f = (k, def) => parseFloat(d.attrs[k] ?? def), gr = g.createRadialGradient(bb[0] + f('cx', 0.5) * bb[2], bb[1] + f('cy', 0.5) * bb[3], 0, bb[0] + f('cx', 0.5) * bb[2], bb[1] + f('cy', 0.5) * bb[3], f('r', 0.5) * bb[2]); for (const st of d.kids) if (st.nodeType === 1) { const c = rgba(st.attrs['stop-color'] || '#000'); gr.addColorStop(Math.max(0, Math.min(1, parseFloat(st.attrs.offset) || 0)), css([c[0], c[1], c[2], c[3] * parseFloat(st.attrs['stop-opacity'] ?? 1)])); } return gr; };
    const draw = (k, st) => {
      if (k.nodeType !== 1 || k.tag === 'defs') return; const s = own(k, st);
      if (k.tag === 'g') { g.save(); const t = /translate\(\s*([-\d.]+)[\s,]*([-\d.]+)?\s*\)/.exec(k.attrs.transform || ''); if (t) g.translate(+t[1], +(t[2] || 0)); for (const c of k.kids) draw(c, s); g.restore(); return; }
      let bb = null; g.beginPath();
      if (k.tag === 'path') { if (!k.attrs.d) return; path(g, k.attrs.d); bb = [0, 0, 1, 1]; } else if (k.tag === 'circle') { const cx = +k.attrs.cx || 0, cy = +k.attrs.cy || 0, r = +k.attrs.r || 0; g.arc(cx, cy, r, 0, TAU); bb = [cx - r, cy - r, 2 * r, 2 * r]; } else if (k.tag === 'rect') { g.rect(+k.attrs.x || 0, +k.attrs.y || 0, +k.attrs.width || 0, +k.attrs.height || 0); bb = [+k.attrs.x || 0, +k.attrs.y || 0, +k.attrs.width || 0, +k.attrs.height || 0]; } else return;
      if (s.fill && s.fill !== 'none') { g.fillStyle = paintOf(s.fill, bb); g.fill(); }
      if (s.stroke && s.stroke !== 'none') { g.strokeStyle = paintOf(s.stroke, bb); g.lineWidth = parseFloat(s.sw) || 1; g.lineCap = s.cap || 'butt'; g.lineJoin = s.join || 'miter'; g.stroke(); }
    };
    for (const k of n.kids) draw(k, own(n, base));
    g.restore();
  }

  // ---------- one box ----------
  const scratch = [];
  function sheet(depth, w, h) { let c = scratch[depth]; if (!c) c = scratch[depth] = P.platform.createCanvas(w, h); if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); return [c, x]; }
  let depth = 0, pinned = [], solo = null;   // boxes pinned to the window are drawn after the page, free of any clipping by what they sit inside
  const dash = (g, w, len) => { const d = (w >= 3 ? 2 : 3) * w; if (len > 0) { const n = Math.max(1, Math.round(len / (2 * d))); g.setLineDash([d, Math.max(1, (len - n * d) / n)]); } else g.setLineDash([d, d]); };
  function pseudoBox(cs, b) {   // where a ::before or ::after sits, measured from the border corner of its element
    const pw = b.w - b.bl - b.br, ph = b.h - b.bt - b.bb, l = L(cs.left, cs, pw), r = L(cs.right, cs, pw), t = L(cs.top, cs, ph), bo = L(cs.bottom, cs, ph), w0 = L(cs.width, cs, pw), h0 = L(cs.height, cs, ph);
    const w = !isNaN(w0) ? w0 : !isNaN(l) && !isNaN(r) ? pw - l - r : 0, h = !isNaN(h0) ? h0 : !isNaN(t) && !isNaN(bo) ? ph - t - bo : 0;
    return { x: b.bl + (!isNaN(l) ? l : !isNaN(r) ? pw - r - w : 0), y: b.bt + (!isNaN(t) ? t : !isNaN(bo) ? ph - bo - h : 0), w, h };
  }
  function pseudo(g, n, key, alpha, hole) {
    const cs = n.ps[key], q = pseudoBox(cs, n.box); if (q.w <= 0 || q.h <= 0) return; g.save(); g.translate(q.x, q.y);
    const a = alpha * +cs.opacity; g.globalAlpha = a;
    if (cs.rotate !== 'none') { g.translate(q.w / 2, q.h / 2); g.rotate(parseFloat(cs.rotate) * RAD); g.translate(-q.w / 2, -q.h / 2); }
    const cp = cs['clip-path'] !== 'none' ? polygon(cs['clip-path'], cs, q.w, q.h) : null;
    g.beginPath(); if (cp) trace(g, cp); else shape(g, 0, 0, q.w, q.h, radii(cs, q.w, q.h));
    if (hole) { trace(g, hole); g.clip('evenodd'); } else g.clip();
    background(g, cs, 0, 0, q.w, q.h); g.restore();
  }
  function decor(g, n, cs, b, r) {
    const sh = cs['box-shadow'] === 'none' ? null : shadows(cs['box-shadow']);
    if (sh) for (let i = sh.length - 1; i >= 0; i--) { const s = sh[i]; if (s.inset) continue; g.fillStyle = col(s.color, cs.color); g.beginPath(); shape(g, s.x, s.y, b.w, b.h, r, -s.spread); g.fill(); }
    if (hasBg(cs)) { g.save(); g.beginPath(); shape(g, 0, 0, b.w, b.h, r); g.clip(); background(g, cs, 0, 0, b.w, b.h); g.restore(); }
    if (sh && sh.some((s) => s.inset)) { g.save(); g.beginPath(); shape(g, 0, 0, b.w, b.h, r); g.clip(); for (let i = sh.length - 1; i >= 0; i--) { const s = sh[i]; if (!s.inset) continue; g.fillStyle = col(s.color, cs.color); g.beginPath(); g.rect(-20, -20, b.w + 40, b.h + 40); shape(g, s.x, s.y, b.w, b.h, r, s.spread); g.fill('evenodd'); } g.restore(); }
    if (b.bt || b.br || b.bb || b.bl) {
      const side = (k, w, x0, y0, x1, y1) => { if (!w) return; const st = cs[`border-${k}-style`], c = col(cs[`border-${k}-color`], cs.color); if (c === 'rgba(0,0,0,0)' || cs[`border-${k}-color`] === 'transparent') return; g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; if (st === 'dashed') dash(g, w, Math.hypot(x1 - x0, y1 - y0)); else g.setLineDash([]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); };
      if (r && b.bt === b.br && b.bt === b.bb && b.bt === b.bl && cs['border-top-style'] === 'solid') { if (cs['border-top-color'] !== 'transparent') { g.strokeStyle = col(cs['border-top-color'], cs.color); g.lineWidth = b.bt; g.beginPath(); shape(g, 0, 0, b.w, b.h, r, b.bt / 2); g.stroke(); } }
      else { const wt = b.col ? b.col.top : b.bt, wb = b.col ? b.col.bottom : b.bb; side('top', wt, 0, b.col ? 0 : wt / 2, b.w, b.col ? 0 : wt / 2); side('bottom', wb, 0, b.col ? b.h : b.h - wb / 2, b.w, b.col ? b.h : b.h - wb / 2); side('left', b.bl, b.bl / 2, 0, b.bl / 2, b.h); side('right', b.br, b.w - b.br / 2, 0, b.w - b.br / 2, b.h); }
    }
  }
  // ----- kept pictures -----
  // A part of the page that is not changing (a research card, a row of buttons) is drawn once onto its own small
  // canvas and then stamped on the screen each frame. plan() says whether a part can be kept: nothing in it may
  // draw itself afresh each frame (a game canvas, a text field, a scrolling area).
  const kept = new Map(), spare = [], PAD = 40, MAXPX = 24e6; let making = null, keptPx = 0, frameN = 0;
  function plan(n) {
    if (n._planAt === P.laid) return n._plan;
    const b = n.box, cs = n.cs, p = { ok: true, count: 1 + (n.ps ? 4 : 0) + (n.tag === 'svg' ? n.kids.length : 0), x0: 0, y0: 0, x1: b.w, y1: b.h };
    if (n.tag === 'canvas' || n.tag === 'input' || n.tag === 'select' || b.fixed || n._modal || cs.visibility === 'hidden' || /auto|scroll/.test(cs['overflow-x'] + cs['overflow-y'])) p.ok = false;
    else if (b.items) for (const it of b.items) {
      const q = it.box; if (!q) continue;
      if (it.anon) { p.count++; p.x0 = Math.min(p.x0, q.x); p.y0 = Math.min(p.y0, q.y); p.x1 = Math.max(p.x1, q.x + q.w); p.y1 = Math.max(p.y1, q.y + q.h); continue; }
      const c = plan(it); if (!c.ok) { p.ok = false; break; }
      p.count += c.count; p.x0 = Math.min(p.x0, q.x + c.x0); p.y0 = Math.min(p.y0, q.y + c.y0); p.x1 = Math.max(p.x1, q.x + c.x1); p.y1 = Math.max(p.y1, q.y + c.y1);
    }
    n._planAt = P.laid; return (n._plan = p);
  }
  const fresh = (n, e) => { if ((n._pv || 0) > e.stamp) return false; for (let a = n; a; a = a.parent) if ((a._sv || 0) > e.stamp) return false; return true; };
  // Draws n from its kept picture, making or renewing the picture first if need be. False: draw it the usual way.
  function keep(n, g, A, b) {
    const p = plan(n); if (!p.ok || p.count < 6) return false;
    const E = P.events, k = P.paint.k, m = g.getTransform();
    if (m.b || m.c || Math.abs(m.a - k) > 1e-6 || Math.abs(m.d - k) > 1e-6) return false;
    if ((E.hover && n.contains(E.hover)) || (E.down && E.down.t && n.contains(E.down.t)) || (P._active && P._active !== P.document.body && n.contains(P._active))) return false;
    const dx = m.e + b.x * k, dy = m.f + b.y * k, ix = Math.floor(dx + 1e-6), iy = Math.floor(dy + 1e-6), fx = Math.max(0, dx - ix), fy = Math.max(0, dy - iy);   // the picture is made at the same part-pixel offset, so text lands on the same pixels
    const ox = Math.ceil((PAD - p.x0) * k), oy = Math.ceil((PAD - p.y0) * k), W = ox + Math.ceil((p.x1 + PAD) * k) + 1, H = oy + Math.ceil((p.y1 + PAD) * k) + 1;
    let e = kept.get(n);
    if (e && e.hold > P.paint.now) return false;
    if (!e || e.W !== W || e.H !== H || Math.abs(e.fx - fx) > 1e-4 || Math.abs(e.fy - fy) > 1e-4 || e.k !== k || !fresh(n, e)) {
      if (W > 4096 || H > 4096 || W * H > 4e6 || keptPx + (e ? 0 : W * H) > MAXPX) return false;
      if (!e) { e = { c: spare.pop() || P.platform.createCanvas(W, H), W: 0, H: 0 }; kept.set(n, e); keptPx += W * H; } else keptPx += W * H - e.W * e.H;
      const c = e.c; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
      x.setTransform(k, 0, 0, k, ox + fx - b.x * k, oy + fy - b.y * k); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.setLineDash([]);
      const was = P.paint.moving, stamp = P.stamp; P.paint.moving = false; making = n; try { box(n, x, 1); } finally { making = null; }
      const mv = P.paint.moving; P.paint.moving = was || mv;
      Object.assign(e, { W, H, fx, fy, k, stamp: mv ? -1 : stamp, hold: mv ? P.paint.now + 400 : 0 });   // something in it is moving: use this picture once, then draw directly for a while
    }
    e.used = frameN;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = A; g.imageSmoothingEnabled = false; g.drawImage(e.c, 0, 0, W, H, ix - ox, iy - oy, W, H); g.restore();
    return true;
  }
  // pictures not used for a while give their canvas back
  function sweep() { frameN++; if (frameN % 30) return; for (const [n, e] of kept) if (e.used < frameN - 45) { kept.delete(n); keptPx -= e.W * e.H; if (spare.length < 80) spare.push(e.c); } }

  function box(n, g, A) {
    const b = n.box; if (!b) return;
    if (n.anon) { if (b.lines) { g.save(); g.translate(b.x, b.y); lines(g, b); g.restore(); } return; }
    const cs = n.cs; if (cs.visibility === 'hidden') return;
    if (b.fixed && n !== solo && (n._modal || !solo)) { if (!n._modal) pinned.push(n); return; }   // one pinned inside another stays where it is
    const E = P.events, now = P.paint.now, an = animate(n._anim, cs, b, now);
    let alpha = A * (an && an.alpha != null ? an.alpha : +cs.opacity); if (alpha <= 0.004) return;
    let mine = false;
    if (!making && P.paint.keep) { if (!an && cs.transform === 'none' && cs.rotate === 'none' && keep(n, g, A, b)) return; if (n._plan && n._plan.ok && n._plan.count >= 6) { making = n; mine = true; } }   // drawn directly (it is under the pointer, say): no pictures of its parts either
    const PR = P.paint.prof, t0 = PR ? performance.now() : 0;
    try { boxNow(n, g, A, b, cs, E, now, an, alpha); } finally { if (mine) making = null; if (PR) { const key = n.tag + (n.id ? '#' + n.id : '') + (n.className ? '.' + String(n.className).split(' ')[0] : ''); const r = PR[key] || (PR[key] = [0, 0]); r[0] += performance.now() - t0; r[1]++; } }
  }
  function boxNow(n, g, A, b, cs, E, now, an, alpha) {
    g.save();
    if (b.fixed) { const k = P.paint.k; g.setTransform(k, 0, 0, k, 0, 0); g.translate(b.fx, b.fy); } else g.translate(b.x, b.y);
    const btn = n.tag === 'button', live = btn && !n.disabled && cs.filter !== 'none', over = live && E.hover && n.contains(E.hover), press = over && E.down && E.down.t && n.contains(E.down.t);
    const tf = an && an.tf ? an.tf : cs.transform !== 'none' ? tfEval(cs.transform, cs, b) : null, rot = cs.rotate !== 'none' ? parseFloat(cs.rotate) : 0;
    if (tf || rot) { const [ox, oy] = origin(cs, b); g.translate(ox, oy); if (rot) g.rotate(rot * RAD); if (tf) tfApply(g, tf); g.translate(-ox, -oy); }
    if (press) g.translate(1, 2); else if (over) g.translate(-0.5, -1);
    const ds = cs.filter !== 'none' ? dropShadow(cs.filter) : null, skin = n.ps && n.ps.before && n.ps.before['clip-path'] !== 'none';
    // a shadow that follows the drawn shape, or a fade of a whole sheet, needs the box drawn on its own sheet first
    if ((ds && !skin && !(btn && !n.ps)) || (alpha < 0.996 && an && an.alpha != null && b.items && b.items.length > 1 && b.w * b.h < 6e6)) {
      const k = P.paint.k, pad = 24, w = Math.ceil((b.w + pad * 2) * k), h = Math.ceil((b.h + pad * 2) * k), [c, x] = sheet(depth * 2, w, h); depth++;
      x.setTransform(k, 0, 0, k, pad * k, pad * k); x.textBaseline = 'alphabetic'; inner(n, x, 1, cs, b, null, false, false); depth--;
      g.globalAlpha = alpha; g.imageSmoothingEnabled = true;
      if (ds) { const [c2, x2] = sheet(depth * 2 + 1, w, h); x2.drawImage(c, 0, 0, w, h, 0, 0, w, h); x2.globalCompositeOperation = 'source-in'; x2.fillStyle = col(ds.color, cs.color); x2.fillRect(0, 0, w, h); g.drawImage(c2, 0, 0, w, h, -pad + ds.x, -pad + ds.y, w / k, h / k); }
      g.drawImage(c, 0, 0, w, h, -pad, -pad, w / k, h / k); g.restore(); return;
    }
    g.globalAlpha = alpha; inner(n, g, alpha, cs, b, ds, over, press); g.restore();
  }
  function inner(n, g, alpha, cs, b, ds, over, press) {
    const r = radii(cs, b.w, b.h), E = P.events, now = P.paint.now;
    const cp = cs['clip-path'] !== 'none' ? polygon(cs['clip-path'], cs, b.w, b.h) : null; if (cp) { g.beginPath(); trace(g, cp); g.clip(); }
    decor(g, n, cs, b, r);
    // a torn strip: its shadow, the pale core of the paper, then the colored face
    const ps = n.ps;
    if (ps && (ps.before || ps.after)) {
      const bf = ps.before && +(ps.before['z-index'] === 'auto' ? 0 : ps.before['z-index']) < 0 ? ps.before : null, af = ps.after && +(ps.after['z-index'] === 'auto' ? 0 : ps.after['z-index']) < 0 ? ps.after : null;
      const qb = bf && pseudoBox(bf, b), tear = bf && bf['clip-path'] !== 'none' ? polygon(bf['clip-path'], bf, qb.w, qb.h) : null, qa = af && pseudoBox(af, b), face = af && af['clip-path'] !== 'none' ? polygon(af['clip-path'], af, qa.w, qa.h) : null;
      if (ds && bf && !press) { const m = over ? 5 / 3 : 1; g.fillStyle = col(ds.color, cs.color); g.beginPath(); if (tear) trace(g, tear, qb.x + ds.x * m, qb.y + ds.y * m); else g.rect(qb.x + ds.x * m, qb.y + ds.y * m, qb.w, qb.h); g.fill(); }
      if (bf) pseudo(g, n, 'before', alpha, tear && face ? face : null); if (af) pseudo(g, n, 'after', alpha, null);
    }
    const clip = (cs['overflow-x'] !== 'visible' || cs['overflow-y'] !== 'visible') && n.tag !== 'body' && n.tag !== 'html', ctl = n.tag === 'input' || n.tag === 'select';
    g.save();
    if (clip || ctl) { g.beginPath(); shape(g, b.bl, b.bt, b.w - b.bl - b.br, b.h - b.bt - b.bb, r ? r.map(([x, y]) => [Math.max(0, x - b.bl), Math.max(0, y - b.bt)]) : null); g.clip(); if (n.scrollX || n.scrollY) g.translate(-n.scrollX, -n.scrollY); }
    if (n.tag === 'canvas') { const c = n._cv; if (c && c.width && c.height) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, b.bl + b.pl, b.bt + b.pt, b.w - b.bl - b.br - b.pl - b.pr, b.h - b.bt - b.bb - b.pt - b.pb); } }
    else if (n.tag === 'svg') svg(g, n, b);
    else {
      if (n.tag === 'input') field(g, n, b, cs, now);
      else if (b.lines) lines(g, b);
      if (n.tag === 'select') { const x = b.w - b.br - 15, y = b.h / 2; g.strokeStyle = col(cs.color); g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 4, y - 2); g.lineTo(x, y + 2.5); g.lineTo(x + 4, y - 2); g.stroke(); }
      if (n.tag === 'summary' && b.lines && b.lines[0]) { const ln = b.lines[0], open = n.parent && 'open' in n.parent.attrs, s = cs.fs * 0.3, cx = b.bl + b.pl + cs.fs * 0.36, cy = ln.base - cs.fs * 0.3; g.fillStyle = col(cs.color); g.beginPath(); if (open) { g.moveTo(cx - s, cy - s * 0.6); g.lineTo(cx + s, cy - s * 0.6); g.lineTo(cx, cy + s * 0.9); } else { g.moveTo(cx - s * 0.6, cy - s); g.lineTo(cx + s * 0.9, cy); g.lineTo(cx - s * 0.6, cy + s); } g.fill(); }
      const its = b.items;
      if (its && its.length) {
        let later = null;
        for (const it of its) { if (!it.box) continue; if (!it.anon && (it.cs.position !== 'static' || it._modal)) { if (!it._modal) (later || (later = [])).push(it); continue; } box(it, g, alpha); g.globalAlpha = alpha; }
        if (later) { if (later.some((it) => it.cs['z-index'] !== 'auto')) later = later.map((it, i) => [it, +it.cs['z-index'] || 0, i]).sort((p, q) => p[1] - q[1] || p[2] - q[2]).map((p) => p[0]); for (const it of later) { box(it, g, alpha); g.globalAlpha = alpha; } }
      }
    }
    g.restore();
    if (ps) for (const key of ['before', 'after']) if (ps[key] && !(+(ps[key]['z-index'] === 'auto' ? 0 : ps[key]['z-index']) < 0)) pseudo(g, n, key, alpha, null);
    b.bars = null;
    if (clip) bars(g, n, b, cs);
    if (cs['outline-style'] !== 'none') { const w = L(cs['outline-width'], cs, 0) || 0, off = L(cs['outline-offset'], cs, 0) || 0; if (w > 0) { g.strokeStyle = col(cs['outline-color'], cs.color); g.lineWidth = w; g.lineCap = 'butt'; const d = -off + w / 2; if (cs['outline-style'] === 'dashed') dash(g, w, 0); g.beginPath(); shape(g, 0, 0, b.w, b.h, r, d); g.stroke(); g.setLineDash([]); } }
    if (E.keyFocus && P._active === n) { g.strokeStyle = '#ffb545'; g.lineWidth = 3; g.setLineDash([]); g.beginPath(); shape(g, 0, 0, b.w, b.h, r, -3.5); g.stroke(); }
  }
  function bars(g, n, b, cs) {
    const cw = b.w - b.bl - b.br, ch = b.h - b.bt - b.bb, c = cs.vars['--line'] || 'rgba(120,120,120,.6)', out = [];
    if (/auto|scroll/.test(cs['overflow-y']) && (b.sh || 0) > ch + 1) { const tr = ch - 6, th = Math.max(28, (tr * ch) / b.sh), y = b.bt + 3 + ((tr - th) * n.scrollY) / (b.sh - ch); out.push({ v: true, x: b.w - b.br - 9, y, w: 6, h: th, k: (b.sh - ch) / Math.max(1, tr - th) }); }
    if (/auto|scroll/.test(cs['overflow-x']) && (b.sw || 0) > cw + 1) { const tr = cw - 6, tw = Math.max(28, (tr * cw) / b.sw), x = b.bl + 3 + ((tr - tw) * n.scrollX) / (b.sw - cw); out.push({ v: false, x, y: b.h - b.bb - 9, w: tw, h: 6, k: (b.sw - cw) / Math.max(1, tr - tw) }); }
    if (!out.length) return; b.bars = out; g.fillStyle = col(c);
    for (const q of out) { g.beginPath(); shape(g, q.x, q.y, q.w, q.h, [[3, 3], [3, 3], [3, 3], [3, 3]]); g.fill(); }
  }
  function field(g, n, b, cs, now) {   // a text field: its text kept in view, and a caret while it has the keyboard
    const v = n.value, x0 = b.bl + b.pl, cw = b.w - b.bl - b.br - b.pl - b.pr, focus = P._active === n, base = b.baseline;
    g.save(); g.beginPath(); g.rect(x0, b.bt, cw, b.h - b.bt - b.bb); g.clip(); if (g.font !== cs.font) g.font = cs.font;
    const cx = P.layout.measure(cs.font, v.slice(0, n._caret ?? v.length)); let sc = n._scroll || 0; if (!focus) sc = 0; else { if (cx - sc > cw - 2) sc = cx - cw + 2; if (cx - sc < 0) sc = cx; } n._scroll = sc;
    if (v) { g.fillStyle = col(cs.color); g.fillText(v, x0 - sc, base); } else if (n.attrs.placeholder) { g.fillStyle = col(n.ps && n.ps.placeholder ? n.ps.placeholder.color : cs.color); g.fillText(n.attrs.placeholder, x0, base); }
    if (focus && Math.floor((now - (n._blink || 0)) / 530) % 2 === 0) { g.fillStyle = col(cs.color); g.fillRect(x0 + cx - sc, base - cs.fs * 0.82, 1.4, cs.fs * 1.05); }
    if (focus) P.paint.moving = true; g.restore();
  }

  // ---------- things that float above the page ----------
  const theme = () => { const v = P.document.documentElement.cs ? P.document.documentElement.cs.vars : {}; return { soft: v['--soft'] || '#fffaf0', ink: v['--ink'] || '#2d2440', shade: v['--shade'] || 'rgba(58,38,30,.3)', sel: v['--sel'] || '#ffdc85', under: v['--under'] || '#c9a878', bg: v['--bg'] || '#f6eedb', mute: v['--mute'] || '#665b6b' }; };
  function popup(g) {
    const p = P.events.popup; if (!p) return; const t = theme(), cs = p.el.cs;
    g.fillStyle = t.shade; g.fillRect(p.x + 4, p.y + 6, p.w, p.h); g.fillStyle = t.under; g.fillRect(p.x + 2, p.y + 3, p.w, p.h); g.fillStyle = t.soft; g.fillRect(p.x, p.y, p.w, p.h);
    g.font = cs.font; p.opts.forEach((o, i) => { const y = p.y + 4 + i * p.rowH; if (i === p.hover) { g.fillStyle = t.sel; g.fillRect(p.x + 3, y, p.w - 6, p.rowH); } g.fillStyle = t.ink; g.fillText(o.textContent, p.x + 13, y + p.rowH / 2 + cs.fs * 0.32); if (i === p.el.selectedIndex) { g.strokeStyle = t.ink; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x + p.w - 24, y + p.rowH / 2); g.lineTo(p.x + p.w - 20, y + p.rowH / 2 + 4); g.lineTo(p.x + p.w - 13, y + p.rowH / 2 - 5); g.stroke(); } });
  }
  function tip(g) {
    const q = P.events.tip; if (!q || !q.el.isConnected) return; const t = theme(), font = '500 14px "Alegreya Sans","Segoe UI",sans-serif', maxW = 300, wds = q.text.split(/\s+/), rows = []; let cur = '';
    for (const w of wds) { const next = cur ? cur + ' ' + w : w; if (cur && P.layout.measure(font, next) > maxW) { rows.push(cur); cur = w; } else cur = next; } if (cur) rows.push(cur);
    const w = Math.max(...rows.map((r) => P.layout.measure(font, r))) + 20, h = rows.length * 19 + 12; let x = Math.min(P.env.vw - w - 8, q.x + 12), y = q.y + 22; if (y + h > P.env.vh - 6) y = q.y - h - 10; x = Math.max(6, x);
    g.fillStyle = t.shade; g.fillRect(x + 3, y + 4, w, h); g.fillStyle = t.soft; g.fillRect(x, y, w, h); g.fillStyle = t.ink; g.font = font; rows.forEach((r, i) => g.fillText(r, x + 10, y + 20 + i * 19));
  }

  function frame(t) {
    const pf = P.platform, cv = pf.screen, k = pf.dpr(), W = Math.max(1, Math.round(P.env.vw * k)), H = Math.max(1, Math.round(P.env.vh * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'); P.paint.k = k; P.paint.now = P.now(); P.paint.moving = false; depth = 0;
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.setLineDash([]);
    const html = P.document.documentElement; if (!html.box) return;
    const z = (list) => list.map((n) => [n, +n.cs['z-index'] || 0, n.box.ord]).sort((p, q) => p[1] - q[1] || p[2] - q[2]).map((p) => p[0]);
    const lift = (n) => { solo = n; g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; box(n, g, 1); solo = null; };
    pinned = []; solo = null; box(html, g, 1);
    const shown = z(pinned); for (const n of shown) lift(n);
    P.paint.pinned = shown;
    for (const d of P.modals) {
      if (!d.box) continue; const bk = d.ps && d.ps.backdrop;
      if (bk) { const a = animate(d._panim && d._panim.backdrop, bk, d.box, P.paint.now); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = a && a.alpha != null ? a.alpha : 1; g.fillStyle = col(bk['background-color']); g.fillRect(0, 0, P.env.vw, P.env.vh); g.globalAlpha = 1; }
      lift(d);
    }
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; popup(g); tip(g); sweep();
  }
  P.paint = { frame, k: 1, now: 0, moving: false, pinned: [], keep: true, kept };
})(typeof globalThis !== 'undefined' ? globalThis : window);
