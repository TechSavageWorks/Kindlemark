// Checks of Paper, the layer that lets the game's own page files run in the Windows app without a browser.
// The whole game is started here on a stand-in for the app's window (a canvas that draws nothing) and played
// with pointer and key events, so a mistake in Paper or in how the game uses it shows up without the app.
// Run: node tests/paper.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// 1. paper/page.js is the current index.html and style.css
execFileSync(process.execPath, [path.join(root, 'tools', 'paper-page.js'), '--check'], { stdio: 'pipe' });

// 2. every file the app runs exists, Paper first and the game's page code last
const list = read('src/scripts.txt').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
for (const f of list) assert(fs.existsSync(path.join(root, 'src', f)), 'scripts.txt lists ' + f + ', which does not exist');
assert.equal(list[list.length - 2], 'ui.js'); assert.equal(list[list.length - 1], '../paper/app.js', 'the app\'s own screens come after the game\'s page code'); assert(list.indexOf('../paper/native.js') < list.indexOf('data.js'), 'Paper starts before the game');
assert.deepEqual(list.filter((f) => !f.startsWith('../')), read('index.html').match(/<script src="src\/([\w.]+)"/g).map((s) => s.slice(17, -1)), 'the app runs the same game files, in the same order, as index.html');

// ----- a stand-in for the app's window -----
const errors = [], frames = [], hear = {}; let clock = 1000, shaderFills = 0;
const fontSize = (f) => +(/([\d.]+)px/.exec(f) || [0, 16])[1];
function canvas(w, h) {
  const c = { width: w || 300, height: h || 150, style: {}, addEventListener() {}, removeEventListener() {} };
  const base = {
    canvas: c, font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1,
    measureText(s) { const z = fontSize(this.font); return { width: String(s).length * z * 0.5, actualBoundingBoxAscent: z * 0.72, actualBoundingBoxDescent: z * 0.2, fontBoundingBoxAscent: z * 0.95, fontBoundingBoxDescent: z * 0.25 }; },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createConicGradient: () => ({ addColorStop() {} }), createPattern: () => ({ setTransform() {} }),
    createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), getImageData: (x, y, a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
    isPointInPath: () => false, getLineDash: () => [], fillShader() { shaderFills++; },
  };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : (t[k] = () => {})), set: (t, k, v) => ((t[k] = v), true) });
  c.getContext = (kind) => (kind === '2d' ? ctx : null); c.toDataURL = () => 'data:,';
  return c;
}
const store = new Map();
Object.assign(globalThis, {
  window: globalThis, innerWidth: 1600, innerHeight: 1000, devicePixelRatio: 1,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() },
  location: { href: 'kindlemark://app/', search: '', hash: '', reload() {} }, open() {}, getComputedStyle: (el) => (el && el.cs) || {},
  Path2D: class { constructor() { return new Proxy(this, { get: (t, k) => (k in t ? t[k] : () => {}) }); } },
  ImageData: class { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } else { this.data = a; this.width = b; this.height = c; } } },
});
store.set('kindlemark.mute', '1'); store.set('kindlemark.autoend', '0');
const run = (f) => vm.runInThisContext(read(f), { filename: f });
for (const f of list.filter((f) => f.startsWith('../paper/') && f !== '../paper/native.js' && f !== '../paper/app.js')) run('paper/' + f.slice(9));
const P = globalThis.Paper;

// 3. the mist: fog.js runs as it is on the WebGL stand-in, and its shader is the one that was ported
const fogSrc = read('src/fog.js'), m = /const FS = \(gl\.getExtension\('OES_standard_derivatives'\) \? '([^']*)' : ''\) \+ `([\s\S]*?)`;/.exec(fogSrc);
assert(m, 'the mist shader was not found in fog.js');
const sign = P.gl.fingerprint(m[1].replace(/\\n/g, '\n') + m[2]);
assert.equal(P.gl.sign, sign, 'the mist shader in src/fog.js has changed: make the same change to SKSL in paper/gl.js, then set MIST_SIGN there to ' + sign);

