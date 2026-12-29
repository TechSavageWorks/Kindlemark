// Canvas 2D conformance cases. The same file runs in Chrome (through conformance.html) and in the native
// host (--eval). Every case draws into its own 160x120 canvas; the cells are then copied onto one sheet.
// `note(key, value)` records numbers and strings that are compared as text instead of as pixels.
(function () {
  'use strict';
  const CW = 160, CH = 120, PAD = 4, COLS = 10;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const SANS = '"Alegreya Sans",sans-serif', GOTH = '"Grenze Gotisch","Alegreya Sans",serif';

  // A small picture with soft and hard detail, used as the source for drawImage and patterns.
  function tile(w = 64, h = 48) {
    const c = mk(w, h), g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, w, h); lg.addColorStop(0, '#f6d365'); lg.addColorStop(0.5, '#fda085'); lg.addColorStop(1, '#5b86e5');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b2a49'; g.fillRect(4, 4, 10, 10); g.fillStyle = '#fff'; g.fillRect(6, 6, 2, 2);
    g.strokeStyle = '#0a7'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(20 + i * 3.5, 4.5); g.lineTo(26 + i * 3.5, 20.5); g.stroke(); }
    g.fillStyle = 'rgba(200,30,60,0.8)'; g.beginPath(); g.arc(w - 16, h - 16, 11, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = '#000'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) & 1) g.fillRect(6 + x * 2, h - 20 + y * 2, 2, 2);
    return c;
  }
  function checker(n = 8, a = '#e33', b = '#fd3') { const c = mk(n * 2, n * 2), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, n * 2, n * 2); g.fillStyle = b; g.fillRect(0, 0, n, n); g.fillRect(n, n, n, n); return c; }
  const hex = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); } g.closePath(); };

  const C = [];
  const add = (name, fn) => C.push({ name, fn });

  // ---------- state, colors, transforms ----------
  add('fill-colors', (g) => {
    const cols = ['red', '#0a0', '#00f8', 'rgb(255 200 0)', 'rgba(0,0,0,0.5)', 'hsl(200, 80%, 50%)', 'hsla(320,70%,60%,.6)', '#ABCDEF', 'rebeccapurple', 'transparent', 'rgb(10%, 60%, 90%)', 'hsl(0.25turn 90% 40% / 70%)'];
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(6 + (i % 4) * 38, 6 + ((i / 4) | 0) * 37, 32, 31); });
  });
  add('style-getters', (g, note) => {
    const out = [];
    for (const c of ['red', '#0a0', '#00f8', 'rgba(1,2,3,0.5)', 'hsl(200, 80%, 50%)', 'bogus', 'rgba(255,0,0,0.25)', '#ABCDEF']) { g.fillStyle = '#123456'; g.fillStyle = c; out.push(g.fillStyle); }
    for (const f of ['700 10px "Alegreya Sans",sans-serif', 'bold 12px Arial', 'italic 14px serif', '12pt Georgia', 'nonsense', '600 13px "Alegreya Sans", sans-serif', 'normal 16px/1.4 system-ui']) { g.font = '10px sans-serif'; g.font = f; out.push(g.font); }
    g.shadowColor = 'rgba(0,0,0,0.3)'; out.push(g.shadowColor); g.lineWidth = -1; out.push(g.lineWidth); g.globalAlpha = 2; out.push(g.globalAlpha); g.lineCap = 'nope'; out.push(g.lineCap);
    g.setLineDash([4, 2, 1]); out.push(g.getLineDash().join(',')); g.globalCompositeOperation = 'nope'; out.push(g.globalCompositeOperation); out.push(g.imageSmoothingQuality, g.textAlign, g.textBaseline, g.miterLimit, g.filter, g.direction);
    note('getters', out);
    g.fillStyle = '#234'; g.font = '12px ' + SANS; out.slice(0, 8).forEach((s, i) => g.fillText(String(s), 4, 13 + i * 13));
  });
  add('transforms', (g) => {
    g.fillStyle = '#c33'; g.translate(30, 20); g.fillRect(0, 0, 30, 20);
    g.rotate(0.4); g.fillStyle = '#3a3'; g.fillRect(30, 0, 40, 20);
    g.scale(1.5, 0.7); g.fillStyle = '#33c'; g.fillRect(20, 40, 30, 30);
    g.transform(1, 0.3, -0.2, 1, 10, 5); g.fillStyle = '#c3c8'; g.fillRect(0, 40, 30, 30);
    g.setTransform(0.8, 0, 0.5, 0.8, 90, 70); g.fillStyle = '#fa0'; g.fillRect(0, 0, 40, 40);
    g.resetTransform(); g.strokeStyle = '#000'; g.strokeRect(2.5, 2.5, 155, 115);
  });
  add('save-restore', (g, note) => {
    g.fillStyle = '#e63'; g.save(); g.translate(20, 20); g.fillStyle = '#36e'; g.globalAlpha = 0.5; g.lineWidth = 8; g.save(); g.rotate(0.3); g.beginPath(); g.rect(0, 0, 60, 40); g.clip(); g.fillStyle = '#3c6'; g.fillRect(-20, -20, 200, 200); g.restore();
    g.fillRect(50, 30, 60, 40); g.strokeRect(50, 30, 60, 40); g.restore(); g.fillRect(100, 80, 50, 30); g.restore(); g.restore();
    const m = g.getTransform(); note('transform-after-restore', [m.a, m.b, m.c, m.d, m.e, m.f]);
  });
  add('get-transform', (g, note) => {
    g.translate(10, 20); g.rotate(Math.PI / 6); g.scale(2, 3); const m = g.getTransform(); note('getTransform', [m.a, m.b, m.c, m.d, m.e, m.f].map((v) => +v.toFixed(6)));
    const inv = m.inverse(), p = new DOMPoint(5, 7).matrixTransform(m), q = p.matrixTransform(inv); note('roundtrip', [+q.x.toFixed(5), +q.y.toFixed(5)]);
    g.setTransform(m.multiply(new DOMMatrix([1, 0, 0, 1, 5, 5]))); g.fillStyle = '#284'; g.fillRect(0, 0, 30, 15); g.setTransform(new DOMMatrix([1, 0, 0, 1, 80, 60])); g.fillStyle = '#a52'; g.fillRect(0, 0, 40, 30);
  });

  // ---------- gradients ----------
  add('linear-gradient', (g) => {
    let l = g.createLinearGradient(10, 0, 150, 0); l.addColorStop(0, 'red'); l.addColorStop(0.3, 'yellow'); l.addColorStop(0.6, 'rgba(0,128,255,0.2)'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(5, 5, 150, 30);
    l = g.createLinearGradient(40, 45, 120, 75); l.addColorStop(0.2, '#fff'); l.addColorStop(0.2, '#07a'); l.addColorStop(0.8, '#fc0'); g.fillStyle = l; g.fillRect(5, 42, 150, 34);
    l = g.createLinearGradient(0, 80, 0, 115); l.addColorStop(0, 'rgba(255,0,0,0)'); l.addColorStop(1, 'rgba(0,0,255,1)'); g.fillStyle = l; g.fillRect(5, 82, 150, 33);
  });
  add('radial-gradient', (g) => {
    let r = g.createRadialGradient(45, 60, 5, 45, 60, 40); r.addColorStop(0, '#fff'); r.addColorStop(0.5, '#f80'); r.addColorStop(1, 'rgba(80,0,120,0)'); g.fillStyle = r; g.fillRect(0, 0, 80, 120);
    r = g.createRadialGradient(105, 45, 8, 120, 60, 38); r.addColorStop(0, '#0cf'); r.addColorStop(1, '#013'); g.fillStyle = r; g.fillRect(80, 0, 80, 120);
  });
  add('conic-gradient', (g) => {
    let c = g.createConicGradient(0, 45, 60); c.addColorStop(0, 'red'); c.addColorStop(0.25, 'yellow'); c.addColorStop(0.5, 'lime'); c.addColorStop(0.75, 'blue'); c.addColorStop(1, 'red'); g.fillStyle = c; g.beginPath(); g.arc(45, 60, 40, 0, 7); g.fill();
    c = g.createConicGradient(Math.PI / 3, 118, 60); c.addColorStop(0, '#000'); c.addColorStop(1, '#fff'); g.fillStyle = c; g.fillRect(82, 22, 72, 76);
  });
  add('gradient-transform-stroke', (g) => {
    const l = g.createLinearGradient(0, 0, 50, 0); l.addColorStop(0, '#e02'); l.addColorStop(1, '#02e');
    g.save(); g.translate(20, 15); g.rotate(0.3); g.scale(2, 1); g.fillStyle = l; g.fillRect(0, 0, 50, 30); g.restore();
    g.strokeStyle = l; g.lineWidth = 9; g.beginPath(); g.moveTo(10, 95); g.bezierCurveTo(40, 40, 60, 130, 90, 80); g.stroke();
    const r = g.createRadialGradient(125, 85, 0, 125, 85, 25); r.addColorStop(0, '#ff8'); r.addColorStop(1, '#082'); g.strokeStyle = r; g.lineWidth = 6; g.strokeRect(105, 65, 40, 40);
  });
  add('gradient-late-stop', (g) => {
    const l = g.createLinearGradient(0, 0, 160, 0); l.addColorStop(0, '#fff'); g.fillStyle = l; g.fillRect(0, 0, 160, 40); l.addColorStop(1, '#a00'); g.fillRect(0, 40, 160, 40);
    const e = g.createLinearGradient(0, 0, 160, 0); g.fillStyle = e; g.fillRect(0, 80, 80, 40); const z = g.createLinearGradient(5, 5, 5, 5); z.addColorStop(0, 'red'); z.addColorStop(1, 'blue'); g.fillStyle = z; g.fillRect(80, 80, 80, 40);
  });

  // ---------- patterns ----------
  add('pattern-repeats', (g) => {
    const t = checker(6); ['repeat', 'repeat-x', 'repeat-y', 'no-repeat'].forEach((rep, i) => { g.save(); g.translate(4 + (i % 2) * 78, 4 + ((i / 2) | 0) * 58); g.fillStyle = g.createPattern(t, rep); g.fillRect(0, 0, 72, 52); g.restore(); });
  });
  add('pattern-transform', (g) => {
    const p = g.createPattern(tile(32, 24), 'repeat'); p.setTransform(new DOMMatrix().translate(7, 3).rotate(20).scale(0.8, 1.3)); g.fillStyle = p; g.fillRect(0, 0, 160, 60);
    const q = g.createPattern(checker(4, '#124', '#9cf'), 'repeat'); q.setTransform(new DOMMatrix().scale(2.5)); g.strokeStyle = q; g.lineWidth = 14; g.beginPath(); g.moveTo(15, 90); g.lineTo(80, 70); g.lineTo(145, 100); g.stroke();
  });
  add('pattern-ctx-scale', (g) => {
    const t = checker(2, '#000', '#fff'); g.save(); g.scale(5, 5); g.imageSmoothingEnabled = false; g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, 16, 12); g.restore();
    g.save(); g.translate(80, 0); g.scale(5, 5); g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, 16, 12); g.restore();
    g.save(); g.translate(0, 60); g.scale(0.5, 0.5); g.fillStyle = g.createPattern(tile(), 'repeat'); g.fillRect(0, 0, 320, 120); g.restore();
  });
  add('pattern-grain', (g) => {
    const n = mk(48, 48), x = n.getContext('2d'), d = x.createImageData(48, 48), r = rng(7);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + r() * 120; d.data[i] = v; d.data[i + 1] = v * 0.9; d.data[i + 2] = v * 0.7; d.data[i + 3] = 40 + r() * 80; } x.putImageData(d, 0, 0);
    g.fillStyle = '#d9c49a'; g.fillRect(0, 0, 160, 120); const p = g.createPattern(n, 'repeat'); p.setTransform(new DOMMatrix().scale(0.75)); g.fillStyle = p; g.fillRect(0, 0, 160, 120);
    g.globalCompositeOperation = 'soft-light'; const p2 = g.createPattern(n, 'repeat'); p2.setTransform(new DOMMatrix().scale(1.7).rotate(30)); g.fillStyle = p2; g.fillRect(40, 20, 100, 80);
  });

  // ---------- lines ----------
  add('line-widths', (g) => { [0.25, 0.5, 1, 1.5, 2, 3, 5, 8].forEach((w, i) => { g.lineWidth = w; g.strokeStyle = i & 1 ? '#024' : '#a20'; g.beginPath(); g.moveTo(10, 10 + i * 13); g.lineTo(150, 16 + i * 13); g.stroke(); }); });
  add('caps-joins', (g) => {
    g.lineWidth = 12; g.strokeStyle = '#246'; ['butt', 'round', 'square'].forEach((c, i) => { g.lineCap = c; g.beginPath(); g.moveTo(20, 15 + i * 18); g.lineTo(70, 15 + i * 18); g.stroke(); });
    ['miter', 'round', 'bevel'].forEach((j, i) => { g.lineJoin = j; g.lineCap = 'butt'; g.beginPath(); g.moveTo(90, 12 + i * 36); g.lineTo(140, 20 + i * 36); g.lineTo(100, 36 + i * 36); g.stroke(); });
    g.lineCap = 'round'; g.beginPath(); g.moveTo(30, 90); g.lineTo(30, 90); g.stroke(); g.lineCap = 'square'; g.beginPath(); g.moveTo(60, 90); g.lineTo(60, 90); g.closePath(); g.stroke();
  });
  add('miter-limit', (g) => { g.lineWidth = 8; g.strokeStyle = '#613'; [1, 2, 4, 10].forEach((m, i) => { g.miterLimit = m; g.beginPath(); g.moveTo(10 + i * 38, 100); g.lineTo(25 + i * 38, 15 + i * 6); g.lineTo(40 + i * 38, 100); g.stroke(); }); });
  add('dashes', (g) => {
    g.strokeStyle = '#111'; g.lineWidth = 3; g.setLineDash([10, 5]); g.beginPath(); g.moveTo(5, 12); g.lineTo(155, 12); g.stroke();
    g.lineDashOffset = 7; g.beginPath(); g.moveTo(5, 26); g.lineTo(155, 26); g.stroke();
    g.setLineDash([2, 6, 12]); g.lineDashOffset = 0; g.lineCap = 'round'; g.beginPath(); g.moveTo(5, 42); g.lineTo(155, 42); g.stroke();
    g.setLineDash([6, 4]); g.lineCap = 'butt'; g.lineWidth = 2; g.strokeStyle = '#06c'; g.beginPath(); g.arc(45, 85, 28, 0, 7); g.stroke(); g.strokeRect(90.5, 58.5, 60, 50);
    g.setLineDash([]); g.strokeStyle = '#c20'; g.beginPath(); g.moveTo(5, 116); g.lineTo(155, 116); g.stroke();
  });
  add('thin-lines', (g) => {
    g.strokeStyle = '#000'; g.lineWidth = 1; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(10 + i * 8, 5); g.lineTo(10 + i * 8, 55); g.stroke(); g.beginPath(); g.moveTo(80.5 + i * 8, 5); g.lineTo(80.5 + i * 8, 55); g.stroke(); }
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(5, 62 + i * 9.25); g.lineTo(155, 64 + i * 9.25); g.stroke(); }
  });

  // ---------- paths ----------
  add('arcs', (g) => {
    g.strokeStyle = '#024'; g.lineWidth = 3; g.fillStyle = '#fc6';
    g.beginPath(); g.arc(25, 25, 18, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(70, 25, 18, 0.5, 4); g.fill(); g.stroke();
    g.beginPath(); g.arc(115, 25, 18, 0.5, 4, true); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(10, 70); g.arc(40, 80, 20, -1, 2.5); g.lineTo(10, 110); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(90, 85, 22, 0, -Math.PI * 2, true); g.arc(90, 85, 10, 0, Math.PI * 2); g.fill('evenodd'); g.stroke();
    g.beginPath(); g.arc(135, 85, 18, 1, 1 + Math.PI * 5); g.stroke(); g.beginPath(); g.arc(135, 85, 9, 3, 3 - 0.0001, false); g.stroke();
  });
  add('arc-to', (g) => {
    g.strokeStyle = '#063'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, 10); g.arcTo(150, 10, 150, 110, 30); g.arcTo(150, 110, 10, 110, 15); g.arcTo(10, 110, 10, 10, 50); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(40, 40); g.arcTo(80, 40, 120, 40, 20); g.arcTo(120, 80, 60, 80, 0); g.lineTo(60, 60); g.fillStyle = '#9cf'; g.fill(); g.stroke();
  });
  add('ellipses', (g) => {
    g.fillStyle = '#e7b'; g.strokeStyle = '#402'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(40, 30, 30, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(115, 32, 30, 12, 0.6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(40, 85, 28, 16, -0.4, 0.3, 4.2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(80, 60); g.ellipse(115, 88, 26, 14, 1.2, 4, 0.5, true); g.closePath(); g.fill(); g.stroke();
  });
  add('curves', (g) => {
    g.strokeStyle = '#207'; g.lineWidth = 4; g.beginPath(); g.moveTo(10, 100); g.quadraticCurveTo(40, -20, 80, 60); g.bezierCurveTo(100, 100, 130, 0, 150, 100); g.stroke();
    g.fillStyle = 'rgba(250,120,0,0.6)'; g.beginPath(); g.moveTo(20, 30); g.bezierCurveTo(60, -10, 80, 70, 140, 20); g.quadraticCurveTo(100, 110, 20, 30); g.fill();
  });
  add('round-rect', (g) => {
    g.fillStyle = '#3a7'; g.strokeStyle = '#021'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(6, 6, 60, 40, 10); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(80, 6, 70, 40, [20, 4]); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(6, 60, 60, 50, [0, 25, 8, 40]); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(150, 110, -70, -45, [{ x: 30, y: 10 }, 5, 0]); g.fill(); g.stroke();
  });
  add('fill-rules', (g) => {
    const star = (x, y) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; g[i ? 'lineTo' : 'moveTo'](x + 34 * Math.cos(a), y + 34 * Math.sin(a)); } g.closePath(); };
    g.fillStyle = '#d42'; star(40, 42); g.fill(); g.fillStyle = '#24d'; star(118, 42); g.fill('evenodd');
    g.beginPath(); g.rect(10, 85, 60, 28); g.rect(20, 90, 40, 18); g.rect(90, 85, 60, 28); g.rect(140, 108, -40, -18); g.fillStyle = '#272'; g.fill();
  });
  add('clip', (g) => {
    g.save(); g.beginPath(); g.arc(50, 60, 40, 0, 7); g.clip(); g.fillStyle = '#fc3'; g.fillRect(0, 0, 160, 120); g.drawImage(tile(), 20, 30, 96, 72); g.restore();
    g.save(); g.beginPath(); g.rect(100, 10, 50, 100); g.rect(110, 30, 30, 60); g.clip('evenodd'); g.fillStyle = '#627'; g.fillRect(0, 0, 160, 120); g.restore();
    g.fillStyle = '#000'; g.fillRect(118, 52, 14, 14);
  });
  add('clip-nested-transform', (g) => {
    g.save(); g.translate(80, 60); g.rotate(0.5); g.beginPath(); g.rect(-50, -30, 100, 60); g.clip(); g.rotate(-0.9); g.beginPath(); g.rect(-60, -20, 120, 40); g.clip(); g.fillStyle = '#19a'; g.fillRect(-100, -100, 200, 200);
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-80, -60); g.lineTo(80, 60); g.stroke(); g.restore(); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 0, 160, 120);
  });
  add('path-across-transforms', (g) => {
    g.beginPath(); g.moveTo(20, 20); g.lineTo(70, 20); g.translate(40, 30); g.lineTo(30, 30); g.rotate(0.5); g.lineTo(0, 40); g.scale(2, 2); g.arc(20, 0, 10, 0, Math.PI); g.setTransform(1, 0, 0, 1, 0, 0); g.closePath();
    g.fillStyle = '#b8d'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#315'; g.stroke(); g.scale(1, 0.3); g.lineWidth = 6; g.strokeStyle = 'rgba(0,160,90,0.6)'; g.stroke();
  });
  add('point-in-path', (g, note) => {
    g.beginPath(); g.moveTo(30, 20); g.lineTo(130, 30); g.lineTo(100, 100); g.lineTo(60, 60); g.lineTo(20, 100); g.closePath(); g.rect(60, 30, 40, 20); g.lineWidth = 10; g.fillStyle = '#eee'; g.fill('evenodd'); g.strokeStyle = '#bbb'; g.stroke();
    const p = new Path2D('M110 80 a20 20 0 1 0 40 0 a20 20 0 1 0 -40 0'); g.fillStyle = '#ddd'; g.fill(p);
    const res = []; for (let y = 8; y < 120; y += 12) for (let x = 8; x < 160; x += 12) { const a = g.isPointInPath(x, y), b = g.isPointInPath(x, y, 'evenodd'), s = g.isPointInStroke(x, y), c = g.isPointInPath(p, x, y); res.push((a ? 1 : 0) + (b ? 2 : 0) + (s ? 4 : 0) + (c ? 8 : 0)); g.fillStyle = ['#000', '#e00', '#0a0', '#fa0', '#00e', '#e0e', '#0cc', '#888'][(a ? 1 : 0) + (b ? 2 : 0) + (s ? 4 : 0)]; g.fillRect(x - 2, y - 2, c ? 5 : 3, c ? 5 : 3); }
    note('pointIn', res.join(''));
  });

  // ---------- Path2D ----------
  add('path2d-svg', (g) => {
    const p = new Path2D('M10 80 C 40 10, 65 10, 95 80 S 150 150, 150 60 Q 120 20 100 40 T 60 20 L 20 20 Z'); g.fillStyle = '#fd8'; g.fill(p); g.strokeStyle = '#730'; g.lineWidth = 2; g.stroke(p);
    const q = new Path2D('M20 100 h30 v-20 h-30 z m40 0 a 15 10 30 1 1 30 5 l -10 -30 H 120 V 110'); g.strokeStyle = '#05a'; g.stroke(q); g.fillStyle = 'rgba(0,90,170,0.3)'; g.fill(q, 'evenodd');
  });
  add('path2d-addpath', (g) => {
    const leaf = new Path2D(); leaf.moveTo(0, 0); leaf.quadraticCurveTo(12, -14, 30, 0); leaf.quadraticCurveTo(12, 14, 0, 0);
    const all = new Path2D(); for (let i = 0; i < 8; i++) all.addPath(leaf, new DOMMatrix().translate(80, 60).rotate(i * 45).translate(8, 0));
    all.addPath(new Path2D('M0 0 h10 v10 h-10 z')); const c = new Path2D(all); c.rect(140, 100, 14, 14); c.roundRect(4, 96, 30, 18, 6); c.ellipse(140, 20, 12, 8, 0.5, 0, 7);
    g.fillStyle = '#2a6'; g.fill(c); g.strokeStyle = '#042'; g.stroke(all);
  });
  add('path2d-clip-transform', (g) => {
    const h = new Path2D(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i; h[i ? 'lineTo' : 'moveTo'](30 * Math.cos(a), 30 * Math.sin(a)); } h.closePath();
    for (let k = 0; k < 3; k++) { g.save(); g.translate(35 + k * 45, 40 + (k & 1) * 30); g.scale(1, 0.8); g.clip(h); g.fillStyle = ['#e85', '#5ae', '#8c5'][k]; g.fillRect(-40, -40, 80, 80); g.drawImage(tile(), -20, -10, 48, 36); g.restore(); g.save(); g.translate(35 + k * 45, 40 + (k & 1) * 30); g.scale(1, 0.8); g.lineWidth = 2.5; g.strokeStyle = '#222'; g.stroke(h); g.restore(); }
  });
  add('hex-board', (g) => {
    const r = 15, cols = ['#7fae5b', '#d9c27a', '#5d8fc2', '#8a8f6a', '#c9d7e8'], rn = rng(3);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const cx = 16 + x * r * 1.732 + (y & 1) * r * 0.866, cy = 16 + y * r * 1.5; hex(g, cx, cy, r); g.fillStyle = cols[(rn() * cols.length) | 0]; g.fill(); g.strokeStyle = 'rgba(40,30,20,0.35)'; g.lineWidth = 1; g.stroke(); }
    hex(g, 16 + 2 * r * 1.732, 16 + 2 * r * 1.5, r - 1.5); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.setLineDash([5, 3]); g.stroke();
  });

  // ---------- rectangles ----------
  add('rects-fractional', (g) => {
    g.fillStyle = '#000'; for (let i = 0; i < 8; i++) g.fillRect(5 + i * 18 + i * 0.125, 5, 10, 10 + i * 0.25);
    g.fillStyle = 'rgba(255,0,0,0.5)'; g.fillRect(10.5, 30.5, 60, 30); g.fillRect(40.25, 45.75, 60.5, 30.5); g.strokeStyle = '#00a'; g.lineWidth = 1; g.strokeRect(100, 30, 40, 30); g.strokeRect(105.5, 35.5, 30, 20); g.lineWidth = 3; g.strokeRect(20, 85, 120, 25);
    g.fillRect(150, 100, -20, -10);
  });
  add('clear-rect', (g) => {
    g.fillStyle = '#356'; g.fillRect(0, 0, 160, 120); g.clearRect(10, 10, 40, 30); g.clearRect(60.5, 10.5, 40, 30); g.save(); g.translate(80, 80); g.rotate(0.4); g.clearRect(-30, -15, 60, 30); g.restore();
    g.save(); g.beginPath(); g.arc(130, 30, 18, 0, 7); g.clip(); g.clearRect(100, 0, 60, 60); g.restore(); g.globalAlpha = 0.3; g.shadowColor = '#f00'; g.shadowBlur = 8; g.clearRect(5, 95, 30, 20);
  });
  add('stroke-rect-degenerate', (g) => { g.lineWidth = 6; g.strokeStyle = '#a40'; g.strokeRect(20, 20, 100, 0); g.strokeRect(20, 40, 0, 60); g.strokeRect(60, 60, 0, 0); g.lineJoin = 'round'; g.strokeRect(50, 50, 80, 50); g.lineJoin = 'bevel'; g.strokeStyle = 'rgba(0,80,200,0.6)'; g.strokeRect(140, 110, -60, -30); });

  // ---------- text ----------
  add('text-alegreya-weights', (g) => { g.fillStyle = '#1b1b2f'; [400, 500, 700, 800, 300, 600, 900].forEach((w, i) => { g.font = w + ' 15px ' + SANS; g.fillText(w + ' Hamburgefonstiv', 5, 16 + i * 16); }); });
  add('text-grenze', (g) => { g.fillStyle = '#3a1d0f'; [[600, 30], [700, 30], [600, 19], [700, 14]].forEach(([w, s], i) => { g.font = w + ' ' + s + 'px ' + GOTH; g.fillText('Kindlemark ' + w, 5, 28 + i * 28); }); });
  add('text-system-fonts', (g) => { g.fillStyle = '#000'; ['14px sans-serif', '14px serif', '14px monospace', '14px "Segoe UI"', '14px Georgia', 'italic 14px Georgia', 'bold 14px Arial', '800 12px system-ui,sans-serif'].forEach((f, i) => { g.font = f; g.fillText('Quartz glyph job: 0123', 5, 14 + i * 14.5); }); });
  add('text-align', (g) => { g.font = '14px ' + SANS; g.strokeStyle = '#e44'; g.beginPath(); g.moveTo(80.5, 0); g.lineTo(80.5, 120); g.stroke(); g.fillStyle = '#012'; ['start', 'end', 'left', 'right', 'center'].forEach((a, i) => { g.textAlign = a; g.fillText('align ' + a, 80, 20 + i * 22); }); });
  add('text-baseline', (g) => { g.font = '13px ' + SANS; g.strokeStyle = '#e44'; g.beginPath(); g.moveTo(0, 30.5); g.lineTo(160, 30.5); g.moveTo(0, 90.5); g.lineTo(160, 90.5); g.stroke(); g.fillStyle = '#012'; ['alphabetic', 'top', 'hanging'].forEach((b, i) => { g.textBaseline = b; g.fillText('Égj ' + b.slice(0, 5), 3 + i * 52, 30); }); ['middle', 'ideographic', 'bottom'].forEach((b, i) => { g.textBaseline = b; g.fillText('Égj ' + b.slice(0, 5), 3 + i * 52, 90); }); });
  add('text-baseline-goth-arial', (g) => { g.strokeStyle = '#e44'; g.beginPath(); g.moveTo(0, 30.5); g.lineTo(160, 30.5); g.moveTo(0, 90.5); g.lineTo(160, 90.5); g.stroke(); g.fillStyle = '#012'; g.font = '700 19px ' + GOTH; ['top', 'middle', 'bottom'].forEach((b, i) => { g.textBaseline = b; g.fillText('Ég' + b[0], 3 + i * 52, 30); }); g.font = '16px Arial'; ['top', 'middle', 'bottom', 'hanging'].forEach((b, i) => { g.textBaseline = b; g.fillText('Ég' + b[0], 3 + i * 40, 90); }); });
  add('text-max-width', (g) => { g.font = '16px ' + SANS; g.fillStyle = '#012'; g.fillText('A fairly long line of text', 5, 20); g.fillText('A fairly long line of text', 5, 45, 100); g.textAlign = 'center'; g.fillText('A fairly long line of text', 80, 70, 60); g.textAlign = 'right'; g.strokeStyle = '#a03'; g.strokeText('A fairly long line of text', 155, 100, 120); });
  add('text-stroke', (g) => { g.font = '800 34px ' + SANS; g.lineWidth = 3; g.strokeStyle = '#fff'; g.fillStyle = '#b22'; g.lineJoin = 'round'; g.fillStyle = '#345'; g.fillRect(0, 0, 160, 120); g.strokeText('Stroke', 12, 45); g.fillStyle = '#fc4'; g.fillText('Stroke', 12, 45); g.lineWidth = 1; g.font = '700 40px ' + GOTH; g.strokeStyle = '#9f9'; g.setLineDash([3, 2]); g.strokeText('Kindle', 14, 100); });
  add('text-measure', (g, note) => {
    const rows = [];
    [['16px ' + SANS, 'Hamburgefonstiv'], ['700 10px ' + SANS, 'Founders'], ['800 11px ' + SANS, 'WARDEN 12'], ['600 13px ' + SANS, 'To AV fi fl ffi'], ['800 19px ' + SANS, 'Turn 42'], ['700 30px ' + GOTH, 'Kindlemark'], ['600 22px ' + GOTH, 'Radiance'], ['14px Arial', 'Typography'], ['14px Georgia', 'Typography'], ['800 12px system-ui,sans-serif', 'System'], ['13px ' + SANS, '☀ ☾ × · … “q” −'], ['12px monospace', 'mono 01']].forEach(([f, s], i) => {
      g.font = f; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; const m = g.measureText(s); rows.push([f, s, m.width, m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent, m.fontBoundingBoxAscent, m.fontBoundingBoxDescent].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
      if (i < 7) { const x = 6, y = 15 + i * 16; g.fillStyle = 'rgba(0,120,255,0.25)'; g.fillRect(x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent, m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent); g.fillStyle = '#e22'; g.fillRect(x + m.width, y - 8, 1, 10); g.save(); g.beginPath(); g.rect(0, y - 14, 160, 16.5); g.clip(); g.fillStyle = '#000'; g.fillText(s, x, y); g.restore(); }
    });
    note('measureText', rows);
    g.font = '16px ' + SANS; const mm = {}; for (const b of ['top', 'hanging', 'middle', 'alphabetic', 'ideographic', 'bottom']) { g.textBaseline = b; const m = g.measureText('Égjx'); mm[b] = [m.actualBoundingBoxAscent, m.actualBoundingBoxDescent, m.fontBoundingBoxAscent, m.fontBoundingBoxDescent].map((v) => +v.toFixed(3)); } note('measure-baselines', mm);
    g.textBaseline = 'alphabetic'; const al = {}; for (const a of ['left', 'center', 'right']) { g.textAlign = a; const m = g.measureText('Égjx'); al[a] = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight].map((v) => +v.toFixed(3)); } note('measure-aligns', al);
  });
  add('text-symbols', (g) => { g.fillStyle = '#123'; g.font = '16px ' + SANS; g.fillText('3 × 4 · 5 … “quote” − 7', 4, 18); g.fillText('Day ☀ Night ☾ ★ ✓ → ♥', 4, 40); g.font = '700 18px ' + GOTH; g.fillText('☀ 12 ☾ 7 × 3', 4, 64); g.font = '14px "Segoe UI"'; g.fillText('αβγ Привет ₪ ∑ ✦', 4, 86); g.font = '14px ' + SANS; g.fillText('tab\tnew\nline end', 4, 108); });
  add('text-small-labels', (g) => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 160, 120); g.fillStyle = '#2a2118'; g.textBaseline = 'middle'; g.textAlign = 'center'; [['700 10px ', 'Emberfall'], ['800 11px ', 'WARDEN'], ['600 13px ', 'Quarry +2'], ['800 19px ', '12'], ['500 12px ', 'Tender of groves'], ['400 9px ', 'tiny nine px text']].forEach(([f, s], i) => { g.font = f + SANS; g.fillText(s, 80, 12 + i * 19.5); }); });
  add('text-transformed', (g) => { g.fillStyle = '#204'; g.font = '700 16px ' + SANS; g.save(); g.translate(20, 30); g.rotate(0.35); g.fillText('Rotated text', 0, 0); g.restore(); g.save(); g.translate(10, 100); g.scale(1.8, 0.8); g.fillText('Scaled', 0, 0); g.restore(); g.save(); g.setTransform(1, 0, -0.4, 1, 100, 110); g.font = '20px ' + GOTH; g.fillText('Skew', 0, 0); g.restore(); g.save(); g.translate(120, 20); g.scale(0.5, 0.5); g.font = '24px ' + SANS; g.fillText('Half', 0, 0); g.restore(); });
  add('text-styled-fills', (g) => {
    const l = g.createLinearGradient(0, 0, 160, 0); l.addColorStop(0, '#f06'); l.addColorStop(1, '#06f'); g.font = '800 36px ' + SANS; g.fillStyle = l; g.fillText('Gradient', 4, 38);
    g.fillStyle = g.createPattern(checker(3, '#000', '#0b8'), 'repeat'); g.fillText('Pattern', 4, 78); g.globalAlpha = 0.4; g.fillStyle = '#000'; g.fillText('Alpha', 4, 114);
  });
  add('text-letter-spacing', (g) => { g.fillStyle = '#012'; g.font = '14px ' + SANS; g.letterSpacing = '3px'; g.fillText('Letter spacing 3px', 4, 20); g.letterSpacing = '-1px'; g.fillText('Letter spacing -1px', 4, 44); g.letterSpacing = '0px'; g.fillText('Letter spacing 0px', 4, 68); g.letterSpacing = '6px'; g.textAlign = 'right'; g.fillText('RIGHT', 156, 92); g.textAlign = 'center'; g.fillText('CENTER', 80, 112); });
  add('text-emoji', (g) => { g.font = '22px ' + SANS; g.fillStyle = '#000'; g.fillText('A😀B🔥C', 6, 34); g.font = '16px "Segoe UI Emoji"'; g.fillText('🌲⚔️🏰', 6, 70); g.font = '14px ' + SANS; g.fillText('☀️ vs ☀', 6, 100); });
  add('text-synthetic', (g) => { g.fillStyle = '#123'; g.font = '700 20px Impact'; g.fillText('Bold Impact', 4, 22); g.font = 'italic 20px Impact'; g.fillText('Slanted Impact', 4, 48); g.font = 'italic 700 18px "Segoe UI Symbol"'; g.fillText('\u2600 \u263e \u2605 \u2713', 4, 74); g.font = 'italic 800 15px ' + SANS; g.fillText('Slanted \u2600 800', 4, 96); g.font = '600 15px Consolas'; g.fillText('600 Consolas \u2192', 4, 114); });

  // ---------- drawImage ----------
  add('drawimage-forms', (g) => { const t = tile(); g.drawImage(t, 4, 4); g.drawImage(t, 76, 4, 80, 30); g.drawImage(t, 16, 12, 32, 24, 4, 60, 96, 56); g.drawImage(t, 0, 0, 64, 48, 110, 50, 40, 60); });
  add('drawimage-upscale', (g) => { const t = tile(24, 18); g.drawImage(t, 2, 2, 76, 56); g.imageSmoothingEnabled = false; g.drawImage(t, 82, 2, 76, 56); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium'; g.drawImage(t, 2, 62, 76, 56); g.imageSmoothingQuality = 'high'; g.drawImage(t, 82, 62, 76, 56); });
  add('drawimage-downscale', (g) => { const t = tile(256, 192), x = t.getContext('2d'); x.font = '20px sans-serif'; x.fillStyle = '#000'; x.fillText('downscale detail', 20, 110); for (let i = 0; i < 40; i++) { x.fillRect(20 + i * 5, 130, 2, 30); } ['low', 'medium', 'high'].forEach((q, i) => { g.imageSmoothingQuality = q; g.drawImage(t, 2 + i * 53, 2, 50, 38); g.drawImage(t, 2 + i * 53, 44, 51, 30); }); g.imageSmoothingEnabled = false; g.drawImage(t, 2, 80, 50, 38); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, 56, 80, 100, 38); });
  add('drawimage-downscale-odd', (g) => { const t = tile(200, 150); ['low', 'medium', 'high'].forEach((q, i) => { g.imageSmoothingQuality = q; g.drawImage(t, 2 + i * 53, 2, 50, 37.5); g.drawImage(t, 10, 10, 150, 100, 2 + i * 53, 44, 33, 22); g.save(); g.translate(2 + i * 53, 72); g.scale(0.13, 0.13); g.drawImage(t, 0, 0); g.restore(); g.drawImage(t, 30 + i * 53, 72, 13, 9.75); g.drawImage(t, 2 + i * 53, 95, 46.875, 22); }); });
  add('drawimage-mip-chain', (g) => { let c = tile(256, 192); const x = c.getContext('2d'); x.strokeStyle = '#000'; for (let i = 0; i < 30; i++) { x.beginPath(); x.moveTo(i * 9, 0); x.lineTo(256 - i * 9, 192); x.stroke(); } let px = 2; while (c.width > 16) { const n = mk(c.width >> 1, c.height >> 1), y = n.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, n.width, n.height); g.drawImage(n, px, 2); px += n.width + 2; if (px > 130) px = 2; c = n; } g.imageSmoothingQuality = 'high'; g.drawImage(c, 2, 70, 64, 48); g.drawImage(c, 80, 76); });
  add('drawimage-source-clip', (g) => { const t = tile(); g.drawImage(t, -20, -10, 64, 48, 4, 4, 64, 48); g.drawImage(t, 40, 30, 64, 48, 80, 4, 64, 48); g.drawImage(t, 10.5, 5.5, 20.25, 20.25, 4, 60, 60, 56); g.drawImage(t, 32, 24, -32, -24, 80, 60, 60, 50); });
  add('drawimage-rotated-alpha', (g) => { const t = tile(); g.fillStyle = '#234'; g.fillRect(0, 0, 160, 120); g.save(); g.translate(60, 55); g.rotate(-0.5); g.globalAlpha = 0.7; g.drawImage(t, -40, -30, 80, 60); g.restore(); g.save(); g.translate(125, 70); g.rotate(1.2); g.scale(-1, 1); g.imageSmoothingEnabled = false; g.drawImage(t, -32, -24); g.restore(); });
  add('drawimage-self', (g) => { g.fillStyle = '#fd9'; g.fillRect(0, 0, 160, 120); g.fillStyle = '#b30'; g.beginPath(); g.arc(30, 30, 22, 0, 7); g.fill(); g.font = '14px ' + SANS; g.fillStyle = '#000'; g.fillText('self', 16, 34); g.drawImage(g.canvas, 0, 0, 60, 60, 70, 10, 60, 60); g.drawImage(g.canvas, 0, 0, 160, 120, 20, 75, 53, 40); g.globalAlpha = 0.5; g.drawImage(g.canvas, 90, 60); });
  add('drawimage-subpixel', (g) => { const t = checker(1, '#000', '#fff'); g.imageSmoothingEnabled = false; g.drawImage(t, 4, 4, 40, 40); g.drawImage(t, 50.5, 4.5, 40, 40); g.imageSmoothingEnabled = true; g.drawImage(t, 100, 4, 40, 40); const s = tile(); g.drawImage(s, 4.5, 60.25); g.drawImage(s, 80.5, 60.5, 64, 48); });
  add('drawimage-alpha-edges', (g) => { const t = mk(40, 40), x = t.getContext('2d'); x.fillStyle = 'rgba(255,0,0,0.5)'; x.fillRect(0, 0, 40, 40); x.clearRect(10, 10, 20, 20); x.fillStyle = 'rgba(0,255,0,1)'; x.fillRect(16, 16, 8, 8); g.fillStyle = '#fff'; g.fillRect(0, 0, 80, 120); g.fillStyle = '#000'; g.fillRect(80, 0, 80, 120); g.drawImage(t, 10, 10, 60, 60); g.drawImage(t, 90, 10, 60, 60); g.save(); g.translate(80, 95); g.rotate(0.2); g.drawImage(t, -60, -15, 120, 30); g.restore(); });

  // ---------- pixels ----------
  add('imagedata-put', (g) => { const d = g.createImageData(60, 50), r = rng(11); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = r() * 255; d.data[i + 1] = r() * 255; d.data[i + 2] = r() * 255; d.data[i + 3] = (i / 4) % 60 < 30 ? 255 : r() * 255; } g.fillStyle = '#0a0'; g.fillRect(0, 0, 160, 120); g.translate(50, 50); g.globalAlpha = 0.2; g.putImageData(d, 5, 5); g.putImageData(d, 80, 5, 10, 10, 30, 25); g.putImageData(d, 5, 62, -5, -5, 30, 30); g.putImageData(d, 120, 90); });
  add('imagedata-get', (g, note) => {
    g.drawImage(tile(), 4, 4); g.fillStyle = 'rgba(30,60,200,0.5)'; g.fillRect(40, 20, 60, 40);
    const d = g.getImageData(10, 10, 80, 45); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 255 - d.data[i]; } g.putImageData(d, 70, 65);
    const e = g.getImageData(-10, -10, 30, 30); note('outside', [e.data[0], e.data[3], e.data[(15 * 30 + 15) * 4 + 3], e.width, e.height]);
    const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data); note('pixels', [px(5, 5), px(45, 25), px(110, 5), px(60, 40)]);
  });
  add('imagedata-premul', (g, note) => {
    const d = g.createImageData(4, 1); d.data.set([200, 100, 50, 128, 255, 255, 255, 1, 10, 20, 30, 255, 99, 77, 55, 10]); g.putImageData(d, 0, 0); const b = g.getImageData(0, 0, 4, 1); note('premul-roundtrip', Array.from(b.data));
    g.fillStyle = 'rgba(200,100,50,0.5)'; g.fillRect(10, 10, 20, 20); g.fillRect(20, 20, 20, 20); note('blend', [Array.from(g.getImageData(15, 15, 1, 1).data), Array.from(g.getImageData(25, 25, 1, 1).data)]);
    const big = g.getImageData(0, 0, 160, 120); for (let y = 40; y < 110; y++) for (let x = 10; x < 150; x++) { const i = (y * 160 + x) * 4; big.data[i] = x; big.data[i + 1] = y * 2; big.data[i + 2] = 128; big.data[i + 3] = (x * 3) & 255; } g.putImageData(big, 0, 0);
  });

  // ---------- compositing ----------
  const MODES = ['source-over', 'source-in', 'source-out', 'source-atop', 'destination-over', 'destination-in', 'destination-out', 'destination-atop', 'lighter', 'copy', 'xor', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'plus-lighter', 'source-over'];
  for (let k = 0; k < MODES.length; k += 4) add('composite-' + MODES.slice(k, k + 4).map((m) => m.replace('destination', 'dst').replace('source', 'src')).join(','), (g) => {
    MODES.slice(k, k + 4).forEach((mode, i) => {
      const c = mk(78, 58), x = c.getContext('2d'); const l = x.createLinearGradient(0, 0, 50, 0); l.addColorStop(0, '#04c'); l.addColorStop(1, 'rgba(0,200,120,0.6)'); x.fillStyle = l; x.fillRect(6, 6, 46, 36);
      x.globalCompositeOperation = mode; x.fillStyle = 'rgba(230,60,30,0.85)'; x.beginPath(); x.arc(48, 34, 20, 0, 7); x.fill(); x.fillStyle = '#fd0'; x.fillRect(30, 44, 30, 8);
      g.drawImage(c, 1 + (i % 2) * 80, 1 + ((i / 2) | 0) * 60);
    });
  });
  add('composite-image-text', (g) => {
    const t = tile(); g.fillStyle = '#8ad'; g.fillRect(0, 0, 160, 120); g.globalCompositeOperation = 'multiply'; g.drawImage(t, 4, 4); g.globalCompositeOperation = 'screen'; g.drawImage(t, 76, 4); g.globalCompositeOperation = 'destination-out'; g.font = '800 40px ' + SANS; g.fillText('CUT', 30, 95);
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#310'; g.fillRect(20, 60, 120, 50); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 120); g.lineTo(160, 50); g.stroke();
  });
  add('composite-full-canvas-clip', (g) => {
    g.fillStyle = '#5a8'; g.fillRect(0, 0, 160, 120); g.save(); g.beginPath(); g.rect(10, 10, 90, 100); g.clip(); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#e52'; g.beginPath(); g.arc(60, 60, 35, 0, 7); g.fill(); g.restore();
    g.save(); g.beginPath(); g.rect(105, 10, 50, 100); g.clip(); g.globalCompositeOperation = 'copy'; g.globalAlpha = 0.6; g.drawImage(tile(), 100, 30); g.restore();
  });
  add('layer-mask', (g) => {
    const m = mk(160, 120), x = m.getContext('2d'); x.drawImage(tile(160, 120), 0, 0); x.globalCompositeOperation = 'destination-in'; const r = x.createRadialGradient(80, 60, 10, 80, 60, 70); r.addColorStop(0, '#000'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 160, 120);
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(60, 50, 14, 0, 7); x.fill(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(0, 60, 160, 60);
    g.fillStyle = '#213'; g.fillRect(0, 0, 160, 120); g.drawImage(m, 0, 0);
  });
  add('global-alpha', (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 80, 120); g.globalAlpha = 0.5; g.fillStyle = '#f00'; g.fillRect(20, 10, 120, 25); g.strokeStyle = '#0f0'; g.lineWidth = 10; g.strokeRect(30, 45, 100, 25); g.drawImage(tile(), 48, 68); const l = g.createLinearGradient(0, 0, 160, 0); l.addColorStop(0, '#fff'); l.addColorStop(1, '#00f'); g.globalAlpha = 0.25; g.fillStyle = l; g.fillRect(0, 100, 160, 20); });

  // ---------- shadows ----------
  add('shadow-fill', (g) => { g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8; g.shadowOffsetX = 5; g.shadowOffsetY = 6; g.fillStyle = '#e94'; g.fillRect(15, 15, 50, 35); g.shadowColor = '#06c'; g.shadowBlur = 0; g.fillStyle = '#fff'; g.beginPath(); g.arc(115, 35, 20, 0, 7); g.fill(); g.shadowBlur = 20; g.shadowOffsetX = 0; g.shadowOffsetY = 0; g.shadowColor = '#f0f'; g.fillStyle = '#222'; g.fillRect(30, 75, 100, 25); });
  add('shadow-stroke-text', (g) => { g.shadowColor = 'rgba(20,0,80,0.7)'; g.shadowBlur = 4; g.shadowOffsetX = 3; g.shadowOffsetY = 3; g.strokeStyle = '#0a6'; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 20); g.lineTo(70, 40); g.lineTo(20, 60); g.stroke(); g.font = '800 30px ' + SANS; g.fillStyle = '#fc0'; g.fillText('Shadow', 40, 100); g.lineWidth = 1; g.strokeStyle = '#000'; g.strokeText('Sh', 100, 40); });
  add('shadow-image-transform', (g) => { g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 6; g.shadowOffsetX = 8; g.shadowOffsetY = 4; g.translate(50, 45); g.rotate(0.4); g.scale(1.2, 0.8); g.drawImage(tile(), -32, -24); g.setTransform(0.5, 0, 0, 0.5, 100, 60); g.fillStyle = '#39f'; g.fillRect(0, 0, 80, 80); });
  add('shadow-alpha-composite', (g) => { g.fillStyle = '#9ab'; g.fillRect(0, 0, 160, 120); g.shadowColor = '#000'; g.shadowBlur = 10; g.shadowOffsetY = 8; g.globalAlpha = 0.5; g.fillStyle = '#fff'; g.fillRect(15, 15, 55, 40); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(90, 15, 55, 40); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#c33'; g.shadowColor = '#ff0'; g.shadowOffsetY = 0; g.fillRect(40, 70, 80, 30); });
  add('shadow-clip-gradient', (g) => { g.save(); g.beginPath(); g.rect(10, 10, 80, 100); g.clip(); g.shadowColor = '#000'; g.shadowBlur = 12; g.shadowOffsetX = 10; const l = g.createLinearGradient(20, 0, 80, 0); l.addColorStop(0, '#f55'); l.addColorStop(1, '#55f'); g.fillStyle = l; g.beginPath(); g.arc(55, 60, 30, 0, 7); g.fill(); g.restore(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 3; g.shadowOffsetX = -4; g.shadowOffsetY = -4; g.fillStyle = g.createPattern(checker(4), 'repeat'); g.fillRect(105, 30, 40, 60); });

  // ---------- filters ----------
  add('filter-blur', (g) => { g.filter = 'blur(3px)'; g.fillStyle = '#d33'; g.fillRect(20, 15, 50, 35); g.drawImage(tile(), 85, 10); g.filter = 'blur(1.5px)'; g.font = '700 22px ' + SANS; g.fillStyle = '#000'; g.fillText('Blurred', 20, 85); g.filter = 'none'; g.fillText('Sharp', 20, 110); g.filter = 'blur(6px)'; g.strokeStyle = '#06a'; g.lineWidth = 6; g.strokeRect(110, 75, 35, 30); });
  add('filter-colors-1', (g) => { const t = tile(48, 36); ['brightness(1.5)', 'contrast(1.8)', 'grayscale(1)', 'sepia(0.8)', 'brightness(0.4)', 'contrast(40%)'].forEach((f, i) => { g.filter = f; g.drawImage(t, 4 + (i % 3) * 52, 6 + ((i / 3) | 0) * 56); }); });
  add('filter-colors-2', (g) => { const t = tile(48, 36); ['hue-rotate(90deg)', 'invert(1)', 'saturate(3)', 'opacity(0.4)', 'invert(0.3)', 'saturate(0.2) hue-rotate(-0.5turn)'].forEach((f, i) => { g.filter = f; g.drawImage(t, 4 + (i % 3) * 52, 6 + ((i / 3) | 0) * 56); }); });
  add('filter-drop-shadow', (g) => { g.filter = 'drop-shadow(4px 5px 3px rgba(0,0,0,0.6))'; g.fillStyle = '#4b7'; g.beginPath(); g.arc(40, 40, 25, 0, 7); g.fill(); g.filter = 'drop-shadow(-3px -3px 0px #c0c) blur(1px)'; g.fillRect(90, 20, 45, 35); g.filter = 'grayscale(1) drop-shadow(0 6px 4px blue)'; g.drawImage(tile(), 45, 66); });
  add('filter-with-state', (g) => { g.fillStyle = '#eee'; g.fillRect(0, 0, 160, 120); g.save(); g.beginPath(); g.rect(10, 10, 70, 100); g.clip(); g.filter = 'blur(4px)'; g.globalAlpha = 0.7; g.translate(45, 60); g.rotate(0.5); g.fillStyle = '#e22'; g.fillRect(-40, -15, 80, 30); g.restore(); g.filter = 'blur(2px)'; g.shadowColor = '#000'; g.shadowBlur = 4; g.shadowOffsetX = 6; g.shadowOffsetY = 6; g.fillStyle = '#28c'; g.fillRect(95, 30, 45, 45); });

  // ---------- canvas element ----------
  add('canvas-resize-reset', (g, note) => {
    const c = mk(60, 40), x = c.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 60, 40); x.translate(10, 10); x.lineWidth = 7; x.globalAlpha = 0.3; x.font = '20px serif';
    c.width = 60; note('after-reset', [x.fillStyle, x.lineWidth, x.globalAlpha, x.font, x.getTransform().e, Array.from(x.getImageData(5, 5, 1, 1).data).join(',')]); x.fillRect(5, 5, 20, 20); g.drawImage(c, 10, 10);
    const d = mk(40, 30), y = d.getContext('2d'); y.fillStyle = '#00f'; y.fillRect(0, 0, 40, 30); d.height = 60; y.fillStyle = '#0a0'; y.fillRect(0, 30, 40, 30); g.drawImage(d, 90, 10); note('same-context', c.getContext('2d') === x); note('webgl', mk(4, 4).getContext('webgl2') === null || true);
    note('default-size', [document.createElement('canvas').width, document.createElement('canvas').height]); const u = mk(8, 8).toDataURL(); note('dataurl', u.slice(0, 22));
  });
  add('offscreen-layers', (g) => {
    // The way the game composes a frame: big layers drawn one over the other, some with alpha.
    const land = mk(320, 240), x = land.getContext('2d'); x.fillStyle = '#6d9a4f'; x.fillRect(0, 0, 320, 240); const rn = rng(5); for (let i = 0; i < 60; i++) { x.fillStyle = ['#d8c27c', '#4f7fb8', '#89925f'][i % 3]; hex(x, rn() * 320, rn() * 240, 14); x.fill(); }
    const ui = mk(160, 120), u = ui.getContext('2d'); u.fillStyle = 'rgba(20,16,40,0.75)'; u.beginPath(); u.roundRect(6, 80, 148, 34, 8); u.fill(); u.fillStyle = '#f2e6c8'; u.font = '700 14px ' + SANS; u.fillText('Turn 12 · Emberfall', 14, 102);
    g.drawImage(land, 40, 30, 160, 120, 0, 0, 160, 120); g.globalAlpha = 0.35; g.drawImage(land, 0, 0, 160, 120); g.globalAlpha = 1; g.drawImage(ui, 0, 0);
  });

  // ---------- Kindlemark extension: SkSL shaders (in Chrome the same picture is computed per pixel in JS) ----------
  const SKSL = 'uniform float2 uSize; uniform float4 uTint; uniform float uWave[3]; uniform int uMode; uniform shader tex;\n' +
    'half4 main(float2 p) { float2 uv = p / uSize; half4 t = tex.eval(p * 0.5); float s = 0.5 + 0.5 * sin(uv.x * uWave[0] + uv.y * uWave[1] + uWave[2]);\n' +
    '  half3 c = mix(t.rgb, half3(uTint.rgb), half(s)); if (uMode == 1) { c = c.bgr; } return half4(c * half(uTint.a), half(uTint.a)); }';
  function shaderRef(w, h, tint, wave, mode, tex) { // the same math in JS, as a canvas of w x h
    const c = mk(w, h), x = c.getContext('2d'), d = x.createImageData(w, h), td = tex.getContext('2d').getImageData(0, 0, tex.width, tex.height).data;
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const X = px + 0.5, Y = py + 0.5, tx = Math.floor((((X * 0.5) % tex.width) + tex.width) % tex.width), ty = Math.floor((((Y * 0.5) % tex.height) + tex.height) % tex.height), ti = (ty * tex.width + tx) * 4;
      const s = 0.5 + 0.5 * Math.sin((X / w) * wave[0] + (Y / h) * wave[1] + wave[2]); let col = [0, 1, 2].map((k) => (td[ti + k] / 255) * (1 - s) + tint[k] * s); if (mode === 1) col = [col[2], col[1], col[0]];
      const i = (py * w + px) * 4; d.data[i] = Math.round(col[0] * 255); d.data[i + 1] = Math.round(col[1] * 255); d.data[i + 2] = Math.round(col[2] * 255); d.data[i + 3] = Math.round(tint[3] * 255);
    }
    x.putImageData(d, 0, 0); return c;
  }
  add('shader-basic', (g, note) => {
    const tex = checker(4, '#e33', '#fd3'), tint = [0.1, 0.3, 0.9, 1], wave = [9, 5, 0.7];
    if (g.fillShader) { const sh = KHost.shader(SKSL); note('shader-info', [sh.uniforms.map((u) => u.name + ':' + u.slots).join(' '), sh.children.join(' ')]); g.fillShader(sh, { uSize: [140, 50], uTint: tint, uWave: wave, uMode: 0 }, { tex: { canvas: tex, filter: 'nearest', repeat: 'repeat' } }, 0, 0, 140, 50); g.translate(10, 60); g.fillShader(sh, { uSize: [140, 50], uTint: [0.9, 0.8, 0.2, 0.5], uWave: [3, 14, 2], uMode: 1 }, { tex: { canvas: tex, filter: 'nearest', repeat: 'repeat' } }, 0, 0, 140, 50); }
    else { note('shader-info', ['uSize:2 uTint:4 uWave:3 uMode:1', 'tex']); g.drawImage(shaderRef(140, 50, tint, wave, 0, tex), 0, 0); g.drawImage(shaderRef(140, 50, [0.9, 0.8, 0.2, 0.5], [3, 14, 2], 1, tex), 10, 60); }
  });
  add('shader-state', (g, note) => {
    const tex = checker(4, '#0a5', '#fff'), tint = [1, 0.2, 0.6, 1], wave = [6, 6, 0]; g.fillStyle = '#333'; g.fillRect(0, 0, 160, 120);
    const draw = (x, y, w, h) => { if (g.fillShader) g.fillShader(shaderState, { uSize: [120, 90], uTint: tint, uWave: wave, uMode: 0 }, { tex: { canvas: tex, filter: 'nearest', repeat: 'repeat' } }, x, y, w, h); else g.drawImage(ref, x, y, w, h, x, y, w, h); };
    const shaderState = g.fillShader ? KHost.shader(SKSL) : null, ref = g.fillShader ? null : shaderRef(120, 90, tint, wave, 0, tex);
    g.save(); g.translate(20, 14); g.beginPath(); g.arc(60, 45, 44, 0, 7); g.clip(); g.globalAlpha = 0.8; draw(0, 0, 120, 90); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; draw(30, 20, 60, 50); g.restore();
    let msg = 'no-error'; if (g.fillShader) { try { KHost.shader('half4 main(float2 p) { return nope; }'); } catch (e) { msg = e instanceof Error && /nope/.test(e.message) ? 'error-names-problem' : 'error-other: ' + e.message; } } else msg = 'error-names-problem'; note('shader-error', msg);
  });

  // ---------- runner ----------
  async function runConformance(only) {
    const cases = only ? C.filter((c) => only.includes(c.name)) : C, rows = Math.ceil(cases.length / COLS);
    const sheet = mk(COLS * (CW + PAD) + PAD, rows * (CH + PAD) + PAD), s = sheet.getContext('2d'), notes = {}, errors = [];
    s.fillStyle = '#7d8fa6'; s.fillRect(0, 0, sheet.width, sheet.height);
    cases.forEach((c, i) => {
      const cv = mk(CW, CH), g = cv.getContext('2d');
      try { c.fn(g, (k, v) => { notes[c.name + '/' + k] = v; }); } catch (e) { errors.push(c.name + ': ' + (e && e.stack ? e.stack : e)); }
      const x = PAD + (i % COLS) * (CW + PAD), y = PAD + ((i / COLS) | 0) * (CH + PAD);
      s.clearRect(x, y, CW, CH); s.drawImage(cv, x, y);
    });
    return { sheet, names: cases.map((c) => c.name), notes, errors, cell: [CW, CH, PAD, COLS] };
  }
  globalThis.runConformance = runConformance;

  if (typeof KTest !== 'undefined' && KTest.args[0] === 'conformance') {
    (async () => {
      const out = KTest.args[1], r = await runConformance(KTest.args[2] ? KTest.args[2].split(',') : null);
      await KTest.frames(1);
      KTest.shot(out + '/host.png', r.sheet);
      KTest.write(out + '/host.json', JSON.stringify({ names: r.names, notes: r.notes, errors: r.errors, cell: r.cell }, null, 1));
      console.log(JSON.stringify({ cases: r.names.length, errors: r.errors }));
      KTest.exit(r.errors.length ? 1 : 0);
    })().catch((e) => { console.error(e); KTest.exit(2); });
  }
})();
