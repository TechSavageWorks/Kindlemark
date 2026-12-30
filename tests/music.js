// Checks the music: every song is well formed (a written tune that comes back, or a song built on a riff), and three minutes played through the app's own
// sound (worked out to memory, never to a speaker) are at a sensible level, never fall silent, and stop when music is turned off.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
let pending = []; const realTimeout = setTimeout; globalThis.setTimeout = (fn) => { pending.push(fn); return pending.length; }; globalThis.clearTimeout = () => { pending = []; };
globalThis.K = {}; globalThis.Paper = {};
vm.runInThisContext(read('paper/sound.js')); vm.runInThisContext(read('src/music.js'));
const M = K.music, MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];

// 1. strips: every song is in its key, never falls silent, and has a tune or riff that comes back
let count = 0;
for (const mood of Object.keys(M.MOODS)) {
  const D = M.MOODS[mood], seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const s = M.strip(mood, seed), n = s.notes, tag = `${mood} strip ${seed}`, beat = 60 / s.bpm, bar = beat * D.beats, scale = (D.minor ? MIN : MAJ).map((x) => (s.key + x) % 12);
    if (D.piece) {   // a tune written out for pipe and harp: slower, 32 bars, the main part back after the middle part
      scale.push((s.key + 11) % 12);   // the raised seventh that leads home in a minor key
      assert.ok(s.bpm >= 80 && s.bpm <= 130, `${tag} goes at ${s.bpm} beats a minute`);
      assert.ok(Math.abs(s.length - 32 * bar) < 1e-6 && s.length > 45 && s.length < 100, `${tag} lasts ${s.length} s, 32 bars`);
      assert.equal(s.bounds.length, 8, `${tag} can be cut at every fourth bar`);
      for (let i = 0; i < n.length; i++) {
        const x = n[i];
        assert.ok(x.t >= 0 && x.t < s.length && (i === 0 || x.t >= n[i - 1].t), `${tag}: notes are in order of time and inside the song`);
        assert.ok(i === 0 || x.t - n[i - 1].t <= beat * 1.05, `${tag}: no silence longer than a beat (at ${x.t.toFixed(2)} s)`);
        assert.ok(x.v > 0 && x.v <= 1 && x.len > 0 && x.len <= 3, `${tag}: strength and length`);
        assert.ok(['flute', 'harp', 'pad', 'deep'].includes(x.k), `${tag}: kind ${x.k}`);
        assert.ok(Number.isInteger(x.m) && x.m >= 36 && x.m <= 100, `${tag}: pitch ${x.m} can be played`);
        assert.ok(scale.includes(x.m % 12), `${tag}: pitch ${x.m} is in the key`);
      }
      const tune = n.filter((x) => x.k === 'flute' && x.v >= 0.8), part = (b) => tune.filter((x) => x.t >= b * bar - 0.02 && x.t < (b + 8) * bar - 0.02).map((x) => x.m + '@' + Math.round((x.t - b * bar) / (beat / 4)));
      assert.ok(part(0).length >= 12, `${tag}: the main part has ${part(0).length} notes`);
      assert.deepEqual(part(8), part(0), `${tag}: the main part is played twice`); assert.deepEqual(part(24), part(0), `${tag}: the main part comes back after the middle part`);
      assert.notDeepEqual(part(16), part(0), `${tag}: the middle part is its own tune`);
      assert.equal(tune[tune.length - 1].m % 12, s.key % 12, `${tag} ends on its home note`);
      let most = 0; for (const a of n) most = Math.max(most, n.filter((b) => b.t <= a.t && b.t + b.len > a.t).length);
      assert.ok(most <= 24, `${tag}: ${most} notes ring at once`);
      seen.add(JSON.stringify(n)); count++; continue;
    }
    assert.ok(s.bpm >= 100 && s.bpm <= 160, `${tag} goes at ${s.bpm} beats a minute`);
    assert.ok(D.keys.includes(s.key), `${tag} is in one of its keys`);
    assert.ok(Math.abs(s.length - 34 * bar) < 1e-6 && s.length > 35 && s.length < 90, `${tag} lasts ${s.length} s, 34 bars`);
    assert.equal(s.bounds.length, 8, `${tag} can be cut at every fourth bar`);
    for (let i = 0; i < n.length; i++) {
      const x = n[i];
      assert.ok(x.t >= 0 && x.t < s.length && (i === 0 || x.t >= n[i - 1].t), `${tag}: notes are in order of time and inside the song`);
      assert.ok(i === 0 || x.t - n[i - 1].t <= beat * 1.05, `${tag}: no silence longer than a beat (at ${x.t.toFixed(2)} s)`);
      assert.ok(x.v > 0 && x.v <= 1.1 && x.len > 0 && x.len <= 2.2, `${tag}: strength and ring`);
      if (x.k === 'tap' || x.k === 'thump') { assert.equal(x.m, null); continue; }
      assert.ok(['lead', 'low', 'high', 'arp', 'bass'].includes(x.k), `${tag}: kind ${x.k}`);
      assert.ok(Number.isInteger(x.m) && x.m >= 36 && x.m <= 100, `${tag}: pitch ${x.m} can be played`);
      assert.ok(scale.includes(x.m % 12), `${tag}: pitch ${x.m} is in the key`);
    }
    assert.ok(s.length - n[n.length - 1].t <= bar * 1.01, `${tag}: the last bar is played`);
    // the riff: in the first main part the first two-bar figure comes back two bars later, note for note in time
    const lead = n.filter((x) => x.k === 'lead'), at = (b) => lead.filter((x) => x.t >= b * bar - 0.02 && x.t < (b + 2) * bar - 0.02).map((x) => Math.round((x.t - b * bar) / (beat / 2)));
    assert.ok(at(2).length >= 5, `${tag}: the riff has ${at(2).length} notes`);
    assert.deepEqual(at(4), at(2), `${tag}: the riff comes back over the next chords`);
    assert.deepEqual(at(26), at(2), `${tag}: the riff comes back after the middle part`);
    if (M.RIFFS[mood] && M.RIFFS[mood].length > 1) assert.notEqual(s.middle, s.riff, `${tag}: the middle part has its own riff`);
    const home = [scale[0], scale[2], scale[4]]; assert.ok(home.includes(lead[lead.length - 1].m % 12), `${tag} ends at home`);
    let most = 0; for (const a of n) most = Math.max(most, n.filter((b) => b.t <= a.t && b.t + b.len > a.t).length);
    assert.ok(most <= 24, `${tag}: ${most} notes ring at once`);
    seen.add(s.key + ' ' + lead.map((x) => x.m).join(' ')); count++;
  }
  if (D.tune || D.piece) assert.equal(seen.size, 1, `the ${mood} tune is always the same`); else assert.ok(seen.size >= (M.RIFFS[mood].length > 1 ? 40 : 20), `${mood}: ${seen.size} different songs out of 200`);   // one riff gives fewer: its keys and chords still change
  assert.equal(JSON.stringify(M.strip(mood, 7)), JSON.stringify(M.strip(mood, 7)), 'the same number punches the same strip');
}