const platform = {
  screen: canvas(1600, 1000), dpr: () => 1, width: () => innerWidth, height: () => innerHeight, now: () => clock, raf: (f) => frames.push(f), on: (t, f) => (hear[t] = f),
  setCursor() {}, calm: () => false, dark: () => true, error: (e) => errors.push(String((e && e.stack) || e)), readClipboard: () => '',
  createCanvas: (w, h) => { const c = canvas(w, h), get = c.getContext; let gl = null; c.getContext = (kind) => (kind === 'webgl' ? gl || (gl = P.gl.make(c, () => get('2d'), () => ({ children: ['noise', 'was', 'now'], uniforms: [] }), platform.createCanvas)) : get(kind)); return c; },
};
globalThis.performance = { now: () => clock };
const realTimeout = setTimeout, timers = []; globalThis.setTimeout = (f, ms, ...a) => { timers.push({ f, at: clock + (ms || 0), a }); return timers.length; }; globalThis.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].f = null; }; globalThis.setInterval = () => 0; globalThis.clearInterval = () => {};
Object.assign(globalThis, P.start(platform, P.page));
for (const f of list.filter((f) => !f.startsWith('../'))) { try { run('src/' + f); } catch (e) { errors.push(f + ': ' + e.stack); } }
const K = globalThis.K;
// time passes: frames are drawn and timers fire
const step = (ms = 400) => { for (let t = 0; t < ms; t += 16) { clock += 16; for (const x of timers) if (x.f && x.at <= clock) { const f = x.f; x.f = null; try { f(...x.a); } catch (e) { errors.push(String(e.stack)); } } const q = frames.splice(0); for (const f of q) f(clock); } };
const $ = (s) => document.querySelector(s), id = (s) => document.getElementById(s);
const at = (el) => { const r = (typeof el === 'string' ? $(el) : el).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, button: 0, buttons: 0 }; };
const click = (el) => { const p = at(el); hear.pointermove(p); hear.pointerdown(Object.assign({}, p, { buttons: 1 })); hear.pointerup(p); step(); };
const key = (k) => { hear.keydown({ key: k, code: k }); hear.keyup({ key: k, code: k }); step(); };
const ok = () => assert.deepEqual(errors, [], errors[0]);

step(600); ok();
assert(K.fog.ok, 'the mist runs on the stand-in'); assert(shaderFills > 0, 'the mist was drawn with the shader');
assert(!id('title').hidden && id('title').box, 'the title screen is laid out');
const card = $('#title .card').getBoundingClientRect(); assert(card.width > 300 && card.height > 300 && card.left >= 0, 'the title card has a sensible size');

// 4. the title screen: pick a people, use a drop-down, type a seed
click('#peoples [data-f="3"]'); assert($('#peoples .on') === $('#peoples [data-f="3"]'), 'a click reaches the button under the pointer');
click('#size'); assert(P.events.popup, 'a drop-down opens'); { const p = P.events.popup, q = { x: p.x + 30, y: p.y + 4 + p.rowH * 0.5, button: 0, buttons: 0 }; hear.pointermove(q); hear.pointerdown(q); hear.pointerup(q); step(); }
assert.equal(id('size').value, 'small'); assert(!P.events.popup);
click('#shape summary'); assert(id('shape').open, 'the world settings open');
hear.wheel({ x: 400, y: 500, deltaX: 0, deltaY: 300 }); step(); assert(id('title').scrollTop > 0, 'the wheel scrolls what is under it');
click('#seed'); for (const ch of '42') key(ch); assert.equal(id('seed').value, '42'); ok();

