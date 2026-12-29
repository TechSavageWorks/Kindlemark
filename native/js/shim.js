// Kindlemark native host: the browser APIs the game uses, built on the native functions in `N`.
// Drawing calls are recorded into one Float64Array and handed to the host in a single call per flush.
// Every global defined here is an ordinary writable, configurable property.
(function (N) {
  'use strict';
  const G = globalThis, OP = N.ops, env = N.env;
  const BUF = 1 << 16, LIM = BUF - 96;
  const buf = new Float64Array(BUF);
  let n = 0, strs = [], target = 0, nextId = 2, lastP2D = null, lastP2DVer = -1;
  const flush = () => { if (n) { const k = n, s = strs; n = 0; if (s.length) strs = []; N.flush(buf, k, s); } };
  const reportError = (e) => { try { N.log(3, 'Uncaught ' + (e && e.stack ? (String(e.stack).startsWith(String(e.name)) ? e.stack : e + '\n' + e.stack) : String(e))); } catch (_) { /* nothing more to do */ } };
  const dom = (name, msg) => { const e = new Error(msg); e.name = name; return e; };

  // ---------- colors ----------
  const NAMED = { aliceblue: 'f0f8ff', antiquewhite: 'faebd7', aqua: '00ffff', aquamarine: '7fffd4', azure: 'f0ffff', beige: 'f5f5dc', bisque: 'ffe4c4', black: '000000', blanchedalmond: 'ffebcd', blue: '0000ff', blueviolet: '8a2be2', brown: 'a52a2a', burlywood: 'deb887', cadetblue: '5f9ea0', chartreuse: '7fff00', chocolate: 'd2691e', coral: 'ff7f50', cornflowerblue: '6495ed', cornsilk: 'fff8dc', crimson: 'dc143c', cyan: '00ffff', darkblue: '00008b', darkcyan: '008b8b', darkgoldenrod: 'b8860b', darkgray: 'a9a9a9', darkgreen: '006400', darkgrey: 'a9a9a9', darkkhaki: 'bdb76b', darkmagenta: '8b008b', darkolivegreen: '556b2f', darkorange: 'ff8c00', darkorchid: '9932cc', darkred: '8b0000', darksalmon: 'e9967a', darkseagreen: '8fbc8f', darkslateblue: '483d8b', darkslategray: '2f4f4f', darkslategrey: '2f4f4f', darkturquoise: '00ced1', darkviolet: '9400d3', deeppink: 'ff1493', deepskyblue: '00bfff', dimgray: '696969', dimgrey: '696969', dodgerblue: '1e90ff', firebrick: 'b22222', floralwhite: 'fffaf0', forestgreen: '228b22', fuchsia: 'ff00ff', gainsboro: 'dcdcdc', ghostwhite: 'f8f8ff', gold: 'ffd700', goldenrod: 'daa520', gray: '808080', green: '008000', greenyellow: 'adff2f', grey: '808080', honeydew: 'f0fff0', hotpink: 'ff69b4', indianred: 'cd5c5c', indigo: '4b0082', ivory: 'fffff0', khaki: 'f0e68c', lavender: 'e6e6fa', lavenderblush: 'fff0f5', lawngreen: '7cfc00', lemonchiffon: 'fffacd', lightblue: 'add8e6', lightcoral: 'f08080', lightcyan: 'e0ffff', lightgoldenrodyellow: 'fafad2', lightgray: 'd3d3d3', lightgreen: '90ee90', lightgrey: 'd3d3d3', lightpink: 'ffb6c1', lightsalmon: 'ffa07a', lightseagreen: '20b2aa', lightskyblue: '87cefa', lightslategray: '778899', lightslategrey: '778899', lightsteelblue: 'b0c4de', lightyellow: 'ffffe0', lime: '00ff00', limegreen: '32cd32', linen: 'faf0e6', magenta: 'ff00ff', maroon: '800000', mediumaquamarine: '66cdaa', mediumblue: '0000cd', mediumorchid: 'ba55d3', mediumpurple: '9370db', mediumseagreen: '3cb371', mediumslateblue: '7b68ee', mediumspringgreen: '00fa9a', mediumturquoise: '48d1cc', mediumvioletred: 'c71585', midnightblue: '191970', mintcream: 'f5fffa', mistyrose: 'ffe4e1', moccasin: 'ffe4b5', navajowhite: 'ffdead', navy: '000080', oldlace: 'fdf5e6', olive: '808000', olivedrab: '6b8e23', orange: 'ffa500', orangered: 'ff4500', orchid: 'da70d6', palegoldenrod: 'eee8aa', palegreen: '98fb98', paleturquoise: 'afeeee', palevioletred: 'db7093', papayawhip: 'ffefd5', peachpuff: 'ffdab9', peru: 'cd853f', pink: 'ffc0cb', plum: 'dda0dd', powderblue: 'b0e0e6', purple: '800080', rebeccapurple: '663399', red: 'ff0000', rosybrown: 'bc8f8f', royalblue: '4169e1', saddlebrown: '8b4513', salmon: 'fa8072', sandybrown: 'f4a460', seagreen: '2e8b57', seashell: 'fff5ee', sienna: 'a0522d', silver: 'c0c0c0', skyblue: '87ceeb', slateblue: '6a5acd', slategray: '708090', slategrey: '708090', snow: 'fffafa', springgreen: '00ff7f', steelblue: '4682b4', tan: 'd2b48c', teal: '008080', thistle: 'd8bfd8', tomato: 'ff6347', turquoise: '40e0d0', violet: 'ee82ee', wheat: 'f5deb3', white: 'ffffff', whitesmoke: 'f5f5f5', yellow: 'ffff00', yellowgreen: '9acd32' };
  const pack = (r, g, b, a) => (((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
  const c255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const hexv = (s) => (/^[0-9a-f]+$/.test(s) ? parseInt(s, 16) : NaN);
  function parseAlpha(t) { if (t === undefined) return 255; const v = t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t); return isNaN(v) ? -1 : c255(Math.max(0, Math.min(1, v)) * 255); }
  function parseArgs(body) { // "a, b, c" or "a b c / d"
    let alpha; const sl = body.indexOf('/');
    if (sl >= 0) { alpha = body.slice(sl + 1).trim(); body = body.slice(0, sl); }
    const parts = body.trim().split(/\s*,\s*|\s+/).filter((x) => x !== '');
    if (alpha === undefined && parts.length === 4) alpha = parts.pop();
    return parts.length === 3 ? [parts, alpha] : null;
  }
  const numRe = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(%|deg|rad|turn|grad)?$/;
  function parseColorRaw(str) {
    let s = String(str).trim().toLowerCase();
    if (s[0] === '#') {
      const h = s.slice(1), v = hexv(h); if (isNaN(v)) return -1;
      if (h.length === 3) return pack(((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, 255);
      if (h.length === 4) return pack(((v >> 12) & 15) * 17, ((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17);
      if (h.length === 6) return pack((v >> 16) & 255, (v >> 8) & 255, v & 255, 255);
      if (h.length === 8) return pack(Math.floor(v / 16777216) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
      return -1;
    }
    if (s === 'transparent') return 0;
    if (s === 'currentcolor') return 255;
    const nm = NAMED[s]; if (nm !== undefined) return ((parseInt(nm, 16) << 8) | 255) >>> 0;
    const m = /^(rgba?|hsla?)\((.*)\)$/.exec(s); if (!m) return -1;
    const pa = parseArgs(m[2]); if (!pa) return -1;
    const [p, at] = pa, a = parseAlpha(at); if (a < 0) return -1;
    for (const t of p) if (!numRe.test(t)) return -1;
    if (m[1][0] === 'r') {
      const ch = (t) => (t.endsWith('%') ? (parseFloat(t) * 255) / 100 : parseFloat(t));
      return pack(c255(ch(p[0])), c255(ch(p[1])), c255(ch(p[2])), a);
    }
    let h = parseFloat(p[0]); if (p[0].endsWith('rad')) h = (h * 180) / Math.PI; else if (p[0].endsWith('turn')) h *= 360; else if (p[0].endsWith('grad')) h *= 0.9;
    // The same sums as Chrome, in single precision, so colors that land on a half round the same way.
    const R = Math.fround; h = ((h % 360) + 360) % 360; const sat = R(Math.max(0, Math.min(1, parseFloat(p[1]) / 100))), l = R(Math.max(0, Math.min(1, parseFloat(p[2]) / 100)));
    const am = R(sat * Math.min(l, R(1 - l))), h30 = R(h / 30);
    const hue = (k0) => { const k = R(R(k0 + h30) % 12); return R(l - R(am * Math.max(-1, Math.min(R(k - 3), R(9 - k), 1)))) * 255; };
    return pack(c255(R(hue(0))), c255(R(hue(8))), c255(R(hue(4))), a);
  }
  let colorCache = new Map();
  function parseColor(str) {
    if (typeof str !== 'string') return -1;
    let v = colorCache.get(str);
    if (v === undefined) { v = parseColorRaw(str); if (colorCache.size > 4000) colorCache = new Map(); colorCache.set(str, v); }
    return v;
  }
  const h2 = (v) => (v < 16 ? '0' : '') + v.toString(16);
  function colorString(c) {
    const r = c >>> 24, g = (c >>> 16) & 255, b = (c >>> 8) & 255, a = c & 255;
    if (a === 255) return '#' + h2(r) + h2(g) + h2(b);
    let al = Math.round((a / 255) * 100) / 100; if (Math.round(al * 255) !== a) al = Math.round((a / 255) * 1000) / 1000;
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + al + ')';
  }

  // ---------- fonts ----------
  const fontCache = new Map(), WEIGHTS = { normal: 400, bold: 700, bolder: 700, lighter: 300 }, SIZES = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32 };
  function parseFont(str) {
    let hit = fontCache.get(str); if (hit !== undefined) return hit;
    hit = null;
    const m = /^\s*((?:(?:normal|italic|oblique(?:\s+[-\d.]+deg)?|small-caps|bold|bolder|lighter|[1-9]\d{0,3}|(?:ultra-|extra-|semi-)?(?:condensed|expanded))\s+)*)([\d.]+(?:px|pt|pc|em|rem|%|in|cm|mm|q)|xx-small|x-small|small|medium|large|x-large|xx-large)(?:\s*\/\s*[^\s,]+)?\s+(.+?)\s*$/i.exec(String(str));
    if (m) {
      let weight = 400, italic = false;
      for (const t of m[1].toLowerCase().split(/\s+/)) { if (t === 'italic' || t === 'oblique') italic = true; else if (WEIGHTS[t]) weight = WEIGHTS[t]; else if (/^\d+$/.test(t)) weight = Math.max(1, Math.min(1000, +t)); }
      const st = m[2].toLowerCase(), v = parseFloat(st);
      const size = SIZES[st] || (st.endsWith('px') ? v : st.endsWith('pt') ? (v * 4) / 3 : st.endsWith('pc') ? v * 16 : st.endsWith('rem') || st.endsWith('em') ? v * 16 : st.endsWith('%') ? v * 0.16 : st.endsWith('in') ? v * 96 : st.endsWith('cm') ? (v * 96) / 2.54 : st.endsWith('mm') ? (v * 96) / 25.4 : (v * 96) / 101.6);
      const fams = []; let ok = true;
      for (let f of m[3].split(',')) { f = f.trim(); const q = /^(["'])(.*)\1$/.exec(f); if (q) f = q[2]; else if (!f || /["']/.test(f)) ok = false; fams.push(f); }
      if (ok && isFinite(size) && fams.length) {
        const norm = (italic ? 'italic ' : '') + (weight === 400 ? '' : weight === 700 ? 'bold ' : weight + ' ') + +size.toFixed(4) + 'px ' + fams.map((f) => (/^[a-z-]+$/i.test(f) ? f : '"' + f + '"')).join(', ');
        hit = { id: N.font(fams.join('\n'), weight, italic, size), norm, size };
      }
    }
    if (fontCache.size > 2000) fontCache.clear();
    fontCache.set(str, hit);
    return hit;
  }
  const DEFAULT_FONT = parseFont('10px sans-serif');

  // ---------- filters ----------
  function parseFilter(str) { // returns a flat list of numbers, [] for none, or null when it cannot be read
    const s = String(str).trim(); if (s === 'none' || s === '') return [];
    const out = [], re = /([a-z-]+)\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*/gy; let m, end = 0;
    const amount = (t, d) => { if (t === '') return d; const v = parseFloat(t); return isNaN(v) ? NaN : t.endsWith('%') ? v / 100 : v; };
    const len = (t) => { const v = parseFloat(t); return /^[-+\d.e]+(px)?$/i.test(t) ? v : /em$/.test(t) ? v * 16 : NaN; };
    while ((m = re.exec(s))) {
      end = re.lastIndex; const f = m[1].toLowerCase(), a = m[2].trim(); let v;
      switch (f) {
        case 'blur': v = a === '' ? 0 : len(a); out.push(1, v); break;
        case 'brightness': v = amount(a, 1); out.push(2, v); break;
        case 'contrast': v = amount(a, 1); out.push(3, v); break;
        case 'grayscale': v = Math.min(1, amount(a, 1)); out.push(4, v); break;
        case 'hue-rotate': { v = parseFloat(a || '0'); if (/rad$/.test(a)) v = (v * 180) / Math.PI; else if (/turn$/.test(a)) v *= 360; else if (/grad$/.test(a)) v *= 0.9; out.push(5, v); break; }
        case 'invert': v = Math.min(1, amount(a, 1)); out.push(6, v); break;
        case 'opacity': v = Math.min(1, amount(a, 1)); out.push(7, v); break;
        case 'saturate': v = amount(a, 1); out.push(8, v); break;
        case 'sepia': v = Math.min(1, amount(a, 1)); out.push(9, v); break;
        case 'drop-shadow': {
          let col = 255; const cm = /(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]+|[a-z]+)\s*$/i.exec(a) || /^(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]+|[a-z]+)/i.exec(a); let rest = a;
          if (cm && isNaN(parseFloat(cm[1]))) { col = parseColor(cm[1]); if (col < 0) return null; rest = a.replace(cm[1], ' '); }
          const p = rest.trim().split(/\s+/).map(len); if (p.length < 2 || p.length > 3) return null; v = p[0] + p[1] + (p[2] || 0);
          out.push(10, p[0], p[1], p[2] || 0, col); break;
        }
        default: return null;
      }
      if (isNaN(v)) return null;
    }
    return end === s.length && out.length ? out : null;
  }

  // ---------- events ----------
  class Event {
    constructor(type, init) { this.type = String(type); this.bubbles = !!(init && init.bubbles); this.cancelable = !!(init && init.cancelable); this.composed = !!(init && init.composed); this.defaultPrevented = false; this.target = null; this.currentTarget = null; this.eventPhase = 0; this.timeStamp = N.now(); this.isTrusted = false; this._stop = 0; this._passive = false; }
    preventDefault() { if (this.cancelable && !this._passive) this.defaultPrevented = true; }
    stopPropagation() { if (!this._stop) this._stop = 1; }
    stopImmediatePropagation() { this._stop = 2; }
    composedPath() { return this._path ? this._path.map((t) => (t === winTarget ? G : t)) : []; }
    get returnValue() { return !this.defaultPrevented; }
    set returnValue(v) { if (!v) this.preventDefault(); }
    get cancelBubble() { return this._stop > 0; }
    set cancelBubble(v) { if (v) this.stopPropagation(); }
    get srcElement() { return this.target; }
  }
  Event.NONE = 0; Event.CAPTURING_PHASE = 1; Event.AT_TARGET = 2; Event.BUBBLING_PHASE = 3;
  class CustomEvent extends Event { constructor(type, init) { super(type, init); this.detail = init && init.detail !== undefined ? init.detail : null; } }
  class UIEvent extends Event { constructor(type, init) { super(type, init); this.detail = (init && init.detail) || 0; this.view = G; } }
  class FocusEvent extends UIEvent { constructor(type, init) { super(type, init); this.relatedTarget = (init && init.relatedTarget) || null; } }
  class MouseEvent extends UIEvent {
    constructor(type, init) {
      super(type, init); const i = init || {};
      this.clientX = +i.clientX || 0; this.clientY = +i.clientY || 0; this.screenX = i.screenX !== undefined ? +i.screenX : this.clientX; this.screenY = i.screenY !== undefined ? +i.screenY : this.clientY;
      this.movementX = +i.movementX || 0; this.movementY = +i.movementY || 0; this.button = i.button | 0; this.buttons = i.buttons | 0;
      this.ctrlKey = !!i.ctrlKey; this.shiftKey = !!i.shiftKey; this.altKey = !!i.altKey; this.metaKey = !!i.metaKey; this.relatedTarget = i.relatedTarget || null;
    }
    get x() { return this.clientX; } get y() { return this.clientY; }
    get pageX() { return this.clientX; } get pageY() { return this.clientY; }
    get offsetX() { const r = this.target && this.target.getBoundingClientRect ? this.target.getBoundingClientRect() : null; return this.clientX - (r ? r.left : 0); }
    get offsetY() { const r = this.target && this.target.getBoundingClientRect ? this.target.getBoundingClientRect() : null; return this.clientY - (r ? r.top : 0); }
    getModifierState(k) { return k === 'Control' ? this.ctrlKey : k === 'Shift' ? this.shiftKey : k === 'Alt' ? this.altKey : k === 'Meta' ? this.metaKey : false; }
  }
  class PointerEvent extends MouseEvent {
    constructor(type, init) { super(type, init); const i = init || {}; this.pointerId = i.pointerId | 0; this.pointerType = i.pointerType || ''; this.isPrimary = !!i.isPrimary; this.width = i.width === undefined ? 1 : +i.width; this.height = i.height === undefined ? 1 : +i.height; this.pressure = +i.pressure || 0; this.tangentialPressure = 0; this.tiltX = 0; this.tiltY = 0; this.twist = 0; }
    getCoalescedEvents() { return [this]; } getPredictedEvents() { return []; }
  }
  class WheelEvent extends MouseEvent { constructor(type, init) { super(type, init); const i = init || {}; this.deltaX = +i.deltaX || 0; this.deltaY = +i.deltaY || 0; this.deltaZ = +i.deltaZ || 0; this.deltaMode = i.deltaMode | 0; } get wheelDeltaY() { return -this.deltaY * 1.2; } get wheelDeltaX() { return -this.deltaX * 1.2; } get wheelDelta() { return -this.deltaY * 1.2; } }
  WheelEvent.DOM_DELTA_PIXEL = 0; WheelEvent.DOM_DELTA_LINE = 1; WheelEvent.DOM_DELTA_PAGE = 2;
  class KeyboardEvent extends UIEvent {
    constructor(type, init) { super(type, init); const i = init || {}; this.key = i.key === undefined ? '' : String(i.key); this.code = i.code === undefined ? '' : String(i.code); this.location = i.location | 0; this.repeat = !!i.repeat; this.isComposing = !!i.isComposing; this.ctrlKey = !!i.ctrlKey; this.shiftKey = !!i.shiftKey; this.altKey = !!i.altKey; this.metaKey = !!i.metaKey; this.keyCode = i.keyCode | 0; this.which = this.keyCode; this.charCode = 0; }
    getModifierState(k) { return k === 'Control' ? this.ctrlKey : k === 'Shift' ? this.shiftKey : k === 'Alt' ? this.altKey : k === 'Meta' ? this.metaKey : false; }
  }
  class EventTarget {
    constructor() { this._ls = null; }
    addEventListener(type, fn, opts) {
      if (fn == null) return; type = String(type);
      const capture = typeof opts === 'boolean' ? opts : !!(opts && opts.capture), o = opts && typeof opts === 'object' ? opts : null;
      const map = this._ls || (this._ls = new Map()); let list = map.get(type); if (!list) map.set(type, (list = []));
      for (const l of list) if (l.fn === fn && l.capture === capture) return;
      const rec = { fn, capture, once: !!(o && o.once), passive: !!(o && o.passive), gone: false }; list.push(rec);
      const sig = o && o.signal; if (sig) { if (sig.aborted) this.removeEventListener(type, fn, capture); else if (sig.addEventListener) sig.addEventListener('abort', () => this.removeEventListener(type, fn, capture), { once: true }); }
    }
    removeEventListener(type, fn, opts) {
      const capture = typeof opts === 'boolean' ? opts : !!(opts && opts.capture), list = this._ls && this._ls.get(String(type)); if (!list) return;
      for (let i = 0; i < list.length; i++) if (list[i].fn === fn && list[i].capture === capture) { list[i].gone = true; list.splice(i, 1); return; }
    }
    dispatchEvent(ev) { ev.isTrusted = false; return dispatch(this, ev); }
  }
  function invoke(t, ev, capture, both) {
    const self = t === winTarget ? G : t; ev.currentTarget = self;
    const list = t._ls && t._ls.get(ev.type);
    if (list && list.length) for (const l of list.slice()) {
      if (l.gone || (!both && l.capture !== capture)) continue;
      if (l.once) t.removeEventListener(ev.type, l.fn, l.capture);
      ev._passive = l.passive;
      try { if (typeof l.fn === 'function') l.fn.call(self, ev); else if (l.fn && typeof l.fn.handleEvent === 'function') l.fn.handleEvent(ev); } catch (e) { reportError(e); }
      ev._passive = false;
      if (ev._stop === 2) return;
    }
    if (!capture || both) { const h = self['on' + ev.type]; if (typeof h === 'function') { try { if (h.call(self, ev) === false) ev.preventDefault(); } catch (e) { reportError(e); } } }
  }
  function dispatch(target, ev) {
    const path = []; for (let t = target; t; t = t._parent) path.push(t);
    ev.target = target === winTarget ? G : target; ev._path = path; ev._stop = 0;
    for (let i = path.length - 1; i > 0 && !ev._stop; i--) { ev.eventPhase = 1; invoke(path[i], ev, true, false); }
    if (!ev._stop) { ev.eventPhase = 2; invoke(target, ev, true, false); if (ev._stop !== 2) invoke(target, ev, false, false); }
    if (ev.bubbles) for (let i = 1; i < path.length && !ev._stop; i++) { ev.eventPhase = 3; invoke(path[i], ev, false, false); }
    ev.eventPhase = 0; ev.currentTarget = null;
    return !ev.defaultPrevented;
  }
  const winTarget = new EventTarget(); winTarget._parent = null;

  // ---------- a very small document ----------
  class Style { setProperty(k, v) { this[k] = String(v); } getPropertyValue(k) { return this[k] === undefined ? '' : this[k]; } removeProperty(k) { const v = this[k]; delete this[k]; return v === undefined ? '' : v; } }
  class ClassList { constructor() { this._s = new Set(); } add(...a) { for (const x of a) this._s.add(x); } remove(...a) { for (const x of a) this._s.delete(x); } contains(x) { return this._s.has(x); } toggle(x, f) { const on = f === undefined ? !this._s.has(x) : !!f; if (on) this._s.add(x); else this._s.delete(x); return on; } get length() { return this._s.size; } toString() { return [...this._s].join(' '); } [Symbol.iterator]() { return this._s[Symbol.iterator](); } }
  class Node extends EventTarget {
    constructor() { super(); this._parent = null; this.childNodes = []; }
    get parentNode() { return this._parent; } get parentElement() { return this._parent instanceof Element ? this._parent : null; }
    get children() { return this.childNodes; } get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get isConnected() { for (let t = this; t; t = t._parent) if (t === document) return true; return false; }
    appendChild(c) { if (c._parent) c._parent.removeChild(c); c._parent = this; this.childNodes.push(c); return c; }
    append(...a) { for (const c of a) if (c instanceof Node) this.appendChild(c); }
    insertBefore(c, ref) { if (c._parent) c._parent.removeChild(c); c._parent = this; const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c); return c; }
    removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) { this.childNodes.splice(i, 1); c._parent = null; } return c; }
    remove() { if (this._parent) this._parent.removeChild(this); }
    contains(o) { for (let t = o; t; t = t._parent) if (t === this) return true; return false; }
    get ownerDocument() { return document; }
  }
  class Element extends Node {
    constructor(tag) { super(); this.tagName = this.nodeName = String(tag || 'div').toUpperCase(); this.nodeType = 1; this.style = new Style(); this.classList = new ClassList(); this.dataset = {}; this._attrs = new Map(); this.id = ''; this.hidden = false; this.textContent = ''; this.innerHTML = ''; this.tabIndex = -1; }
    get className() { return this.classList.toString(); } set className(v) { this.classList = new ClassList(); for (const c of String(v).split(/\s+/)) if (c) this.classList.add(c); }
    setAttribute(k, v) { this._attrs.set(String(k), String(v)); if (k === 'id') this.id = String(v); } getAttribute(k) { const v = this._attrs.get(String(k)); return v === undefined ? null : v; } hasAttribute(k) { return this._attrs.has(String(k)); } removeAttribute(k) { this._attrs.delete(String(k)); }
    querySelector() { return null; } querySelectorAll() { return []; } getElementsByTagName() { return []; } closest() { return null; } matches() { return false; }
    getBoundingClientRect() { return rect(0, 0, 0, 0); } getClientRects() { return []; }
    get clientWidth() { return 0; } get clientHeight() { return 0; } get offsetWidth() { return this.clientWidth; } get offsetHeight() { return this.clientHeight; }
    focus() {} blur() {} click() { dispatch(this, new MouseEvent('click', { bubbles: true, cancelable: true })); } scrollIntoView() {} animate() { return { cancel() {}, finished: Promise.resolve() }; }
    setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }
  }
  class HTMLElement extends Element {}
  const rect = (x, y, w, h) => ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() { return { x, y, width: w, height: h }; } });

  // ---------- canvas ----------
  const dim = (v, d) => { v = Number(v); return isFinite(v) && v >= 0 ? Math.min(32767, Math.floor(v)) : d; };
  const registry = new FinalizationRegistry((held) => { if (n > LIM) flush(); buf[n++] = held[0]; buf[n++] = held[1]; });
  class HTMLCanvasElement extends HTMLElement {
    constructor() { super('canvas'); this._w = 300; this._h = 150; this._id = 0; this._ctx = null; }
    get width() { return this._w; } set width(v) { this._w = dim(v, 300); this._size(); }
    get height() { return this._h; } set height(v) { this._h = dim(v, 150); this._size(); }
    _size() { if (this._ctx) { if (n > LIM) flush(); buf[n++] = OP.CREATE; buf[n++] = this._id; buf[n++] = this._w; buf[n++] = this._h; target = this._id; this._ctx._reset(); } }
    getContext(kind) {
      if (kind !== '2d') return null;
      if (!this._ctx) { if (!this._id) { this._id = nextId++; registry.register(this, [OP.FREE, this._id]); } this._ctx = new CanvasRenderingContext2D(this); this._size(); }
      return this._ctx;
    }
    toDataURL(type, q) { if (!this._w || !this._h) return 'data:,'; this.getContext('2d'); flush(); return N.toDataURL(this._id, String(type || 'image/png'), q === undefined ? -1 : +q); }
    toBlob(cb) { const s = this.toDataURL(); (G.setTimeout || setTimeout)(() => cb({ type: 'image/png', dataURL: s, size: s.length })); }
    getBoundingClientRect() { return this._id === 1 ? rect(0, 0, G.innerWidth, G.innerHeight) : rect(0, 0, this._w, this._h); }
    get clientWidth() { return this._id === 1 ? G.innerWidth : this._w; } get clientHeight() { return this._id === 1 ? G.innerHeight : this._h; }
  }

  class DOMPoint { constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; } matrixTransform(m) { return m.transformPoint(this); } static fromPoint(p) { return new DOMPoint(p.x, p.y, p.z, p.w); } }
  class DOMMatrix {
    constructor(init) { this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0; if (Array.isArray(init) && init.length === 6) [this.a, this.b, this.c, this.d, this.e, this.f] = init; else if (init && typeof init === 'object' && !Array.isArray(init)) { const g = (k, k2, dflt) => (init[k] !== undefined ? +init[k] : init[k2] !== undefined ? +init[k2] : dflt); this.a = g('a', 'm11', 1); this.b = g('b', 'm12', 0); this.c = g('c', 'm21', 0); this.d = g('d', 'm22', 1); this.e = g('e', 'm41', 0); this.f = g('f', 'm42', 0); } }
    get m11() { return this.a; } get m12() { return this.b; } get m21() { return this.c; } get m22() { return this.d; } get m41() { return this.e; } get m42() { return this.f; }
    get is2D() { return true; } get isIdentity() { return this.a === 1 && this.b === 0 && this.c === 0 && this.d === 1 && this.e === 0 && this.f === 0; }
    multiply(o) { o = o instanceof DOMMatrix ? o : new DOMMatrix(o); return new DOMMatrix([this.a * o.a + this.c * o.b, this.b * o.a + this.d * o.b, this.a * o.c + this.c * o.d, this.b * o.c + this.d * o.d, this.a * o.e + this.c * o.f + this.e, this.b * o.e + this.d * o.f + this.f]); }
    multiplySelf(o) { return Object.assign(this, this.multiply(o)); }
    translate(x = 0, y = 0) { return this.multiply([1, 0, 0, 1, x, y]); } translateSelf(x, y) { return Object.assign(this, this.translate(x, y)); }
    scale(x = 1, y = x) { return this.multiply([x, 0, 0, y, 0, 0]); } scaleSelf(x, y) { return Object.assign(this, this.scale(x, y)); }
    rotate(deg = 0) { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return this.multiply([c, s, -s, c, 0, 0]); } rotateSelf(d) { return Object.assign(this, this.rotate(d)); }
    inverse() { const det = this.a * this.d - this.b * this.c; if (!det) return new DOMMatrix([NaN, NaN, NaN, NaN, NaN, NaN]); return new DOMMatrix([this.d / det, -this.b / det, -this.c / det, this.a / det, (this.c * this.f - this.d * this.e) / det, (this.b * this.e - this.a * this.f) / det]); }
    invertSelf() { return Object.assign(this, this.inverse()); }
    transformPoint(p) { const x = (p && p.x) || 0, y = (p && p.y) || 0; return new DOMPoint(this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f, 0, 1); }
    toFloat64Array() { return new Float64Array([this.a, this.b, 0, 0, this.c, this.d, 0, 0, 0, 0, 1, 0, this.e, this.f, 0, 1]); }
    toString() { return 'matrix(' + [this.a, this.b, this.c, this.d, this.e, this.f].join(', ') + ')'; }
  }

  class ImageData {
    constructor(a, b, c) {
      if (typeof a === 'number') { this.width = a >>> 0; this.height = b >>> 0; if (!this.width || !this.height) throw dom('IndexSizeError', 'The source width or height is zero.'); this.data = new Uint8ClampedArray(this.width * this.height * 4); }
      else { if (!(a instanceof Uint8ClampedArray)) throw new TypeError('ImageData needs a Uint8ClampedArray'); this.data = a; this.width = b >>> 0; this.height = c === undefined ? a.length / 4 / this.width : c >>> 0; if (!this.width || a.length !== this.width * this.height * 4) throw dom('IndexSizeError', 'The data length does not match the size.'); }
      this.colorSpace = 'srgb';
    }
  }
  let gradVer = 1;
  class CanvasGradient {
    constructor(kind, p) { this._kind = kind; this._p = p; this._stops = []; this._ver = gradVer++; }
    addColorStop(off, color) { off = +off; if (!(off >= 0 && off <= 1)) throw dom('IndexSizeError', 'The offset ' + off + ' is outside the range 0 to 1.'); const c = parseColor(color); if (c < 0) throw dom('SyntaxError', "The colour '" + color + "' could not be read."); this._stops.push(off, c); this._ver = gradVer++; }
  }
  const REPS = { repeat: 0, 'repeat-x': 1, 'repeat-y': 2, 'no-repeat': 3, '': 0 };
  class CanvasPattern {
    constructor(src, rep) { this._id = nextId++; registry.register(this, [OP.PATTERN_FREE, this._id]); if (n > LIM) flush(); buf[n++] = OP.PATTERN_NEW; buf[n++] = this._id; buf[n++] = src._ctx ? src._id : 0; buf[n++] = rep; }
    setTransform(m) { const a = m && m.a !== undefined ? m : new DOMMatrix(m); if (n > LIM) flush(); buf[n++] = OP.PATTERN_XFORM; buf[n++] = this._id; buf[n++] = a.a; buf[n++] = a.b; buf[n++] = a.c; buf[n++] = a.d; buf[n++] = a.e; buf[n++] = a.f; }
  }

  const EMPTY = Object.freeze([]);
  class State {
    constructor() { this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0; this.fill = '#000000'; this.fillC = 255; this.fillV = 0; this.stroke = '#000000'; this.strokeC = 255; this.strokeV = 0; this.lw = 1; this.cap = 'butt'; this.join = 'miter'; this.miter = 10; this.dash = EMPTY; this.dashOff = 0; this.alpha = 1; this.gco = 'source-over'; this.smooth = true; this.quality = 'low'; this.shColor = 'rgba(0, 0, 0, 0)'; this.shC = 0; this.shBlur = 0; this.shX = 0; this.shY = 0; this.filter = 'none'; this.font = DEFAULT_FONT.norm; this.fontId = DEFAULT_FONT.id; this.align = 'start'; this.baseline = 'alphabetic'; this.dir = 'inherit'; this.ls = '0px'; this.ws = '0px'; this.kern = 'auto'; }
    clone() { const s = Object.create(State.prototype); s.a = this.a; s.b = this.b; s.c = this.c; s.d = this.d; s.e = this.e; s.f = this.f; s.fill = this.fill; s.fillC = this.fillC; s.fillV = this.fillV; s.stroke = this.stroke; s.strokeC = this.strokeC; s.strokeV = this.strokeV; s.lw = this.lw; s.cap = this.cap; s.join = this.join; s.miter = this.miter; s.dash = this.dash; s.dashOff = this.dashOff; s.alpha = this.alpha; s.gco = this.gco; s.smooth = this.smooth; s.quality = this.quality; s.shColor = this.shColor; s.shC = this.shC; s.shBlur = this.shBlur; s.shX = this.shX; s.shY = this.shY; s.filter = this.filter; s.font = this.font; s.fontId = this.fontId; s.align = this.align; s.baseline = this.baseline; s.dir = this.dir; s.ls = this.ls; s.ws = this.ws; s.kern = this.kern; return s; }
  }
  const CAPS = { butt: 0, round: 1, square: 2 }, JOINS = { miter: 0, round: 1, bevel: 2 }, QUALS = { low: 0, medium: 1, high: 2 };
  const ALIGNS = { start: 0, end: 1, left: 2, right: 3, center: 4 }, BASES = { alphabetic: 0, top: 1, hanging: 2, middle: 3, ideographic: 4, bottom: 5 };
  const BLENDS = {}; ['source-over', 'source-in', 'source-out', 'source-atop', 'destination-over', 'destination-in', 'destination-out', 'destination-atop', 'lighter', 'copy', 'xor', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'].forEach((k, i) => (BLENDS[k] = i));
  const fin = Number.isFinite;

  // Path building shared by the 2D context (which writes into the command buffer) and Path2D (which keeps its own list).
  function radii4(r) { // -> [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y] or null
    const one = (v) => { if (typeof v === 'number' || v === undefined) { const x = v === undefined ? 0 : v; if (x < 0) throw new RangeError('Radius value ' + x + ' is negative.'); return [x, x]; } const x = +v.x || 0, y = +v.y || 0; if (x < 0 || y < 0) throw new RangeError('Radius value is negative.'); return [x, y]; };
    let a = Array.isArray(r) ? r.map(one) : [one(r)];
    if (a.length < 1 || a.length > 4) throw new RangeError(a.length + ' radii provided. Between one and four radii are necessary.');
    const [tl, tr, br, bl] = a.length === 1 ? [a[0], a[0], a[0], a[0]] : a.length === 2 ? [a[0], a[1], a[0], a[1]] : a.length === 3 ? [a[0], a[1], a[2], a[1]] : a;
    return [tl[0], tl[1], tr[0], tr[1], br[0], br[1], bl[0], bl[1]];
  }
  function roundRectArgs(x, y, w, h, r) {
    let q = radii4(r);
    if (w < 0) { x += w; w = -w; q = [q[2], q[3], q[0], q[1], q[6], q[7], q[4], q[5]]; }
    if (h < 0) { y += h; h = -h; q = [q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]]; }
    return [x, y, w, h, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]];
  }
  const svgIds = new Map();
  let p2dId = 1;
  class Path2D {
    constructor(init) {
      this._o = []; this._ver = 0; this._pid = p2dId++;
      if (init instanceof Path2D) this._o = init._o.slice();
      else if (typeof init === 'string') { let id = svgIds.get(init); if (id === undefined) { id = N.svgPath(init); svgIds.set(init, id); } this._o.push(OP.P_SVG, id); }
    }
    addPath(p, m) { if (!(p instanceof Path2D)) throw new TypeError('addPath needs a Path2D'); const t = m ? (m.a !== undefined ? m : new DOMMatrix(m)) : null; const o = this._o; if (t) o.push(OP.P_PUSH, t.a, t.b, t.c, t.d, t.e, t.f); else o.push(OP.P_PUSH, 1, 0, 0, 1, 0, 0); for (const v of p._o.slice()) o.push(v); o.push(OP.P_POP); this._ver++; }
    closePath() { this._o.push(OP.CLOSE_PATH); this._ver++; }
    moveTo(x, y) { this._o.push(OP.MOVE_TO, +x, +y); this._ver++; }
    lineTo(x, y) { this._o.push(OP.LINE_TO, +x, +y); this._ver++; }
    quadraticCurveTo(a, b, x, y) { this._o.push(OP.QUAD_TO, +a, +b, +x, +y); this._ver++; }
    bezierCurveTo(a, b, c, d, x, y) { this._o.push(OP.CUBIC_TO, +a, +b, +c, +d, +x, +y); this._ver++; }
    arc(x, y, r, a0, a1, ccw) { if (r < 0) throw dom('IndexSizeError', 'The radius provided (' + r + ') is negative.'); this._o.push(OP.ARC, +x, +y, +r, +a0, +a1, ccw ? 1 : 0); this._ver++; }
    arcTo(x1, y1, x2, y2, r) { if (r < 0) throw dom('IndexSizeError', 'The radius provided (' + r + ') is negative.'); this._o.push(OP.ARC_TO, +x1, +y1, +x2, +y2, +r); this._ver++; }
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) { if (rx < 0 || ry < 0) throw dom('IndexSizeError', 'A radius provided is negative.'); this._o.push(OP.ELLIPSE, +x, +y, +rx, +ry, +rot, +a0, +a1, ccw ? 1 : 0); this._ver++; }
    rect(x, y, w, h) { this._o.push(OP.RECT, +x, +y, +w, +h); this._ver++; }
    roundRect(x, y, w, h, r) { x = +x; y = +y; w = +w; h = +h; if (!fin(x + y + w + h)) return; this._o.push(OP.ROUND_RECT, ...roundRectArgs(x, y, w, h, r)); this._ver++; }
  }
  function sendPath(p) {
    if (lastP2D === p && lastP2DVer === p._ver) return;
    const o = p._o, len = o.length;
    if (len + 4 > BUF - n) flush();
    if (len + 4 > BUF) { const t = new Float64Array(len + 2); t[0] = OP.P2D_BEGIN; t.set(o, 1); t[len + 1] = OP.P2D_END; N.flush(t, len + 2, EMPTY); }
    else { buf[n++] = OP.P2D_BEGIN; for (let i = 0; i < len; i++) buf[n++] = o[i]; buf[n++] = OP.P2D_END; }
    lastP2D = p; lastP2DVer = p._ver;
  }
  function sendGrad(code, g) {
    const st = g._stops, p = g._p;
    if (n + st.length + 12 > BUF) flush();
    buf[n++] = code; buf[n++] = g._kind; for (let i = 0; i < 6; i++) buf[n++] = p[i]; buf[n++] = st.length / 2; for (let i = 0; i < st.length; i++) buf[n++] = st[i];
  }

  class TextMetrics { constructor(o) { Object.assign(this, o); } }
  class Shader { constructor(info) { this._id = info.id; this.uniforms = info.uniforms; this.children = info.children; this._slots = info.slots; registry.register(this, [OP.SHADER_FREE, this._id]); } }

  class CanvasRenderingContext2D {
    constructor(canvas) { this.canvas = canvas; this._id = canvas._id; this._s = new State(); this._stack = []; }
    _reset() { this._s = new State(); this._stack = []; }
    _t() { if (n > LIM) flush(); if (target !== this._id) { buf[n++] = OP.TARGET; buf[n++] = this._id; target = this._id; } }
    _tf() { this._t(); const s = this._s; if (s.fillV && s.fill._ver !== s.fillV) { sendGrad(OP.FILL_GRAD, s.fill); s.fillV = s.fill._ver; } }
    _ts() { this._t(); const s = this._s; if (s.strokeV && s.stroke._ver !== s.strokeV) { sendGrad(OP.STROKE_GRAD, s.stroke); s.strokeV = s.stroke._ver; } }
    getContextAttributes() { return { alpha: true, colorSpace: 'srgb', desynchronized: false, willReadFrequently: false }; }
    isContextLost() { return false; }
    // state
    save() { this._t(); buf[n++] = OP.SAVE; this._stack.push(this._s); this._s = this._s.clone(); }
    restore() { if (!this._stack.length) return; this._t(); buf[n++] = OP.RESTORE; this._s = this._stack.pop(); }
    reset() { this._t(); buf[n++] = OP.RESET; this._reset(); }
    _m() { const s = this._s; this._t(); buf[n++] = OP.SET_TRANSFORM; buf[n++] = s.a; buf[n++] = s.b; buf[n++] = s.c; buf[n++] = s.d; buf[n++] = s.e; buf[n++] = s.f; }
    translate(x, y) { x = +x; y = +y; if (!fin(x + y)) return; const s = this._s; s.e += s.a * x + s.c * y; s.f += s.b * x + s.d * y; this._m(); }
    scale(x, y) { x = +x; y = +y; if (!fin(x + y)) return; const s = this._s; s.a *= x; s.b *= x; s.c *= y; s.d *= y; this._m(); }
    rotate(r) { r = +r; if (!fin(r)) return; const s = this._s, co = Math.cos(r), si = Math.sin(r), a = s.a, b = s.b; s.a = a * co + s.c * si; s.b = b * co + s.d * si; s.c = s.c * co - a * si; s.d = s.d * co - b * si; this._m(); }
    transform(a, b, c, d, e, f) { a = +a; b = +b; c = +c; d = +d; e = +e; f = +f; if (!fin(a + b + c + d + e + f)) return; const s = this._s, A = s.a, B = s.b, C = s.c, D = s.d; s.a = A * a + C * b; s.b = B * a + D * b; s.c = A * c + C * d; s.d = B * c + D * d; s.e += A * e + C * f; s.f += B * e + D * f; this._m(); }
    setTransform(a, b, c, d, e, f) { if (a !== null && typeof a === 'object') { const m = a; a = m.a !== undefined ? m.a : m.m11 !== undefined ? m.m11 : 1; b = m.b !== undefined ? m.b : m.m12 || 0; c = m.c !== undefined ? m.c : m.m21 || 0; d = m.d !== undefined ? m.d : m.m22 !== undefined ? m.m22 : 1; e = m.e !== undefined ? m.e : m.m41 || 0; f = m.f !== undefined ? m.f : m.m42 || 0; } else if (a === undefined) { a = 1; b = 0; c = 0; d = 1; e = 0; f = 0; } a = +a; b = +b; c = +c; d = +d; e = +e; f = +f; if (!fin(a + b + c + d + e + f)) return; const s = this._s; s.a = a; s.b = b; s.c = c; s.d = d; s.e = e; s.f = f; this._m(); }
    resetTransform() { this.setTransform(1, 0, 0, 1, 0, 0); }
    getTransform() { const s = this._s; return new DOMMatrix([s.a, s.b, s.c, s.d, s.e, s.f]); }
    // styles
    get fillStyle() { return this._s.fill; }
    set fillStyle(v) {
      const s = this._s;
      if (typeof v === 'string') { const c = parseColor(v); if (c < 0) return; if (s.fillC === c) return; this._t(); buf[n++] = OP.FILL_COLOR; buf[n++] = c; s.fillC = c; s.fillV = 0; s.fill = colorString(c); }
      else if (v instanceof CanvasGradient) { this._t(); sendGrad(OP.FILL_GRAD, v); s.fill = v; s.fillC = -1; s.fillV = v._ver; }
      else if (v instanceof CanvasPattern) { this._t(); buf[n++] = OP.FILL_PATTERN; buf[n++] = v._id; s.fill = v; s.fillC = -1; s.fillV = 0; }
    }
    get strokeStyle() { return this._s.stroke; }
    set strokeStyle(v) {
      const s = this._s;
      if (typeof v === 'string') { const c = parseColor(v); if (c < 0) return; if (s.strokeC === c) return; this._t(); buf[n++] = OP.STROKE_COLOR; buf[n++] = c; s.strokeC = c; s.strokeV = 0; s.stroke = colorString(c); }
      else if (v instanceof CanvasGradient) { this._t(); sendGrad(OP.STROKE_GRAD, v); s.stroke = v; s.strokeC = -1; s.strokeV = v._ver; }
      else if (v instanceof CanvasPattern) { this._t(); buf[n++] = OP.STROKE_PATTERN; buf[n++] = v._id; s.stroke = v; s.strokeC = -1; s.strokeV = 0; }
    }
    _set(code, v) { this._t(); buf[n++] = code; buf[n++] = v; }
    get lineWidth() { return this._s.lw; } set lineWidth(v) { v = +v; if (!(v > 0) || !fin(v) || v === this._s.lw) return; this._s.lw = v; this._set(OP.LINE_WIDTH, v); }
    get lineCap() { return this._s.cap; } set lineCap(v) { const k = CAPS[v]; if (k === undefined || v === this._s.cap) return; this._s.cap = v; this._set(OP.LINE_CAP, k); }
    get lineJoin() { return this._s.join; } set lineJoin(v) { const k = JOINS[v]; if (k === undefined || v === this._s.join) return; this._s.join = v; this._set(OP.LINE_JOIN, k); }
    get miterLimit() { return this._s.miter; } set miterLimit(v) { v = +v; if (!(v > 0) || !fin(v) || v === this._s.miter) return; this._s.miter = v; this._set(OP.MITER, v); }
    setLineDash(a) { if (!a || typeof a.length !== 'number') throw new TypeError('setLineDash needs a list of numbers'); const d = []; for (let i = 0; i < a.length; i++) { const v = +a[i]; if (!fin(v) || v < 0) return; d.push(v); } if (d.length & 1) d.push(...d); this._s.dash = d; this._t(); if (n + d.length + 2 > BUF) flush(); buf[n++] = OP.DASH; buf[n++] = d.length; for (const v of d) buf[n++] = v; }
    getLineDash() { return this._s.dash.slice(); }
    get lineDashOffset() { return this._s.dashOff; } set lineDashOffset(v) { v = +v; if (!fin(v) || v === this._s.dashOff) return; this._s.dashOff = v; this._set(OP.DASH_OFFSET, v); }
    get globalAlpha() { return this._s.alpha; } set globalAlpha(v) { v = +v; if (!(v >= 0 && v <= 1) || v === this._s.alpha) return; this._s.alpha = v; this._set(OP.ALPHA, v); }
    get globalCompositeOperation() { return this._s.gco; } set globalCompositeOperation(v) { const k = BLENDS[v]; if (k === undefined || v === this._s.gco) return; this._s.gco = v; this._set(OP.BLEND, k); }
    get imageSmoothingEnabled() { return this._s.smooth; } set imageSmoothingEnabled(v) { v = !!v; if (v === this._s.smooth) return; this._s.smooth = v; this._set(OP.SMOOTHING, v ? 1 : 0); }
    get imageSmoothingQuality() { return this._s.quality; } set imageSmoothingQuality(v) { const k = QUALS[v]; if (k === undefined || v === this._s.quality) return; this._s.quality = v; this._set(OP.QUALITY, k); }
    get shadowColor() { return this._s.shColor; } set shadowColor(v) { const c = parseColor(v); if (c < 0 || c === this._s.shC) return; this._s.shC = c; this._s.shColor = colorString(c); this._set(OP.SHADOW_COLOR, c); }
    get shadowBlur() { return this._s.shBlur; } set shadowBlur(v) { v = +v; if (!(v >= 0) || !fin(v) || v === this._s.shBlur) return; this._s.shBlur = v; this._set(OP.SHADOW_BLUR, v); }
    get shadowOffsetX() { return this._s.shX; } set shadowOffsetX(v) { v = +v; if (!fin(v) || v === this._s.shX) return; this._s.shX = v; this._t(); buf[n++] = OP.SHADOW_OFF; buf[n++] = v; buf[n++] = this._s.shY; }
    get shadowOffsetY() { return this._s.shY; } set shadowOffsetY(v) { v = +v; if (!fin(v) || v === this._s.shY) return; this._s.shY = v; this._t(); buf[n++] = OP.SHADOW_OFF; buf[n++] = this._s.shX; buf[n++] = v; }
    get filter() { return this._s.filter; } set filter(v) { if (v === this._s.filter) return; const f = parseFilter(v); if (!f) return; this._s.filter = String(v); this._t(); buf[n++] = OP.FILTER; buf[n++] = f.length; for (const x of f) buf[n++] = x; }
    get font() { return this._s.font; } set font(v) { const f = parseFont(v); if (!f || f.id === this._s.fontId) { if (f) this._s.font = f.norm; return; } this._s.font = f.norm; this._s.fontId = f.id; this._set(OP.FONT, f.id); }
    get textAlign() { return this._s.align; } set textAlign(v) { const k = ALIGNS[v]; if (k === undefined || v === this._s.align) return; this._s.align = v; this._set(OP.TEXT_ALIGN, k); }
    get textBaseline() { return this._s.baseline; } set textBaseline(v) { const k = BASES[v]; if (k === undefined || v === this._s.baseline) return; this._s.baseline = v; this._set(OP.TEXT_BASELINE, k); }
    get direction() { return this._s.dir; } set direction(v) { if (v === 'ltr' || v === 'rtl' || v === 'inherit') this._s.dir = v; }
    get letterSpacing() { return this._s.ls; } set letterSpacing(v) { const m = /^(-?[\d.]+)px$/.exec(String(v)); if (!m) return; this._s.ls = +m[1] + 'px'; this._set(OP.LETTER_SPACING, +m[1]); }
    get wordSpacing() { return this._s.ws; } set wordSpacing(v) { if (/^-?[\d.]+px$/.test(String(v))) this._s.ws = String(v); }
    get fontKerning() { return this._s.kern; } set fontKerning(v) { if (v === 'auto' || v === 'normal' || v === 'none') this._s.kern = v; }
    // paths
    beginPath() { this._t(); buf[n++] = OP.BEGIN_PATH; }
    closePath() { this._t(); buf[n++] = OP.CLOSE_PATH; }
    moveTo(x, y) { this._t(); buf[n++] = OP.MOVE_TO; buf[n++] = x; buf[n++] = y; }
    lineTo(x, y) { this._t(); buf[n++] = OP.LINE_TO; buf[n++] = x; buf[n++] = y; }
    quadraticCurveTo(a, b, x, y) { this._t(); buf[n++] = OP.QUAD_TO; buf[n++] = a; buf[n++] = b; buf[n++] = x; buf[n++] = y; }
    bezierCurveTo(a, b, c, d, x, y) { this._t(); buf[n++] = OP.CUBIC_TO; buf[n++] = a; buf[n++] = b; buf[n++] = c; buf[n++] = d; buf[n++] = x; buf[n++] = y; }
    arc(x, y, r, a0, a1, ccw) { if (r < 0) throw dom('IndexSizeError', 'The radius provided (' + r + ') is negative.'); this._t(); buf[n++] = OP.ARC; buf[n++] = x; buf[n++] = y; buf[n++] = r; buf[n++] = a0; buf[n++] = a1; buf[n++] = ccw ? 1 : 0; }
    arcTo(x1, y1, x2, y2, r) { if (r < 0) throw dom('IndexSizeError', 'The radius provided (' + r + ') is negative.'); this._t(); buf[n++] = OP.ARC_TO; buf[n++] = x1; buf[n++] = y1; buf[n++] = x2; buf[n++] = y2; buf[n++] = r; }
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) { if (rx < 0 || ry < 0) throw dom('IndexSizeError', 'A radius provided is negative.'); this._t(); buf[n++] = OP.ELLIPSE; buf[n++] = x; buf[n++] = y; buf[n++] = rx; buf[n++] = ry; buf[n++] = rot; buf[n++] = a0; buf[n++] = a1; buf[n++] = ccw ? 1 : 0; }
    rect(x, y, w, h) { this._t(); buf[n++] = OP.RECT; buf[n++] = x; buf[n++] = y; buf[n++] = w; buf[n++] = h; }
    roundRect(x, y, w, h, r) { x = +x; y = +y; w = +w; h = +h; if (!fin(x + y + w + h)) return; const a = roundRectArgs(x, y, w, h, r); this._t(); buf[n++] = OP.ROUND_RECT; for (let i = 0; i < 12; i++) buf[n++] = a[i]; }
    // drawing
    fill(a, b) { if (a instanceof Path2D) { sendPath(a); this._tf(); buf[n++] = OP.FILL_P; buf[n++] = b === 'evenodd' ? 1 : 0; } else { this._tf(); buf[n++] = OP.FILL; buf[n++] = a === 'evenodd' ? 1 : 0; } }
    stroke(a) { if (a instanceof Path2D) { sendPath(a); this._ts(); buf[n++] = OP.STROKE_P; } else { this._ts(); buf[n++] = OP.STROKE; } }
    clip(a, b) { if (a instanceof Path2D) { sendPath(a); this._t(); buf[n++] = OP.CLIP_P; buf[n++] = b === 'evenodd' ? 1 : 0; } else { this._t(); buf[n++] = OP.CLIP; buf[n++] = a === 'evenodd' ? 1 : 0; } }
    isPointInPath(a, b, c, d) { let p = null, x, y, rule; if (a instanceof Path2D) { p = a; x = b; y = c; rule = d; sendPath(p); } else { x = a; y = b; rule = c; } this._t(); flush(); return N.pointIn(this._id, p ? 1 : 0, +x, +y, rule === 'evenodd' ? 1 : 0, 0); }
    isPointInStroke(a, b, c) { let p = null, x, y; if (a instanceof Path2D) { p = a; x = b; y = c; sendPath(p); } else { x = a; y = b; } this._t(); flush(); return N.pointIn(this._id, p ? 1 : 0, +x, +y, 0, 1); }
    fillRect(x, y, w, h) { this._tf(); buf[n++] = OP.FILL_RECT; buf[n++] = x; buf[n++] = y; buf[n++] = w; buf[n++] = h; }
    strokeRect(x, y, w, h) { this._ts(); buf[n++] = OP.STROKE_RECT; buf[n++] = x; buf[n++] = y; buf[n++] = w; buf[n++] = h; }
    clearRect(x, y, w, h) { this._t(); buf[n++] = OP.CLEAR_RECT; buf[n++] = x; buf[n++] = y; buf[n++] = w; buf[n++] = h; }
    _text(code, text, x, y, mw) { if (mw !== undefined) { mw = +mw; if (!(mw > 0)) return; } else mw = -1; strs.push(String(text).replace(/[\t\n\v\f\r]/g, ' ')); buf[n++] = code; buf[n++] = strs.length - 1; buf[n++] = x; buf[n++] = y; buf[n++] = mw; }
    fillText(t, x, y, mw) { this._tf(); this._text(OP.FILL_TEXT, t, x, y, mw); }
    strokeText(t, x, y, mw) { this._ts(); this._text(OP.STROKE_TEXT, t, x, y, mw); }
    measureText(text) {
      const s = this._s, m = N.measureText(s.fontId, String(text).replace(/[\t\n\v\f\r]/g, ' '), parseFloat(s.ls) || 0), w = m[0];
      const al = s.align, dx = al === 'center' ? w / 2 : al === 'right' || al === 'end' ? w : 0;
      const bl = s.baseline, by = bl === 'top' ? m[7] : bl === 'hanging' ? m[9] : bl === 'middle' ? (m[7] - m[8]) / 2 : bl === 'ideographic' ? -m[6] : bl === 'bottom' ? -m[8] : 0;
      return new TextMetrics({ width: w, actualBoundingBoxLeft: dx - m[1], actualBoundingBoxRight: m[2] - dx, actualBoundingBoxAscent: m[3] - by, actualBoundingBoxDescent: m[4] + by, fontBoundingBoxAscent: m[5] - by, fontBoundingBoxDescent: m[6] + by, emHeightAscent: m[7] - by, emHeightDescent: m[8] + by, hangingBaseline: m[9] - by, alphabeticBaseline: -by, ideographicBaseline: -m[6] - by });
    }
    drawImage(src, a, b, c, d, e, f, g, h) {
      if (!(src instanceof HTMLCanvasElement)) { if (src && src._canvas instanceof HTMLCanvasElement) src = src._canvas; else throw new TypeError('drawImage: the source must be a canvas'); }
      if (!src._w || !src._h) throw dom('InvalidStateError', 'The source canvas has a width or height of 0.');
      if (!src._ctx) return;
      this._t(); buf[n++] = OP.DRAW_IMAGE; buf[n++] = src._id;
      if (c === undefined) { buf[n++] = 0; buf[n++] = 0; buf[n++] = src._w; buf[n++] = src._h; buf[n++] = a; buf[n++] = b; buf[n++] = src._w; buf[n++] = src._h; }
      else if (e === undefined) { buf[n++] = 0; buf[n++] = 0; buf[n++] = src._w; buf[n++] = src._h; buf[n++] = a; buf[n++] = b; buf[n++] = c; buf[n++] = d; }
      else { buf[n++] = a; buf[n++] = b; buf[n++] = c; buf[n++] = d; buf[n++] = e; buf[n++] = f; buf[n++] = g; buf[n++] = h; }
    }
    createLinearGradient(x0, y0, x1, y1) { if (!fin(x0 + y0 + x1 + y1)) throw new TypeError('The values are not finite.'); return new CanvasGradient(0, [+x0, +y0, +x1, +y1, 0, 0]); }
    createRadialGradient(x0, y0, r0, x1, y1, r1) { if (!fin(x0 + y0 + r0 + x1 + y1 + r1)) throw new TypeError('The values are not finite.'); if (r0 < 0 || r1 < 0) throw dom('IndexSizeError', 'A radius is negative.'); return new CanvasGradient(1, [+x0, +y0, +r0, +x1, +y1, +r1]); }
    createConicGradient(a, x, y) { if (!fin(a + x + y)) throw new TypeError('The values are not finite.'); return new CanvasGradient(2, [+a, +x, +y, 0, 0, 0]); }
    createPattern(src, rep) {
      if (!(src instanceof HTMLCanvasElement)) throw new TypeError('createPattern: the source must be a canvas');
      const r = REPS[rep == null ? '' : rep]; if (r === undefined) throw dom('SyntaxError', "The repetition '" + rep + "' is not one of repeat, repeat-x, repeat-y or no-repeat.");
      if (!src._w || !src._h) throw dom('InvalidStateError', 'The source canvas has a width or height of 0.');
      return new CanvasPattern(src, r);
    }
    createImageData(a, b) { if (a instanceof ImageData) return new ImageData(a.width, a.height); return new ImageData(Math.abs(a), Math.abs(b)); }
    getImageData(x, y, w, h) {
      x = Math.trunc(x); y = Math.trunc(y); w = Math.trunc(w); h = Math.trunc(h); if (!w || !h) throw dom('IndexSizeError', 'The source width or height is 0.');
      if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
      flush(); return new ImageData(new Uint8ClampedArray(N.getImageData(this._id, x, y, w, h)), w, h);
    }
    putImageData(img, dx, dy, x, y, w, h) {
      if (!(img && img.data && img.width)) throw new TypeError('putImageData needs an ImageData');
      dx = Math.trunc(dx); dy = Math.trunc(dy); if (!fin(dx + dy)) return;
      if (x === undefined) { x = 0; y = 0; w = img.width; h = img.height; } else { x = Math.trunc(x); y = Math.trunc(y); w = Math.trunc(w); h = Math.trunc(h); if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; } w = Math.min(w, img.width - x); h = Math.min(h, img.height - y); }
      if (w <= 0 || h <= 0) return;
      flush(); N.putImageData(this._id, img.data, img.width, img.height, dx, dy, x, y, w, h);
    }
    // Kindlemark extension: fill a rectangle with an SkSL shader made by KHost.shader().
    fillShader(sh, uniforms, children, x, y, w, h) {
      if (!(sh instanceof Shader)) throw new TypeError('fillShader needs a shader made by KHost.shader()');
      const us = sh.uniforms, cs = sh.children; this._t(); if (n + sh._slots + cs.length * 3 + 16 > BUF) flush();
      buf[n++] = OP.FILL_SHADER; buf[n++] = sh._id; buf[n++] = x; buf[n++] = y; buf[n++] = w; buf[n++] = h; buf[n++] = cs.length;
      for (const name of cs) { const c = children && children[name], cv = c && (c.canvas || c); buf[n++] = cv && cv._ctx ? cv._id : 0; buf[n++] = c && c.filter === 'nearest' ? 0 : 1; buf[n++] = c && c.repeat === 'repeat' ? 1 : c && c.repeat === 'mirror' ? 2 : 0; }
      buf[n++] = sh._slots;
      for (const u of us) { const v = uniforms ? uniforms[u.name] : undefined; if (typeof v === 'number') { buf[n++] = v; for (let i = 1; i < u.slots; i++) buf[n++] = 0; } else if (v && typeof v.length === 'number') { for (let i = 0; i < u.slots; i++) buf[n++] = i < v.length ? +v[i] : 0; } else for (let i = 0; i < u.slots; i++) buf[n++] = 0; }
    }
  }

  // ---------- document, window ----------
  class Document extends Node {
    constructor() {
      super(); this.nodeType = 9; this._parent = winTarget; this.hidden = false; this.visibilityState = 'visible'; this.title = 'Kindlemark'; this.readyState = 'complete';
      this.documentElement = new HTMLElement('html'); this.documentElement._parent = this; this.body = new HTMLElement('body'); this.body._parent = this.documentElement; this.head = new HTMLElement('head'); this.head._parent = this.documentElement;
      this.activeElement = this.body; this.fonts = { ready: Promise.resolve(), status: 'loaded', load() { return Promise.resolve([]); }, check() { return true; }, addEventListener() {}, removeEventListener() {} };
      this.defaultView = G;
    }
    createElement(tag) { return String(tag).toLowerCase() === 'canvas' ? new HTMLCanvasElement() : new HTMLElement(tag); }
    createElementNS(ns, tag) { return this.createElement(tag); }
    createTextNode(t) { const e = new HTMLElement('#text'); e.nodeType = 3; e.textContent = String(t); return e; }
    createDocumentFragment() { return new HTMLElement('#fragment'); }
    getElementById(id) { return id === 'board' ? screen : null; }
    querySelector(q) { return q === '#board' || q === 'canvas' ? screen : q === 'body' ? this.body : null; }
    querySelectorAll() { return []; } getElementsByTagName() { return []; } getElementsByClassName() { return []; }
    hasFocus() { return focused; }
    createEvent() { return new Event(''); }
  }
  const screen = new HTMLCanvasElement(); screen._id = 1; screen.id = 'board';
  const document = new Document(); screen._parent = document.body; document.body.childNodes.push(screen);
  let focused = true;

  // ---------- timers and frames ----------
  let timerSeq = 1, nesting = 0; const timers = new Map(); let rafs = [], frameList = null, frameAt = 0, frameTime = 0, frameWaiters = [];
  function addTimer(fn, ms, args, repeat) { if (typeof fn !== 'function') { const src = String(fn); fn = () => (0, eval)(src); } ms = +ms; if (!(ms > 0)) ms = 0; if (nesting >= 5 && ms < 4) ms = 4; if (repeat && ms < 1) ms = 1; const id = timerSeq++; timers.set(id, { id, fn, args, due: N.now() + ms, every: repeat ? ms : 0, level: nesting + 1 }); return id; }
  const setTimeout = (fn, ms, ...args) => addTimer(fn, ms, args, false), setInterval = (fn, ms, ...args) => addTimer(fn, ms, args, true);
  const clearTimeout = (id) => { timers.delete(id); };
  function nextDue() { let d = Infinity; for (const t of timers.values()) if (t.due < d) d = t.due; return d; }
  function runTimer(now) {
    let best = null; for (const t of timers.values()) if (t.due <= now && (!best || t.due < best.due || (t.due === best.due && t.id < best.id))) best = t;
    if (!best) return 0;
    if (best.every) best.due = Math.max(best.due + best.every, now); else timers.delete(best.id);
    nesting = best.level; try { best.fn.apply(G, best.args); } catch (e) { reportError(e); } nesting = 0;
    return 1;
  }
  let rafSeq = 1;
  const requestAnimationFrame = (fn) => { const id = rafSeq++; rafs.push({ id, fn }); return id; };
  const cancelAnimationFrame = (id) => { for (const l of [rafs, frameList]) if (l) for (let i = 0; i < l.length; i++) if (l[i] && l[i].id === id) { l[i] = null; } };
  const endTurn = () => { flush(); N.sched(nextDue(), rafs.length + frameWaiters.length); };

  // ---------- storage ----------
  let store = new Map(), storeDirty = false, storeTimer = 0;
  try { const raw = N.storageLoad(); if (raw) { const o = JSON.parse(raw); for (const k of Object.keys(o)) store.set(k, String(o[k])); } } catch (e) { N.log(2, 'Saved data could not be read, starting empty: ' + e); }
  const saveStore = () => { storeTimer = 0; if (!storeDirty) return; storeDirty = false; const o = {}; for (const [k, v] of store) o[k] = v; N.storageSave(JSON.stringify(o)); };
  const touchStore = () => { storeDirty = true; if (!storeTimer) storeTimer = setTimeout(saveStore, 250); };
  class Storage {
    get length() { return store.size; }
    key(i) { const k = [...store.keys()][i]; return k === undefined ? null : k; }
    getItem(k) { const v = store.get(String(k)); return v === undefined ? null : v; }
    setItem(k, v) { k = String(k); v = String(v); if (store.get(k) === v) return; store.set(k, v); touchStore(); }
    removeItem(k) { if (store.delete(String(k))) touchStore(); }
    clear() { if (store.size) { store.clear(); touchStore(); } }
  }

  // ---------- sound ----------
  class AudioParam { constructor(v, on) { this._v = v; this._on = on; this.defaultValue = v; } get value() { return this._v; } set value(v) { this._v = +v; if (this._on) this._on(); } setValueAtTime(v) { this.value = v; return this; } linearRampToValueAtTime(v) { this.value = v; return this; } exponentialRampToValueAtTime(v) { this.value = v; return this; } setTargetAtTime(v) { this.value = v; return this; } cancelScheduledValues() { return this; } }
  class AudioNode { constructor(ctx) { this.context = ctx; this._out = []; } connect(d) { if (d && !this._out.includes(d)) { this._out.push(d); retune(); } return d; } disconnect(d) { this._out = d ? this._out.filter((x) => x !== d) : []; retune(); } }
  const playing = new Set();
  // The loudness of a source is the product of the gains on its way to the destination (summed over every way there).
  function gainTo(node, seen) { if (node instanceof AudioDestinationNode) return 1; if (seen.has(node)) return 0; seen.add(node); let g = 0; for (const o of node._out) g += gainTo(o, seen); seen.delete(node); return node instanceof GainNode ? g * node.gain.value : g; }
  function retune() { for (const s of playing) N.audioGain(s._voice, gainTo(s, new Set())); }
  class AudioDestinationNode extends AudioNode { constructor(ctx) { super(ctx); this.maxChannelCount = 2; this.channelCount = 2; } }
  class GainNode extends AudioNode { constructor(ctx) { super(ctx); this.gain = new AudioParam(1, retune); } }
  class AudioBuffer {
    constructor(a, b, c) { const o = typeof a === 'object' ? a : { numberOfChannels: a, length: b, sampleRate: c }; this.numberOfChannels = o.numberOfChannels || 1; this.length = o.length | 0; this.sampleRate = +o.sampleRate; this.duration = this.length / this.sampleRate; this._ch = []; for (let i = 0; i < this.numberOfChannels; i++) this._ch.push(new Float32Array(this.length)); }
    getChannelData(i) { return this._ch[i]; } copyToChannel(src, i, at = 0) { this._ch[i].set(src, at); } copyFromChannel(dst, i, at = 0) { dst.set(this._ch[i].subarray(at, at + dst.length)); }
  }
  class AudioBufferSourceNode extends AudioNode {
    constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.playbackRate = new AudioParam(1, null); this.onended = null; this._voice = 0; }
    start(when = 0, offset = 0) {
      if (this._voice || !this.buffer) return; const b = this.buffer, ctx = this.context;
      this._voice = N.audioPlay(b._ch, b.sampleRate * this.playbackRate.value, Math.max(0, when - ctx.currentTime), gainTo(this, new Set()), this.loop ? 1 : 0, +offset || 0); playing.add(this);
      const ms = this.loop ? 0 : (Math.max(0, when - ctx.currentTime) + b.duration / this.playbackRate.value) * 1000 + 60;
      if (ms) this._timer = setTimeout(() => { playing.delete(this); if (typeof this.onended === 'function') this.onended(new Event('ended')); }, ms);
    }
    stop() { if (!this._voice) return; N.audioStop(this._voice); playing.delete(this); if (this._timer) clearTimeout(this._timer); }
  }
  class AudioContext extends EventTarget {
    constructor() { super(); this.sampleRate = N.audioRate(); this.destination = new AudioDestinationNode(this); this.state = this.sampleRate > 0 ? 'running' : 'suspended'; if (!this.sampleRate) this.sampleRate = 48000; this.baseLatency = 0.01; }
    get currentTime() { return N.audioTime(); }
    resume() { if (N.audioRate() > 0) this.state = 'running'; return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
    createBuffer(ch, len, rate) { return new AudioBuffer(ch, len, rate); }
    createBufferSource() { return new AudioBufferSourceNode(this); }
    createGain() { return new GainNode(this); }
  }

  // ---------- console ----------
  const show = (v, depth) => {
    if (typeof v === 'string') return depth ? JSON.stringify(v) : v;
    if (v instanceof Error) return v.stack && String(v.stack).includes(v.message) ? String(v.stack) : v + (v.stack ? '\n' + v.stack : '');
    if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
    if (typeof v === 'symbol' || typeof v === 'bigint') return v.toString();
    if (v === null || typeof v !== 'object') return String(v);
    try { const seen = new WeakSet(); return JSON.stringify(v, (k, x) => { if (typeof x === 'bigint') return x + 'n'; if (typeof x === 'function') return '[Function]'; if (x && typeof x === 'object') { if (seen.has(x)) return '[Circular]'; seen.add(x); if (x instanceof Map) return { Map: [...x] }; if (x instanceof Set) return { Set: [...x] }; if (ArrayBuffer.isView(x) && x.length > 64) return x.constructor.name + '(' + x.length + ')'; } return x; }); } catch (e) { return Object.prototype.toString.call(v); }
  };
  const fmt = (a) => { if (typeof a[0] === 'string' && /%[sdifoOc]/.test(a[0])) { let i = 1; const s = a[0].replace(/%([sdifoOc%])/g, (m, k) => (k === '%' ? '%' : i >= a.length ? m : k === 'c' ? (i++, '') : k === 'd' || k === 'i' ? String(parseInt(a[i++])) : k === 'f' ? String(parseFloat(a[i++])) : show(a[i++], 0))); return [s, ...a.slice(i).map((v) => show(v, 0))].join(' '); } return a.map((v) => show(v, 0)).join(' '); };
  const times = new Map(), counts = new Map();
  const console = {
    log: (...a) => N.log(1, fmt(a)), info: (...a) => N.log(1, fmt(a)), debug: (...a) => N.log(0, fmt(a)), warn: (...a) => N.log(2, fmt(a)), error: (...a) => N.log(3, fmt(a)),
    trace: (...a) => N.log(1, fmt(a) + '\n' + String(new Error().stack).split('\n').slice(2).join('\n')), assert: (c, ...a) => { if (!c) N.log(3, 'Assertion failed' + (a.length ? ': ' + fmt(a) : '')); },
    dir: (v) => N.log(1, show(v, 0)), table: (v) => N.log(1, show(v, 0)), group: (...a) => { if (a.length) N.log(1, fmt(a)); }, groupCollapsed: (...a) => { if (a.length) N.log(1, fmt(a)); }, groupEnd() {}, clear() {},
    time: (k = 'default') => { times.set(k, N.now()); }, timeEnd: (k = 'default') => { if (times.has(k)) { N.log(1, k + ': ' + (N.now() - times.get(k)).toFixed(3) + 'ms'); times.delete(k); } }, timeLog: (k = 'default', ...a) => { if (times.has(k)) N.log(1, k + ': ' + (N.now() - times.get(k)).toFixed(3) + 'ms ' + fmt(a)); },
    count: (k = 'default') => { const c = (counts.get(k) || 0) + 1; counts.set(k, c); N.log(1, k + ': ' + c); }, countReset: (k = 'default') => { counts.delete(k); },
  };

  // ---------- small web platform pieces V8 does not ship ----------
  function structuredClone(v) {
    const seen = new Map();
    const cl = (x) => {
      if (x === null || typeof x !== 'object') { if (typeof x === 'function' || typeof x === 'symbol') throw dom('DataCloneError', 'The value could not be cloned.'); return x; }
      if (seen.has(x)) return seen.get(x); let o;
      if (Array.isArray(x)) { o = new Array(x.length); seen.set(x, o); for (let i = 0; i < x.length; i++) if (i in x) o[i] = cl(x[i]); return o; }
      if (x instanceof Date) return new Date(x.getTime()); if (x instanceof RegExp) return new RegExp(x.source, x.flags);
      if (x instanceof Map) { o = new Map(); seen.set(x, o); for (const [k, w] of x) o.set(cl(k), cl(w)); return o; }
      if (x instanceof Set) { o = new Set(); seen.set(x, o); for (const w of x) o.add(cl(w)); return o; }
      if (x instanceof ArrayBuffer) return x.slice(0); if (ArrayBuffer.isView(x)) return x instanceof DataView ? new DataView(x.buffer.slice(0), x.byteOffset, x.byteLength) : x.slice();
      if (x instanceof ImageData) return new ImageData(x.data.slice(), x.width, x.height);
      if (x instanceof Error) { o = new x.constructor(x.message); o.stack = x.stack; return o; }
      o = {}; seen.set(x, o); for (const k of Object.keys(x)) o[k] = cl(x[k]); return o;
    };
    return cl(v);
  }
  class TextEncoder { get encoding() { return 'utf-8'; } encode(s = '') { s = String(s); const out = []; for (let i = 0; i < s.length; i++) { let c = s.codePointAt(i); if (c > 0xffff) i++; else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd; if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); } return new Uint8Array(out); } }
  class TextDecoder { constructor(enc = 'utf-8') { this.encoding = String(enc).toLowerCase(); } decode(b) { if (!b) return ''; const u = b instanceof Uint8Array ? b : new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength); let s = '', i = 0; if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) i = 3; while (i < u.length) { const c = u[i++]; let cp = 0xfffd, need = 0; if (c < 0x80) { cp = c; } else if (c >= 0xc2 && c < 0xe0) { cp = c & 31; need = 1; } else if (c >= 0xe0 && c < 0xf0) { cp = c & 15; need = 2; } else if (c >= 0xf0 && c < 0xf5) { cp = c & 7; need = 3; } for (; need > 0; need--) { const d = u[i]; if (d === undefined || (d & 0xc0) !== 0x80) { cp = 0xfffd; break; } cp = (cp << 6) | (d & 63); i++; } s += String.fromCodePoint(cp); } return s; } }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const btoa = (s) => { s = String(s); let o = ''; for (let i = 0; i < s.length; i += 3) { const a = s.charCodeAt(i), b = s.charCodeAt(i + 1), c = s.charCodeAt(i + 2); if (a > 255 || b > 255 || c > 255) throw dom('InvalidCharacterError', 'The string contains characters outside of the Latin1 range.'); const v = (a << 16) | ((b || 0) << 8) | (c || 0); o += B64[v >> 18] + B64[(v >> 12) & 63] + (isNaN(b) ? '=' : B64[(v >> 6) & 63]) + (isNaN(c) ? '=' : B64[v & 63]); } return o; };
  const atob = (s) => { s = String(s).replace(/[\t\n\f\r ]/g, '').replace(/=+$/, ''); let o = '', v = 0, bits = 0; for (const ch of s) { const k = B64.indexOf(ch); if (k < 0) throw dom('InvalidCharacterError', 'The string is not correctly encoded.'); v = (v << 6) | k; bits += 6; if (bits >= 8) { bits -= 8; o += String.fromCharCode((v >> bits) & 255); } } return o; };
  const crypto = { getRandomValues(a) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); N.random(b); return a; }, randomUUID() { const b = new Uint8Array(16); N.random(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((x) => h2(x)).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); } };
  class HTMLImageElement extends HTMLElement { constructor() { super('img'); this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; this.width = 0; this.height = 0; this.onload = null; this.onerror = null; this._src = ''; } get src() { return this._src; } set src(v) { this._src = String(v); setTimeout(() => { const e = new Event('error'); if (typeof this.onerror === 'function') this.onerror(e); dispatch(this, e); }, 0); } decode() { return Promise.reject(dom('EncodingError', 'Image files are not supported in the native host.')); } }

  // ---------- media queries ----------
  function matchMedia(q) {
    q = String(q); let matches = false; const s = q.toLowerCase().replace(/\s+/g, '');
    if (s.includes('prefers-reduced-motion:reduce')) matches = !!env.reducedMotion; else if (s.includes('prefers-reduced-motion:no-preference')) matches = !env.reducedMotion;
    else if (s.includes('prefers-color-scheme:dark')) matches = !!env.dark; else if (s.includes('prefers-color-scheme:light')) matches = !env.dark;
    else if (s.includes('pointer:fine') || s.includes('hover:hover') || s === 'screen' || s === 'all') matches = true;
    else { const m = /\((min|max)-(width|height):([\d.]+)px\)/.exec(s); if (m) { const v = m[2] === 'width' ? G.innerWidth : G.innerHeight; matches = m[1] === 'min' ? v >= +m[3] : v <= +m[3]; } }
    return { matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return true; } };
  }

  // ---------- input from the host ----------
  const mods = { ctrlKey: false, shiftKey: false, altKey: false, metaKey: false };
  const setMods = (m) => { mods.shiftKey = !!(m & 1); mods.ctrlKey = !!(m & 2); mods.altKey = !!(m & 4); mods.metaKey = !!(m & 8); };
  let buttons = 0, lastX = 0, lastY = 0, inside = false, clickAt = 0, clickN = 0, clickX = 0, clickY = 0, downOk = true;
  const BTN = [1, 4, 2, 8, 16]; // button index -> bit in `buttons`
  // One pointer event plus the mouse events browsers send with it. This is what real input and KTest both go through.
  function pointer(type, x, y, o) {
    const mouse = o.pointerType === 'mouse', init = { bubbles: true, cancelable: type !== 'pointercancel', composed: true, clientX: x, clientY: y, screenX: x, screenY: y, movementX: type === 'pointermove' ? x - lastX : 0, movementY: type === 'pointermove' ? y - lastY : 0, button: o.button, buttons: o.buttons, ctrlKey: o.ctrlKey, shiftKey: o.shiftKey, altKey: o.altKey, metaKey: o.metaKey, pointerId: o.pointerId, pointerType: o.pointerType, isPrimary: true, pressure: o.buttons ? 0.5 : 0 };
    if (type === 'pointerleave' || type === 'pointerenter') { init.bubbles = false; init.cancelable = false; }
    const fire = (t, C, extra) => { const ev = new C(t, extra ? Object.assign({}, init, extra) : init); ev.isTrusted = true; dispatch(screen, ev); return ev; };
    if (type === 'pointerenter') { fire('pointerover', PointerEvent, { bubbles: true }); fire('pointerenter', PointerEvent); if (mouse) { fire('mouseover', MouseEvent, { bubbles: true }); fire('mouseenter', MouseEvent); } }
    else if (type === 'pointerleave') { fire('pointerout', PointerEvent, { bubbles: true }); fire('pointerleave', PointerEvent); if (mouse) { fire('mouseout', MouseEvent, { bubbles: true }); fire('mouseleave', MouseEvent); } }
    else if (type === 'pointermove') { fire(type, PointerEvent); if (mouse || downOk) fire('mousemove', MouseEvent); }
    else if (type === 'pointerdown') { const ev = fire(type, PointerEvent); downOk = !ev.defaultPrevented; if (downOk) fire('mousedown', MouseEvent, { detail: 1 }); }
    else if (type === 'pointerup') {
      fire(type, PointerEvent); if (downOk) fire('mouseup', MouseEvent, { detail: 1 });
      const now = N.now(); clickN = now - clickAt < 500 && Math.abs(x - clickX) < 5 && Math.abs(y - clickY) < 5 ? clickN + 1 : 1; clickAt = now; clickX = x; clickY = y;
      if (o.button === 0) { fire('click', PointerEvent, { detail: clickN }); if (clickN === 2) fire('dblclick', MouseEvent, { detail: 2 }); }
      else { fire('auxclick', PointerEvent, { detail: clickN }); if (o.button === 2) fire('contextmenu', PointerEvent); }
      downOk = true;
    } else fire(type, PointerEvent);
    lastX = x; lastY = y;
  }
  function wheel(x, y, dx, dy, o) { const ev = new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, deltaX: dx, deltaY: dy, deltaMode: 0, buttons: o.buttons, ctrlKey: o.ctrlKey, shiftKey: o.shiftKey, altKey: o.altKey, metaKey: o.metaKey }); ev.isTrusted = true; dispatch(screen, ev); return ev; }
  const KEYCODES = { Enter: 13, Escape: 27, ' ': 32, Tab: 9, Backspace: 8, Delete: 46, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Shift: 16, Control: 17, Alt: 18, Meta: 91, Home: 36, End: 35, PageUp: 33, PageDown: 34, Insert: 45, CapsLock: 20 };
  function key(type, k, code, o) {
    let kc = KEYCODES[k]; if (kc === undefined) { const f = /^F(\d+)$/.exec(k); kc = f ? 111 + +f[1] : k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0; }
    const ev = new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, key: k, code, repeat: !!o.repeat, location: o.location | 0, ctrlKey: o.ctrlKey, shiftKey: o.shiftKey, altKey: o.altKey, metaKey: o.metaKey, keyCode: kc }); ev.isTrusted = true;
    dispatch(document.activeElement || document.body, ev); return ev;
  }
  let pendingSize = null;
  const applySize = (w, h, dpr) => { G.innerWidth = w; G.innerHeight = h; G.outerWidth = w; G.outerHeight = h; G.devicePixelRatio = dpr; if (G.screen && G.screen !== screen) { G.screen.width = w; G.screen.height = h; G.screen.availWidth = w; G.screen.availHeight = h; } };
  const EV = N.events;
  // The one door the host uses for input. a..f are numbers, s and t strings.
  function hostEvent(kind, a, b, c, d, e, f, s, t) {
    try {
      switch (kind) {
        case EV.NOP: break;
        case EV.RESIZE: applySize(a, b, c); { const ev = new UIEvent('resize'); ev.isTrusted = true; dispatch(winTarget, ev); } break;
        case EV.MOUSE_MOVE: { setMods(c); if (!inside) { inside = true; pointer('pointerenter', a, b, Object.assign({ button: -1, buttons, pointerId: 1, pointerType: 'mouse' }, mods)); } pointer('pointermove', a, b, Object.assign({ button: -1, buttons, pointerId: 1, pointerType: 'mouse' }, mods)); break; }
        case EV.MOUSE_BUTTON: { // a,b position, c mods, d button index, e 1 = down
          setMods(c); const bit = BTN[d] || 0, was = buttons; buttons = e ? buttons | bit : buttons & ~bit;
          const o = Object.assign({ button: d, buttons, pointerId: 1, pointerType: 'mouse' }, mods);
          if (e) pointer(was ? 'pointermove' : 'pointerdown', a, b, o); else pointer(buttons ? 'pointermove' : 'pointerup', a, b, o);
          break;
        }
        case EV.MOUSE_LEAVE: if (inside) { inside = false; pointer('pointerleave', lastX, lastY, Object.assign({ button: -1, buttons, pointerId: 1, pointerType: 'mouse' }, mods)); } break;
        case EV.WHEEL: { setMods(e); wheel(a, b, c, d, Object.assign({ buttons }, mods)); break; }
        case EV.KEY: { setMods(b); const ev = key(a ? 'keydown' : 'keyup', s, t, Object.assign({ repeat: !!c, location: d }, mods)); return ev.defaultPrevented ? 1 : 0; }
        case EV.TOUCH: { // a,b position, c phase (0 start, 1 move, 2 end, 3 cancel), d id
          const o = Object.assign({ button: c === 1 ? -1 : 0, buttons: c < 2 ? 1 : 0, pointerId: 2 + d, pointerType: 'touch' }, mods); pointer(['pointerdown', 'pointermove', 'pointerup', 'pointercancel'][c], a, b, o); break;
        }
        case EV.FOCUS: { focused = !!a; if (!a) { buttons = 0; setMods(0); } const ev = new FocusEvent(a ? 'focus' : 'blur'); ev.isTrusted = true; dispatch(winTarget, ev); break; }
        case EV.VISIBILITY: { document.hidden = !!a; document.visibilityState = a ? 'hidden' : 'visible'; const ev = new Event('visibilitychange', { bubbles: true }); ev.isTrusted = true; dispatch(document, ev); break; }
        case EV.CLOSE: { for (const [tg, ty] of [[winTarget, 'beforeunload'], [winTarget, 'pagehide'], [winTarget, 'unload']]) { const ev = new Event(ty, { cancelable: ty === 'beforeunload' }); ev.isTrusted = true; dispatch(tg, ev); } saveStore(); break; }
        case EV.TIMER: return runTimer(a);
        case EV.FRAME_BEGIN: { frameList = rafs; rafs = []; frameAt = 0; frameTime = a; return frameList.length; }
        case EV.FRAME_STEP: { const r = frameList[frameAt++]; if (r) { try { r.fn.call(G, frameTime); } catch (err) { reportError(err); } } return 0; }
        case EV.FRAME_END: { frameList = null; if (frameWaiters.length) { const w = frameWaiters; frameWaiters = []; for (const x of w) if (--x.n <= 0) x.done(); else frameWaiters.push(x); } break; }
        case EV.SETTINGS: env.reducedMotion = !!a; env.dark = !!b; break;
        case EV.UPDATE: update.deliver(a, b, c, d, s, t); break;
      }
    } catch (err) { reportError(err); } finally { endTurn(); }
    return 0;
  }

  // ---------- globals ----------
  const def = (k, v) => { Object.defineProperty(G, k, { value: v, writable: true, configurable: true, enumerable: true }); };
  def('window', G); def('self', G); def('top', G); def('parent', G); def('frames', G);
  def('document', document); def('console', console);
  const wAdd = (t, f, o) => winTarget.addEventListener(t, f, o), wRemove = (t, f, o) => winTarget.removeEventListener(t, f, o), wDispatch = (ev) => { ev.isTrusted = false; return dispatch(winTarget, ev); };
  def('addEventListener', wAdd); def('removeEventListener', wRemove); def('dispatchEvent', wDispatch);
  def('setTimeout', setTimeout); def('clearTimeout', clearTimeout); def('setInterval', setInterval); def('clearInterval', clearTimeout);
  def('requestAnimationFrame', requestAnimationFrame); def('cancelAnimationFrame', cancelAnimationFrame);
  def('queueMicrotask', (fn) => { Promise.resolve().then(() => { try { fn(); } catch (e) { reportError(e); } }); });
  def('performance', { now: () => N.now(), timeOrigin: Date.now() - N.now(), mark() {}, measure() {}, clearMarks() {}, clearMeasures() {}, getEntriesByName() { return []; }, getEntriesByType() { return []; } });
  applySize(env.innerWidth, env.innerHeight, env.devicePixelRatio);
  def('screen', { width: env.innerWidth, height: env.innerHeight, availWidth: env.innerWidth, availHeight: env.innerHeight, colorDepth: 24, pixelDepth: 24, orientation: { type: 'landscape-primary', angle: 0, addEventListener() {}, removeEventListener() {} } });
  def('scrollX', 0); def('scrollY', 0); def('pageXOffset', 0); def('pageYOffset', 0); def('scrollTo', () => {}); def('scroll', () => {});
  def('localStorage', new Storage()); def('Storage', Storage);
  def('matchMedia', matchMedia);
  def('navigator', { userAgent: 'Kindlemark', appName: 'Kindlemark', appVersion: env.builtVersion, platform: 'Win32', vendor: '', language: env.language, languages: [env.language], onLine: true, maxTouchPoints: 0, hardwareConcurrency: env.cores || 4, cookieEnabled: false, clipboard: { readText: () => { try { return Promise.resolve(N.clipboardRead()); } catch (e) { return Promise.reject(e); } }, writeText: (t) => { try { N.clipboardWrite(String(t)); return Promise.resolve(); } catch (e) { return Promise.reject(e); } } }, vibrate: () => false });
  def('location', { href: 'kindlemark://app/', origin: 'kindlemark://app', protocol: 'kindlemark:', host: 'app', hostname: 'app', pathname: '/', search: '', hash: '', reload() {}, assign() {}, replace() {}, toString() { return this.href; } });
  def('history', { length: 1, state: null, pushState() {}, replaceState() {}, back() {}, forward() {}, go() {} });
  def('alert', (m) => N.log(1, 'alert: ' + m)); def('confirm', () => true); def('prompt', () => null);
  def('getComputedStyle', (el) => (el && el.style) || new Style());
  def('open', (url) => { try { N.openExternal(String(url)); } catch (e) { reportError(e); } return null; });
  def('close', () => N.quit(0)); def('focus', () => {}); def('blur', () => {});
  def('structuredClone', structuredClone); def('TextEncoder', TextEncoder); def('TextDecoder', TextDecoder); def('btoa', btoa); def('atob', atob); def('crypto', crypto);
  def('reportError', reportError);
  for (const [k, v] of Object.entries({ Event, CustomEvent, UIEvent, FocusEvent, MouseEvent, PointerEvent, WheelEvent, KeyboardEvent, EventTarget, Node, Element, HTMLElement, HTMLCanvasElement, HTMLImageElement, Image: HTMLImageElement, Document, CanvasRenderingContext2D, CanvasGradient, CanvasPattern, Path2D, ImageData, TextMetrics, DOMMatrix, DOMMatrixReadOnly: DOMMatrix, DOMPoint, AudioContext, webkitAudioContext: AudioContext, AudioBuffer, AudioNode, GainNode, AudioBufferSourceNode, AudioParam })) def(k, v);
  def('DOMException', class DOMException extends Error { constructor(msg, name) { super(msg); this.name = name || 'Error'; } });

  // ---------- updates ----------
  // The host asks GitHub and downloads only when the page calls these; nothing here starts on its own.
  // Every call gives a Promise that never rejects: a failure is { ok: false, error: 'a plain sentence' }.
  const update = (() => {
    const calls = new Map(); let seq = 0;
    const ask = (start, onMsg) => new Promise((done) => { const id = ++seq; calls.set(id, { done, onMsg }); try { start(id); } catch (e) { calls.delete(id); done({ code: 0, a: 0, b: 0, s: '', t: String((e && e.message) || e) }); } });
    // code 0 failed (t says why; a is 1 offline, 2 canceled), 1 done, 2 progress (a of b bytes), 3 checking the file
    const deliver = (id, code, a, b, s, t) => { const c = calls.get(id); if (!c) return; if (code >= 2) { if (c.onMsg) c.onMsg(code, a, b); return; } calls.delete(id); c.done({ code, a, b, s, t }); };
    const current = String(env.version), feed = String(env.updateFeed);
    const parts = (v) => String(v).trim().replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    const newerThan = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
    const state = { phase: 'idle', received: 0, total: 0, version: '', error: '' };
    // Kept between runs (update\check.json in the data folder): the last good answer, its ETag, and until when the server asked us to stay away.
    let kept = { feed, etag: '', answer: null, assetUrl: '', waitUntil: 0, fails: 0, good: false }; // good: the last request was answered with a release
    try { const o = JSON.parse(N.updateCacheLoad() || 'null'); if (o && o.feed === feed && (!o.answer || (typeof o.answer.latest === 'string' && typeof o.answer.checkedAt === 'number'))) kept = Object.assign(kept, o); } catch (e) { /* a damaged file only means asking again */ }
    const keep = () => { try { N.updateCacheSave(JSON.stringify(kept)); } catch (e) { reportError(e); } };
    const answer = (cached) => { const a = kept.answer; return { ok: true, latest: a.latest, newer: newerThan(a.latest, current), notes: a.notes, url: a.url, published: a.published, asset: a.asset ? { name: a.asset.name, size: a.asset.size, sha256: a.asset.sha256 } : null, checkedAt: a.checkedAt, cached: !!cached }; };
    const fail = (error, retryAfter, offline) => ({ ok: false, error, retryAfter: Math.max(0, Math.ceil(retryAfter || 0)), offline: !!offline });
    const span = (sec) => (sec >= 5400 ? Math.round(sec / 3600) + ' hours' : sec >= 90 ? Math.round(sec / 60) + ' minutes' : sec > 1 ? Math.ceil(sec) + ' seconds' : 'a moment');
    const read = (text) => {
      const o = JSON.parse(text); if (!o || typeof o !== 'object' || typeof o.tag_name !== 'string') throw new Error('not a release');
      const latest = o.tag_name.trim().replace(/^v/i, ''); if (!/^\d{1,6}(\.\d{1,6}){0,3}$/.test(latest)) throw new Error('not a version');
      let asset = null, url = '';
      for (const a of Array.isArray(o.assets) ? o.assets : []) {
        if (!a || a.name !== 'Kindlemark.exe') continue;
        // The checksum GitHub worked out for the file is what the download is checked against. Without it there is nothing to download here.
        const m = /^sha256:([0-9a-f]{64})$/i.exec(String(a.digest || '')), size = +a.size;
        if (m && Number.isSafeInteger(size) && size > 0 && size < 2 ** 31 && typeof a.browser_download_url === 'string') { asset = { name: a.name, size, sha256: m[1].toLowerCase() }; url = a.browser_download_url; }
        break;
      }
      const page = typeof o.html_url === 'string' && /^https:\/\/github\.com\//.test(o.html_url) ? o.html_url : '';
      return [{ latest, notes: String(o.body || ''), url: page, published: String(o.published_at || ''), asset, checkedAt: Date.now() }, url];
    };
    const backoff = () => { kept.fails = Math.min(20, (kept.fails | 0) + 1); return Math.min(3600, 60 * 2 ** (kept.fails - 1)); };
    let checking = null, lastFail = null, lastFailAt = 0, asked = false; // asked: a check was answered in this run
    const failed = (out) => { lastFail = out; lastFailAt = Date.now(); return out; };
    const settle = (r) => {
      const now = Date.now();
      if (r.code === 0) return failed(fail(r.t, 0, r.a === 1));
      const [etag, retryAfter, remaining, reset] = String(r.t).split('\n'), status = r.a;
      // how long the server wants to be left alone: Retry-After (seconds or a date), or the hour's allowance used up
      let wait = 0;
      if (retryAfter) { const n = /^\d+$/.test(retryAfter.trim()) ? +retryAfter : (Date.parse(retryAfter) - now) / 1000; if (n > 0) wait = n; }
      if (remaining !== '' && +remaining === 0 && +reset > 0) wait = Math.max(wait, +reset - now / 1000);
      wait = Math.min(Math.max(0, wait || 0), 86400);
      let out;
      if (status === 200) {
        try { const [a, url] = read(r.s); kept.answer = a; kept.assetUrl = url; kept.etag = etag || ''; kept.fails = 0; kept.good = true; kept.waitUntil = wait ? now + wait * 1000 : 0; keep(); lastFail = null; asked = true; return answer(false); }
        catch (e) { wait = Math.max(wait, backoff()); out = fail('The update check failed: the answer could not be understood. Try again in ' + span(wait) + '.', wait, false); }
      } else if (status === 304 && kept.answer) {
        kept.answer.checkedAt = now; kept.fails = 0; kept.good = true; kept.waitUntil = wait ? now + wait * 1000 : 0; keep(); lastFail = null; asked = true; return answer(true);
      } else if (status === 404) {
        out = fail('No release of Kindlemark has been published yet.', wait, false);
      } else if (status === 403 || status === 429) {
        if (!wait) wait = backoff();
        out = fail('The update check was turned away: too many checks came from this network. Try again in ' + span(wait) + '.', wait, false);
      } else {
        wait = Math.max(wait, backoff());
        out = fail('The update check failed: the server answered with error ' + status + '. Try again in ' + span(wait) + '.', wait, false);
      }
      kept.good = false; kept.waitUntil = wait ? now + wait * 1000 : 0; keep();
      return failed(out);
    };
    const check = (force) => {
      if (checking) return checking;
      const now = Date.now();
      if (!force && kept.answer && now >= kept.answer.checkedAt && now - kept.answer.checkedAt < 60000) { asked = true; return Promise.resolve(answer(true)); }
      if (!force && lastFail && now - lastFailAt < 60000) return Promise.resolve(Object.assign({}, lastFail, { retryAfter: Math.max(0, lastFail.retryAfter - Math.floor((now - lastFailAt) / 1000)) }));
      if (kept.waitUntil > now && kept.good && kept.answer) { asked = true; return Promise.resolve(answer(true)); } // the last answer was good and used up the allowance: it stands until the server can be asked again
      if (kept.waitUntil > now) { const sec = (kept.waitUntil - now) / 1000; return Promise.resolve(fail('The update check has to wait: the server asked not to be asked again yet. Try again in ' + span(sec) + '.', sec, false)); }
      const shown = state.phase === 'idle' || state.phase === 'error';
      if (shown) { state.phase = 'checking'; state.error = ''; }
      checking = ask((id) => N.updateFetch(id, kept.answer ? kept.etag : '')).then((r) => {
        checking = null; let out;
        try { out = settle(r); } catch (e) { reportError(e); out = failed(fail('The update check failed inside Kindlemark. The log has the details.', 0, false)); }
        if (state.phase === 'checking') { state.phase = out.ok ? 'idle' : 'error'; state.error = out.ok ? '' : out.error; }
        return out;
      });
      return checking;
    };
    let downloading = null; const listeners = [];
    const download = (onProgress) => {
      if (downloading) { if (typeof onProgress === 'function') listeners.push(onProgress); return downloading; }
      const a = kept.answer;
      if (state.phase === 'installing') return Promise.resolve({ ok: false, error: 'The update is already being installed.' });
      if (!a || !asked) return Promise.resolve({ ok: false, error: 'Check for updates first.' });
      if (!newerThan(a.latest, current)) return Promise.resolve({ ok: false, error: 'Kindlemark ' + current + ' is already the latest version.' });
      if (!a.asset || !kept.assetUrl) return Promise.resolve({ ok: false, error: 'This release has no Kindlemark.exe with a checksum, so it cannot be downloaded here. Open the release page to get it.' });
      if (state.phase === 'ready' && state.version === a.latest && N.updateReady()) return Promise.resolve({ ok: true });
      if (typeof onProgress === 'function') listeners.push(onProgress);
      Object.assign(state, { phase: 'downloading', received: 0, total: a.asset.size, version: a.latest, error: '' });
      downloading = ask((id) => N.updateDownload(id, kept.assetUrl, a.asset.size, a.asset.sha256, a.latest), (code, got, total) => {
        if (code === 3) state.phase = 'verifying';
        state.received = got; state.total = total;
        for (const f of listeners.slice()) { try { f(got, total); } catch (e) { reportError(e); } }
      }).then((r) => {
        downloading = null; listeners.length = 0;
        if (r.code === 1) { state.phase = 'ready'; state.received = state.total; return { ok: true }; }
        const canceled = r.a === 2;
        Object.assign(state, { phase: canceled ? 'idle' : 'error', received: 0, error: canceled ? '' : r.t });
        return { ok: false, error: r.t };
      });
      return downloading;
    };
    const install = () => {
      if (state.phase !== 'ready') return Promise.resolve({ ok: false, error: state.phase === 'installing' ? 'The update is already being installed.' : 'There is no downloaded update ready to install.' });
      saveStore();
      let why; try { why = N.updateInstall(); } catch (e) { why = String((e && e.message) || e); }
      if (why) { if (!N.updateReady()) Object.assign(state, { phase: 'error', error: why }); return Promise.resolve({ ok: false, error: why }); }
      // The new program file is waiting for this one to close.
      state.phase = 'installing'; N.quit(0);
      return new Promise(() => {});
    };
    return {
      deliver,
      api: {
        current, check: (force) => check(!!force), download, install,
        cancel: () => { if (downloading) N.updateCancel(); },
        state: () => Object.assign({}, state),
        last: () => (kept.answer ? answer(true) : null),
        result: env.updatedFrom === undefined ? null : { from: String(env.updatedFrom), failed: env.updateFailed === undefined ? null : String(env.updateFailed) },
      },
    };
  })();

  def('KHost', {
    native: true, version: env.builtVersion, gpu: !!env.gpu,
    quit: (code) => { saveStore(); N.quit(code | 0); }, setFullscreen: (on) => N.setFullscreen(on ? 1 : 0), isFullscreen: () => !!N.isFullscreen(), setTitle: (t) => { document.title = String(t); N.setTitle(String(t)); },
    openExternal: (url) => N.openExternal(String(url)),
    setCursor: (name) => { N.setCursor(String(name)); }, clipboardText: () => { try { return String(N.clipboardRead() || ''); } catch (e) { return ''; } }, setClipboardText: (t) => { N.clipboardWrite(String(t)); },
    shader: (src) => new Shader(N.shaderCompile(String(src))),
    stats: (reset) => N.stats(reset ? 1 : 0),
    dataDir: String(env.dataDir), logPath: String(env.logPath), openPath: (path) => { try { return !!N.openPath(String(path)); } catch (e) { return false; } },
    notices: () => N.notices(), showNotices: () => { try { return !!N.showNotices(); } catch (e) { return false; } },
    update: update.api,
    dom: { document, addEventListener: wAdd, removeEventListener: wRemove, dispatchEvent: wDispatch, window: winTarget },
  });

  if (env.test) {
    const pt = (type, x, y, o = {}) => {
      const button = o.button === undefined ? (type === 'pointermove' ? -1 : 0) : o.button | 0;
      let b = o.buttons; if (b === undefined) { if (type === 'pointerdown') buttons |= BTN[button] || 0; else if (type === 'pointerup' || type === 'pointercancel') buttons &= ~(BTN[button] || 0); b = buttons; } else buttons = b;
      try { pointer(type, +x, +y, { button, buttons: b, pointerId: o.pointerId === undefined ? 1 : o.pointerId, pointerType: o.pointerType || 'mouse', ctrlKey: !!o.ctrlKey, shiftKey: !!o.shiftKey, altKey: !!o.altKey, metaKey: !!o.metaKey }); } finally { flush(); }
    };
    def('KTest', {
      shot: (path, canvas) => { flush(); const c = canvas || screen; if (!c._ctx) throw new Error('KTest.shot: nothing has been drawn on that canvas'); N.savePng(c._id, String(path)); },
      exit: (code) => { saveStore(); flush(); N.quit(code | 0); },
      pointer: pt,
      wheel: (x, y, dy, o = {}) => { try { return !wheel(+x, +y, +o.deltaX || 0, +dy, { buttons, ctrlKey: !!o.ctrlKey, shiftKey: !!o.shiftKey, altKey: !!o.altKey, metaKey: !!o.metaKey }).defaultPrevented; } finally { flush(); } },
      key: (k, o = {}) => { const m = { repeat: !!o.repeat, location: 0, ctrlKey: !!o.ctrlKey, shiftKey: !!o.shiftKey, altKey: !!o.altKey, metaKey: !!o.metaKey }, code = o.code === undefined ? (/^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : k === ' ' ? 'Space' : k) : o.code; try { if (o.type !== 'keyup') key('keydown', k, code, m); if (o.type !== 'keydown') key('keyup', k, code, m); } finally { flush(); } },
      frames: (k = 1) => new Promise((done) => { frameWaiters.push({ n: Math.max(1, k | 0), done }); }),
      sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
      write: (path, text) => N.writeFile(String(path), String(text)), read: (path) => N.readFile(String(path)),
      resize: (w, h) => N.resizeWindow(w | 0, h | 0),
      args: env.args || [],
      // what Windows says about a program file: { signed, signer or why, product, version, sha256 }
      fileFacts: (path) => { const [ok, who, product, version, sha256] = String(N.fileFacts(String(path))).split('\n'); return ok === 'ok' ? { signed: true, signer: who, product, version, sha256 } : { signed: false, why: who, product, version, sha256 }; },
      // the taskbar identity Windows has for this process
      appId: () => String(N.fileFacts('')).split('\n')[5] || '',
    });
  }
  return hostEvent;
})
