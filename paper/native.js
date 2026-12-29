// Paper: start-up for the Windows app. Runs after the other Paper files and before the game's files.
// It ties Paper to the app's window (one canvas, the mouse, the keyboard), then puts Paper's document and
// friends where the game's files expect the browser's, so those files run as they are.
(function (G) {
  'use strict';
  const P = G.Paper, H = G.KHost;
  if (!P || !H || !H.native) return;                       // only in the app
  const dom = H.dom, hostDoc = dom.document, screen = hostDoc.getElementById('board');
  const raf = G.requestAnimationFrame, media = G.matchMedia, report = G.reportError || ((e) => G.console.error(e));
  const hear = {}, rec = (e) => ({ x: e.clientX, y: e.clientY, button: e.button, buttons: e.buttons, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey });
  const CUR = { grab: 'move', grabbing: 'move', 'col-resize': 'ew-resize', 'row-resize': 'ns-resize' };
  let cur = '';
  const platform = {
    screen, dpr: () => G.devicePixelRatio || 1, width: () => G.innerWidth, height: () => G.innerHeight, now: () => G.performance.now(), raf: (f) => raf(f),
    on: (type, fn) => { hear[type] = fn; },
    // a canvas for the game or for Paper; asked for 'webgl' it gets the mist's stand-in
    createCanvas: (w, h) => {
      const c = hostDoc.createElement('canvas'), get = c.getContext; let gl = null; c.width = w; c.height = h;
      c.getContext = function (kind, o) { if (kind === '2d') return get.call(c, '2d', o); if (kind === 'webgl' && H.shader && P.gl) return gl || (gl = P.gl.make(c, () => get.call(c, '2d'), (src) => H.shader(src), platform.createCanvas)); return null; };
      return c;
    },
    setCursor: (c) => { c = CUR[c] || c || 'default'; if (c !== cur && H.setCursor) { cur = c; H.setCursor(c); } },
    calm: () => media('(prefers-reduced-motion: reduce)').matches, dark: () => media('(prefers-color-scheme: dark)').matches,
    error: (e) => report(e), readClipboard: () => (H.clipboardText ? H.clipboardText() : ''),
  };
  const g = P.start(platform, P.page);
  const safe = (fn) => (e) => { try { fn(e); } catch (err) { report(err); } };
  dom.addEventListener('resize', safe(() => hear.resize()));
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointerleave']) screen.addEventListener(t, safe((e) => hear[t](rec(e))));
  screen.addEventListener('pointercancel', safe((e) => hear.pointerleave(rec(e))));
  screen.addEventListener('wheel', safe((e) => hear.wheel(Object.assign(rec(e), { deltaX: e.deltaX, deltaY: e.deltaY }))));
  const key = (t) => safe((e) => hear[t]({ key: e.key, code: e.code, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, repeat: !!e.repeat }));
  dom.addEventListener('keydown', key('keydown')); dom.addEventListener('keyup', key('keyup'));
  // the window losing the keyboard: let go of anything held
  dom.addEventListener('blur', safe(() => { hear.pointerleave({ x: -1, y: -1, button: 0, buttons: 0 }); P.events.fire(P.window, 'blur', { bubbles: false }); }));
  dom.addEventListener('focus', safe(() => P.events.fire(P.window, 'focus', { bubbles: false })));

  // what the game's files see
  for (const k of Object.keys(g)) G[k] = g[k];
  if (P.sound && G.AudioContext) { G.AudioContext = P.sound.install(G.AudioContext); G.webkitAudioContext = undefined; }
  G.getComputedStyle = (el) => (el && el.cs) || {};
})(globalThis);