// 5. a game: the story card, the board, every sheet, a town, a turn
click('#begin'); step(1500); ok();
assert(id('title').hidden && id('sheet').open, 'the game starts with its story card');
key('Escape'); assert(!id('sheet').open, 'Escape closes a sheet');
for (const what of ['tech', 'realm', 'rivals', 'towns', 'goals', 'story', 'help', 'menu']) { click('[data-open="' + what + '"]'); assert(id('sheet').open, what + ' opens'); assert($('#sheet h2').getBoundingClientRect().width > 20); ok(); if (what === 'tech') { const w = at('#wall'); hear.wheel({ x: w.x, y: w.y, deltaX: 0, deltaY: 400 }); step(); assert(id('wall').scrollLeft > 0, 'the wheel moves along the research wall'); assert(P.paint.kept.size > 20, 'still cards are drawn from kept pictures'); } key('Escape'); assert(!id('sheet').open); }
click('#unit [data-a="found"]'); step(1200); ok();
assert.equal(K.get().cities.filter((c) => c.p === 0).length, 1, 'the founders found a town'); assert(!id('town').hidden, 'and its panel opens');
const turn = K.get().turn; click('#end'); step(800); ok(); if (id('sheet').open) key('Escape');   // the big button first asks for what is still undecided
click('#force'); step(3000); ok(); if (id('sheet').open) key('Escape'); assert(K.get().turn > turn, 'the turn ends');
// the window changes size
globalThis.innerWidth = 1100; globalThis.innerHeight = 700; hear.resize(); step(); ok(); assert(Math.abs($('#bar').getBoundingClientRect().right - 1100) < 40, 'the top bar follows the window');

// 6. the app's own screens, with a made-up release list: nothing downloads or installs without a press, a check
//    that fails never reads as "up to date", release notes cannot bring in markup, and progress moves nothing else
const feed = { latest: '1.1.0', newer: true, url: 'https://example.com/r', asset: { name: 'Kindlemark.exe', size: 4e6, sha256: 'ab' }, notes: '## Changes\n- **Faster** map drawing\n- <img src=x onerror=alert(1)> stays text\n- `F11` toggles full screen\n- four\n- five\n- six' };
const host = { online: false, checks: 0, dl: null, downloads: 0, installs: 0, quit: null, opened: [], clip: '', full: false, phase: 'idle' };
globalThis.KHost = {
  native: true, version: '1.0.0', dataDir: 'C:\\Users\\someone\\AppData\\Local\\Kindlemark', logPath: 'C:\\log.txt', isFullscreen: () => host.full, setFullscreen: (on) => { host.full = !!on; }, quit: (c) => { host.quit = c; }, openExternal: (u) => host.opened.push(u), openPath: (u) => host.opened.push(u), setClipboardText: (t) => { host.clip = t; },
  update: { current: '1.0.0', result: null, check: async () => { host.checks++; return host.online ? Object.assign({ ok: true, checkedAt: clock }, feed) : { ok: false, error: 'offline', offline: true, retryAfter: 0 }; }, download: (onP) => { host.downloads++; return new Promise((res) => { host.dl = { onP, res }; }); }, state: () => ({ phase: host.phase, version: feed.latest }), install: async () => { host.installs++; return { ok: false, error: 'Another copy of Kindlemark is running.' }; }, cancel() {} },
};
run('paper/app.js'); ok();
const flush = async (ms = 100) => { for (let i = 0; i < 8; i++) await null; step(ms); for (let i = 0; i < 8; i++) await null; }, text = (sel) => ($(sel) ? $(sel).textContent : null), u = (name, inside = '') => $(`${inside} [data-u="${name}"]`);
(async () => {
  assert(K.app && $('#appbar [data-app="quit"]') && id('appbar').hidden, 'the title screen gains the app\'s corner, put away during a game');
  await flush(2000); assert.equal(host.checks, 1, 'one check soon after starting'); assert.equal(host.downloads, 0);
  assert(!/is out/.test(id('notes').textContent), 'a check that failed announces nothing');
  click('[data-open="menu"]'); assert(/on this computer/.test(text('#sheet .body')), 'the Menu speaks of this computer, not a browser');
  click('[data-m="app-full"]'); assert(host.full, 'full screen from the Menu'); await flush(300);
  click('[data-m="app-about"]'); assert.equal(text('#sheet h2'), 'About and updates'); assert.equal(text('#updsec .state'), 'Update needs attention'); assert(!/up to date/i.test(text('#sheet .body')), 'a failed check never says up to date');
  host.online = true; click(u('check', '.upd')); await flush(); assert.equal(text('#updsec .state'), 'Update available'); assert.equal(host.downloads, 0, 'finding an update downloads nothing');
  assert.equal($('#sheet .body').querySelector('img'), null, 'release notes cannot bring in markup'); assert(/<img src=x/.test(text('.unotes')), 'they are shown as text'); assert($('.unotes b') && $('.unotes .code') && $('.unotes details'), 'bold, code and the longer list are kept');
  click('#updsec details[data-k="info"] summary'); assert($('#updsec details[data-k="info"]').open);
  click(u('download')); await flush(); assert.equal(host.downloads, 1); assert.equal(text('#updsec .state'), 'Downloading update'); assert($('#updsec details[data-k="info"]').open, 'drawing again keeps what was open');
  const keep = u('auto'); keep.focus(); host.dl.onP(1e6, 4e6); step(50); assert(document.activeElement === keep && u('auto') === keep, 'progress leaves focus and the page alone'); assert.equal($('.ubar').getAttribute('aria-valuenow'), '1000000'); assert.equal($('.ulabel').lastChild.textContent, '25%');
  host.dl.onP(4e6, 4e6); step(50); assert.equal(text('#updsec .state'), 'Verifying update'); host.dl.res({ ok: true }); await flush(); assert.equal(text('#updsec .state'), 'Ready to install'); assert.equal(host.installs, 0, 'a finished download installs nothing');
  click(u('review')); assert.equal(text('#sheet h2'), 'Install Kindlemark 1.1.0?'); assert(id('updalert').hidden);
  click(u('install')); await flush(); assert.equal(host.installs, 1); assert(id('upddlg') && !id('updalert').hidden && /Another copy/.test(text('#updalert')), 'a refused install says why and keeps the sheet open'); assert(!u('install').disabled, 'and can be tried again');
  click(u('install')); await flush(); assert.equal(host.installs, 2);
  click(u('about')); $('#sheet .body').scrollTop = 9999; step(50); click(u('copy')); assert.equal(host.clip, KHost.dataDir); assert.equal(text('#updcopied'), 'Copied'); key('Escape');
  click('[data-open="menu"]'); click('[data-m="title"]'); await flush(700); assert(!id('title').hidden && !id('update').hidden, 'on the title screen the notice shows in the corner'); assert.equal(text('#update .state'), 'Ready to install');
  click(u('later', '#update')); await flush(); assert(id('update').hidden, 'Later puts the notice away');
  click('#appbar [data-app="quit"]'); assert.equal(host.quit, 0, 'Quit closes the app'); ok();
  await sound();
  console.log('paper: all checks passed (page in sync, ' + list.length + ' files, mist fingerprint ' + sign + ', game played on the stand-in, app screens, sound)'); realTimeout(() => process.exit(0), 0);
})().catch((e) => { console.error(e); process.exit(1); });

