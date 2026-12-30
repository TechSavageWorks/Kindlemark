// Kindlemark: music. Songs were the first thing the Thinning took, so the keepers keep them two ways. Most are
// written out and played by hand beside the Table: a reed pipe or a clay whistle over a lap harp, with a drum when
// there is war. One is punched into paper strips for the strip box, a small hand-cranked music box, while a keeper
// taps the time on the Table's edge with a folded card. One song follows another without a break.
// The title screen has two written tunes, peace has one, and war has two written tunes and the strip box between them.
(function (root) {
  'use strict';
  const K = root.K, MIN = [0, 2, 3, 5, 7, 8, 10];

  // A written tune, bar by bar: the melody as "note.length" (lengths in sixteenths, sixteen to the bar; r is a rest)
  // and the chord or two chords under it (m for minor). It is played as the main part (A), the main part again with
  // the tune doubled an octave lower, the middle part (B), and the main part once more with the harp picking out the
  // long notes an octave above. key: the home note (60 is middle C). lead: 'flute' (the pipe) or 'ocarina' (the clay
  // whistle). style: what goes under the tune. 'flow': the harp ripples up each chord over a low string and soft held
  // chords (pulse adds a drum like a heartbeat). 'stride': the harp walks in even notes, and a drum joins when the
  // main part returns. 'drive': a running low line, a quick harp, and a marching drum.
  const TUNES = {
    wakes: { name: 'The Table Wakes', bpm: 108, key: 62, minor: false, lead: 'flute', style: 'stride',
      A: [['f#5.6 a5.2 d6.8', 'D'], ['c#6.4 b5.4 a5.8', 'A'], ['b5.6 d6.2 g6.8', 'G'], ['f#6.4 e6.4 d6.8', 'D'],
          ['f#5.6 a5.2 d6.8', 'Bm'], ['g6.6 f#6.2 e6.4 d6.4', 'G'], ['d6.4 f6.4 e6.4 g6.4', 'Bb C'], ['a6.4 f#6.4 d6.8', 'D']],
      B: [['b5.4 d6.4 f#6.6 e6.2', 'Bm'], ['c#6.8 a5.8', 'F#m'], ['b5.4 d6.4 g6.6 f#6.2', 'G'], ['e6.12 c#6.4', 'A'],
          ['d6.4 f#6.4 b6.6 a6.2', 'Bm'], ['f#6.8 c#6.8', 'F#m'], ['g6.4 f#6.4 e6.4 d6.4', 'G'], ['e6.8 a5.4 c#6.4', 'A']] },
    kept: { name: 'What Is Kept', bpm: 92, key: 64, minor: true, lead: 'ocarina', style: 'flow',
      A: [['b5.8 e6.6 d6.2', 'Em'], ['e6.12 c6.4', 'C'], ['d6.8 g6.6 f#6.2', 'G'], ['a6.12 f#6.4', 'D'],
          ['g6.8 e6.6 d6.2', 'Em'], ['c6.4 e6.4 g6.4 e6.4', 'C'], ['c6.4 a5.4 d6.4 f#6.4', 'Am D'], ['g6.12 r.4', 'G']],
      B: [['g5.4 c6.4 e6.8', 'C'], ['a5.4 d6.4 f#6.8', 'D'], ['f#6.6 e6.2 d6.4 b5.4', 'Bm'], ['e6.8 b5.8', 'Em'],
          ['g5.4 c6.4 e6.4 g6.4', 'C'], ['a6.8 f#6.8', 'D'], ['f#6.4 d#6.4 b5.8', 'B'], ['b5.4 d#6.4 f#6.8', 'B']] },
    mistward: { name: 'Mistward', bpm: 96, key: 57, minor: true, lead: 'flute', style: 'flow',
      A: [['e5.8 a5.8', 'Am'], ['c6.12 a5.4', 'F'], ['g5.8 e6.8', 'C'], ['d6.12 b5.4', 'G'],
          ['c6.8 e6.8', 'Am'], ['a5.4 c6.4 f6.8', 'F'], ['d6.8 e6.4 g#5.4', 'Dm E'], ['a5.16', 'Am']],
      B: [['a5.4 c6.4 f6.4 e6.4', 'F'], ['d6.8 b5.4 g5.4', 'G'], ['g5.4 b5.4 e6.4 d6.4', 'Em'], ['c6.8 a5.8', 'Am'],
          ['a5.4 c6.4 f6.4 a6.4', 'F'], ['g6.8 d6.4 b5.4', 'G'], ['e6.4 d6.4 b5.4 g#5.4', 'E'], ['a5.12 r.4', 'Am']] },
    gloam: { name: 'Gloam at the Edge', bpm: 138, key: 64, minor: true, lead: 'flute', style: 'drive',
      A: [['e5.2 e5.2 b4.2 e5.2 g5.4 f#5.2 e5.2', 'Em'], ['d5.2 d5.2 b4.2 d5.2 e5.8', 'Em'], ['e5.2 e5.2 c5.2 e5.2 g5.4 f#5.2 e5.2', 'C'], ['f#5.2 f#5.2 d5.2 f#5.2 a5.8', 'D'],
          ['e5.2 e5.2 b4.2 e5.2 g5.4 f#5.2 e5.2', 'Em'], ['g5.2 g5.2 d5.2 g5.2 b5.4 a5.2 g5.2', 'G'], ['e5.4 c5.2 e5.2 f#5.4 d5.2 f#5.2', 'C D'], ['e5.12 r.4', 'Em']],
      B: [['g5.6 e5.2 c5.4 e5.4', 'C'], ['a5.6 f#5.2 d5.4 f#5.4', 'D'], ['b5.8 g5.4 e5.4', 'Em'], ['b5.4 a5.2 g5.2 e5.8', 'Em'],
          ['g5.6 e5.2 c6.4 b5.4', 'C'], ['a5.6 f#5.2 d6.4 c6.4', 'D'], ['b5.4 d#6.4 f#6.8', 'B'], ['f#6.2 f#6.2 d#6.2 f#6.2 b5.8', 'B']] },
    torn: { name: 'The Torn Map', bpm: 120, key: 60, minor: true, lead: 'flute', style: 'flow', pulse: true,
      A: [['g5.8 c6.6 d6.2', 'Cm'], ['eb6.12 c6.4', 'Ab'], ['c6.8 f6.6 eb6.2', 'Fm'], ['d6.12 b5.4', 'G'],
          ['g5.8 c6.6 d6.2', 'Cm'], ['eb6.8 ab6.8', 'Ab'], ['f6.4 c6.4 d6.4 b5.4', 'Fm G'], ['c6.12 r.4', 'Cm']],
      B: [['bb5.4 eb6.4 g6.8', 'Eb'], ['f6.8 d6.8', 'Bb'], ['ab5.4 c6.4 f6.8', 'Fm'], ['d6.8 b5.8', 'G'],
          ['bb5.4 eb6.4 g6.4 bb6.4', 'Eb'], ['f6.8 d6.4 bb5.4', 'Bb'], ['c6.4 eb6.4 ab5.8', 'Ab'], ['b5.4 d6.4 g6.8', 'G']] },
  };
  // The strip box's war song is punched new each time around one riff: two bars of notes, each [half-beat it starts
  // on (0 to 15), step above the chord's own note, length in half-beats]. Steps 0, 2, 4 and 7 are the chord itself.
  const RIFFS = { war: [[[0, 0, 1], [1, 0, 1], [2, 2, 1], [3, 0, 1], [4, 4, 2], [6, 2, 1], [7, 1, 1], [8, 0, 1], [9, 0, 1], [10, 2, 1], [11, 4, 1], [12, 5, 2], [14, 4, 2]]] };
  // keys: home notes to choose from. bpm: slowest and fastest. A and B: runs of eight chords for the main and middle
  // parts, as steps of the minor scale from 0. center: the pitch the riff sits around.
  const RIFF = { keys: [50, 52, 57, 55], bpm: [132, 142], center: 67, A: [[0, 5, 6, 4, 0, 5, 3, 4], [0, 6, 5, 4, 0, 3, 6, 4], [0, 0, 5, 6, 0, 0, 3, 4]], B: [[5, 6, 0, 0, 5, 6, 4, 4], [3, 0, 6, 4, 3, 0, 4, 4]] };
  // What is played where, in this order, round and round. 'riff' is the strip box's song.
  const MOODS = { title: ['wakes', 'kept'], calm: ['mistward'], war: ['gloam', 'riff', 'torn'] };
  const rng = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const near = (m, c) => { while (m < c - 6) m += 12; while (m >= c + 6) m -= 12; return m; };

  // Lays out a written tune. notes: { t: seconds from the start, k: kind, m: pitch (none for drums), v: strength 0 to
  // 1, len: how long it is held or rings }, in order of time. Kinds: 'flute', 'ocarina', 'harp', 'pad' (held chord
  // notes, very soft), 'deep' (a low plucked string), 'snare' and 'timp' (two drums).
  const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, bend = (x) => (x === '#' ? 1 : x === 'b' ? -1 : 0);
  function written(mood, id) {
    const P = TUNES[id], six = 15 / P.bpm, bar = 16 * six, notes = [], bounds = [], put = (k, t, m, v, len) => notes.push({ t, k, m, v, len });
    const deep = (t, m, v, d) => put('deep', t, m, v, Math.max(0.28, d * six * 1.6));
    [['A', 1], ['A', 2], ['B', 0], ['A', 3]].forEach(([part, n], si) => P[part].forEach(([tune, under], b) => {
      const t0 = (si * 8 + b) * bar; let at = 0; if (b % 4 === 0) bounds.push(t0);
      for (const tok of tune.split(' ')) {
        const [name, d] = tok.split('.'), x = /^([a-g])(#|b)?(\d)$/.exec(name), t = t0 + at * six, strong = at % 8 === 0; at += +d;
        if (!x) continue;   // a rest
        const m = 12 * (+x[3] + 1) + STEP[x[1]] + bend(x[2]);
        put(P.lead, t, m, strong ? 1 : 0.85, d * six); if (n === 2) put(P.lead, t, m - 12, 0.35, d * six); if (n === 3 && d >= 4 && m + 12 <= 96) put('harp', t, m + 12, 0.5, 1.1);
      }
      const chords = under.split(' '), span = 16 / chords.length;
      chords.forEach((c, ci) => {
        const y = /^([A-G])(#|b)?(m)?$/.exec(c), pc = STEP[y[1].toLowerCase()] + bend(y[2]), third = y[3] ? 3 : 4, s0 = ci * span, tc = t0 + s0 * six, low = near(pc, 45), mid = near(pc, 60);
        const harp = (i, x, v) => put('harp', tc + i * six, mid - 12 + x, v, 1.1), pad = (v) => { for (const x of [0, third, 7]) put('pad', tc, mid + x, v, span * six); }, drum = (k, i, v) => put(k, tc + i * six, null, v, k === 'timp' ? 0.5 : 0.12);
        if (P.style === 'stride') {
          [0, 7, 12, third + 12, 7, 12, third + 12, 7].slice(0, span / 2).forEach((x, i) => harp(i * 2, x, i % 4 === 0 ? 0.9 : 0.62));
          deep(tc, low, 0.85, 6); if (span === 16) deep(tc + 8 * six, low + 7, 0.6, 5);
          pad(0.7);
          if (n !== 1 && part === 'A') { drum('timp', 0, 0.45); if (span === 16) drum('snare', 12, 0.2); }
        } else if (P.style === 'drive') {
          for (let i = 0; i < span; i += 2) { const g = ((s0 + i) / 2) % 8; deep(tc + i * six, low + (g === 2 || g === 5 || g === 7 ? 7 : 0), g === 0 ? 1 : g % 2 ? 0.55 : 0.8, 1.3); }
          const run = [0, 7, 12, 7, third + 12, 7, 12, 7]; for (let i = 0; i < span; i++) harp(i, run[i % 8], i % 4 === 0 ? 0.6 : 0.36);
          pad(0.8);
          for (let i = 0; i < span; i++) { const g = (s0 + i) % 16; if (g === 0 || g === 10) drum('timp', i, g === 0 ? 0.9 : 0.6); if (g === 4 || g === 12) drum('snare', i, 0.5); if (g === 14 || g === 15) drum('snare', i, 0.25); }
        } else {
          const run = [0, third, 7, 12, third + 12, 19, 24, 19]; for (let i = 0; i < span; i++) harp(i, run[i % 8], i % 8 === 0 ? 0.85 : 0.55);
          deep(tc, low, 0.7, 10); pad(0.75);
          if (P.pulse) { drum('timp', 0, 0.75); drum('timp', 3, 0.4); if (span === 16) { drum('timp', 8, 0.55); drum('timp', 11, 0.3); } }
        }
      });
    }));
    notes.sort((a, b) => a.t - b.t);
    return { mood, tune: id, notes, length: 32 * bar, bounds, bpm: P.bpm, key: P.key, minor: P.minor, riff: 0, middle: 0 };
  }

  // Punches one strip for the strip box: two bars to set the time, the riff twice over (riff, riff, riff lifted a
  // third, an ending), a middle part, and the riff again to end at home. Kinds: 'lead', 'low' (the tune an octave
  // down), 'high' (an octave up), 'arp', 'bass', and two knocks, 'tap' and 'thump'.
  function punched(mood, seed) {
    const M = RIFF, r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)];
    const up = (i) => 12 * Math.floor(i / 7) + MIN[((i % 7) + 7) % 7];   // semitones above the home note for step i of the scale
    const key = pick(M.keys), bpm = Math.round(M.bpm[0] + r() * (M.bpm[1] - M.bpm[0])), slots = 8, slot = 30 / bpm, bar = slots * slot, notes = [];
    const tone = (c, d, center) => near(key + up(c), center) + up(c + d) - up(c);   // step d above chord c's own note, with that note placed near center
    const put = (k, t, m, v, len) => notes.push({ t: Math.max(0, t + (m == null ? 0 : (r() - 0.5) * 0.01)), k, m, v: v * (0.92 + r() * 0.16), len });   // a hand on the crank is never quite even
    const riffs = RIFFS.war, ri = Math.floor(r() * riffs.length), rj = (ri + 1 + Math.floor(r() * (riffs.length - 1))) % riffs.length, chA = pick(M.A), chB = pick(M.B);
    const plan = [{ part: 'in', chords: [0, 0] }, { part: 'A', n: 1, chords: chA, riff: riffs[ri] }, { part: 'A', n: 2, chords: chA, riff: riffs[ri] }, { part: 'B', chords: chB, riff: riffs[rj] }, { part: 'A', n: 3, chords: chA.slice(0, 6).concat([4, 0]), riff: riffs[ri] }];
    const bounds = []; let b0 = 0;
    for (const S of plan) {
      const t0 = b0 * bar;
      for (let b = 0; b < S.chords.length; b++) {
        const c = S.chords[b], t = t0 + b * bar, full = S.part === 'A', quiet = S.part === 'in' && b === 0;
        if (S.part !== 'in' && b % 4 === 0) bounds.push(t);
        // under the tune: a running plucked low line, the chord answering, and a card and a hand on the Table's edge
        [1, 0.5, 0.65, 0.9, 0.5, 0.65, 0.9, 0.6].forEach((v, s) => put('bass', t + s * slot, tone(c, s === 2 || s === 5 || s === 7 ? 7 : 0, 46), v, 0.42));
        for (const s of [0, 4]) { put('arp', t + s * slot, tone(c, 2, 60), 0.7, 0.8); put('arp', t + s * slot, tone(c, 4, 60), 0.7, 0.8); }
        if (!quiet) { for (const s of [2, 6]) put('tap', t + s * slot, null, 1, 0.06); put('tap', t + 7 * slot, null, 0.45, 0.06); }
        if (S.part !== 'B' && !quiet) { put('thump', t, null, 1, 0.18); put('thump', t + 3 * slot, null, 0.7, 0.18); if (full) put('thump', t + 6 * slot, null, 0.7, 0.18); }
      }
      // the tune: the riff over each pair of chords, the third time lifted a third, the fourth time closed with three falling notes
      if (S.riff) {
        const lead = (t, m, v, du) => { const len = Math.min(2.1, 0.55 + du * slot * 1.1); put('lead', t, m, v * (S.part === 'B' ? 0.88 : 1), len); if (S.n === 2) put('low', t, m - 12, v * 0.3, len * 0.8); if (S.n === 3 && du >= 2 && m + 12 <= 98) put('high', t, m + 12, v * 0.26, len * 0.7); };
        const top = Math.max(...S.riff.filter((x) => x[0] >= slots).map((x) => x[1]));
        for (let s = 0; s < 4; s++) for (const [sl, d, du] of S.riff) {
          const second = sl >= slots; if (s === 3 && second) continue;
          lead(t0 + (2 * s * slots + sl) * slot, tone(S.chords[2 * s + (second ? 1 : 0)], d + (s === 2 && second && top <= 5 ? 2 : 0), M.center), sl % slots === 0 ? 1 : sl % 2 === 0 ? 0.85 : 0.72, du);
        }
        [2, 1, 0].forEach((d, i) => lead(t0 + (7 * slots + i) * slot, tone(S.chords[7], d, M.center), i === 2 ? 1 : 0.8, i === 2 ? slots : 1));
      }
      b0 += S.chords.length;
    }
    notes.sort((a, b) => a.t - b.t);
    return { mood, tune: 'riff', notes, length: b0 * bar, bounds, bpm, key, minor: true, riff: ri, middle: rj };
  }

  // One song for a mood ('title', 'calm' or 'war'). which: its place in that mood's list; left out, the number picks.
  // bounds: the times of every fourth bar, where the song may be cut short when war or peace comes.
  function strip(mood, seed, which) {
    const name = MOODS[mood] ? mood : 'calm', list = MOODS[name], id = list[(((which == null ? seed : which) % list.length) + list.length) % list.length];
    return id === 'riff' ? punched(name, seed) : written(name, id);
  }

  // ---------- playing ----------
  const LOUD = 0.11;   // one note of the strip box's tune at full strength; several things sound at once
  let on = true; try { on = root.localStorage.getItem('kindlemark.music') !== '0'; } catch (e) { /* no storage: music stays on */ }
  let ctx = null, out = null, timer = 0, mood = 'title', seen = 'title', cur = null, next = 0, start = 0, played = 0, strips = 0, ringing = 0, only = null, tap = null, thump = null, snare = null, timp = null;
  const turn = { title: 0, calm: 0, war: 0 };   // how many songs each mood has had, so its list is played in order
  // the knocks and drums are worked out once: a card's edge on wood, the flat of a hand on the Table, a small drum and a deep one
  function kit() {
    const rate = ctx.sampleRate, make = (secs, fn) => { const b = ctx.createBuffer(1, Math.ceil(secs * rate), rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fn(i / rate, i); return b; };
    const noisy = (seed) => { let s = seed; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; }; };
    let noise = noisy(9), prev = 0, ph = 0;
    tap = make(0.06, (t) => { const x = noise(), y = x - prev; prev = x; return y * 0.5 * Math.exp(-t / 0.011); });
    thump = make(0.18, (t, i) => { ph += (58 + 70 * Math.exp(-t / 0.03)) / rate; return Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.05) * Math.min(1, i / 40); });
    noise = noisy(7); prev = 0; ph = 0;
    snare = make(0.12, (t) => { const x = noise(), y = x - prev * 0.6; prev = x; return y * 0.6 * Math.exp(-t / 0.03); });
    timp = make(0.5, (t, i) => { ph += (62 + 40 * Math.exp(-t / 0.04)) / rate; return Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.16) * Math.min(1, i / 60); });
  }
  const ring = (type, f, t, v, len, attack) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); };
  // a held note: it swells, holds and lets go
  const hold = (type, f, t, to, v, attack, release) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.setValueAtTime(v, Math.max(t + attack, to - 0.01)); g.gain.linearRampToValueAtTime(0.0001, to + release); o.connect(g); g.connect(out); o.start(t); o.stop(to + release + 0.02); return o; };
  // a slow waver in pitch on a long held note
  const waver = (o, f, t, to, wait, every, depth) => { let tt = t + wait, up = 1; o.frequency.setValueAtTime(f, tt); while (tt + every < to) { tt += every; o.frequency.linearRampToValueAtTime(f * (1 + depth * up), tt); up = -up; } };
  const knock = (buf, t, v) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = v; s.connect(g); g.connect(out); s.start(t); };
  const HELD = { flute: 1, ocarina: 1, pad: 1 };
  function sound(n, t) {
    const v = LOUD * n.v; played++; if (HELD[n.k]) ringing = Math.max(ringing, t + n.len);   // when the last held note lets go
    if (n.k === 'tap') return knock(tap, t, v * 1.1);
    if (n.k === 'thump') return knock(thump, t, v * 1.5);
    if (n.k === 'snare') return knock(snare, t, v * 0.5);
    if (n.k === 'timp') return knock(timp, t, v * 1.364);
    const f = hz(n.m);
    if (n.k === 'flute') {   // the pipe: a soft reedy note with its octave
      const to = t + n.len * 0.95, o = hold('triangle', f, t, to, v * 0.68, 0.045, 0.09); hold('sine', f * 2, t, to, v * 0.136, 0.05, 0.08);
      if (n.len > 0.42) waver(o, f, t, to, 0.2, 0.09, 0.006);
      return;
    }
    if (n.k === 'ocarina') {   // the clay whistle: a rounder, purer note
      const to = t + n.len * 0.95, o = hold('sine', f, t, to, v * 0.659, 0.035, 0.08); hold('sine', f * 3, t, to, v * 0.0545, 0.03, 0.06);
      if (n.len > 0.42) waver(o, f, t, to, 0.18, 0.085, 0.008);
      return;
    }
    if (n.k === 'pad') return void hold('triangle', f, t, t + n.len, v * 0.1, 0.14, 0.22);
    if (n.k === 'harp') { ring('sine', f, t, v * 0.34, n.len, 0.006); return ring('sine', f * 2, t, v * 0.073, 0.5, 0.006); }
    if (n.k === 'deep') return ring('triangle', f, t, v * 0.77, n.len, 0.006);
    if (n.k === 'bass') return ring('triangle', f, t, v * 1.25, n.len, 0.008);   // the strip box's plucked low line
    if (n.k === 'arp') return ring('sine', f, t, v * 0.5, n.len, 0.006);
    // one tine of the box's comb: a pure note, its octave for body, and a brief bright edge from the pluck
    ring('sine', f, t, v, n.len, 0.006); ring('sine', f * 2, t, v * 0.2, n.len * 0.55, 0.005); if (n.k === 'lead') ring('sine', f * 4, t, v * 0.14, 0.2, 0.004);
  }
  // the line every note goes down, and the drums, made when first needed
  function line() { if (!out) { out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination); } if (!tap) kit(); }
  function tick() {
    timer = 0; if (!on || !ctx) return;
    timer = setTimeout(tick, 180);
    if (ctx.state !== 'running' || (root.document && root.document.hidden)) return;
    const now = ctx.currentTime, moved = seen !== mood && (seen === 'title' || mood === 'title'); seen = mood;
    // leaving or reaching the title screen changes the song at once: the held notes are let finish, then the new song
    // begins. The title screen always opens with its first tune.
    if (moved) { cur = null; start = Math.max(now + 0.5, Math.min(ringing, now + 2.7) + 0.15); if (mood === 'title') turn.title = 0; }
    if (!cur) {   // the next song is ready before the last one ends, so there is no gap
      if (now < start - 0.6) return; if (start < now) start = now + 0.12;
      const list = MOODS[mood], which = only != null && list.includes(only) ? list.indexOf(only) : turn[mood]++;
      cur = strip(mood, (Math.random() * 0x7fffffff) | 0, which); next = 0; strips++;
    }
    if (cur.mood !== mood && !cur.cut) { cur.cut = true; const b = cur.bounds.find((x) => x > now + 0.6 - start); if (b != null) { cur.notes = cur.notes.filter((n) => n.t < b - 0.02); cur.length = b; } }   // war or peace: the song changes at its next fourth bar
    if (next < cur.notes.length && start + cur.notes[next].t < now - 0.25) start = now + 0.05 - cur.notes[next].t;   // the players were held still (a hidden window): carry on from here
    while (next < cur.notes.length && start + cur.notes[next].t < now + 0.5) { const n = cur.notes[next++]; sound(n, Math.max(now + 0.01, start + n.t)); }
    if (next >= cur.notes.length) { start += cur.length; cur = null; }
  }
  K.music = {
    strip, MOODS, RIFFS, TUNES,
    on: () => on,
    // Turns the music on or off and remembers the choice.
    set(v) { on = !!v; try { root.localStorage.setItem('kindlemark.music', on ? '1' : '0'); } catch (e) { /* not remembered */ } if (on) { cur = null; start = 0; if (ctx && !timer) { line(); tick(); } } else { clearTimeout(timer); timer = 0; cur = null; ringing = 0; if (out) { out.gain.value = 0; out.disconnect(); out = null; } } },   // off: the line the notes go down is cut, so nothing already struck is heard again
    // Which kind of song to play: 'title', 'calm' or 'war'.
    mood(m) { if (MOODS[m]) mood = m; },
    // Keeps to one tune of the mood's list (a name from TUNES, or 'riff') from the next song on; nothing, to go back to the list in order.
    only(id) { only = id || null; },
    // Called on a click or key (a browser lets a page make sound only after one) with the function that gives the sound output.
    wake(audio) { if (!on || timer) return; try { ctx = audio(); line(); if (!start) start = ctx.currentTime + 0.4; tick(); } catch (e) { /* no sound output: the game plays without music */ } },
    state: () => ({ on, mood, playing: !!cur, strips, played, bpm: cur ? cur.bpm : 0, tune: cur ? cur.tune : '' }),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
