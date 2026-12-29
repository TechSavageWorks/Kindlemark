// Paper: the page model. Nodes, the markup reader, and the element calls the game's interface code uses.
(function (root) {
  const P = root.Paper;
  const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link', 'stop', 'path', 'circle', 'rect']);
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', times: '×', minus: '−', middot: '·', hellip: '…', mdash: '—', ndash: '–' };
  const unesc = (s) => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => (k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENT[k] ?? m)) : s);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), escA = (s) => esc(s).replace(/"/g, '&quot;');
  const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

  class Node {
    constructor(type) { this.nodeType = type; this.parent = null; this.kids = []; }
    get parentNode() { return this.parent; }
    get parentElement() { return this.parent && this.parent.nodeType === 1 ? this.parent : null; }
    get childNodes() { return this.kids; }
    get firstChild() { return this.kids[0] || null; }
    get lastChild() { return this.kids[this.kids.length - 1] || null; }
    get ownerDocument() { return P.document; }
    get isConnected() { let n = this; while (n.parent) n = n.parent; return n === P.document.documentElement; }
    contains(n) { for (; n; n = n.parent) if (n === this) return true; return false; }
    remove() { const p = this.parent; if (!p) return; p.kids.splice(p.kids.indexOf(this), 1); this.parent = null; P.touch(p, 'text'); }
  }
  class Text extends Node {
    constructor(data) { super(3); this.data = data; }
    get textContent() { return this.data; }
    set textContent(v) { this.data = String(v); if (this.parent) P.touch(this.parent, 'text'); }
    get nodeValue() { return this.data; }
  }

  class Style {   // an element's own declarations (its style attribute)
    constructor(el) { this.el = el; this.map = new Map(); }
    setProperty(k, v, pri) { if (v == null || v === '') return this.removeProperty(k); v = String(v); const was = this.map.get(k); if (was && was[0] === v) return; this.map.set(k, [v, pri === 'important']); P.touch(this.el, k === '--tear' || k === '--face' ? 'skin' : 'style'); }
    getPropertyValue(k) { const v = this.map.get(k); return v ? v[0] : ''; }
    removeProperty(k) { if (this.map.delete(k)) P.touch(this.el); }
    parse(text) { this.map.clear(); for (const [k, v, imp] of P.css.parseDecls(text)) this.map.set(k, [v, imp]); }
    get cssText() { return [...this.map].map(([k, v]) => `${k}:${v[0]}`).join(';'); }
  }
  const styleProxy = { get: (t, k) => (k in t || typeof k !== 'string' ? t[k] : t.getPropertyValue(kebab(k))), set: (t, k, v) => { if (k in t) t[k] = v; else t.setProperty(kebab(k), v); return true; } };

  class Element extends Node {
    constructor(tag) { super(1); this.tag = tag.toLowerCase(); this.attrs = Object.create(null); this._style = null; this._cls = null; this._ls = null; this.scrollX = 0; this.scrollY = 0; this.box = null; this.cs = null; }
    get tagName() { return this.tag.toUpperCase(); }
    get localName() { return this.tag; }
    // ----- attributes -----
    getAttribute(k) { return k === 'style' ? (this._style ? this._style.cssText : null) : this.attrs[k] ?? null; }
    hasAttribute(k) { return k in this.attrs; }
    setAttribute(k, v) { v = String(v); if (k === 'style') { this.style.parse(v); return P.touch(this); } if (this.attrs[k] === v) return; this.attrs[k] = v; if (k === 'class') this._cls = null; if (k === 'width' || k === 'height') this._sizeCanvas(); P.touch(this); }
    removeAttribute(k) { if (!(k in this.attrs)) return; delete this.attrs[k]; if (k === 'class') this._cls = null; P.touch(this); }
    _bool(k, on) { if (on) this.setAttribute(k, ''); else this.removeAttribute(k); }
    classes() { return this._cls || (this._cls = (this.attrs.class || '').split(/\s+/).filter(Boolean)); }
    get id() { return this.attrs.id || ''; } set id(v) { this.setAttribute('id', v); }
    get className() { return this.attrs.class || ''; } set className(v) { this.setAttribute('class', v); }
    get title() { return this.attrs.title || ''; } set title(v) { this.setAttribute('title', v); }
    get type() { return this.attrs.type || (this.tag === 'button' ? 'submit' : this.tag === 'input' ? 'text' : ''); } set type(v) { this.setAttribute('type', v); }
    get placeholder() { return this.attrs.placeholder || ''; } set placeholder(v) { this.setAttribute('placeholder', v); }
    get hidden() { return 'hidden' in this.attrs; } set hidden(v) { this._bool('hidden', v); }
    get disabled() { return 'disabled' in this.attrs; } set disabled(v) { this._bool('disabled', v); }
    get open() { return 'open' in this.attrs; } set open(v) { this._bool('open', v); }
    get tabIndex() { return this.attrs.tabindex != null ? +this.attrs.tabindex : /^(button|input|select|summary)$/.test(this.tag) ? 0 : -1; }
    get style() { return this._styleP || (this._style = new Style(this), this._styleP = new Proxy(this._style, styleProxy)); }
    get dataset() { return this._ds || (this._ds = new Proxy(this, { get: (el, k) => (typeof k === 'string' ? el.attrs['data-' + kebab(k)] : undefined), set: (el, k, v) => (el.setAttribute('data-' + kebab(k), v), true), has: (el, k) => 'data-' + kebab(k) in el.attrs, deleteProperty: (el, k) => (el.removeAttribute('data-' + kebab(k)), true) })); }
    get classList() {
      const el = this; return this._cl || (this._cl = {
        contains: (c) => el.classes().includes(c),
        add: (...cs) => { const l = el.classes().slice(); let ch = false; for (const c of cs) if (!l.includes(c)) { l.push(c); ch = true; } if (ch) el.setAttribute('class', l.join(' ')); },
        remove: (...cs) => { const l = el.classes().filter((c) => !cs.includes(c)); if (l.length !== el.classes().length) el.setAttribute('class', l.join(' ')); },
        toggle: (c, on) => { const has = el.classes().includes(c), want = on === undefined ? !has : !!on; if (want !== has) el.classList[want ? 'add' : 'remove'](c); return want; },
      });
    }
    // ----- tree -----
    elems() { return this.kids.filter((k) => k.nodeType === 1); }
    get children() { return this.elems(); }
    get childElementCount() { return this.elems().length; }
    get firstElementChild() { return this.elems()[0] || null; }
    get lastElementChild() { const e = this.elems(); return e[e.length - 1] || null; }
    index() { return this.parent ? this.parent.elems().indexOf(this) : 0; }
    prevElem() { if (!this.parent) return null; const k = this.parent.kids; for (let i = k.indexOf(this) - 1; i >= 0; i--) if (k[i].nodeType === 1) return k[i]; return null; }
    get previousElementSibling() { return this.prevElem(); }
    get nextElementSibling() { if (!this.parent) return null; const k = this.parent.kids; for (let i = k.indexOf(this) + 1; i < k.length; i++) if (k[i].nodeType === 1) return k[i]; return null; }
    _adopt(n) { if (typeof n === 'string') n = new Text(n); if (n.parent) n.remove(); n.parent = this; return n; }
    append(...ns) { for (const n of ns) this.kids.push(this._adopt(n)); P.touch(this, 'kids', ns); }
    prepend(...ns) { this.kids.unshift(...ns.map((n) => this._adopt(n))); P.touch(this, 'kids', ns); }
    appendChild(n) { this.append(n); return n; }
    removeChild(n) { n.remove(); return n; }
    insertBefore(n, ref) { n = this._adopt(n); const i = ref ? this.kids.indexOf(ref) : -1; if (i < 0) this.kids.push(n); else this.kids.splice(i, 0, n); P.touch(this, 'kids', [n]); return n; }
    replaceChildren(...ns) { for (const k of this.kids) k.parent = null; this.kids = []; this.append(...ns); }
    get textContent() { let s = ''; const w = (n) => { for (const k of n.kids) if (k.nodeType === 3) s += k.data; else w(k); }; w(this); return s; }
    set textContent(v) { for (const k of this.kids) k.parent = null; this.kids = []; v = String(v ?? ''); if (v) { const t = new Text(v); t.parent = this; this.kids.push(t); } P.touch(this, 'text'); }
    get innerText() { return this.textContent; } set innerText(v) { this.textContent = v; }
    get innerHTML() { return this.kids.map(serial).join(''); }
    set innerHTML(html) { for (const k of this.kids) k.parent = null; this.kids = []; parse(String(html), this); if (this.tag === 'select') this._idx = null; P.touch(this, 'kids', this.kids); }
    get outerHTML() { return serial(this); }
    insertAdjacentHTML(where, html) { const tmp = new Element(this.tag); parse(String(html), tmp); const ns = tmp.kids.slice(); for (const n of ns) n.parent = null; if (where === 'beforeend') this.append(...ns); else if (where === 'afterbegin') this.prepend(...ns); else if (this.parent) { let ref = where === 'beforebegin' ? this : this.parent.kids[this.parent.kids.indexOf(this) + 1]; for (const n of ns) this.parent.insertBefore(n, ref); } }
    // ----- finding -----
    matches(s) { return P.sel.any(this, P.sel.parse(s)); }
    closest(s) { const l = P.sel.parse(s); for (let n = this; n && n.nodeType === 1; n = n.parent) if (P.sel.any(n, l)) return n; return null; }
    querySelectorAll(s) { const l = P.sel.parse(s), out = []; const w = (n) => { for (const k of n.kids) if (k.nodeType === 1) { if (P.sel.any(k, l)) out.push(k); w(k); } }; w(this); return out; }
    querySelector(s) { const l = P.sel.parse(s); let hit = null; const w = (n) => { for (const k of n.kids) if (k.nodeType === 1 && !hit) { if (P.sel.any(k, l)) hit = k; else w(k); } }; w(this); return hit; }
    getElementsByTagName(t) { return this.querySelectorAll(t); }
    // ----- events -----
    addEventListener(type, fn, opt) { if (!fn) return; const cap = opt === true || !!(opt && opt.capture); const l = (this._ls || (this._ls = [])); if (!l.some((x) => x.type === type && x.fn === fn && x.cap === cap)) l.push({ type, fn, cap, once: !!(opt && opt.once) }); }
    removeEventListener(type, fn, opt) { const cap = opt === true || !!(opt && opt.capture); if (this._ls) this._ls = this._ls.filter((x) => !(x.type === type && x.fn === fn && x.cap === cap)); }
    dispatchEvent(e) { return P.events.dispatch(this, e); }
    click() { if (!this.disabled) P.events.click(this, { detail: 0, clientX: 0, clientY: 0, button: 0 }); }
    focus(o) { P.events.focus(this, o); }
    blur() { if (P.document.activeElement === this) P.events.focus(null); }
    setPointerCapture(id) { P.events.capture = this; }
    releasePointerCapture() { if (P.events.capture === this) P.events.capture = null; }
    hasPointerCapture() { return P.events.capture === this; }
    // ----- geometry: all in page pixels, worked out on demand -----
    _b() { P.flush(); return this.box; }
    get offsetWidth() { const b = this._b(); return b ? Math.round(b.w) : 0; }
    get offsetHeight() { const b = this._b(); return b ? Math.round(b.h) : 0; }
    get offsetLeft() { const b = this._b(); if (!b) return 0; const o = P.layout.offsetParent(this); return Math.round(b.ax - (o ? o.box.ax + o.box.bl : 0)); }
    get offsetTop() { const b = this._b(); if (!b) return 0; const o = P.layout.offsetParent(this); return Math.round(b.ay - (o ? o.box.ay + o.box.bt : 0)); }
    get offsetParent() { P.flush(); return P.layout.offsetParent(this); }
    get clientWidth() { const b = this._b(); return b ? Math.round(b.w - b.bl - b.br - (b.barV || 0)) : 0; }
    get clientHeight() { const b = this._b(); return b ? Math.round(b.h - b.bt - b.bb - (b.barH || 0)) : 0; }
    get scrollWidth() { const b = this._b(); return b ? Math.round(Math.max(b.sw || 0, b.w - b.bl - b.br - (b.barV || 0))) : 0; }
    get scrollHeight() { const b = this._b(); return b ? Math.round(Math.max(b.sh || 0, b.h - b.bt - b.bb - (b.barH || 0))) : 0; }
    get scrollLeft() { return this.scrollX; }
    set scrollLeft(v) { const b = this._b(); const max = b ? Math.max(0, (b.sw || 0) - (b.w - b.bl - b.br - (b.barV || 0))) : 0; v = Math.max(0, Math.min(max, +v || 0)); if (v !== this.scrollX) { this.scrollX = v; P.touch(this, 'scroll'); } }
    get scrollTop() { return this.scrollY; }
    set scrollTop(v) { const b = this._b(); const max = b ? Math.max(0, (b.sh || 0) - (b.h - b.bt - b.bb - (b.barH || 0))) : 0; v = Math.max(0, Math.min(max, +v || 0)); if (v !== this.scrollY) { this.scrollY = v; P.touch(this, 'scroll'); } }
    getBoundingClientRect() { const b = this._b(); if (!b) { const r = this.cs && this._shown ? P.layout.inlineRect(this) : null; return r ? { x: r[0], y: r[1], left: r[0], top: r[1], right: r[0] + r[2], bottom: r[1] + r[3], width: r[2], height: r[3] } : { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; } const [x, y] = P.layout.toScreen(this); return { x, y, left: x, top: y, right: x + b.w, bottom: y + b.h, width: b.w, height: b.h }; }
    scrollIntoView(o) { P.flush(); P.layout.reveal(this, o || {}); }
    // ----- form controls -----
    get options() { return this.querySelectorAll('option'); }
    get selectedIndex() { if (this._idx == null) { const o = this.options; this._idx = Math.max(0, o.findIndex((x) => 'selected' in x.attrs)); } return this._idx; }
    set selectedIndex(v) { if (v !== this._idx) { this._idx = v; P.touch(this); } }
    get value() {
      if (this.tag === 'select') { const o = this.options[this.selectedIndex]; return o ? o.attrs.value ?? o.textContent : ''; }
      if (this.tag === 'input') return this._value ?? this.attrs.value ?? '';
      if (this.tag === 'option') return this.attrs.value ?? this.textContent;
      return this.attrs.value ?? '';
    }
    set value(v) {
      v = String(v);
      if (this.tag === 'select') { const i = this.options.findIndex((o) => (o.attrs.value ?? o.textContent) === v); if (i >= 0) this.selectedIndex = i; }
      else if (this.tag === 'input') { if (v !== this._value) { this._value = v; this._caret = v.length; P.touch(this); } }
      else this.setAttribute('value', v);
    }
    // ----- a canvas in the page: the game draws on it, Paper shows it -----
    get raw() { if (!this._cv) { this._cv = P.platform.createCanvas(+this.attrs.width || 300, +this.attrs.height || 150); } return this._cv; }
    _sizeCanvas() { if (this.tag === 'canvas' && this._cv) { this._cv.width = +this.attrs.width || 300; this._cv.height = +this.attrs.height || 150; } }
    get width() { return this.tag === 'canvas' ? (this._cv ? this._cv.width : +this.attrs.width || 300) : +this.attrs.width || 0; }
    set width(v) { v = Math.max(0, Math.floor(+v || 0)); if (this.tag === 'canvas') { this.attrs.width = String(v); this.raw.width = v; P.touch(this, P.layout.sized(this) ? 'paint' : 'style'); } else this.setAttribute('width', v); }
    get height() { return this.tag === 'canvas' ? (this._cv ? this._cv.height : +this.attrs.height || 150) : +this.attrs.height || 0; }
    set height(v) { v = Math.max(0, Math.floor(+v || 0)); if (this.tag === 'canvas') { this.attrs.height = String(v); this.raw.height = v; P.touch(this, P.layout.sized(this) ? 'paint' : 'style'); } else this.setAttribute('height', v); }
    getContext(type, o) { return this.raw.getContext(type, o); }
    // ----- a dialog -----
    showModal() { if (this.open) return; this._back = P.document.activeElement; this.attrs.open = ''; this._modal = true; this._anim = null; P.modals.push(this); P.touch(this); P.events.focus(null); }
    show() { this.open = true; }
    close() { if (!this.open) return; delete this.attrs.open; this._modal = false; const i = P.modals.indexOf(this); if (i >= 0) P.modals.splice(i, 1); P.touch(this); const b = this._back; this._back = null; if (P.document.activeElement && this.contains(P.document.activeElement)) P.events.focus(b && b.isConnected ? b : null, { quiet: true }); P.events.fire(this, 'close', { bubbles: false }); }
  }

  // ----- reading markup -----
  function parse(html, into) {
    let i = 0, cur = into; const n = html.length;
    const text = (s) => { if (s) { const t = new Text(unesc(s)); t.parent = cur; cur.kids.push(t); } };
    while (i < n) {
      const lt = html.indexOf('<', i);
      if (lt < 0) { text(html.slice(i)); break; }
      if (lt > i) text(html.slice(i, lt));
      if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt); i = e < 0 ? n : e + 3; continue; }
      if (html[lt + 1] === '/') { const e = html.indexOf('>', lt), name = html.slice(lt + 2, e).trim().toLowerCase(); for (let p = cur; p && p !== into.parent; p = p.parent) if (p.tag === name) { cur = p === into ? into : p.parent; break; } i = e + 1; continue; }
      const m = /^<([a-zA-Z][\w-]*)/.exec(html.slice(lt, lt + 40)); if (!m) { text('<'); i = lt + 1; continue; }
      const el = new Element(m[1]); let j = lt + m[0].length, selfClose = false;
      for (;;) {
        while (j < n && /\s/.test(html[j])) j++;
        if (html[j] === '>') { j++; break; }
        if (html[j] === '/' && html[j + 1] === '>') { selfClose = true; j += 2; break; }
        if (j >= n) break;
        let k = j; while (k < n && !/[\s=>]/.test(html[k]) && !(html[k] === '/' && html[k + 1] === '>')) k++;
        const name = html.slice(j, k).toLowerCase(); j = k; let val = '';
        while (j < n && /\s/.test(html[j])) j++;
        if (html[j] === '=') { j++; while (j < n && /\s/.test(html[j])) j++; const q = html[j]; if (q === '"' || q === "'") { const e = html.indexOf(q, j + 1); val = html.slice(j + 1, e < 0 ? n : e); j = e < 0 ? n : e + 1; } else { k = j; while (k < n && !/[\s>]/.test(html[k])) k++; val = html.slice(j, k); j = k; } }
        if (!name) { j++; continue; }
        if (name === 'style') el.style.parse(unesc(val)); else el.attrs[name] = unesc(val);
      }
      if ((el.tag === 'p' || el.tag === 'option' || el.tag === 'tr' || el.tag === 'td' || el.tag === 'th') && cur.tag === el.tag && cur !== into) cur = cur.parent;   // an unclosed one ends where the next begins
      if (el.tag === 'tr' && cur.tag === 'table') { const tb = new Element('tbody'); tb.parent = cur; cur.kids.push(tb); cur = tb; }   // a row always sits in a row group, as in a browser
      el.parent = cur; cur.kids.push(el); i = j;
      if (!selfClose && !VOID.has(el.tag)) cur = el;
    }
  }
  function serial(n) {
    if (n.nodeType === 3) return esc(n.data);
    let s = '<' + n.tag; for (const k in n.attrs) s += ` ${k}="${escA(n.attrs[k])}"`; if (n._style && n._style.map.size) s += ` style="${escA(n._style.cssText)}"`;
    return VOID.has(n.tag) ? s + '>' : s + '>' + n.kids.map(serial).join('') + `</${n.tag}>`;
  }
  P.dom = { Node, Text, Element, parse, serial };
})(typeof globalThis !== 'undefined' ? globalThis : window);