// 2. playing, with a clock moved by hand
let now = 0; const played = [];
class Host { constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = {}; } get currentTime() { return now; } resume() { return Promise.resolve(); } createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; } createBufferSource() { return { connect() {}, start(t) { played.push({ t, d: this.buffer.getChannelData(0) }); } }; } }
const ctx = new (Paper.sound.install(Host))();
const run = async (secs) => { for (const end = now + secs; now < end; now += 0.18) { const list = pending; pending = []; for (const f of list) f(); await null; await null; } };
const mixdown = () => { const n = Math.ceil((now + 5) * 48000), mix = new Float32Array(n); for (const p of played) { const o = Math.round(p.t * 48000); for (let i = 0; i < p.d.length && o + i < n; i++) mix[o + i] += p.d[i]; } return mix; };
(async () => {
  assert.equal(M.on(), true, 'music is on until it is turned off');
  M.mood('calm'); M.wake(() => ctx); await run(2); assert.ok(played.length > 0, 'the music starts within two seconds of the first click');
  // three minutes without a break: one song runs straight into the next
  await run(180);
  let st = M.state(); assert.ok(st.strips >= 3 && st.played >= 1500, 'songs follow one another: ' + JSON.stringify(st));
  const mix = mixdown(), from = 48000 * 3, to = 48000 * 175; let peak = 0, sq = 0, quiet = 0, longest = 0;
  for (let i = from; i < to; i++) { const a = Math.abs(mix[i]); if (a > peak) peak = a; sq += a * a; if (a < 0.002) { quiet++; if (quiet > longest) longest = quiet; } else quiet = 0; }
  const level = 20 * Math.log10(Math.sqrt(sq / (to - from)));
  assert.ok(peak > 0.15 && peak < 0.6, 'loudest moment ' + peak.toFixed(3)); assert.ok(level > -36 && level < -22, 'average level ' + level.toFixed(1) + ' dB');
  assert.ok(longest / 48000 < 0.6, 'the longest silence in three minutes is ' + (longest / 48000).toFixed(2) + ' s');
  for (const p of played) for (let i = 0; i < p.d.length; i += 7) assert.ok(Number.isFinite(p.d[i]), 'every sample is a number');
  // the title screen changes the song at once; war changes it at the next fourth bar
  let before = M.state().strips; M.mood('title'); await run(3); st = M.state(); assert.ok(st.strips === before + 1 && st.mood === 'title' && st.bpm === 132, 'reaching the title screen starts the title tune');
  M.mood('calm'); await run(8); before = M.state().strips; M.mood('war'); await run(12); st = M.state(); assert.ok(st.strips === before + 1 && st.bpm >= 132, 'war starts a war song within a few bars: ' + JSON.stringify(st));
  // off: nothing more is started, and the choice is remembered
  M.set(false); const had = played.length; await run(40); assert.equal(played.length, had, 'no notes after music is turned off'); assert.equal(store['kindlemark.music'], '0'); assert.equal(M.on(), false);
  M.set(true); M.wake(() => ctx); await run(3); assert.ok(played.length > had, 'music plays again when turned back on'); assert.equal(store['kindlemark.music'], '1');
  console.log(`music: all checks passed (${count} songs, loudest moment ${peak.toFixed(2)}, average level ${level.toFixed(1)} dB, longest silence ${(longest / 48000).toFixed(2)} s)`);
  realTimeout(() => process.exit(0), 0);
})().catch((e) => { console.error(e); process.exit(1); });
