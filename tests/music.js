// Checks the music: every strip the box punches is well formed, and playing one through the app's own sound
// (worked out to memory, never to a speaker) gives sound at a sensible level and stops when music is turned off.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
let pending = []; const realTimeout = setTimeout; globalThis.setTimeout = (fn) => { pending.push(fn); return pending.length; }; globalThis.clearTimeout = () => { pending = []; };
globalThis.K = {}; globalThis.Paper = {};
vm.runInThisContext(read('paper/sound.js')); vm.runInThisContext(read('src/music.js'));
const M = K.music, MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];

// 1. strips
let count = 0;
for (const mood of Object.keys(M.MOODS)) {
  const D = M.MOODS[mood], scale = (D.minor ? MIN : MAJ).map((s) => (D.key + s) % 12), seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const s = M.strip(mood, seed), n = s.notes, tag = `${mood} strip ${seed}`;
    assert.ok(n.length >= 30 && n.length <= 160, `${tag} has ${n.length} notes`);
    assert.ok(s.length > 15 && s.length < 60, `${tag} lasts ${s.length} s`);
    assert.ok(s.rest >= D.rest[0] && s.rest <= D.rest[1], `${tag} rests ${s.rest} s`);
    for (let i = 0; i < n.length; i++) {
      const x = n[i];
      assert.ok(x.t >= 0 && (i === 0 || x.t >= n[i - 1].t), `${tag}: notes are in order of time`);
      assert.ok(x.m >= 48 && x.m <= 91 && Number.isInteger(x.m), `${tag}: pitch ${x.m} is on the comb`);
      assert.ok(scale.includes(x.m % 12), `${tag}: pitch ${x.m} is in the key`);
      assert.ok(x.v > 0 && x.v <= 1.1 && x.len >= 0.9 && x.len <= 4, `${tag}: strength and ring`);
    }
    assert.equal(n[n.length - 1].m % 12 === scale[0] || n[n.length - 1].m % 12 === scale[2] || n[n.length - 1].m % 12 === scale[4], true, `${tag} ends on the home chord`);
    let most = 0; for (const a of n) most = Math.max(most, n.filter((b) => b.t <= a.t && b.t + b.len > a.t).length);
    assert.ok(most <= 12, `${tag}: ${most} notes ring at once`);
    seen.add(n.filter((x) => x.m >= 67).map((x) => x.m).join(' ')); count++;
  }
  assert.ok(seen.size >= 190, `${mood}: ${seen.size} different tunes out of 200`);
  assert.equal(JSON.stringify(M.strip(mood, 7)), JSON.stringify(M.strip(mood, 7)), 'the same number punches the same strip');
}

// 2. playing, with a clock moved by hand
let now = 0; const played = [];
class Host { constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = {}; } get currentTime() { return now; } resume() { return Promise.resolve(); } createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; } createBufferSource() { return { connect() {}, start(t) { played.push({ t, d: this.buffer.getChannelData(0) }); } }; } }
const ctx = new (Paper.sound.install(Host))();
const run = async (secs) => { for (const end = now + secs; now < end; now += 0.18) { const list = pending; pending = []; for (const f of list) f(); await null; await null; } };
(async () => {
  assert.equal(M.on(), true, 'music is on until it is turned off');
  M.mood('calm'); M.wake(() => ctx); await run(1); assert.equal(played.length, 0, 'the box waits a moment before the first strip');
  await run(45);
  let st = M.state(); assert.ok(st.strips >= 1 && st.played >= 30, 'a strip was played: ' + JSON.stringify(st));
  const n = Math.ceil((now + 5) * 48000), mix = new Float32Array(n); for (const p of played) { const o = Math.round(p.t * 48000); for (let i = 0; i < p.d.length && o + i < n; i++) mix[o + i] += p.d[i]; }
  let peak = 0, sq = 0; for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(mix[i])); sq += mix[i] * mix[i]; }
  const level = 20 * Math.log10(Math.sqrt(sq / n));
  assert.ok(peak > 0.12 && peak < 0.5, 'loudest moment ' + peak.toFixed(3)); assert.ok(level > -40 && level < -24, 'average level ' + level.toFixed(1) + ' dB');
  for (const p of played) for (let i = 0; i < p.d.length; i++) assert.ok(Number.isFinite(p.d[i]), 'every sample is a number');
  // the title screen changes the strip at once; war waits for the strip to end
  await run(30); const before = M.state().strips; M.mood('title'); await run(6); st = M.state(); assert.ok(st.strips === before + 1 && st.mood === 'title', 'reaching the title screen starts a title strip');
  // off: nothing more is started, and the choice is remembered
  M.set(false); const had = played.length; await run(40); assert.equal(played.length, had, 'no notes after music is turned off'); assert.equal(store['kindlemark.music'], '0'); assert.equal(M.on(), false);
  M.set(true); M.wake(() => ctx); await run(8); assert.ok(played.length > had, 'music plays again when turned back on'); assert.equal(store['kindlemark.music'], '1');
  console.log(`music: all checks passed (${count} strips, loudest moment ${peak.toFixed(2)}, average level ${level.toFixed(1)} dB)`);
  realTimeout(() => process.exit(0), 0);
})().catch((e) => { console.error(e); process.exit(1); });
