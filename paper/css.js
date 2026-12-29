// Paper: the native interface layer for Kindlemark.
// The game's panels are written as markup with a stylesheet. Where there is no browser, Paper reads that same markup and
// stylesheet, lays the boxes out and draws them on a canvas. This file reads the stylesheet: rules, selectors, values.
(function (root) {
  const P = (root.Paper = root.Paper || {});

  // ---------- selectors ----------
  // A selector is a chain of compounds, right to left: [{ c: compound, comb: ' ' | '>' | '+' | null }, ...]
  function parseCompound(s) {
    const c = { tag: null, id: null, cls: [], attr: [], ps: [], el: null }; let i = 0;
    const ident = () => { const m = /^[\w-]+/.exec(s.slice(i)); if (!m) return ''; i += m[0].length; return m[0]; };
    if (s[i] === '*') i++; else { const t = ident(); if (t) c.tag = t.toLowerCase(); }
    while (i < s.length) {
      const ch = s[i];
      if (ch === '#') { i++; c.id = ident(); }
      else if (ch === '.') { i++; c.cls.push(ident()); }
      else if (ch === '[') { const e = s.indexOf(']', i), m = /^([\w-]+)\s*(?:([~^$*|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?$/.exec(s.slice(i + 1, e).trim()); i = e + 1; if (m) c.attr.push({ n: m[1], op: m[2] || '', v: m[3] ?? m[4] ?? (m[5] || '').trim() }); }
      else if (ch === ':') {
        if (s[i + 1] === ':') { i += 2; c.el = ident(); continue; }
        i++; const name = ident(); let arg = null;
        if (s[i] === '(') { let d = 1, j = i + 1; while (j < s.length && d) { if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } arg = s.slice(i + 1, j - 1).trim(); i = j; }
        if (name === 'before' || name === 'after') c.el = name;
        else c.ps.push({ n: name, arg, sel: name === 'not' || name === 'has' || name === 'is' || name === 'where' ? parseSelectors(arg) : null, nth: name === 'nth-child' ? nth(arg) : null });
      } else i++;
    }
    return c;
  }
  function nth(a) { a = a.replace(/\s+/g, ''); if (a === 'even') return [2, 0]; if (a === 'odd') return [2, 1]; const m = /^([+-]?\d*)n([+-]\d+)?$/.exec(a); if (m) return [m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : +m[1], +(m[2] || 0)]; return [0, +a]; }
  function splitTop(s, sep) { const out = []; let d = 0, q = '', cur = ''; for (const ch of s) { if (q) { if (ch === q) q = ''; cur += ch; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (!d && sep.includes(ch)) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }
  function parseSelector(s) {
    const parts = []; let cur = '', d = 0, comb = null; s = s.trim();
    const push = () => { if (cur) { parts.push({ c: parseCompound(cur), comb }); cur = ''; comb = ' '; } };
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--;
      if (!d && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) { push(); if (ch !== ' ') comb = ch; continue; }
      cur += ch;
    }
    push();
    const sp = [0, 0, 0]; for (const p of parts) { const c = p.c; if (c.id) sp[0]++; sp[1] += c.cls.length + c.attr.length; if (c.tag) sp[2]++; for (const q of c.ps) { if (q.sel) { if (q.n !== 'where') { const m = q.sel.reduce((a, x) => (cmp(x.sp, a) > 0 ? x.sp : a), [0, 0, 0]); sp[0] += m[0]; sp[1] += m[1]; sp[2] += m[2]; } } else sp[1]++; } }
    return { parts, sp, el: parts.length ? parts[parts.length - 1].c.el : null };
  }
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  function parseSelectors(s) { return splitTop(s, ',').map((x) => x.trim()).filter(Boolean).map(parseSelector); }

  function matchCompound(el, c) {
    if (c.tag && el.tag !== c.tag) return false;
    if (c.id && el.attrs.id !== c.id) return false;
    if (c.cls.length) { const cl = el.classes(); for (const k of c.cls) if (!cl.includes(k)) return false; }
    for (const a of c.attr) { const v = el.attrs[a.n]; if (v == null) return false; if (a.op === '=' && v !== a.v) return false; if (a.op === '^=' && !v.startsWith(a.v)) return false; if (a.op === '$=' && !v.endsWith(a.v)) return false; if (a.op === '*=' && !v.includes(a.v)) return false; if (a.op === '~=' && !v.split(/\s+/).includes(a.v)) return false; }
    for (const p of c.ps) {
      switch (p.n) {
        case 'root': if (el.parent && el.parent.nodeType === 1) return false; break;
        case 'not': if (p.sel.some((s) => matches(el, s))) return false; break;
        case 'is': case 'where': if (!p.sel.some((s) => matches(el, s))) return false; break;
        case 'has': { let ok = false; const walk = (n) => { for (const k of n.kids) if (k.nodeType === 1 && !ok) { if (p.sel.some((s) => matches(k, s))) ok = true; else walk(k); } }; walk(el); if (!ok) return false; break; }
        case 'first-child': if (el.index() !== 0) return false; break;
        case 'last-child': if (!el.parent || el.index() !== el.parent.elems().length - 1) return false; break;
        case 'nth-child': { const [a, b] = p.nth, k = el.index() + 1; if (a === 0 ? k !== b : (k - b) / a < 0 || (k - b) % a !== 0) return false; break; }
        case 'disabled': if (el.attrs.disabled == null) return false; break;
        case 'enabled': if (el.attrs.disabled != null) return false; break;
        case 'checked': if (el.attrs.checked == null) return false; break;
        case 'hover': case 'active': case 'focus': case 'focus-visible': case 'focus-within': return false;   // drawn by the painter, never by the cascade
        default: return false;
      }
    }
    return true;
  }
  function matches(el, sel, k = sel.parts.length - 1) {
    const part = sel.parts[k]; if (!matchCompound(el, part.c)) return false; if (k === 0) return true;
    const comb = part.comb;
    if (comb === '>') return !!el.parent && el.parent.nodeType === 1 && matches(el.parent, sel, k - 1);
    if (comb === '+') { const p = el.prevElem(); return !!p && matches(p, sel, k - 1); }
    if (comb === '~') { for (let p = el.prevElem(); p; p = p.prevElem()) if (matches(p, sel, k - 1)) return true; return false; }
    for (let p = el.parent; p && p.nodeType === 1; p = p.parent) if (matches(p, sel, k - 1)) return true;
    return false;
  }
  P.sel = { parse: parseSelectors, matches, any: (el, list) => list.some((s) => !s.el && matches(el, s)) };

  // ---------- the stylesheet ----------
  function parseDecls(text) {
    const out = [];
    for (const d of splitTop(text, ';')) { const i = d.indexOf(':'); if (i < 0) continue; const k = d.slice(0, i).trim(); let v = d.slice(i + 1).trim(), imp = false; if (/!important$/.test(v)) { imp = true; v = v.replace(/\s*!important$/, ''); } if (k) out.push([k.startsWith('--') ? k : k.toLowerCase(), v, imp]); }
    return out;
  }
  function parseSheet(text) {
    text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [], keyframes = {}; let order = 0;
    const block = (s, i) => { let d = 1, j = i; while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } return j; };   // index after the closing brace
    const walk = (s, media) => {
      let i = 0;
      while (i < s.length) {
        const o = s.indexOf('{', i); if (o < 0) break; const head = s.slice(i, o).trim(), e = block(s, o + 1), body = s.slice(o + 1, e - 1); i = e;
        if (head.startsWith('@media')) walk(body, [...media, head.slice(6).trim()]);
        else if (head.startsWith('@keyframes')) { const name = head.slice(10).trim(), fr = []; let k = 0; while (k < body.length) { const o2 = body.indexOf('{', k); if (o2 < 0) break; const e2 = block(body, o2 + 1), stops = body.slice(k, o2).trim().split(',').map((x) => x.trim()); k = e2; const decl = parseDecls(body.slice(o2 + 1, e2 - 1)); for (const st of stops) fr.push({ at: st === 'from' ? 0 : st === 'to' ? 1 : parseFloat(st) / 100, decl }); } keyframes[name] = fr.sort((a, b) => a.at - b.at); }
        else if (head.startsWith('@')) continue;
        else { const decl = parseDecls(body); for (const sel of parseSelectors(head)) rules.push({ sel, decl, media, order: order++ }); }
      }
    };
    walk(text, []);
    return { rules, keyframes };
  }
  // media conditions: "(max-width:720px)", "(prefers-reduced-motion:no-preference) and (max-width:720px)", "a, b"
  function mediaOk(list, env) {
    return list.every((q) => splitTop(q, ',').some((alt) => alt.split(/\band\b/).every((c) => {
      const m = /\(\s*([\w-]+)\s*:\s*([^)]+)\)/.exec(c); if (!m) return true; const v = m[2].trim(), n = parseFloat(v);
      switch (m[1]) { case 'max-width': return env.vw <= n; case 'min-width': return env.vw >= n; case 'max-height': return env.vh <= n; case 'min-height': return env.vh >= n; case 'prefers-reduced-motion': return (v === 'reduce') === !!env.calm; case 'prefers-color-scheme': return (v === 'dark') === !!env.dark; case 'pointer': return (v === 'coarse') === !!env.touch; default: return false; }
    })));
  }
  P.css = { parseSheet, parseDecls, mediaOk, splitTop };

  // ---------- values ----------
  // A length is kept as a small function of its context ({ pct, em, vw, vh }), so "min(430px, calc(100vw - 20px))" and
  // "50%" are worked out when the box is laid out.
  const numRe = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|%|vw|vh|dvh|svh|lvh|em|rem|ch|deg|s|ms|fr)?/i;
  function tokens(s) { const t = []; let i = 0; while (i < s.length) { const ch = s[i]; if (/\s/.test(ch)) { i++; continue; } const m = numRe.exec(s.slice(i)); if (m && !(/[+-]/.test(ch) && t.length && t[t.length - 1].t !== 'op' && t[t.length - 1].v !== '(' && t[t.length - 1].v !== ',')) { t.push({ t: 'num', v: +m[1], u: (m[2] || '').toLowerCase() }); i += m[0].length; continue; } const id = /^[a-z][a-z-]*/i.exec(s.slice(i)); if (id) { t.push({ t: 'id', v: id[0].toLowerCase() }); i += id[0].length; continue; } t.push({ t: '+-*/'.includes(ch) ? 'op' : 'p', v: ch }); i++; } return t; }
  function compile(s) {
    const t = tokens(s); let i = 0;
    const unit = (n) => { switch (n.u) { case '': case 'px': return () => n.v; case '%': return (c) => (c.pct == null ? NaN : (n.v / 100) * c.pct); case 'vw': return (c) => (n.v / 100) * c.vw; case 'vh': case 'dvh': case 'svh': case 'lvh': return (c) => (n.v / 100) * c.vh; case 'em': return (c) => n.v * c.em; case 'rem': return () => n.v * 16; case 'ch': return (c) => n.v * (c.chOf ? c.chOf(c.cs) : c.em * 0.5); case 's': return () => n.v * 1000; default: return () => n.v; } };
    const prim = () => {
      const k = t[i];
      if (!k) return () => 0;
      if (k.t === 'num') { i++; return unit(k); }
      if (k.t === 'op' && (k.v === '-' || k.v === '+')) { i++; const f = prim(); return k.v === '-' ? (c) => -f(c) : f; }
      if (k.t === 'p' && k.v === '(') { i++; const f = sum(); i++; return f; }
      if (k.t === 'id') { i++; if (t[i] && t[i].v === '(') { i++; const args = [sum()]; while (t[i] && t[i].v === ',') { i++; args.push(sum()); } i++; if (k.v === 'min') return (c) => Math.min(...args.map((f) => f(c)).filter((v) => !isNaN(v))); if (k.v === 'max') return (c) => Math.max(...args.map((f) => f(c)).filter((v) => !isNaN(v))); if (k.v === 'clamp') return (c) => Math.max(args[0](c), Math.min(args[1](c), args[2](c))); return args[0]; } return () => NaN; }
      i++; return () => 0;
    };
    const prod = () => { let f = prim(); while (t[i] && t[i].t === 'op' && (t[i].v === '*' || t[i].v === '/')) { const op = t[i++].v, g = prim(), a = f; f = op === '*' ? (c) => a(c) * g(c) : (c) => a(c) / g(c); } return f; };
    const sum = () => { let f = prod(); while (t[i] && t[i].t === 'op' && (t[i].v === '+' || t[i].v === '-')) { const op = t[i++].v, g = prod(), a = f; f = op === '+' ? (c) => a(c) + g(c) : (c) => a(c) - g(c); } return f; };
    return sum();
  }
  const lenCache = new Map();
  // returns a function of the context, or a keyword string (auto, none, max-content, min-content, fit-content)
  function length(s) {
    if (s == null) return 'auto'; s = String(s).trim(); let f = lenCache.get(s); if (f !== undefined) return f;
    if (/^(auto|none|max-content|min-content|fit-content|normal|inherit|initial|unset)$/.test(s)) f = s; else { const fn = compile(s); f = fn; }
    lenCache.set(s, f); return f;
  }
  const time = (s, c) => { const v = compile(String(s))(c || { vw: 0, vh: 0, em: 16 }); return isNaN(v) ? 0 : v; };   // milliseconds
  P.val = { length, compile, tokens, time };
})(typeof globalThis !== 'undefined' ? globalThis : window);