// 7. sound: a note is worked out as samples and handed over as one buffer
async function sound() {
  const played = [];
  class Host { constructor() { this.sampleRate = 48000; this.currentTime = 2; this.state = 'running'; this.destination = {}; } resume() { return Promise.resolve(); } createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d, length: n }; } createBufferSource() { return { connect() {}, start(t) { played.push({ t, d: this.buffer.getChannelData(0) }); } }; } }
  const AC = P.sound.install(Host), ctx = new AC(), out = ctx.createGain(), lim = ctx.createDynamicsCompressor(); out.gain.value = 3.4; lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 8; out.connect(lim); lim.connect(ctx.destination);
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.setValueAtTime(440, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.19);
  const n = Math.floor(48000 * 0.3), buf = ctx.createBuffer(1, n, 48000), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.sin(i * 12.9898) * 0.9;
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g2 = ctx.createGain(); src.buffer = buf; band.type = 'bandpass'; band.Q.value = 0.9; band.frequency.setValueAtTime(1400, t); band.frequency.exponentialRampToValueAtTime(5200, t + 0.3); g2.gain.setValueAtTime(0.05, t); src.connect(band); band.connect(g2); g2.connect(out); src.start(t);
  await null; await null;
  assert.equal(played.length, 1, 'sounds started together are mixed into one buffer'); const s = played[0].d; let peak = 0; for (let i = 0; i < s.length; i++) { peak = Math.max(peak, Math.abs(s[i])); assert(Number.isFinite(s[i])); }
  assert.equal(played[0].t, 2); assert(peak > 0.1 && peak <= 1, 'audible and never clipped: peak ' + peak); assert(Math.abs(s.length - 48000 * 0.32) < 2000, 'the right length');
  assert(Math.abs(s[s.length - 1]) < 0.01, 'it ends in silence');
}
