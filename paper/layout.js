// Paper: layout. Works out the size and place of every box and every line of text, following the stylesheet:
// stacked blocks, lines of text, flex rows and columns, grids, tables, and panels pinned to the window.
// A box is { x, y, w, h } of the border edge, measured from the border edge of the nearest boxed ancestor.
(function (root) {
  const P = root.Paper;
  const MARK = 1.0;   // the room a details arrow takes, in ems
  let ord = 0;   // counts boxes in page order
  let env = { vw: 0, vh: 0 }, pass = 0, mctx = null, posStack = [], fixedQ = [];
  const lc = { pct: 0, em: 16, vw: 0, vh: 0 };
  lc.chOf = (cs) => measure(cs.font, '0');
  const px = (cs, k, pct) => { const v = cs[k]; if (v === '0' || v === '0px') return 0; const f = P.val.length(v); if (typeof f !== 'function') return NaN; lc.pct = pct; lc.em = cs.fs; lc.cs = cs; lc.vw = env.vw; lc.vh = env.vh; return f(lc); };
  const pxv = (v, cs, pct) => { const f = P.val.length(v); if (typeof f !== 'function') return NaN; lc.pct = pct; lc.em = cs.fs; lc.cs = cs; lc.vw = env.vw; lc.vh = env.vh; return f(lc); };
  const or0 = (v) => (isNaN(v) ? 0 : v);
  const isEl = (n) => n.nodeType === 1, isRepl = (n) => n.tag === 'canvas' || n.tag === 'svg', isCtl = (n) => n.tag === 'input' || n.tag === 'select';
  const outFlow = (cs) => cs.position === 'absolute' || cs.position === 'fixed' || cs.float !== 'none';
  const inlineLevel = (n) => n.nodeType === 3 || (!n.anon && /^inline/.test(n.cs.display));
  const blank = (t) => !/[^ \t\n\r\f]/.test(t.data);

  // ---------- text ----------
  const widths = new Map(), fonts = new Map();
  function measure(font, s) { const k = font + '\n' + s; let w = widths.get(k); if (w === undefined) { if (widths.size > 60000) widths.clear(); if (mctx.font !== font) mctx.font = font; w = mctx.measureText(s).width; widths.set(k, w); } return w; }
  function metrics(cs) {
    let m = fonts.get(cs.font);
    if (!m) { mctx.font = cs.font; const t = mctx.measureText('Hxgp'); let a = t.fontBoundingBoxAscent, d = t.fontBoundingBoxDescent; if (!(a > 0)) { a = cs.fs * 0.9; d = cs.fs * 0.27; } a = Math.round(a); d = Math.round(d);   // whole pixels, and the spare line height split with the odd part below: this is how Chrome places a line of text
      m = { a, d, k: (a + d) / cs.fs }; fonts.set(cs.font, m); }
    return m;
  }
  function lineH(cs, m) { const v = cs['line-height']; if (v === 'normal') return m.a + m.d; if (v.endsWith('px')) return parseFloat(v); return parseFloat(v) * cs.fs; }
  const upper = (cs, s) => (cs['text-transform'] === 'uppercase' ? s.toUpperCase() : s);
  const spacing = (cs) => (cs['letter-spacing'] === 'normal' ? 0 : or0(px(cs, 'letter-spacing', 0)));
  // Digits set to line up in columns: every digit takes one cell. The game's face, Alegreya Sans, makes that cell 0.475 em.
  const cells = new Map();
  function tnum(cs) { let c = cells.get(cs.font); if (c === undefined) { let lo = 1e9, hi = 0; for (const d of '0123456789') { const w = measure(cs.font, d); lo = Math.min(lo, w); hi = Math.max(hi, w); } c = hi - lo < 0.01 ? hi : cs.fs * 0.475; cells.set(cs.font, c); } return c; }
  const tabular = (cs, s) => cs['font-variant-numeric'] === 'tabular-nums' && /\d/.test(s);
  const textW = (cs, s) => { if (!tabular(cs, s)) return measure(cs.font, s); let w = 0; for (const part of s.split(/(\d+)/)) if (part) w += /\d/.test(part) ? part.length * tnum(cs) : measure(cs.font, part); return w; };
  const wordW = (cs, s) => { const ls = spacing(cs); return textW(cs, s) + (ls ? ls * s.length : 0); };

  // ---------- boxes ----------
  // a border's width, in whole screen pixels as a browser draws it (1.5px is 1px on an ordinary screen)
  function bwOf(cs, side) { if (cs[`border-${side}-style`] === 'none') return 0; const v = or0(px(cs, `border-${side}-width`, 0)), k = env.k || 1; return v <= 0 ? 0 : Math.max(1, Math.floor(v * k + 1e-6)) / k; }
  function newBox(n, cbw) {
    const cs = n.cs, b = { w: 0, h: 0, x: 0, y: 0, ax: 0, ay: 0, items: null, lines: null, abs: null };
    const m = (k) => { const v = cs[k]; if (v === 'auto') { b['am' + k[7]] = true; return 0; } return or0(px(cs, k, cbw)); };
    b.mt = m('margin-top'); b.mr = m('margin-right'); b.mb = m('margin-bottom'); b.ml = m('margin-left');
    b.pt = or0(px(cs, 'padding-top', cbw)); b.pr = or0(px(cs, 'padding-right', cbw)); b.pb = or0(px(cs, 'padding-bottom', cbw)); b.pl = or0(px(cs, 'padding-left', cbw));
    b.bt = bwOf(cs, 'top'); b.br = bwOf(cs, 'right'); b.bb = bwOf(cs, 'bottom'); b.bl = bwOf(cs, 'left');
    n.box = b; return b;
  }
  const hx = (b) => b.pl + b.pr + b.bl + b.br, vx = (b) => b.pt + b.pb + b.bt + b.bb;
  function clampW(cs, w, cbw) { const mx = px(cs, 'max-width', cbw), mn = px(cs, 'min-width', cbw); if (!isNaN(mx)) w = Math.min(w, mx); if (!isNaN(mn)) w = Math.max(w, mn); return Math.max(0, w); }
  function clampH(cs, h, cbh) { const mx = px(cs, 'max-height', cbh), mn = px(cs, 'min-height', cbh); if (!isNaN(mx)) h = Math.min(h, mx); if (!isNaN(mn)) h = Math.max(h, mn); return Math.max(0, h); }
  function intrinsicSize(n) { if (n.tag === 'canvas') return [n.width, n.height]; const vb = (n.attrs.viewbox || '').split(/[\s,]+/).map(Number); return vb.length === 4 ? [vb[2], vb[3]] : [300, 150]; }
  function replSize(n, cbw, cbh, o) {
    const cs = n.cs, [iw, ih] = intrinsicSize(n), bw = (k) => bwOf(cs, k), pd = (k) => or0(px(cs, 'padding-' + k, cbw)), fx = bw('left') + bw('right') + pd('left') + pd('right'), fy = bw('top') + bw('bottom') + pd('top') + pd('bottom'); let w = o.w ?? px(cs, 'width', cbw), h = o.h ?? px(cs, 'height', cbh);   // the picture keeps its shape inside the border and padding
    if (isNaN(w) && isNaN(h)) { w = iw + fx; h = ih + fy; } else if (isNaN(h)) h = (iw ? ((w - fx) * ih) / iw : ih) + fy; else if (isNaN(w)) w = (ih ? ((h - fy) * iw) / ih : iw) + fx;
    return [clampW(cs, w, cbw), clampH(cs, h, cbh)];
  }

  // the children that take part in layout, in order
  function kidsOf(n) {
    if (n.anon) return n.kids;
    const open = n.tag !== 'details' || 'open' in n.attrs, out = [];
    for (const k of n.kids) { if (k.nodeType === 3) { if (open) out.push(k); } else if (k.nodeType === 1 && k.cs && k.cs.display !== 'none' && (open || k.tag === 'summary')) out.push(k); }
    return out;
  }
  // children of a flex or grid container: every element is an item, and loose text is wrapped in one
  function itemsOf(n, b) {
    const out = []; let run = null;
    for (const k of kidsOf(n)) {
      if (k.nodeType === 3) { if (blank(k)) continue; if (!run) { run = { anon: true, cs: anonCs(n.cs), kids: [], box: null, parent: n }; out.push(run); b.items.push(run); } run.kids.push(k); continue; }
      run = null; b.items.push(k); if (outFlow(k.cs)) queueAbs(k, n); else out.push(k);
    }
    return out;
  }
  const anonCache = new WeakMap();
  function anonCs(pcs) { let c = anonCache.get(pcs); if (!c) { c = Object.create(P.style.DEF); for (const k in pcs) if (Object.prototype.hasOwnProperty.call(pcs, k) && (P.style.INHERITS.has(k) || k === 'fs' || k === 'font' || k === 'vars')) c[k] = pcs[k]; c.display = 'block'; anonCache.set(pcs, c); } return c; }

  // ---------- one node ----------
  // cbw, cbh: the width and height it is laid out inside (cbh is NaN when not known yet).
  // o.w, o.h: a size chosen by the parent; o.fit: be as narrow as the content allows.
  function layoutNode(n, cbw, cbh, o = {}) {
    const cs = n.cs, b = newBox(n, cbw), el = !n.anon, repl = el && isRepl(n);
    if (o.edge) { b.col = { top: o.edge[2], bottom: o.edge[3] }; b.bt = o.edge[0]; b.bb = o.edge[1]; }   // a table cell that shares its row lines with its neighbors
    let w, h, defH;
    if (repl) { [w, h] = replSize(n, cbw, cbh, o); b.w = w; b.h = h; b.items = []; return b; }
    if (o.w != null) w = o.w;
    else {
      const cw = cs.width === 'fit-content' || cs.width === 'max-content' ? NaN : px(cs, 'width', cbw);
      if (!isNaN(cw)) w = cw; else if (o.fit || cs.width === 'fit-content') w = Math.min(maxContent(n), Math.max(0, cbw - b.ml - b.mr)); else if (cs.width === 'max-content') w = maxContent(n); else w = Math.max(0, cbw - b.ml - b.mr);
      w = clampW(cs, w, cbw);
    }
    b.w = w;
    h = o.h ?? (cs.height === 'fit-content' ? NaN : px(cs, 'height', cbh)); defH = !isNaN(h); if (defH && o.h == null) h = clampH(cs, h, cbh);
    const W = Math.max(0, w - hx(b));
    const positioned = el && (cs.position !== 'static' || n.tag === 'html'); if (positioned) { posStack.push(n); b.abs = []; }
    b.items = []; b.lines = null; b.baseline = null;
    let ch = content(n, b, W, defH ? Math.max(0, h - vx(b)) : NaN);
    if (!defH) {
      h = ch + vx(b); const c = clampH(cs, h, cbh);
      if (c !== h) { h = c; if (/flex|grid/.test(cs.display)) { b.items = []; b.lines = null; if (positioned) b.abs = []; ch = content(n, b, W, Math.max(0, h - vx(b))); } }
    }
    b.h = h; b.ch = ch;
    if (el && (n.tag === 'button' || n.tag === 'input' || n.tag === 'select') && !/flex|grid/.test(cs.display)) { const extra = (h - vx(b) - ch) / 2; if (extra > 0.5) shift(b, extra); }
    if (positioned) { for (const a of b.abs) layoutAbs(a.el, n, a.from); posStack.pop(); }
    if (cs['overflow-x'] !== 'visible' || cs['overflow-y'] !== 'visible') extent(n, b, W, ch);
    return b;
  }
  function shift(b, dy) { for (const it of b.items) if (it.box && !(it.cs && outFlow(it.cs))) it.box.y += dy; if (b.lines) for (const l of b.lines) { l.y += dy; l.base += dy; } if (b.baseline != null) b.baseline += dy; }
  function extent(n, b, W, ch) {
    let r = b.bl + b.pl + W, bot = b.bt + b.pt + ch;
    for (const it of b.items) { const q = it.box; if (!q || q.fixed) continue; r = Math.max(r, q.x + q.w + q.mr); bot = Math.max(bot, q.y + q.h + q.mb); }
    if (b.lines) for (const l of b.lines) r = Math.max(r, l.x + l.w);
    b.sw = r - b.bl + b.pr; b.sh = bot - b.bt + b.pb;
    if (!n.anon) { const mx = Math.max(0, b.sw - (b.w - b.bl - b.br)), my = Math.max(0, b.sh - (b.h - b.bt - b.bb)); if (n.scrollX > mx) n.scrollX = mx; if (n.scrollY > my) n.scrollY = my; }
  }
  function content(n, b, W, H) {
    const cs = n.cs, d = cs.display;
    if (!n.anon && isCtl(n)) return control(n, b, W);
    if (d === 'flex' || d === 'inline-flex') return flex(n, b, W, H);
    if (d === 'grid' || d === 'inline-grid') return grid(n, b, W, H);
    if (d === 'table') return table(n, b, W);
    return flow(n, b, W, H);
  }

  // ---------- blocks stacked down the page, with runs of text between them ----------
  function flow(n, b, W, H) {
    const kids = kidsOf(n), ox = b.bl + b.pl, oy = b.bt + b.pt; let y = 0, pend = 0, run = [], first = true;
    const clamp = n.cs['line-clamp'] !== 'none' ? +n.cs['line-clamp'] : 0, c = n.cs;
    // a plain block lets its first and last child's margins reach through its own edges, as a browser does
    const through = !n.anon && c.display === 'block' && c.position !== 'absolute' && c.position !== 'fixed' && c.float === 'none' && c['overflow-x'] === 'visible' && c['overflow-y'] === 'visible' && n.tag !== 'html' && n.tag !== 'body' && n.parent && n.parent.cs && !/flex|grid/.test(n.parent.cs.display);
    const flush = () => {
      if (!run.length) return; const nodes = run; run = [];
      if (nodes.every((k) => k.nodeType === 3 && blank(k))) return;
      y += pend; pend = 0; first = false;
      const r = inline(n, nodes, W, ox, oy + y, b, clamp);
      if (r.lines.length) { (b.lines || (b.lines = [])).push(...r.lines); b.baseline = r.lines[r.lines.length - 1].base; y += r.h; }
    };
    for (const k of kids) {
      if (k.nodeType === 1 && outFlow(k.cs)) { queueAbs(k, n); b.items.push(k); if (k.cs.float !== 'none') k._floatY = oy + y; continue; }
      if (inlineLevel(k)) { run.push(k); continue; }
      flush();
      const q = layoutNode(k, W, H, {});
      let top = first ? q.mt : Math.max(pend, q.mt);
      if (first && through && b.pt === 0 && b.bt === 0 && q.mt > 0 && !q.amt) { b.mt = Math.max(b.mt, q.mt); top = 0; }
      first = false;
      y += top; q.x = ox + q.ml + (q.aml && q.amr ? Math.max(0, (W - q.w) / 2) : q.aml ? Math.max(0, W - q.w - q.mr) : 0); q.y = oy + y;
      if (q.baseline != null) b.baseline = q.y + q.baseline;
      y += q.h; pend = q.mb; b.items.push(k);
    }
    flush();
    if (through && pend > 0 && b.pb === 0 && b.bb === 0 && isNaN(H) && c.height === 'auto' && (c['min-height'] === 'auto' || c['min-height'] === '0')) { b.mb = Math.max(b.mb, pend); return y; }
    return y + pend;
  }

  // one run of text and inline boxes, broken into lines. A line may also end inside a word after a hyphen, a slash or a dash.
  const SOFT = /[-\/\u2013\u2014]/, SPLIT = /(?<=[A-Za-z0-9\u00C0-\uFFFF]-)(?=[A-Za-z\u00C0-\uFFFF])|(?<=\/)(?=[A-Za-z])|(?<=[\u2013\u2014])(?=.)|(?<=.)(?=\u2014)/;
  function gather(cont, nodes, W, out, lay, b) {
    let sp = true;   // the last thing put down was a space, or the line has just begun
    const walk = (k, cs, el) => {
      if (k.nodeType === 3) {
        const pre = cs['white-space'] === 'pre' || cs['white-space'] === 'pre-wrap', s = upper(cs, k.data);
        for (const m of s.matchAll(pre ? /\n|[^\n]+/g : /[ \t\n\r\f]+|[^ \t\n\r\f]+/g)) {
          const t = m[0];
          if (pre) { if (t === '\n') out.push({ k: 'br', cs }); else out.push({ k: 'w', s: t, cs, w: wordW(cs, t), el }); sp = false; continue; }
          if (/^[ \t\n\r\f]/.test(t)) { if (!sp) { out.push({ k: 's', cs, w: wordW(cs, ' '), el }); sp = true; } } else { let first = true; for (const part of (SOFT.test(t) ? t.split(SPLIT) : [t])) { if (!part) continue; out.push({ k: 'w', s: part, cs, w: wordW(cs, part), el, brk: !first }); first = false; } sp = false; }
        }
        return;
      }
      if (k.nodeType !== 1 || !k.cs || k.cs.display === 'none') return;
      const c = k.cs;
      if (outFlow(c)) { if (lay) { queueAbs(k, cont); b.items.push(k); } return; }
      if (k.tag === 'br') { out.push({ k: 'br', cs }); sp = true; return; }
      if (c.display === 'inline' && !isRepl(k) && !isCtl(k) && k.tag !== 'button') {
        k.box = null; const l = or0(px(c, 'margin-left', W)) + or0(px(c, 'padding-left', W)), r = or0(px(c, 'margin-right', W)) + or0(px(c, 'padding-right', W));
        if (l) out.push({ k: 'g', w: l, cs: c }); for (const j of k.kids) walk(j, c, k); if (r) out.push({ k: 'g', w: r, cs: c }); return;
      }
      // a box that sits in the line: a button, a small canvas, an icon
      if (lay) { const q = layoutNode(k, W, NaN, { fit: true }); const va = or0(px(c, 'vertical-align', 0)); const bl = (c['overflow-y'] === 'visible' || isCtl(k)) && q.baseline != null ? q.baseline : null; const asc = (bl != null ? bl : q.h + q.mb) + q.mt + va; out.push({ k: 'a', el: k, w: q.w + q.ml + q.mr, asc, desc: q.h + q.mt + q.mb - asc, cs }); b.items.push(k); }
      else { const f = frameOnly(k, W); out.push({ k: 'a', el: k, w: maxContent(k) + f.ml + f.mr, cs }); }
      sp = false;
    };
    for (const k of nodes) walk(k, cont.cs, null);
    while (out.length && out[out.length - 1].k === 's') out.pop();
    return out;
  }
  function frameOnly(n, cbw) { const cs = n.cs; return { ml: or0(px(cs, 'margin-left', cbw)), mr: or0(px(cs, 'margin-right', cbw)) }; }
  function inline(cont, nodes, W, ox, oy, b, clamp) {
    const cs = cont.cs, items = gather(cont, nodes, W, [], true, b); if (!cont.anon && cont.tag === 'summary' && !b.lines) items.unshift({ k: 'g', w: cont.cs.fs * MARK, cs: cont.cs, mark: true });
    const nowrap = cs['white-space'] === 'nowrap' || cs['white-space'] === 'pre';
    const fm = metrics(cs), L = lineH(cs, fm), sA = Math.floor((L - (fm.a + fm.d)) / 2) + fm.a, sD = L - sA, align = cs['text-align'];
    const lines = []; let cur = [], cw = 0, y = 0;
    const close = () => {
      while (cur.length && cur[cur.length - 1].k === 's') cw -= cur.pop().w;
      let a = sA, d = sD;
      for (const it of cur) { if (it.k === 'a') { a = Math.max(a, it.asc); d = Math.max(d, it.desc); } else if (it.cs !== cs && it.k === 'w') { const m = metrics(it.cs), l = lineH(it.cs, m), ia = Math.floor((l - (m.a + m.d)) / 2) + m.a; a = Math.max(a, ia); d = Math.max(d, l - ia); } }
      const line = { x: ox, y: oy + y, w: cw, h: a + d, base: oy + y + a, runs: [], items: cur };
      lines.push(line); y += a + d; cur = []; cw = 0;
    };
    let i = 0;
    while (i < items.length) {
      const it = items[i];
      if (it.k === 'br') { close(); i++; continue; }
      if (it.k === 's') { if (cur.length) { cur.push(it); cw += it.w; } i++; continue; }
      // everything up to the next space stays together
      let j = i + 1, uw = it.w; if (it.k !== 'a') while (j < items.length && (items[j].k === 'w' || items[j].k === 'g') && !items[j].brk) { uw += items[j].w; j++; }
      if (!nowrap && cur.length && cw + uw > W + 0.05) { close(); continue; }
      for (; i < j; i++) { cur.push(items[i]); cw += items[i].w; }
    }
    if (cur.length) close();
    let kept = lines;
    if (clamp && lines.length > clamp) { kept = lines.slice(0, clamp); ellipsis(kept[clamp - 1], W); for (const l of lines.slice(clamp)) for (const it of l.items) if (it.k === 'a') it.el.box = null; }
    else if (nowrap && cs['text-overflow'] === 'ellipsis' && cs['overflow-x'] !== 'visible' && kept.length && kept[0].w > W + 0.5) ellipsis(kept[0], W);
    for (const line of kept) {
      const free = W - line.w; let x = align === 'center' ? free / 2 : align === 'right' || align === 'end' ? free : 0; if (x < 0 && !nowrap) x = 0; if (nowrap && x < 0 && align !== 'center') x = 0;
      let runAt = null;
      for (const it of line.items) {
        if (it.k === 'a') { const q = it.el.box; q.x = ox + x + q.ml; q.y = line.base - it.asc + q.mt; runAt = null; }
        else if (it.k === 'w' || it.k === 's') { if (runAt && runAt.cs === it.cs && runAt.el === it.el) { runAt.s += it.k === 's' ? ' ' : it.s; runAt.w += it.w; } else { runAt = { x: ox + x, s: it.k === 's' ? ' ' : it.s, cs: it.cs, w: it.w, el: it.el }; line.runs.push(runAt); } }
        else runAt = null;
        x += it.w;
      }
      line.items = null;
    }
    return { lines: kept, h: kept.length ? kept[kept.length - 1].y + kept[kept.length - 1].h - oy : 0 };
  }
  function ellipsis(line, W) {
    const its = line.items; let w = line.w;
    for (;;) {
      const it = its[its.length - 1]; if (!it) break;
      if (it.k !== 'w') { w -= it.w; its.pop(); if (it.k === 'a') it.el.box = null; continue; }
      const dw = wordW(it.cs, '…');
      if (w + dw <= W + 0.05) { it.s += '…'; const nw = wordW(it.cs, it.s); w += nw - it.w; it.w = nw; break; }
      w -= it.w; if (it.s.length > 1) { it.s = it.s.slice(0, -1); it.w = wordW(it.cs, it.s); w += it.w; } else its.pop();
    }
    line.w = w;
  }

  // a text field or a drop-down: one line of text
  function control(n, b, W) {
    const cs = n.cs, fm = metrics(cs), L = lineH(cs, fm), sel = n.tag === 'select';
    const opt = sel ? n.options[n.selectedIndex] : null, val = sel ? (opt ? opt.textContent : '') : n.value, ph = !sel && !val ? n.attrs.placeholder || '' : '';
    const s = val || ph, pcs = ph && n.ps && n.ps.placeholder ? Object.assign(Object.create(cs), { color: n.ps.placeholder.color }) : cs;
    b.lines = s ? [{ x: b.bl + b.pl, y: b.bt + b.pt, w: measure(cs.font, s), h: L, base: b.bt + b.pt + Math.floor((L - (fm.a + fm.d)) / 2) + fm.a, runs: [{ x: b.bl + b.pl, s, cs: pcs, w: measure(cs.font, s), el: n }] }] : [];
    b.baseline = b.bt + b.pt + Math.floor((L - (fm.a + fm.d)) / 2) + fm.a; b.ctl = { L, base: b.baseline };
    return L;
  }

  // ---------- how wide something would be with all the room it wants ----------
  function maxContent(n) {
    if (n._mcp === pass) return n._mc; const cs = n.cs; let w;
    const fr = (k) => or0(px(cs, k, 0)), bw = (s) => bwOf(cs, s), frame = fr('padding-left') + fr('padding-right') + bw('left') + bw('right');
    const cw = n.anon ? NaN : px(cs, 'width', NaN);
    if (!isNaN(cw)) w = cw;
    else if (!n.anon && n.tag === 'input') w = 200;
    else if (!n.anon && isRepl(n)) { const [iw, ih] = intrinsicSize(n), hh = px(cs, 'height', NaN); w = isNaN(hh) ? iw : ih ? (hh * iw) / ih : iw; }
    else if (!n.anon && n.tag === 'select') { w = 22; for (const o of n.options) w = Math.max(w, measure(cs.font, o.textContent) + 22); w += frame; }
    else {
      const d = cs.display; let c = 0;
      if (d === 'flex' || d === 'inline-flex') {
        const row = !cs['flex-direction'].startsWith('column'), gap = or0(px(cs, row ? 'column-gap' : 'row-gap', 0)); let k = 0;
        for (const it of itemsFor(n)) { const f = it.anon ? { ml: 0, mr: 0 } : frameOnly(it, 0), fb = it.anon ? NaN : px(it.cs, 'flex-basis', NaN), iw = (isNaN(fb) || !row ? maxContent(it) : fb) + f.ml + f.mr; if (row) { c += iw; k++; } else c = Math.max(c, iw); }
        if (row && k > 1) c += gap * (k - 1);
      } else if (d === 'grid' || d === 'inline-grid') c = gridPlan(n, NaN).total;
      else if (d === 'table') c = tablePlan(n).max.reduce((a, v) => a + v, 0);
      else {
        let run = []; const flush = () => { if (!run.length) return; let lw = 0; for (const it of gather(n, run, Infinity, [], false, null)) { if (it.k === 'br') { c = Math.max(c, lw); lw = 0; } else lw += it.w; } c = Math.max(c, lw); run = []; };
        for (const k of kidsOf(n)) { if (k.nodeType === 1 && outFlow(k.cs)) continue; if (inlineLevel(k)) { run.push(k); continue; } flush(); const f = frameOnly(k, 0); c = Math.max(c, maxContent(k) + f.ml + f.mr); }
        flush();
      }
      w = c + frame;
    }
    const mx = px(cs, 'max-width', NaN), mn = px(cs, 'min-width', NaN); if (!isNaN(mx)) w = Math.min(w, mx); if (!isNaN(mn)) w = Math.max(w, mn);
    n._mcp = pass; n._mc = w; return w;
  }
  // the narrowest it can go: its longest word
  function minContent(n) {
    const cs = n.cs, fr = (k) => or0(px(cs, k, 0)); const cw = n.anon ? NaN : px(cs, 'width', NaN); if (!isNaN(cw)) return cw;
    if (cs['white-space'] === 'nowrap' || /^(inline-)?(flex|grid)$|^table$/.test(cs.display) || (!n.anon && (isRepl(n) || isCtl(n)))) return maxContent(n);
    let c = 0, run = []; const flush = () => { let u = 0; for (const it of gather(n, run, Infinity, [], false, null)) { if (it.k === 's' || it.k === 'br') u = 0; else { u = it.k === 'a' || it.brk ? it.w : u + it.w; c = Math.max(c, u); if (it.k === 'a') u = 0; } } run = []; };
    for (const k of kidsOf(n)) { if (k.nodeType === 1 && outFlow(k.cs)) continue; if (inlineLevel(k)) { run.push(k); continue; } flush(); c = Math.max(c, minContent(k)); }
    flush(); return c + fr('padding-left') + fr('padding-right');
  }
  function itemsFor(n) { const out = []; let run = null; for (const k of kidsOf(n)) { if (k.nodeType === 3) { if (blank(k)) continue; if (!run) { run = { anon: true, cs: anonCs(n.cs), kids: [], box: null, parent: n }; out.push(run); } run.kids.push(k); continue; } run = null; if (!outFlow(k.cs)) out.push(k); } return out; }

  // ---------- flex ----------
  function flex(n, b, W, H) {
    const cs = n.cs, row = !cs['flex-direction'].startsWith('column'), wrap = cs['flex-wrap'] !== 'nowrap', ox = b.bl + b.pl, oy = b.bt + b.pt;
    const gm = or0(px(cs, row ? 'column-gap' : 'row-gap', W)), gc = or0(px(cs, row ? 'row-gap' : 'column-gap', W)), its = itemsOf(n, b);
    const ai = cs['align-items'] === 'normal' ? 'stretch' : cs['align-items'], jc = cs['justify-content'];
    const selfAlign = (it) => (it.anon || it.cs['align-self'] === 'auto' ? ai : it.cs['align-self']);
    if (row) {
      const F = its.map((it) => {
        const c = it.cs, f = it.anon ? { ml: 0, mr: 0 } : frameOnly(it, W); let basis = it.anon ? NaN : px(c, 'flex-basis', W); if (isNaN(basis) && !it.anon) basis = px(c, 'width', W); if (isNaN(basis)) basis = it.anon || !isRepl(it) ? maxContent(it) : replSize(it, W, H, {})[0];
        const mn = it.anon ? 0 : or0(px(c, 'min-width', W)), mx = it.anon ? Infinity : px(c, 'max-width', W);
        return { it, m: f.ml + f.mr, hyp: Math.max(mn, Math.min(isNaN(mx) ? Infinity : mx, basis)), base: basis, mn, mx: isNaN(mx) ? Infinity : mx, g: it.anon ? 0 : +c['flex-grow'] || 0, s: it.anon ? 1 : +c['flex-shrink'], auto: !it.anon && (c['margin-left'] === 'auto' || c['margin-right'] === 'auto') };
      });
      const lines = []; let cur = [], cw = 0;
      for (const f of F) { const add = f.hyp + f.m; if (wrap && cur.length && cw + gm + add > W + 0.05) { lines.push(cur); cur = []; cw = 0; } cw += (cur.length ? gm : 0) + add; cur.push(f); }
      if (cur.length) lines.push(cur);
      let y = 0;
      lines.forEach((ln, li) => {
        resolve(ln, W - gm * (ln.length - 1));
        let cross = 0;
        for (const f of ln) { const q = layoutNode(f.it, W, H, { w: f.main }); f.q = q; cross = Math.max(cross, q.h + q.mt + q.mb); }
        if (lines.length === 1 && !isNaN(H)) cross = Math.max(cross, H);
        const used = ln.reduce((a, f) => a + f.q.w + f.m, 0) + gm * (ln.length - 1); let free = Math.max(0, W - used), x = 0, between = 0;
        const autos = ln.reduce((a, f) => a + (f.q.aml ? 1 : 0) + (f.q.amr ? 1 : 0), 0);
        if (!autos) { if (jc === 'center') x = free / 2; else if (jc === 'flex-end' || jc === 'end') x = free; else if (jc === 'space-between' && ln.length > 1) between = free / (ln.length - 1); }
        for (const f of ln) {
          const q = f.q, al = selfAlign(f.it); if (autos && q.aml) x += free / autos;
          if (al === 'stretch' && !f.it.anon && !isRepl(f.it) && f.it.cs.height === 'auto' && Math.abs(q.h + q.mt + q.mb - cross) > 0.5) { const q2 = layoutNode(f.it, W, H, { w: f.main, h: cross - q.mt - q.mb }); f.q = q2; q2.aml = q.aml; q2.amr = q.amr; }
          const r = f.q; r.x = ox + x + r.ml; r.y = oy + y + r.mt + (al === 'center' ? (cross - r.h - r.mt - r.mb) / 2 : al === 'flex-end' || al === 'end' ? cross - r.h - r.mt - r.mb : 0);
          if (b.baseline == null && r.baseline != null) b.baseline = r.y + r.baseline;
          x += r.w + f.m + gm + between; if (autos && r.amr) x += free / autos;
        }
        y += cross + (li < lines.length - 1 ? gc : 0);
      });
      return y;
    }
    // a column
    const F = its.map((it) => {
      const c = it.cs, al = selfAlign(it), stretch = al === 'stretch' && (it.anon || (c.width === 'auto' && !isRepl(it)));
      const q = layoutNode(it, W, NaN, stretch ? { w: Math.max(0, W - (it.anon ? 0 : or0(px(c, 'margin-left', W)) + or0(px(c, 'margin-right', W)))) } : { fit: true });
      let basis = it.anon ? NaN : px(c, 'flex-basis', H); if (isNaN(basis)) basis = q.h;
      const ov = !it.anon && c['overflow-y'] !== 'visible', mnp = it.anon ? NaN : px(c, 'min-height', H), mn = !isNaN(mnp) ? mnp : ov ? 0 : Math.min(q.h, basis), mx = it.anon ? NaN : px(c, 'max-height', H);
      return { it, q, w: q.w, m: q.mt + q.mb, hyp: Math.max(mn, Math.min(isNaN(mx) ? Infinity : mx, basis)), base: basis, mn, mx: isNaN(mx) ? Infinity : mx, g: it.anon ? 0 : +c['flex-grow'] || 0, s: it.anon ? 1 : +c['flex-shrink'], al };
    });
    if (!isNaN(H)) resolve(F, H - gm * (F.length - 1)); else for (const f of F) f.main = f.hyp;
    let y = 0; const used = F.reduce((a, f) => a + f.main + f.m, 0) + gm * Math.max(0, F.length - 1), free = isNaN(H) ? 0 : Math.max(0, H - used);
    if (jc === 'center') y = free / 2; else if (jc === 'flex-end') y = free;
    for (const f of F) {
      let q = f.q; if (Math.abs(f.main - q.h) > 0.5) { q = layoutNode(f.it, W, NaN, { w: f.w, h: f.main }); }
      q.x = ox + q.ml + (f.al === 'center' ? (W - q.w - q.ml - q.mr) / 2 : f.al === 'flex-end' || f.al === 'end' ? W - q.w - q.ml - q.mr : 0); q.y = oy + y + q.mt;
      if (b.baseline == null && q.baseline != null) b.baseline = q.y + q.baseline;
      y += q.h + f.m + gm;
    }
    return F.length ? y - gm : 0;
  }
  // share out the room on one line: grow into what is spare, or shrink to fit
  function resolve(ln, avail) {
    for (const f of ln) { f.main = f.hyp; f.done = false; }
    for (let guard = 0; guard < 8; guard++) {
      const live = ln.filter((f) => !f.done), used = ln.reduce((a, f) => a + (f.done ? f.main : f.base) + f.m, 0), free = avail - used; if (!live.length) break;
      const grow = free > 0, tot = live.reduce((a, f) => a + (grow ? f.g : f.s * f.base), 0); let clamped = false;
      for (const f of live) { let v = f.base; if (tot > 0) v += grow ? (free * f.g) / tot : (free * f.s * f.base) / tot; const c = Math.max(f.mn, Math.min(f.mx, v)); if (Math.abs(c - v) > 0.01) { f.main = c; f.done = true; clamped = true; } else f.main = v; }
      if (!clamped) break;
    }
    for (const f of ln) f.main = Math.max(0, f.main);
  }

  // ---------- grid ----------
  function tracks(v, cs, W, gap, count) {
    if (v === 'none') return null; const out = [];
    const one = (t) => { let m; if ((m = /^minmax\((.+),(.+)\)$/.exec(t))) { const a = pxv(m[1].trim(), cs, W), f = /fr$/.test(m[2].trim()); return f ? { t: 'fr', v: parseFloat(m[2]), min: or0(a) } : { t: 'px', v: or0(a) }; } if (/fr$/.test(t)) return { t: 'fr', v: parseFloat(t), min: 0 }; if (t === 'auto' || t === 'max-content' || t === 'min-content') return { t: 'auto' }; return { t: 'px', v: or0(pxv(t, cs, W)) }; };
    for (const t of P.css.splitTop(v, ' ').filter(Boolean)) {
      const r = /^repeat\(([^,]+),(.+)\)$/.exec(t);
      if (!r) { out.push(one(t)); continue; }
      const inner = P.css.splitTop(r[2].trim(), ' ').filter(Boolean).map(one), k = r[1].trim(); let reps;
      if (k === 'auto-fit' || k === 'auto-fill') { const mins = inner.reduce((a, x) => a + (x.t === 'fr' ? x.min : x.v || 0), 0) + gap * (inner.length - 1); reps = isNaN(W) ? count : Math.max(1, Math.floor((W + gap) / (mins + gap))); if (k === 'auto-fit' && count) reps = Math.min(reps, Math.max(1, Math.ceil(count / inner.length))); }
      else reps = +k;
      for (let i = 0; i < reps; i++) out.push(...inner.map((x) => ({ ...x })));
    }
    return out;
  }
  const lineOf = (s, n) => { s = s.trim(); if (s === 'auto') return null; if (/^span/.test(s)) return { span: +s.slice(4) || 1 }; const v = parseInt(s, 10); return isNaN(v) ? null : v < 0 ? n + 2 + v : v; };
  function place(its, ncols) {
    const occ = new Set(), cell = (r, c) => r + ',' + c, free = (r, c, rs, cs2) => { if (c + cs2 > ncols) return false; for (let i = 0; i < rs; i++) for (let j = 0; j < cs2; j++) if (occ.has(cell(r + i, c + j))) return false; return true; }, take = (p) => { for (let i = p.r0; i < p.r1; i++) for (let j = p.c0; j < p.c1; j++) occ.add(cell(i, j)); };
    const P2 = its.map((it) => {
      const gc = it.anon ? ['auto'] : it.cs['grid-column'].split('/'), gr = it.anon ? ['auto'] : it.cs['grid-row'].split('/');
      const c0 = lineOf(gc[0], ncols), c1 = gc[1] ? lineOf(gc[1], ncols) : null, r0 = lineOf(gr[0], 0), r1 = gr[1] ? lineOf(gr[1], 0) : null;
      const cspan = c0 && c0.span ? c0.span : c1 && c1.span ? c1.span : typeof c0 === 'number' && typeof c1 === 'number' ? c1 - c0 : 1, rspan = r0 && r0.span ? r0.span : r1 && r1.span ? r1.span : typeof r0 === 'number' && typeof r1 === 'number' ? r1 - r0 : 1;
      return { it, c: typeof c0 === 'number' ? c0 - 1 : null, r: typeof r0 === 'number' ? r0 - 1 : null, cspan: Math.max(1, Math.min(cspan, ncols)), rspan: Math.max(1, rspan) };
    });
    for (const p of P2) if (p.c != null && p.r != null) { p.c0 = p.c; p.r0 = p.r; p.c1 = p.c + p.cspan; p.r1 = p.r + p.rspan; take(p); }
    for (const p of P2) if (p.c == null && p.r != null) { let c = 0; while (!free(p.r, c, p.rspan, p.cspan) && c < ncols) c++; p.c0 = Math.min(c, ncols - p.cspan); p.r0 = p.r; p.c1 = p.c0 + p.cspan; p.r1 = p.r + p.rspan; take(p); }
    let cr = 0, cc = 0;
    for (const p of P2) {
      if (p.c0 != null) continue;
      if (p.c != null) { if (p.c < cc) cr++; cc = p.c; while (!free(cr, cc, p.rspan, p.cspan)) cr++; }
      else { for (;;) { if (cc + p.cspan > ncols) { cc = 0; cr++; } if (free(cr, cc, p.rspan, p.cspan)) break; cc++; } }
      p.c0 = cc; p.r0 = cr; p.c1 = cc + p.cspan; p.r1 = cr + p.rspan; take(p);
    }
    return P2;
  }
  function gridPlan(n, W, its) {
    const cs = n.cs, gap = or0(px(cs, 'column-gap', isNaN(W) ? 0 : W)); its = its || itemsFor(n).filter((it) => !(n.tag === 'fieldset' && it.tag === 'legend'));
    let tr = tracks(cs['grid-template-columns'], cs, W, gap, its.length);
    if (!tr) { let nc = 1; for (const it of its) if (!it.anon) { const m = /^(\d+)/.exec(it.cs['grid-column']); if (m) nc = Math.max(nc, +m[1]); } tr = Array.from({ length: nc }, () => ({ t: isNaN(W) ? 'auto' : 'fr', v: 1, min: 0 })); }
    const pl = place(its, tr.length), size = tr.map((t) => (t.t === 'px' ? t.v : 0));
    const want = (k) => { let m = 0; for (const p of pl) if (p.c0 === k && p.cspan === 1) { const f = p.it.anon ? { ml: 0, mr: 0 } : frameOnly(p.it, 0); m = Math.max(m, maxContent(p.it) + f.ml + f.mr); } return m; };
    tr.forEach((t, k) => { if (t.t === 'auto' || (t.t === 'fr' && isNaN(W))) size[k] = Math.max(t.min || 0, want(k)); });
    const gaps = gap * (tr.length - 1);
    if (!isNaN(W)) {
      let left = W - gaps - tr.reduce((a, t, k) => a + (t.t === 'fr' ? 0 : size[k]), 0); const frs = tr.map((t, k) => (t.t === 'fr' ? k : -1)).filter((k) => k >= 0);
      if (frs.length) { let live = frs.slice(); for (let g = 0; g < 4; g++) { const tot = live.reduce((a, k) => a + tr[k].v, 0), unit = Math.max(0, left) / (tot || 1); const fixed = live.filter((k) => tr[k].min > unit * tr[k].v); if (!fixed.length) { for (const k of live) size[k] = unit * tr[k].v; break; } for (const k of fixed) { size[k] = tr[k].min; left -= tr[k].min; } live = live.filter((k) => !fixed.includes(k)); if (!live.length) break; } }
      else if (left > 0.5 && (cs['justify-content'] === 'normal' || cs['justify-content'] === 'stretch')) { const autos = tr.map((t, k) => (t.t === 'auto' ? k : -1)).filter((k) => k >= 0); for (const k of autos) size[k] += left / autos.length; }
    }
    return { tr, size, pl, gap, total: size.reduce((a, v) => a + v, 0) + gaps };
  }
  function grid(n, b, W, H) {
    const cs = n.cs, ox = b.bl + b.pl; let oy = b.bt + b.pt, lead = 0;
    let its = itemsOf(n, b);
    if (n.tag === 'fieldset') { const lg = its.find((it) => it.tag === 'legend'); if (lg) { const q = layoutNode(lg, W, NaN, {}); q.x = ox + q.ml; q.y = oy + q.mt; lead = q.h + q.mt + q.mb; oy += lead; its = its.filter((it) => it !== lg); } }
    const g = gridPlan(n, W, its), rg = or0(px(cs, 'row-gap', W)), colX = []; let x = 0; g.size.forEach((s, k) => { colX[k] = x; x += s + g.gap; });
    const ji = cs['justify-items'], ai = cs['align-items'].replace('safe ', ''), rows = [];
    for (const p of g.pl) {
      const it = p.it, c = it.cs, span = colX[p.c1 - 1] + g.size[p.c1 - 1] - colX[p.c0], js = it.anon || c['justify-self'] === 'auto' ? ji : c['justify-self'];
      const repl = !it.anon && isRepl(it), stretch = (js === 'normal' || js === 'stretch') && !repl && (it.anon || c.width === 'auto');
      const f = it.anon ? { ml: 0, mr: 0 } : frameOnly(it, span);
      const q = layoutNode(it, span, NaN, stretch ? { w: Math.max(0, span - f.ml - f.mr) } : repl ? {} : { fit: true });
      p.q = q; p.span = span; p.js = stretch ? 'stretch' : js; p.wOpt = stretch ? q.w : null;
      if (p.rspan === 1) rows[p.r0] = Math.max(rows[p.r0] || 0, q.h + q.mt + q.mb);
    }
    const nr = g.pl.reduce((a, p) => Math.max(a, p.r1), 0); for (let r = 0; r < nr; r++) rows[r] = rows[r] || 0;
    for (const p of g.pl) if (p.rspan > 1) { let have = rg * (p.rspan - 1); for (let r = p.r0; r < p.r1; r++) have += rows[r]; const need = p.q.h + p.q.mt + p.q.mb; if (need > have) rows[p.r1 - 1] += need - have; }
    let total = rows.reduce((a, v) => a + v, 0) + rg * Math.max(0, nr - 1), top = 0; const ac = cs['align-content'];
    if (!isNaN(H) && H - lead > total + 0.5) { const spare = H - lead - total; if (ac === 'center') top = spare / 2; else if (ac === 'end' || ac === 'flex-end') top = spare; else if ((ac === 'normal' || ac === 'stretch') && nr) { for (let r = 0; r < nr; r++) rows[r] += spare / nr; total += spare; } }
    const rowY = []; let y = top; rows.forEach((h, r) => { rowY[r] = y; y += h + rg; });
    for (const p of g.pl) {
      const it = p.it, c = it.cs; let q = p.q; const rh = rowY[p.r1 - 1] + rows[p.r1 - 1] - rowY[p.r0];
      let as = it.anon || c['align-self'] === 'auto' ? ai : c['align-self']; if (as === 'normal') as = 'stretch';
      const safe = cs['align-items'].startsWith('safe') && q.h + q.mt + q.mb > rh;
      if (as === 'stretch' && !it.anon && !isRepl(it) && c.height === 'auto' && Math.abs(q.h + q.mt + q.mb - rh) > 0.5) q = layoutNode(it, p.span, NaN, { w: q.w, h: Math.max(0, rh - q.mt - q.mb) });
      const fw = p.span - q.w - q.ml - q.mr, fh = rh - q.h - q.mt - q.mb;
      q.x = ox + colX[p.c0] + q.ml + (p.js === 'center' ? fw / 2 : p.js === 'end' ? fw : 0);
      q.y = oy + rowY[p.r0] + q.mt + (safe ? 0 : as === 'center' ? fh / 2 : as === 'end' || as === 'flex-end' ? fh : 0);
      if (b.baseline == null && q.baseline != null) b.baseline = q.y + q.baseline;
    }
    return lead + top + total;
  }

  // ---------- tables ----------
  function tablePlan(n) {
    const rows = []; const find = (k) => { for (const c of kidsOf(k)) if (c.nodeType === 1) { if (c.cs.display === 'table-row') rows.push(c); else if (c.tag === 'tbody' || c.tag === 'thead') find(c); } }; find(n);
    const max = [], min = [];
    for (const r of rows) kidsOf(r).filter((c) => c.nodeType === 1).forEach((c, k) => { max[k] = Math.max(max[k] || 0, maxContent(c)); min[k] = Math.max(min[k] || 0, minContent(c)); });
    return { rows, max, min };
  }
  function table(n, b, W) {
    const { rows, max, min } = tablePlan(n), ox = b.bl + b.pl, oy = b.bt + b.pt, sum = max.reduce((a, v) => a + v, 0), msum = min.reduce((a, v) => a + v, 0); let col;
    if (sum <= W) { const extra = W - sum; col = max.map((v) => v + (sum ? (extra * v) / sum : extra / max.length)); }
    else if (msum >= W) col = min.slice(); else { const k = (W - msum) / (sum - msum); col = max.map((v, i) => min[i] + (v - min[i]) * k); }
    // with shared borders, the line between two rows belongs half to each
    const share = n.cs['border-collapse'] === 'collapse', all = rows.map((r) => kidsOf(r).filter((c) => c.nodeType === 1)), wide = (list, side) => Math.max(0, ...list.map((c) => bwOf(c.cs, side)));
    const sep = share ? all.map((cells, i) => Math.max(wide(cells, 'bottom'), wide(all[i + 1] || [], 'top'))) : null, sep0 = share && all.length ? wide(all[0], 'top') : 0;
    let y = 0;
    for (let ri = 0; ri < rows.length; ri++) {
      const r = rows[ri], rb = newBox(r, W); rb.items = []; let x = 0, rh = 0; const cells = all[ri];
      cells.forEach((c, k) => { const q = layoutNode(c, col[k], NaN, share ? { w: col[k], edge: [(ri ? sep[ri - 1] : sep0) / 2, sep[ri] / 2, ri ? 0 : bwOf(c.cs, 'top'), bwOf(c.cs, 'bottom')] } : { w: col[k] }); q.x = x; q.y = 0; x += col[k]; rh = Math.max(rh, q.h); rb.items.push(c); });
      cells.forEach((c, k) => { const q = c.box; if (q.h < rh - 0.5) { const extra = rh - q.h; q.h = rh; if (c.cs['vertical-align'] === 'middle') shift(q, extra / 2); } });
      rb.x = ox; rb.y = oy + y; rb.w = x; rb.h = rh; y += rh; b.items.push(r);
    }
    return y;
  }

  // ---------- pinned boxes ----------
  function queueAbs(el, from) {
    if (el.cs.float !== 'none' && el.cs.position !== 'absolute' && el.cs.position !== 'fixed') { (from.box.floats || (from.box.floats = [])).push(el); return; }
    if (el.cs.position === 'fixed') { fixedQ.push({ el, from }); return; }
    const cb = posStack[posStack.length - 1]; cb.box.abs.push({ el, from });
  }
  function layoutAbs(el, cbEl, from, fixed) {
    const cs = el.cs, cb = cbEl ? cbEl.box : null, cbw = cb ? cb.w - cb.bl - cb.br : env.vw, cbh = cb ? cb.h - cb.bt - cb.bb : env.vh;
    const l = px(cs, 'left', cbw), r = px(cs, 'right', cbw), t = px(cs, 'top', cbh), bo = px(cs, 'bottom', cbh), f = frameOnly(el, cbw), mt = cs['margin-top'] === 'auto' ? 0 : or0(px(cs, 'margin-top', cbw)), mb = cs['margin-bottom'] === 'auto' ? 0 : or0(px(cs, 'margin-bottom', cbw));
    const ml = cs['margin-left'] === 'auto' ? 0 : f.ml, mr = cs['margin-right'] === 'auto' ? 0 : f.mr, o = {};
    const repl = isRepl(el);
    if (!repl) {
      const cw = cs.width === 'fit-content' ? NaN : px(cs, 'width', cbw);
      if (!isNaN(cw)) o.w = clampW(cs, cw, cbw); else if (cs.width === 'auto' && !isNaN(l) && !isNaN(r)) o.w = clampW(cs, cbw - l - r - ml - mr, cbw); else o.w = clampW(cs, Math.min(maxContent(el), Math.max(0, cbw - or0(l) - or0(r) - ml - mr)), cbw);
      const chh = cs.height === 'fit-content' ? NaN : px(cs, 'height', cbh);
      if (!isNaN(chh)) o.h = clampH(cs, chh, cbh); else if (cs.height === 'auto' && !isNaN(t) && !isNaN(bo)) o.h = clampH(cs, cbh - t - bo - mt - mb, cbh);
    }
    const q = layoutNode(el, cbw, cbh, o);
    let x, y;
    if (!isNaN(l) && !isNaN(r) && q.aml && q.amr) x = l + Math.max(0, (cbw - l - r - q.w) / 2); else if (!isNaN(l)) x = l + ml; else if (!isNaN(r)) x = cbw - r - mr - q.w; else x = null;
    if (!isNaN(t) && !isNaN(bo) && q.amt && q.amb) y = t + Math.max(0, (cbh - t - bo - q.h) / 2); else if (!isNaN(t)) y = t + mt; else if (!isNaN(bo)) y = cbh - bo - mb - q.h; else y = null;
    if (fixed || !cb) { q.fixed = true; q.fx = x ?? 0; q.fy = y ?? 0; q.x = q.y = 0; return; }
    // from the pinning box's corner to the corner of the box this element is drawn inside
    let dx = 0, dy = 0; for (let p = from; p && p !== cbEl; p = boxParent(p)) { if (!p.box) continue; dx += p.box.x; dy += p.box.y; }
    const fb = from.box;
    q.x = x == null ? fb.bl + fb.pl : cb.bl + x - dx; q.y = y == null ? fb.bt + fb.pt : cb.bt + y - dy;
  }
  function boxParent(n) { let p = n.parent; while (p && p.nodeType === 1 && !p.box) p = p.parent; return p && p.nodeType === 1 ? p : null; }
  function floats(n) { const b = n.box; if (!b || !b.floats) return; for (const el of b.floats) { const W = b.w - hx(b), q = layoutNode(el, W, NaN, { fit: true }); q.x = el.cs.float === 'right' ? b.w - b.br - b.pr - q.w - q.mr : b.bl + b.pl + q.ml; q.y = (el._floatY ?? b.bt + b.pt) + q.mt; } }

  // ---------- the whole page ----------
  function run(doc, e) {
    env = e; pass++; posStack = []; fixedQ = []; if (!mctx) mctx = P.platform.createCanvas(4, 4).getContext('2d');
    const html = doc.documentElement;
    const hb = layoutNode(html, env.vw, env.vh, { w: env.vw, h: env.vh }); hb.x = hb.y = 0;
    for (let i = 0; i < fixedQ.length; i++) { const { el, from } = fixedQ[i]; posStack = []; layoutAbs(el, null, from, true); }
    finish(html, 0, 0, null);
  }
  // second walk: floats, where each box sits on the page, and who it is drawn inside
  function finish(n, ax, ay, par) {
    const b = n.box; if (!b) return; if (b.fixed) { ax = b.fx; ay = b.fy; } else { ax += b.x; ay += b.y; }
    b.ax = ax; b.ay = ay; b.par = par; b.ord = ord++; if (b.floats) floats(n);
    if (b.items) for (const it of b.items) finish(it, ax, ay, n);
  }
  function offsetParent(el) { for (let p = el.parent; p && p.nodeType === 1; p = p.parent) if (p.box && (p.cs.position !== 'static' || p.tag === 'body')) return p; return null; }
  // where a box is in the window, after scrolling
  function toScreen(el) { const b = el.box; let x = b.ax, y = b.ay; if (b.fixed) return [x, y]; for (let p = b.par; p; p = p.box.par) { if (!p.anon) { x -= p.scrollX; y -= p.scrollY; } if (p.box.fixed) break; } return [x, y]; }
  function reveal(el, o) {
    for (let p = el.box && el.box.par; p; p = p.box.par) {
      if (p.anon || (p.cs['overflow-x'] === 'visible' && p.cs['overflow-y'] === 'visible')) continue;
      const pb = p.box, b = el.box, x = b.ax - pb.ax - pb.bl, y = b.ay - pb.ay - pb.bt, vw = pb.w - pb.bl - pb.br, vh = pb.h - pb.bt - pb.bb;
      if (o.inline === 'center') p.scrollLeft = x - (vw - b.w) / 2; else if (x < p.scrollX) p.scrollLeft = x; else if (x + b.w > p.scrollX + vw) p.scrollLeft = x + b.w - vw;
      if (o.block === 'center') p.scrollTop = y - (vh - b.h) / 2; else if (y < p.scrollY) p.scrollTop = y; else if (y + b.h > p.scrollY + vh) p.scrollTop = y + b.h - vh;
    }
  }
  const sized = (el, k) => !!el.cs && el.cs.width !== 'auto' && el.cs.height !== 'auto';
  // an element that sits in a line of text has no box of its own: these find the words it owns
  function runsOf(el, fn) {
    let a = el.parent; while (a && !a.box) a = a.parent; if (!a) return;
    const scan = (owner) => { const b = owner.box; if (b && b.lines) for (const ln of b.lines) for (const r of ln.runs) if (r.el && (r.el === el || el.contains(r.el))) fn(owner, ln, r); };
    scan(a); if (a.box.items) for (const it of a.box.items) if (it.anon) scan(it);
  }
  function groupRect(el) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const k of el.kids) if (k.nodeType === 1 && k.box) { const [x, y] = toScreen(k); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + k.box.w); y1 = Math.max(y1, y + k.box.h); } return x1 < x0 ? null : [x0, y0, x1 - x0, y1 - y0]; }
  function inlineRect(el) {
    if (el.tag === 'tbody' || el.tag === 'thead') return groupRect(el);
    if (!el.cs) return null; const fm = metrics(el.cs); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    runsOf(el, (owner, ln, r) => { const [sx, sy] = toScreen(owner), sc = owner.anon ? [0, 0] : [owner.scrollX, owner.scrollY]; x0 = Math.min(x0, sx + r.x - sc[0]); x1 = Math.max(x1, sx + r.x + r.w - sc[0]); y0 = Math.min(y0, sy + ln.base - fm.a - sc[1]); y1 = Math.max(y1, sy + ln.base + fm.d - sc[1]); });
    return x1 < x0 ? null : [x0, y0, x1 - x0, y1 - y0];
  }
  P.layout = { run, offsetParent, toScreen, reveal, sized, measure, metrics, lineH, px, pxv, maxContent, minContent, boxParent, tnum, tabular, textW, inlineRect };
})(typeof globalThis !== 'undefined' ? globalThis : window);
