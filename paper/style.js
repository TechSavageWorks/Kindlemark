// Paper: the cascade. For every element it works out which rules of the stylesheet apply and what each property ends
// up as, the same way a browser does: origin, importance, specificity, order, then inheritance.
(function (root) {
  const P = root.Paper, { splitTop } = P.css;
  const UA = `
html,body,div,p,h1,h2,h3,h4,section,main,header,nav,aside,figure,figcaption,dl,dt,dd,details,summary,fieldset,legend,article,footer,form{display:block}
legend{width:fit-content}
head,script,style,option,defs,template{display:none}
table{display:table}tr{display:table-row}td,th{display:table-cell;padding:1px;vertical-align:middle}th{font-weight:700;text-align:center}
b,strong{font-weight:700}i,em{font-style:italic}small{font-size:smaller}
h1{font-size:2em;font-weight:700;margin:.67em 0}h2{font-size:1.5em;font-weight:700;margin:.83em 0}h3{font-size:1.17em;font-weight:700;margin:1em 0}h4{font-weight:700;margin:1.33em 0}
p,dl{margin:1em 0}dd{margin-left:40px}figure{margin:1em 40px}body{margin:8px}
button,select,input{display:inline-block;cursor:default}button{text-align:center;white-space:normal}
input{width:200px;cursor:text;white-space:nowrap;overflow:hidden}select{white-space:nowrap}
dialog{display:none;position:fixed;inset:0;width:fit-content;height:fit-content;max-width:calc(100% - 6px - 2em);max-height:calc(100% - 6px - 2em);margin:auto;padding:1em;overflow:auto}
dialog[open]{display:block}
[hidden]{display:none}
svg{fill:#000;stroke:none;stroke-width:1}
`;
  const INHERIT = ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-shadow', 'white-space', 'cursor', 'pointer-events', 'visibility', 'font-variant-numeric', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'border-collapse'];
  const DEF = {
    display: 'inline', position: 'static', color: '#000', 'font-family': 'sans-serif', 'font-size': '16px', 'font-style': 'normal', 'font-weight': '400', 'line-height': 'normal', 'letter-spacing': 'normal', 'text-align': 'left', 'text-transform': 'none', 'text-shadow': 'none', 'white-space': 'normal', 'text-overflow': 'clip',
    cursor: 'auto', 'pointer-events': 'auto', visibility: 'visible', opacity: '1', 'z-index': 'auto', float: 'none', 'vertical-align': 'baseline',
    width: 'auto', height: 'auto', 'min-width': 'auto', 'min-height': 'auto', 'max-width': 'none', 'max-height': 'none',
    top: 'auto', right: 'auto', bottom: 'auto', left: 'auto',
    'margin-top': '0', 'margin-right': '0', 'margin-bottom': '0', 'margin-left': '0', 'padding-top': '0', 'padding-right': '0', 'padding-bottom': '0', 'padding-left': '0',
    'border-top-width': '0', 'border-right-width': '0', 'border-bottom-width': '0', 'border-left-width': '0', 'border-top-style': 'none', 'border-right-style': 'none', 'border-bottom-style': 'none', 'border-left-style': 'none',
    'border-top-color': 'currentColor', 'border-right-color': 'currentColor', 'border-bottom-color': 'currentColor', 'border-left-color': 'currentColor',
    'border-top-left-radius': '0', 'border-top-right-radius': '0', 'border-bottom-right-radius': '0', 'border-bottom-left-radius': '0',
    'background-color': 'transparent', 'background-image': 'none', 'background-size': 'auto', 'background-position': '0 0', 'box-shadow': 'none', filter: 'none', 'clip-path': 'none',
    'outline-width': '0', 'outline-style': 'none', 'outline-color': 'currentColor', 'outline-offset': '0',
    'overflow-x': 'visible', 'overflow-y': 'visible', transform: 'none', rotate: 'none', translate: 'none', 'transform-origin': '50% 50%',
    'flex-direction': 'row', 'flex-wrap': 'nowrap', 'flex-grow': '0', 'flex-shrink': '1', 'flex-basis': 'auto', 'justify-content': 'normal', 'align-items': 'normal', 'align-content': 'normal', 'justify-items': 'normal', 'align-self': 'auto', 'justify-self': 'auto',
    'row-gap': '0', 'column-gap': '0', 'grid-template-columns': 'none', 'grid-column': 'auto', 'grid-row': 'auto', 'line-clamp': 'none', content: 'normal',
    'animation-name': 'none', 'animation-duration': '0s', 'animation-delay': '0s', 'animation-timing-function': 'ease', 'animation-fill-mode': 'none',
    fill: '#000', stroke: 'none', 'stroke-width': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'font-variant-numeric': 'normal', 'border-collapse': 'separate',
  };
  const SIDES = ['top', 'right', 'bottom', 'left'], CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
  const words = (v) => splitTop(v, ' \t\n').filter(Boolean);
  const four = (l) => (l.length === 1 ? [l[0], l[0], l[0], l[0]] : l.length === 2 ? [l[0], l[1], l[0], l[1]] : l.length === 3 ? [l[0], l[1], l[2], l[1]] : l);
  const isLen = (t) => /^[+-]?(\d|\.\d)/.test(t) || /^(calc|min|max|clamp)\(/.test(t), isStyle = (t) => /^(none|solid|dashed|dotted|double)$/.test(t);
  const isColor = (t) => /^(#|rgb|hsl|color-mix|transparent$|currentcolor$|white$|black$)/i.test(t) || t in P.colors.NAMED;
  const borderParts = (v) => { let w = '3px', s = 'none', c = 'currentColor'; for (const t of words(v)) { if (isStyle(t)) s = t; else if (isLen(t)) w = t; else c = t; } if (v.trim() === '0' || v.trim() === 'none') { w = '0'; s = 'none'; } return [w, s, c]; };
  const TIMING = /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier\(.*\)|steps\(.*\))$/, FILL = /^(both|forwards|backwards|none)$/, AKEY = /^(infinite|normal|reverse|alternate|alternate-reverse|running|paused|\d+)$/;

  // one declaration -> the plain properties it stands for
  function expand(k, v, out) {
    switch (k) {
      case 'margin': case 'padding': { const f = four(words(v)); SIDES.forEach((s, i) => (out[`${k}-${s}`] = f[i])); break; }
      case 'padding-block': case 'margin-block': { const f = words(v), p = k.split('-')[0]; out[p + '-top'] = f[0]; out[p + '-bottom'] = f[1] ?? f[0]; break; }
      case 'padding-inline': case 'margin-inline': { const f = words(v), p = k.split('-')[0]; out[p + '-left'] = f[0]; out[p + '-right'] = f[1] ?? f[0]; break; }
      case 'inset': { const f = four(words(v)); SIDES.forEach((s, i) => (out[s] = f[i])); break; }
      case 'gap': { const f = words(v); out['row-gap'] = f[0]; out['column-gap'] = f[1] ?? f[0]; break; }
      case 'border': { const [w, s, c] = borderParts(v); for (const d of SIDES) { out[`border-${d}-width`] = w; out[`border-${d}-style`] = s; out[`border-${d}-color`] = c; } break; }
      case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': { const [w, s, c] = borderParts(v); out[k + '-width'] = w; out[k + '-style'] = s; out[k + '-color'] = c; break; }
      case 'border-radius': { const [h, vv] = v.split('/').map((x) => four(words(x))); CORNERS.forEach((c, i) => (out[`border-${c}-radius`] = h[i] + ' ' + (vv ? vv[i] : h[i]))); break; }
      case 'outline': { let w = '3px', s = 'none', c = 'currentColor'; for (const t of words(v)) { if (isStyle(t)) s = t; else if (isLen(t)) w = t; else c = t; } if (v.trim() === '0' || v.trim() === 'none') { w = '0'; s = 'none'; } out['outline-width'] = w; out['outline-style'] = s; out['outline-color'] = c; break; }
      case 'overflow': { const f = words(v); out['overflow-x'] = f[0]; out['overflow-y'] = f[1] ?? f[0]; break; }
      case 'flex': { const f = words(v); if (v === 'none') { out['flex-grow'] = '0'; out['flex-shrink'] = '0'; out['flex-basis'] = 'auto'; } else if (v === 'auto') { out['flex-grow'] = '1'; out['flex-shrink'] = '1'; out['flex-basis'] = 'auto'; } else { out['flex-grow'] = f[0]; out['flex-shrink'] = f[1] && !isNaN(+f[1]) ? f[1] : '1'; out['flex-basis'] = f[2] ?? (f[1] && isNaN(+f[1]) ? f[1] : '0px'); } break; }
      case 'place-items': { const f = words(v); out['align-items'] = f[0]; out['justify-items'] = f[1] ?? f[0]; break; }
      case 'font': {
        if (v === 'inherit') { for (const p of ['font-style', 'font-weight', 'font-size', 'line-height', 'font-family']) out[p] = 'inherit'; break; }
        const f = words(v); let i = 0; out['font-style'] = 'normal'; out['font-weight'] = '400'; out['line-height'] = 'normal';
        for (; i < f.length; i++) { const t = f[i]; if (t === 'italic' || t === 'oblique') out['font-style'] = 'italic'; else if (/^(bold|[1-9]00)$/.test(t)) out['font-weight'] = t === 'bold' ? '700' : t; else if (t !== 'normal') break; }
        const [size, lh] = splitTop(f[i] || '16px', '/'); out['font-size'] = size; if (lh) out['line-height'] = lh; out['font-family'] = f.slice(i + 1).join(' '); break;
      }
      case 'background': {
        const layers = splitTop(v, ','), img = [], size = [], pos = []; let color = 'transparent';
        for (const L of layers) { let im = 'none', sz = 'auto', po = []; for (const t of words(L)) { if (/^(url\(|[a-z-]*gradient\()/.test(t) || t === 'none') im = t; else if (isColor(t)) color = t; else if (t.includes('/')) { const [a, b] = t.split('/'); if (a) po.push(a); sz = b; } else if (/^(repeat|no-repeat|repeat-x|repeat-y|scroll|fixed)$/.test(t)) { /* always tiled from the corner */ } else po.push(t); } img.push(im); size.push(sz); pos.push(po.join(' ') || '0 0'); }
        out['background-image'] = img.join(','); out['background-size'] = size.join(','); out['background-position'] = pos.join(','); out['background-color'] = color; break;
      }
      case 'animation': {
        let name = 'none', dur = null, delay = null, tf = 'ease', fill = 'none';
        for (const t of words(v)) { if (TIMING.test(t)) tf = t; else if (FILL.test(t) && t !== 'none') fill = t; else if (isLen(t)) { if (dur == null) dur = t; else delay = t; } else if (!AKEY.test(t)) name = t; }
        out['animation-name'] = name; out['animation-duration'] = dur ?? '0s'; out['animation-delay'] = delay ?? '0s'; out['animation-timing-function'] = tf; out['animation-fill-mode'] = fill; break;
      }
      case 'transition': case 'color-scheme': case 'scrollbar-width': case 'scrollbar-color': case 'user-select': case '-webkit-user-select': case 'touch-action': case 'overscroll-behavior': case '-webkit-box-orient': case 'border-spacing': break;
      case '-webkit-line-clamp': out['line-clamp'] = v; break;
      default: out[k] = v;
    }
  }

  let sheets = null, active = null, activeKey = '';
  function load(css) {
    const mk = (text, origin) => { const s = P.css.parseSheet(text); for (const r of s.rules) { r.origin = origin; r.pre = []; for (const [k, v, imp] of r.decl) { if (k.startsWith('--') || v.includes('var(')) r.pre.push([k, v, imp, true]); else { const o = {}; expand(k, v, o); for (const p in o) r.pre.push([p, o[p], imp, false]); } } } return s; };
    const ua = mk(UA, 0), au = mk(css, 1);
    sheets = { rules: [...ua.rules, ...au.rules], keyframes: au.keyframes }; active = null;
    sheets.rules.forEach((r, i) => (r.n = i));
    P.keyframes = au.keyframes;
  }
  function index(env) {
    const key = [env.vw, env.vh, env.calm, env.dark, env.touch].join(); if (active && key === activeKey) return active; activeKey = key;
    const ix = { id: new Map(), cls: new Map(), tag: new Map(), any: [] }, add = (m, k, r) => { let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(r); };
    for (const r of sheets.rules) { if (r.media.length && !P.css.mediaOk(r.media, env)) continue; const c = r.sel.parts[r.sel.parts.length - 1].c; if (c.id) add(ix.id, c.id, r); else if (c.cls.length) add(ix.cls, c.cls[0], r); else if (c.tag) add(ix.tag, c.tag, r); else ix.any.push(r); }
    return (active = ix);
  }

  // var(--name, fallback), looked up through the element and everything it inherits from
  function subst(v, vars, depth = 0) {
    let i = v.indexOf('var('); if (i < 0 || depth > 12) return v; let out = '';
    while (i >= 0) {
      out += v.slice(0, i); let d = 1, j = i + 4; while (j < v.length && d) { if (v[j] === '(') d++; else if (v[j] === ')') d--; j++; }
      const inner = v.slice(i + 4, j - 1), c = splitTop(inner, ','), name = c[0].trim(), val = vars[name];
      out += val != null ? subst(val, vars, depth + 1) : c.length > 1 ? subst(c.slice(1).join(',').trim(), vars, depth + 1) : '';
      v = v.slice(j); i = v.indexOf('var(');
    }
    return out + v;
  }

  const order = (a, b) => (a.imp - b.imp) || (a.origin - b.origin) || (a.sp[0] - b.sp[0]) || (a.sp[1] - b.sp[1]) || (a.sp[2] - b.sp[2]) || (a.n - b.n);
  const INLINE_SP = [1e6, 0, 0];
  function cascade(list, parent, env, inline) {   // list: [{ r, sp }] of matching rules; parent: the computed style to inherit from
    const decls = [];
    for (const { r, sp } of list) for (const d of r.pre) decls.push({ k: d[0], v: d[1], imp: d[2] ? 1 : 0, raw: d[3], origin: r.origin, sp, n: r.n });
    if (inline) for (const [k, [v, imp]] of inline) decls.push({ k, v, imp: imp ? 1 : 0, raw: true, origin: 1, sp: INLINE_SP, n: 1e9 });
    decls.sort(order);
    const vars = Object.create(parent ? parent.vars : null); for (const d of decls) if (d.k.startsWith('--')) vars[d.k] = d.v;
    const cs = Object.create(DEF); cs.vars = vars;
    if (parent) for (const k of INHERIT) cs[k] = parent[k];
    const tmp = {};
    for (const d of decls) {
      if (d.k.startsWith('--')) continue;
      if (d.raw) { for (const k in tmp) delete tmp[k]; expand(d.k, subst(d.v, vars).trim(), tmp); for (const k in tmp) cs[k] = tmp[k] === 'inherit' ? (parent ? parent[k] : DEF[k]) : tmp[k]; }
      else cs[d.k] = d.v === 'inherit' ? (parent ? parent[d.k] : DEF[d.k]) : d.v;
    }
    // sizes that everything else is measured in
    const pfs = parent ? parent.fs : 16, raw = cs['font-size']; let fs = pfs;
    if (raw === 'smaller') fs = pfs / 1.2; else if (raw === 'larger') fs = pfs * 1.2; else if (raw !== parent?.['font-size'] || !parent) { const f = P.val.length(raw); fs = typeof f === 'function' ? f({ em: pfs, pct: pfs, vw: env.vw, vh: env.vh }) : pfs; }
    cs.fs = fs; cs['font-size'] = fs + 'px';
    const lh = cs['line-height']; if (lh !== 'normal' && !/^[\d.]+$/.test(lh)) { const f = P.val.length(lh); if (typeof f === 'function') cs['line-height'] = f({ em: fs, pct: fs, vw: env.vw, vh: env.vh }) + 'px'; }
    cs.font = `${cs['font-style'] === 'italic' ? 'italic ' : ''}${cs['font-weight']} ${fs}px ${cs['font-family']}`;
    if (parent && cs.float !== 'none' && /flex|grid/.test(parent.display)) cs.float = 'none';   // a child of a row or a grid is placed by it and cannot float
    return cs;
  }

  function candidates(el, ix) {
    const seen = [], take = (l) => { if (l) for (const r of l) seen.push(r); };
    if (el.attrs.id) take(ix.id.get(el.attrs.id)); for (const c of el.classes()) take(ix.cls.get(c)); take(ix.tag.get(el.tag)); take(ix.any);
    return seen;
  }
  function styleOf(el, parentCs, env, ix) {
    const main = [], ps = {};
    for (const r of candidates(el, ix)) { if (!P.sel.matches(el, r.sel)) continue; if (r.sel.el) (ps[r.sel.el] || (ps[r.sel.el] = [])).push({ r, sp: r.sel.sp }); else main.push({ r, sp: r.sel.sp }); }
    const cs = cascade(main, parentCs, env, el._style && el._style.map.size ? el._style.map : null);
    el.cs = cs; el.ps = null;
    for (const k in ps) { const c = cascade(ps[k], cs, env, null); if ((k === 'before' || k === 'after') && (c.content === 'normal' || c.content === 'none' || c.display === 'none')) continue; (el.ps || (el.ps = {}))[k] = c; if (c.display === 'inline') c.display = 'block'; }
    return cs;
  }
  // every element under root; children of something not displayed are skipped and lose their boxes
  function compute(rootEl, env) {
    const ix = index(env), now = P.now();
    const walk = (el, pcs) => {
      const cs = styleOf(el, pcs, env, ix);
      if (cs.display === 'none') { drop(el); return; }
      el._shown = true;
      anim(el, cs, now); if (el.ps) for (const k in el.ps) animP(el, k, el.ps[k], now);
      const open = el.tag !== 'details' || 'open' in el.attrs;
      for (const k of el.kids) if (k.nodeType === 1) { if (!open && k.tag !== 'summary') { drop(k); continue; } walk(k, cs); }
    };
    walk(rootEl, null);
  }
  function drop(el) { if (!el._shown) return; el._shown = false; el.box = null; el._anim = null; el._panim = null; for (const k of el.kids) if (k.nodeType === 1) drop(k); }
  // an animation starts when its name first applies to an element that is shown
  function anim(el, cs, now) { const n = cs['animation-name']; if (n === 'none' || !P.keyframes[n]) { el._anim = null; return; } if (!el._anim || el._anim.name !== n) el._anim = { name: n, t0: now }; }
  function animP(el, k, cs, now) { const n = cs['animation-name']; const m = el._panim || (el._panim = {}); if (n === 'none' || !P.keyframes[n]) { m[k] = null; return; } if (!m[k] || m[k].name !== n) m[k] = { name: n, t0: now }; }
  function restyleOne(el, env) { if (!el.cs || !el.parent) return; const keep = el._anim, keepP = el._panim; styleOf(el, el.parent.nodeType === 1 ? el.parent.cs : null, env, index(env)); el._anim = keep; el._panim = keepP; }

  P.style = { load, compute, restyleOne, subst, expand, DEF, INHERITS: new Set(INHERIT) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
