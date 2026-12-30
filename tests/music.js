// Checks the music: every song is well formed (a written tune that comes back, or a song built on a riff), songs are played in their order, and three minutes played through the app's own
// sound (worked out to memory, never to a speaker) are at a sensible level, never fall silent, and stop when music is turned off.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
let pending = []; const realTimeout = setTimeout; globalThis.setTimeout = (fn) => { pending.push(fn); return pending.length; }; globalThis.clearTimeout = () => { pending = []; };
globalThis.K = {}; globalThis.Paper = {};
vm.runInThisContext(read('paper/sound.js')); vm.runInThisContext(read('src/music.js'));
const M = K.music, MIN = [0, 2, 3, 5, 7, 8, 10];

// 1. songs: every one is well formed, never falls silent, and has a tune or riff that comes back
let count = 0;
assert.deepEqual(M.MOODS, { title: ['wakes', 'kept'], calm: ['mistward'], war: ['gloam', 'riff', 'torn'] }, 'what is played where, in order');
const common = (s, tag, beat, kinds) => {
  const n = s.notes;
  assert.equal(s.bounds.length, 8, `${tag} can be cut at every fourth bar`);
  for (let i = 0; i < n.length; i++) {
    const x = n[i];
    assert.ok(x.t >= 0 && x.t < s.length && (i === 0 || x.t >= n[i - 1].t), `${tag}: notes are in order of time and inside the song`);
    assert.ok(i === 0 || x.t - n[i - 1].t <= beat * 1.05, `${tag}: no silence longer than a beat (at ${x.t.toFixed(2)} s)`);
    assert.ok(x.v > 0 && x.v <= 1.1 && x.len > 0 && x.len <= 3, `${tag}: strength and length`);
    assert.ok(kinds.includes(x.k), `${tag}: kind ${x.k}`);
    if (['tap', 'thump', 'snare', 'timp'].includes(x.k)) assert.equal(x.m, null); else assert.ok(Number.isInteger(x.m) && x.m >= 36 && x.m <= 100, `${tag}: pitch ${x.m} can be played`);
  }
  let most = 0; for (const a of n) most = Math.max(most, n.filter((b) => b.t <= a.t && b.t + b.len > a.t).length);
  assert.ok(most <= 24, `${tag}: ${most} notes ring at once`);
  assert.equal(JSON.stringify(M.strip(s.mood, 7, M.MOODS[s.mood].indexOf(s.tune))), JSON.stringify(M.strip(s.mood, 7, M.MOODS[s.mood].indexOf(s.tune))), 'the same number gives the same song');
  count++;
};
// the written tunes: 32 bars, the main part played twice, a middle part of its own, the main part again, ending at home
for (const mood of Object.keys(M.MOODS)) M.MOODS[mood].forEach((id, which) => {
  if (id === 'riff') return;
  const s = M.strip(mood, 1, which), T = M.TUNES[id], tag = T.name, beat = 60 / s.bpm, bar = beat * 4;
  assert.ok(s.tune === id && s.mood === mood && s.bpm === T.bpm && s.bpm >= 80 && s.bpm <= 150, `${tag} goes at ${s.bpm} beats a minute`);
  assert.ok(Math.abs(s.length - 32 * bar) < 1e-6 && s.length > 45 && s.length < 100, `${tag} lasts ${s.length} s, 32 bars`);
  common(s, tag, beat, ['flute', 'ocarina', 'harp', 'pad', 'deep', 'snare', 'timp']);
  const tune = s.notes.filter((x) => x.k === T.lead && x.v >= 0.8), part = (b) => tune.filter((x) => x.t >= b * bar - 0.02 && x.t < (b + 8) * bar - 0.02).map((x) => x.m + '@' + Math.round((x.t - b * bar) / (beat / 4)));
  assert.ok(part(0).length >= 12, `${tag}: the main part has ${part(0).length} notes`);
  assert.deepEqual(part(8), part(0), `${tag}: the main part is played twice`); assert.deepEqual(part(24), part(0), `${tag}: the main part comes back after the middle part`);
  assert.notDeepEqual(part(16), part(0), `${tag}: the middle part is its own tune`);
  const home = [0, T.minor ? 3 : 4, 7].map((x) => (T.key + x) % 12); assert.ok(home.includes(tune[tune.length - 1].m % 12), `${tag} ends on its home chord`);
  assert.equal(JSON.stringify(M.strip(mood, 99, which)), JSON.stringify(s), `${tag} is the same every time`);
});
// the strip box's war song: new each time, in its key, built on the riff
const seen = new Set(), at = M.MOODS.war.indexOf('riff');
for (let seed = 1; seed <= 200; seed++) {
  const s = M.strip('war', seed, at), n = s.notes, tag = `strip ${seed}`, beat = 60 / s.bpm, bar = beat * 4, scale = MIN.map((x) => (s.key + x) % 12);
  assert.ok(s.tune === 'riff' && s.bpm >= 100 && s.bpm <= 160, `${tag} goes at ${s.bpm} beats a minute`);
  assert.ok(Math.abs(s.length - 34 * bar) < 1e-6 && s.length > 35 && s.length < 90, `${tag} lasts ${s.length} s, 34 bars`);
  common(s, tag, beat, ['lead', 'low', 'high', 'arp', 'bass', 'tap', 'thump']);
  for (const x of n) if (x.m != null) assert.ok(scale.includes(x.m % 12), `${tag}: pitch ${x.m} is in the key`);
  assert.ok(s.length - n[n.length - 1].t <= bar * 1.01, `${tag}: the last bar is played`);
  // the riff: in the first main part the first two-bar figure comes back two bars later, note for note in time
  const lead = n.filter((x) => x.k === 'lead'), fig = (b) => lead.filter((x) => x.t >= b * bar - 0.02 && x.t < (b + 2) * bar - 0.02).map((x) => Math.round((x.t - b * bar) / (beat / 2)));
  assert.ok(fig(2).length >= 5, `${tag}: the riff has ${fig(2).length} notes`);
  assert.deepEqual(fig(4), fig(2), `${tag}: the riff comes back over the next chords`);
  assert.deepEqual(fig(26), fig(2), `${tag}: the riff comes back after the middle part`);
  const home = [scale[0], scale[2], scale[4]]; assert.ok(home.includes(lead[lead.length - 1].m % 12), `${tag} ends at home`);
  seen.add(s.key + ' ' + lead.map((x) => x.m).join(' '));
}
assert.ok(seen.size >= 20, `the strip box: ${seen.size} different songs out of 200`);   // one riff: its keys and chords still change
assert.equal(M.strip('war', 4).tune, M.MOODS.war[4 % 3], 'with no place given, the number picks the song');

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
  // the title screen changes the song at once and always opens with its first tune, then takes its tunes in turn
  let before = M.state().strips; M.mood('title'); await run(3); st = M.state(); assert.ok(st.strips === before + 1 && st.mood === 'title' && st.tune === 'wakes' && st.bpm === 108, 'reaching the title screen starts The Table Wakes: ' + JSON.stringify(st));
  await run(72); assert.equal(M.state().tune, 'kept', 'the second title tune follows the first'); await run(84); assert.equal(M.state().tune, 'wakes', 'and the first comes round again');
  M.mood('calm'); await run(4); assert.equal(M.state().tune, 'mistward', 'peace plays Mistward'); M.mood('title'); await run(4); assert.equal(M.state().tune, 'wakes', 'back at the title screen, its first tune again');
  // a change of screen lets a held note finish before the new song begins: Mistward's eighth bar is one long pipe
  // note (17.5 to 20 s into the song), and the title tune asked for in the middle of it starts only once it has let go
  { const cut = played.length; M.mood('calm'); await run(4); const s0 = played[cut].t; await run(s0 + 17.8 - now); const c2 = played.length, asked = now; M.mood('title'); await run(4);
    assert.ok(played.length > c2 && played[c2].t >= s0 + 20 && played[c2].t <= asked + 3, `the new song waits for the held note: asked at ${(asked - s0).toFixed(2)} s, began at ${(played[c2].t - s0).toFixed(2)} s`); }
  // war changes the song at the next fourth bar, and war songs go round in order
  M.mood('calm'); await run(8); before = M.state().strips; M.mood('war'); await run(12); st = M.state(); assert.ok(st.strips === before + 1 && st.tune === 'gloam' && st.bpm === 138, 'war starts a war song within a few bars: ' + JSON.stringify(st));
  await run(56); assert.equal(M.state().tune, 'riff', 'the strip box follows'); await run(66); assert.equal(M.state().tune, 'torn', 'then The Torn Map');
  M.only('gloam'); await run(64); assert.equal(M.state().tune, 'gloam', 'asked to keep to one tune, the next song is that one'); M.only(null);
  // off: nothing more is started, and the choice is remembered
  M.set(false); const had = played.length; await run(40); assert.equal(played.length, had, 'no notes after music is turned off'); assert.equal(store['kindlemark.music'], '0'); assert.equal(M.on(), false);
  M.set(true); M.wake(() => ctx); await run(3); assert.ok(played.length > had, 'music plays again when turned back on'); assert.equal(store['kindlemark.music'], '1');
  console.log(`music: all checks passed (${count} songs, loudest moment ${peak.toFixed(2)}, average level ${level.toFixed(1)} dB, longest silence ${(longest / 48000).toFixed(2)} s)`);
  realTimeout(() => process.exit(0), 0);
})().catch((e) => { console.error(e); process.exit(1); });
