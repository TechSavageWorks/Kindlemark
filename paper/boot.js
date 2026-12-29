// Paper: the page itself. Holds the document the game talks to, keeps layout up to date, and runs each frame:
// the game's own frame work first, then layout if anything changed, then the drawing.
(function (root) {
  const P = root.Paper, { Element, Text } = P.dom;
  P.modals = []; P.images = {}; P.dirty = true; P.gen = 0; P.env = { vw: 0, vh: 0, calm: false, dark: false, touch: false };
  P.now = () => P.platform.now();
  let records = [], flushing = false, laid = 0, rafQ = [], rafN = 0, ids = null, idGen = -1, imgN = 0;
  const mos = [], ros = [];
  // Every change is marked twice, so pictures kept by the painter know when they are out of date: _pv on the element
  // and everything it sits inside (something in here changed), and _sv where the change can restyle what lies
  // beneath (the element itself when its contents changed, its parent when its own class or style did).
  P.stamp = 0; P.laid = 0;
  P.touch = (el, kind, nodes) => {
    const s = ++P.stamp; for (let a = el; a; a = a.parent) a._pv = s;
    if (kind === 'scroll' || kind === 'paint') return;
    (kind === 'kids' || kind === 'text' || !el.parent ? el : el.parent)._sv = s;
    if (kind === 'skin') { if (el.cs && !P.dirty) P.style.restyleOne(el, P.env); return; }
    P.dirty = true; P.gen++;
    if (kind === 'kids' && mos.length && nodes && nodes.length) { records.push({ type: 'childList', target: el, addedNodes: Array.from(nodes), removedNodes: [] }); if (records.length === 1) queueMicrotask(deliver); }
  };
  function deliver() { const recs = records; records = []; for (const m of mos.slice()) { const mine = recs.filter((r) => m.target === r.target || (m.sub && m.target.contains(r.target))); if (mine.length) { try { m.cb(mine, m.self); } catch (e) { P.platform.error(e); } } } }
  class MutationObserver { constructor(cb) { this.cb = cb; } observe(target, o) { mos.push({ cb: this.cb, target, sub: !!(o && o.subtree), self: this }); } disconnect() { for (let i = mos.length - 1; i >= 0; i--) if (mos[i].self === this) mos.splice(i, 1); } takeRecords() { return []; } }
  class ResizeObserver { constructor(cb) { this.cb = cb; this.seen = new Map(); ros.push(this); } observe(el) { if (!this.seen.has(el)) { this.seen.set(el, null); this.fresh = true; } } unobserve(el) { this.seen.delete(el); } disconnect() { this.seen.clear(); } }
  function resized() {
    for (const r of ros) {
      if (r.at === laid && !r.fresh) continue; r.at = laid; r.fresh = false; const out = [];
      for (const [el, was] of r.seen) { const b = el.box; if (!b) { if (!el.isConnected) r.seen.delete(el); continue; } if (!was || was[0] !== b.w || was[1] !== b.h) { r.seen.set(el, [b.w, b.h]); out.push({ target: el, contentRect: { width: b.w - b.pl - b.pr - b.bl - b.br, height: b.h - b.pt - b.pb - b.bt - b.bb } }); } }
      if (out.length) { try { r.cb(out, r); } catch (e) { P.platform.error(e); } }
    }
  }
  P.flush = () => { if (!P.dirty || flushing || !P.document) return; flushing = true; try { P.dirty = false; P.style.compute(P.document.documentElement, P.env); P.layout.run(P.document, P.env); P.laid = ++laid; } finally { flushing = false; } };

  P.matchMedia = (q) => ({ media: q, get matches() { return P.css.mediaOk([q], P.env); }, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  P.raf = (fn) => { rafQ.push([++rafN, fn]); return rafN; };
  P.caf = (id) => { rafQ = rafQ.filter((x) => x[0] !== id); };
  function tick(t) {
    P.platform.raf(tick);
    const q = rafQ; rafQ = []; for (const [, fn] of q) { try { fn(t); } catch (e) { P.platform.error(e); } }
    P.flush(); resized(); P.flush();
    try { P.paint.frame(t); } catch (e) { P.platform.error(e); }
  }

  // a canvas the game draws on, away from the page; it can be named in a style as a picture
  function canvas(w, h) { const c = P.platform.createCanvas(w || 300, h || 150); c.toDataURL = () => { const k = 'paper-canvas:' + ++imgN; P.images[k] = c; return k; }; return c; }
  P.start = (platform, page) => {
    P.platform = platform; platform.error = platform.error || ((e) => { throw e; });
    const html = new Element('html'), body = new Element('body'); body.parent = html; html.kids.push(body);
    P.window = new Element('window');
    const find = (id) => { if (idGen !== P.gen) { ids = new Map(); idGen = P.gen; const w = (n) => { for (const k of n.kids) if (k.nodeType === 1) { if (k.attrs.id && !ids.has(k.attrs.id)) ids.set(k.attrs.id, k); w(k); } }; w(html); } return ids.get(id) || null; };
    const doc = (P.document = new Element('#document'));
    Object.defineProperties(doc, { documentElement: { value: html }, body: { value: body }, activeElement: { get: () => (P._active && P._active.isConnected ? P._active : body) }, hidden: { value: false }, visibilityState: { value: 'visible' } });
    doc.getElementById = find; doc.querySelector = (s) => html.querySelector(s); doc.querySelectorAll = (s) => html.querySelectorAll(s);
    doc.createElement = (tag) => (String(tag).toLowerCase() === 'canvas' ? canvas() : new Element(tag)); doc.createTextNode = (s) => new Text(String(s));
    P.style.load(page.css); P.dom.parse(page.html, body);
    const size = () => { P.env.vw = platform.width(); P.env.vh = platform.height(); P.env.k = platform.dpr(); P.env.calm = !!(platform.calm && platform.calm()); P.env.dark = !!(platform.dark && platform.dark()); P.dirty = true; html._sv = ++P.stamp; };
    size();
    platform.on('resize', () => { size(); P.events.fire(P.window, 'resize', { bubbles: false }); });
    for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointerleave', 'wheel', 'keydown', 'keyup']) platform.on(k, (r) => { try { P.events[k](r); } catch (e) { platform.error(e); } });
    platform.raf(tick);
    return P.globals = { document: doc, addEventListener: (t, f, o) => P.window.addEventListener(t, f, o), removeEventListener: (t, f, o) => P.window.removeEventListener(t, f, o), requestAnimationFrame: P.raf, cancelAnimationFrame: P.caf, matchMedia: P.matchMedia, ResizeObserver, MutationObserver };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
