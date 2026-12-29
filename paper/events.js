// Paper: input. Finds what is under the pointer, sends the same events a browser would, and gives buttons,
// text fields, drop-downs, fold-outs and the dialog their built-in behavior.
(function (root) {
  const P = root.Paper, E = (P.events = { capture: null, hover: null, down: null, keyFocus: false, popup: null, tip: null });
  const pathOf = (t) => { const p = []; for (let n = t; n; n = n.parent) p.push(n); p.push(P.document, P.window); return p; };
  function dispatch(target, e) {
    e.target = target; e.defaultPrevented = false; let stop = false, stopNow = false;
    e.preventDefault = () => { e.defaultPrevented = true; }; e.stopPropagation = () => { stop = true; }; e.stopImmediatePropagation = () => { stop = stopNow = true; };
    const path = pathOf(target);
    const call = (node, cap) => {
      e.currentTarget = node;
      if (node._ls) for (const l of node._ls.slice()) { if (l.type !== e.type || l.cap !== cap) continue; if (l.once) node._ls = node._ls.filter((x) => x !== l); try { typeof l.fn === 'function' ? l.fn.call(node, e) : l.fn.handleEvent(e); } catch (err) { P.platform.error(err); } if (stopNow) return; }
      if (!cap) { const h = node['on' + e.type]; if (typeof h === 'function') { try { h.call(node, e); } catch (err) { P.platform.error(err); } } }
    };
    for (let i = path.length - 1; i > 0 && !stop; i--) call(path[i], true);
    if (!stop) { call(path[0], true); if (!stopNow) call(path[0], false); }
    if (e.bubbles) for (let i = 1; i < path.length && !stop; i++) call(path[i], false);
    return !e.defaultPrevented;
  }
  const fire = (target, type, init) => { const e = Object.assign({ type, bubbles: true, cancelable: true, detail: 0, timeStamp: P.now() }, init); dispatch(target, e); return e; };
  E.dispatch = dispatch; E.fire = fire;

  // ----- focus -----
  const focusable = (el) => el && el.nodeType === 1 && el.box && !el.disabled && el.tabIndex >= 0;
  E.focus = (el, o) => {
    const was = P.document.activeElement; if (el && !focusable(el)) { if (!el.box) P.flush(); if (!focusable(el)) return; }
    if (was === el || (!el && was === P.document.body)) return;
    P._active = null; if (was && was !== P.document.body) { fire(was, 'blur', { bubbles: false }); fire(was, 'focusout', { relatedTarget: el }); }
    P._active = el; if (el) { fire(el, 'focus', { bubbles: false }); fire(el, 'focusin', { relatedTarget: was }); if (!(o && o.preventScroll) && E.keyFocus) P.layout.reveal(el, {}); if (el.tag === 'input') el._caret = el.value.length; }
    if (E.popup && E.popup.el !== el) E.popup = null;
  };
  function tab(back) {
    P.flush(); const scope = P.modals.length ? P.modals[P.modals.length - 1] : P.document.documentElement, list = scope.querySelectorAll('button,input,select,summary,[tabindex]').filter(focusable);
    if (!list.length) return; const i = list.indexOf(P.document.activeElement); E.keyFocus = true; E.focus(list[(i + (back ? -1 : 1) + list.length * 2 + (i < 0 && back ? 1 : 0)) % list.length]);
  }

  // ----- what is under a point -----
  let lifted = false;   // looking inside a dialog or a box pinned to the window
  function hit(sx, sy) {
    P.flush();
    if (E.popup) { const p = E.popup; if (sx >= p.x && sx < p.x + p.w && sy >= p.y && sy < p.y + p.h) return p.el; }
    lifted = true; if (P.modals.length) { const d = P.modals[P.modals.length - 1]; return hitEl(d, sx, sy, sx, sy, true) || d; }
    const pins = P.paint.pinned; for (let i = pins.length - 1; i >= 0; i--) { const h = pins[i].box && pins[i].isConnected ? hitEl(pins[i], sx, sy, sx, sy, true) : null; if (h) return h; }
    lifted = false; return hitEl(P.document.documentElement, sx, sy, sx, sy, false) || P.document.body;
  }
  // x, y: the point measured from the corner of the box this node is drawn in; sx, sy: the same point in the window
  function hitEl(n, x, y, sx, sy, top) {
    const b = n.box; if (!b) return null; if (!n.anon && !top && (n._modal || (b.fixed && !lifted))) return null;   // dialogs and boxes pinned to the window are tried on their own, first
    const lx = b.fixed ? sx - b.fx : x - b.x, ly = b.fixed ? sy - b.fy : y - b.y, inside = lx >= 0 && ly >= 0 && lx < b.w && ly < b.h;
    const cs = n.cs, clip = !n.anon && n.tag !== 'body' && n.tag !== 'html' && (cs['overflow-x'] !== 'visible' || cs['overflow-y'] !== 'visible' || n.tag === 'button' || n.tag === 'select' || n.tag === 'input');
    if (clip && !inside) return null;
    if (b.items && b.items.length && n.tag !== 'select') {
      const cx = lx + (n.anon ? 0 : n.scrollX), cy = ly + (n.anon ? 0 : n.scrollY);
      for (const pass of [1, 0]) for (let i = b.items.length - 1; i >= 0; i--) { const it = b.items[i]; if (!it.box) continue; const pos = !it.anon && it.cs.position !== 'static' ? 1 : 0; if (pos !== pass) continue; const h = hitEl(it, cx, cy, sx, sy, false); if (h) return h; }
    }
    if (b.lines && (inside || n.anon)) { const cx = lx + (n.anon ? 0 : n.scrollX), cy = ly + (n.anon ? 0 : n.scrollY); for (const ln of b.lines) { if (cy < ln.y || cy >= ln.y + ln.h) continue; for (const r of ln.runs) if (cx >= r.x && cx < r.x + r.w && r.el && r.el !== n && r.el.nodeType === 1 && r.el.cs && r.el.cs['pointer-events'] !== 'none') return r.el; } }
    if (n.anon) return null;
    return inside && cs['pointer-events'] !== 'none' ? n : null;
  }
  E.hit = hit;

  // ----- pointer -----
  let px0 = 0, py0 = 0, buttons = 0, tipT = 0;
  const pinit = (r, extra) => Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.x, clientY: r.y, pageX: r.x, pageY: r.y, offsetX: r.x, offsetY: r.y, button: r.button || 0, buttons: r.buttons ?? buttons, shiftKey: !!r.shiftKey, ctrlKey: !!r.ctrlKey, altKey: !!r.altKey, metaKey: !!r.metaKey }, extra);
  function setHover(t, r) {
    const was = E.hover; if (was === t) return; E.hover = t; clearTimeout(tipT); E.tip = null;
    if (was) { fire(was, 'pointerout', pinit(r)); fire(was, 'mouseout', pinit(r)); for (let n = was; n && n.nodeType === 1; n = n.parent) if (!t || !n.contains(t)) { fire(n, 'pointerleave', pinit(r, { bubbles: false })); fire(n, 'mouseleave', pinit(r, { bubbles: false })); } }
    if (t) { fire(t, 'pointerover', pinit(r)); fire(t, 'mouseover', pinit(r)); for (let n = t; n && n.nodeType === 1; n = n.parent) if (!was || !n.contains(was)) { fire(n, 'pointerenter', pinit(r, { bubbles: false })); fire(n, 'mouseenter', pinit(r, { bubbles: false })); } }
    const tt = t && t.closest && t.closest('[title]'); if (tt && tt.attrs.title) tipT = setTimeout(() => { if (E.hover && tt.contains(E.hover) && tt.isConnected) E.tip = { el: tt, text: tt.attrs.title, x: px0, y: py0 }; }, 650);
    cursor();
  }
  function cursor() { const t = E.capture || E.hover; let c = t && t.cs ? t.cs.cursor : 'default'; if (c === 'auto') c = t && (t.tag === 'input') ? 'text' : 'default'; if (P.platform.setCursor && c !== E._cur) { E._cur = c; P.platform.setCursor(c); } }
  E.cursor = cursor;
  const offBtn = (t) => { const b = t && t.closest && t.closest('button,select,input'); return b && b.disabled ? b : null; };
  E.pointerdown = (r) => {
    px0 = r.x; py0 = r.y; buttons = r.buttons ?? 1; E.keyFocus = false; E.tip = null; clearTimeout(tipT);
    if (E.popup) { const p = E.popup, inP = r.x >= p.x && r.x < p.x + p.w && r.y >= p.y && r.y < p.y + p.h; if (inP) { E.down = { popup: true }; return; } E.popup = null; }
    const t = E.capture || hit(r.x, r.y); setHover(t, r); E.down = { t, x: r.x, y: r.y, button: r.button || 0 };
    if (scrollGrab(t, r)) return;
    const e = fire(t, 'pointerdown', pinit(r)); fire(t, 'mousedown', pinit(r));
    if (!e.defaultPrevented) { let f = t; while (f && f.nodeType === 1 && !(f.tabIndex >= 0 && !f.disabled)) f = f.parent; E.focus(f && f.nodeType === 1 ? f : null, { preventScroll: true }); if (f && f.tag === 'input') caretAt(f, r.x); }
  };
  E.pointermove = (r) => {
    px0 = r.x; py0 = r.y; if (r.buttons != null) buttons = r.buttons;
    if (E.drag) { E.drag(r); return; }
    if (E.popup) { const p = E.popup; p.hover = r.x >= p.x && r.x < p.x + p.w && r.y >= p.y && r.y < p.y + p.h ? Math.floor((r.y - p.y - 4) / p.rowH) : -1; if (p.hover >= 0) return; }
    const t = E.capture || hit(r.x, r.y); if (!E.capture) setHover(t, r); if (E.tip) E.tip = null;
    fire(t, 'pointermove', pinit(r)); fire(t, 'mousemove', pinit(r));
  };
  E.pointerup = (r) => {
    px0 = r.x; py0 = r.y; buttons = r.buttons ?? 0; const d = E.down; E.down = null;
    if (E.drag) { E.drag = null; return; }
    if (d && d.popup) { const p = E.popup; if (p && p.hover >= 0 && p.hover < p.opts.length) choose(p.el, p.hover); E.popup = null; return; }
    const cap = E.capture, t = cap || hit(r.x, r.y); fire(t, 'pointerup', pinit(r)); fire(t, 'mouseup', pinit(r)); E.capture = null;
    const over = hit(r.x, r.y); if (cap) setHover(over, r);
    if (!d || !d.t) return;
    if ((r.button || 0) === 2) { fire(over, 'contextmenu', pinit(r)); return; }
    if ((r.button || 0) !== 0) return;
    let c = over; while (c && !c.contains(d.t)) c = c.parent; if (!c || c.nodeType !== 1 || offBtn(c)) return;   // a click lands on what both the press and the release were over
    click(c, pinit(r, { detail: 1 }));
  };
  E.pointerleave = (r) => { if (!E.capture) setHover(null, r || { x: -1, y: -1 }); };
  function click(c, init) {
    const e = fire(c, 'click', init); if (e.defaultPrevented) return;
    const sum = c.closest('summary'); if (sum && sum.parent && sum.parent.tag === 'details') { const d = sum.parent; d.open = !d.open; fire(d, 'toggle', { bubbles: false }); return; }
    const sel = c.closest('select'); if (sel && !sel.disabled) openPopup(sel);
    const lab = c.closest('label'); if (lab && !c.closest('input,select,button')) { const ctl = lab.querySelector('input,select'); if (ctl) E.focus(ctl); }
  }
  E.click = click;
  E.wheel = (r) => {
    if (E.popup) { E.popup = null; }
    const t = hit(r.x, r.y), e = fire(t, 'wheel', pinit(r, { deltaX: r.deltaX || 0, deltaY: r.deltaY || 0, deltaMode: 0 })); if (e.defaultPrevented) return;
    let dx = r.deltaX || 0, dy = r.deltaY || 0; if (r.shiftKey && !dx) { dx = dy; dy = 0; }
    for (let n = t; n && n.nodeType === 1; n = n.parent) {
      if (!n.box || !n.cs) continue; const b = n.box, cy = /auto|scroll/.test(n.cs['overflow-y']) && (b.sh || 0) > b.h - b.bt - b.bb + 1, cx = /auto|scroll/.test(n.cs['overflow-x']) && (b.sw || 0) > b.w - b.bl - b.br + 1;
      if (dy && cy) { const was = n.scrollY; n.scrollTop = was + dy; if (n.scrollY !== was) return; }
      if (dx && cx) { const was = n.scrollX; n.scrollLeft = was + dx; if (n.scrollX !== was) return; }
    }
  };
  // dragging a scroll bar
  function scrollGrab(t, r) {
    for (let n = t; n && n.nodeType === 1; n = n.parent) {
      const bars = n.box && n.box.bars; if (!bars) continue; const [sx, sy] = P.layout.toScreen(n);
      for (const bar of bars) { const x = r.x - sx, y = r.y - sy; if (x < bar.x - 3 || y < bar.y - 3 || x > bar.x + bar.w + 3 || y > bar.y + bar.h + 3) continue; const start = bar.v ? n.scrollY : n.scrollX, at = bar.v ? r.y : r.x; E.drag = (m) => { const d = ((bar.v ? m.y : m.x) - at) * bar.k; if (bar.v) n.scrollTop = start + d; else n.scrollLeft = start + d; }; return true; }
    }
    return false;
  }

  // ----- drop-downs and text fields -----
  function openPopup(sel) { P.flush(); const [x, y] = P.layout.toScreen(sel), b = sel.box, opts = sel.options, rowH = Math.max(30, b.ctl ? b.ctl.L + 10 : 30), h = opts.length * rowH + 8; E.popup = { el: sel, opts, x, y: y + b.h + h > P.env.vh - 4 ? Math.max(4, y - h) : y + b.h, w: Math.max(b.w, 120), h, rowH, hover: sel.selectedIndex }; }
  function choose(sel, i) { if (i === sel.selectedIndex) return; sel.selectedIndex = i; fire(sel, 'input', {}); fire(sel, 'change', {}); }
  function caretAt(inp, sx) { P.flush(); const [x] = P.layout.toScreen(inp), b = inp.box, v = inp.value, rel = sx - x - b.bl - b.pl + (inp._scroll || 0); let best = v.length, bd = 1e9; for (let i = 0; i <= v.length; i++) { const d = Math.abs(P.layout.measure(inp.cs.font, v.slice(0, i)) - rel); if (d < bd) { bd = d; best = i; } } inp._caret = best; inp._blink = P.now(); }
  function edit(inp, r) {
    const v = inp.value; let c = inp._caret ?? v.length, nv = v; const k = r.key;
    if (r.ctrlKey || r.metaKey) { if (k === 'v' && P.platform.readClipboard) { const t = String(P.platform.readClipboard() || '').replace(/[\r\n]+/g, ' '); nv = v.slice(0, c) + t + v.slice(c); c += t.length; } else if (k === 'a') { c = v.length; } else return false; }
    else if (k === 'Backspace') { if (c > 0) { nv = v.slice(0, c - 1) + v.slice(c); c--; } } else if (k === 'Delete') nv = v.slice(0, c) + v.slice(c + 1);
    else if (k === 'ArrowLeft') c = Math.max(0, c - 1); else if (k === 'ArrowRight') c = Math.min(v.length, c + 1); else if (k === 'Home') c = 0; else if (k === 'End') c = v.length;
    else if (k.length === 1 && !r.altKey) { nv = v.slice(0, c) + k + v.slice(c); c++; } else return false;
    inp._blink = P.now();
    if (nv !== v) { inp._value = nv; inp._caret = c; P.touch(inp); fire(inp, 'input', {}); } else inp._caret = c;
    return true;
  }
  E.keydown = (r) => {
    const t = P.document.activeElement || P.document.body; E.tip = null;
    const e = fire(t, 'keydown', { key: r.key, code: r.code || '', shiftKey: !!r.shiftKey, ctrlKey: !!r.ctrlKey, altKey: !!r.altKey, metaKey: !!r.metaKey, repeat: !!r.repeat });
    if (e.defaultPrevented) return;
    const k = r.key, a = P.document.activeElement;
    if (E.popup) { const p = E.popup, n = p.opts.length; if (k === 'ArrowDown') p.hover = Math.min(n - 1, p.hover + 1); else if (k === 'ArrowUp') p.hover = Math.max(0, p.hover - 1); else if (k === 'Enter' || k === ' ') { choose(p.el, p.hover); E.popup = null; } else if (k === 'Escape' || k === 'Tab') E.popup = null; return; }
    if (k === 'Tab') return tab(r.shiftKey);
    if (a && a.tag === 'input' && edit(a, r)) return;
    if (k === 'Escape' && P.modals.length) { const d = P.modals[P.modals.length - 1]; if (fire(d, 'cancel', { bubbles: false }).defaultPrevented) return; return d.close(); }
    if (!a || a === P.document.body || a.disabled) return;
    if (a.tag === 'select') { const n = a.options.length; if (k === 'ArrowDown' || k === 'ArrowRight') choose(a, Math.min(n - 1, a.selectedIndex + 1)); else if (k === 'ArrowUp' || k === 'ArrowLeft') choose(a, Math.max(0, a.selectedIndex - 1)); else if (k === 'Enter' || k === ' ') openPopup(a); return; }
    if ((k === 'Enter' || k === ' ') && (a.tag === 'button' || a.tag === 'summary')) { E.keyFocus = true; click(a, { detail: 0, clientX: 0, clientY: 0, button: 0 }); }
  };
  E.keyup = (r) => { const t = P.document.activeElement || P.document.body; fire(t, 'keyup', { key: r.key, code: r.code || '', shiftKey: !!r.shiftKey, ctrlKey: !!r.ctrlKey, altKey: !!r.altKey, metaKey: !!r.metaKey }); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
