// Kindlemark: music. Beside the Table sits a strip box, a small hand-cranked music box that plays punched paper
// strips, while a keeper taps the time on the Table's edge with a folded card. In peace the box is put away and two
// keepers play instead: a reed pipe over a lap harp. One song follows another without a break.
// There are three kinds. The title theme is one written-out tune for the box, always the same. The peace song,
// Mistward, is written out for pipe and harp. War songs are punched new each time around a riff: a two-bar figure
// that comes back over every chord (riff, riff, riff lifted a third, an ending), a middle part, then the riff again.
(function (root) {
  'use strict';
  const K = root.K, MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  // A riff is two bars of notes: [half-beat it starts on, step above the chord's own note, length in half-beats].
  // Steps 0, 2, 4 and 7 are the chord itself; 1, 3 and 5 pass between them. Chord notes sit on the strong beats.
  const RIFFS = {
    // four beats to the bar: half-beats 0 to 7, then 8 to 15
    war: [
      [[0, 0, 1], [1, 0, 1], [2, 2, 1], [3, 0, 1], [4, 4, 2], [6, 2, 1], [7, 1, 1], [8, 0, 1], [9, 0, 1], [10, 2, 1], [11, 4, 1], [12, 5, 2], [14, 4, 2]],
    ],
  };
  // The title theme, written out bar by bar: [half-beat it starts on, step of the scale above the home note, length in
  // half-beats]. Its first bar (a leap up the chord, then three steps down) comes back in bars 3, 5 and 6; bars 2 and 4
  // answer it; bar 7 climbs and bar 8 comes home. The middle part answers in longer notes.
  const THEME = {
    A: [
      [[0, 2, 1], [1, 4, 1], [2, 7, 2], [4, 5, 1], [5, 4, 1], [6, 2, 2]],
      [[0, 1, 1], [1, 2, 1], [2, 4, 3], [5, 2, 1], [6, 4, 2]],
      [[0, 5, 1], [1, 7, 1], [2, 10, 2], [4, 8, 1], [5, 7, 1], [6, 5, 2]],
      [[0, 6, 1], [1, 7, 1], [2, 8, 3], [5, 6, 1], [6, 4, 2]],
      [[0, 2, 1], [1, 4, 1], [2, 7, 2], [4, 5, 1], [5, 4, 1], [6, 2, 2]],
      [[0, 5, 1], [1, 7, 1], [2, 9, 2], [4, 8, 1], [5, 7, 1], [6, 5, 2]],
      [[0, 4, 1], [1, 5, 1], [2, 6, 1], [3, 7, 1], [4, 8, 2], [6, 6, 2]],
      [[0, 7, 2], [2, 4, 1], [3, 2, 1], [4, 0, 4]],
    ],
    B: [
      [[0, 7, 3], [3, 5, 1], [4, 3, 2], [6, 5, 2]],
      [[0, 4, 3], [3, 2, 1], [4, 0, 2], [6, 2, 2]],
      [[0, 8, 3], [3, 6, 1], [4, 4, 2], [6, 6, 2]],
      [[0, 7, 2], [2, 6, 1], [3, 5, 1], [4, 2, 4]],
      [[0, 3, 1], [1, 5, 1], [2, 7, 2], [4, 10, 2], [6, 9, 1], [7, 8, 1]],
      [[0, 9, 3], [3, 7, 1], [4, 4, 4]],
      [[0, 1, 1], [1, 3, 1], [2, 5, 2], [4, 8, 2], [6, 7, 1], [7, 5, 1]],
      [[0, 6, 2], [2, 8, 2], [4, 4, 1], [5, 5, 1], [6, 6, 1], [7, 8, 1]],
    ],
  };
  // A tune written out for pipe and harp, bar by bar: the melody as "note.length" (lengths in sixteenths, sixteen to
  // the bar; r is a rest) and the chord or two chords under it (m for minor). It is played as the main part, the main
  // part again with the tune doubled an octave lower, the middle part, and the main part once more with the harp
  // picking out the long notes an octave above.
  const TUNES = {
    mistward: { bpm: 96, lead: 'flute',
      A: [['e5.8 a5.8', 'Am'], ['c6.12 a5.4', 'F'], ['g5.8 e6.8', 'C'], ['d6.12 b5.4', 'G'],
          ['c6.8 e6.8', 'Am'], ['a5.4 c6.4 f6.8', 'F'], ['d6.8 e6.4 g#5.4', 'Dm E'], ['a5.16', 'Am']],
      B: [['a5.4 c6.4 f6.4 e6.4', 'F'], ['d6.8 b5.4 g5.4', 'G'], ['g5.4 b5.4 e6.4 d6.4', 'Em'], ['c6.8 a5.8', 'Am'],
          ['a5.4 c6.4 f6.4 a6.4', 'F'], ['g6.8 d6.4 b5.4', 'G'], ['e6.4 d6.4 b5.4 g#5.4', 'E'], ['a5.12 r.4', 'Am']] },
  };
  // keys: home notes to choose from (60 is middle C). bpm: slowest and fastest. A and B: runs of eight chords for the
  // main and middle parts, as steps of the scale from 0. center: the pitch the tune sits around. tune: a written-out tune in place of riffs, always the same song.
  // piece: a tune written out for pipe and harp, played as it stands.
  const MOODS = {
    title: { keys: [62], minor: false, beats: 4, bpm: [132, 132], center: 72, tune: THEME, A: [[0, 0, 3, 4, 0, 5, 4, 0]], B: [[3, 0, 4, 5, 3, 0, 1, 4]] },
    calm: { keys: [57], minor: true, beats: 4, bpm: [96, 96], piece: TUNES.mistward },
    war: { keys: [50, 52, 57, 55], minor: true, beats: 4, bpm: [132, 142], center: 67, A: [[0, 5, 6, 4, 0, 5, 3, 4], [0, 6, 5, 4, 0, 3, 6, 4], [0, 0, 5, 6, 0, 0, 3, 4]], B: [[5, 6, 0, 0, 5, 6, 4, 4], [3, 0, 6, 4, 3, 0, 4, 4]] },
  };
  const rng = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // Lays out a written tune. Kinds: 'flute' (the pipe; len is how long it is held), 'harp', 'pad' (held chord notes,
  // very soft) and 'deep' (a low plucked string).
  const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, bend = (x) => (x === '#' ? 1 : x === 'b' ? -1 : 0);
  function written(mood, P, key) {
    const six = 15 / P.bpm, bar = 16 * six, notes = [], bounds = [], put = (k, t, m, v, len) => notes.push({ t, k, m, v, len });
    const near = (m, c) => { while (m < c - 6) m += 12; while (m >= c + 6) m -= 12; return m; };
    [['A', 1], ['A', 2], ['B', 0], ['A', 3]].forEach(([part, n], si) => P[part].forEach(([tune, under], b) => {
      const t0 = (si * 8 + b) * bar; let at = 0; if (b % 4 === 0) bounds.push(t0);
      for (const tok of tune.split(' ')) {
        const [name, d] = tok.split('.'), x = /^([a-g])(#|b)?(\d)$/.exec(name), t = t0 + at * six, strong = at % 8 === 0; at += +d;
        if (!x) continue;   // a rest
        const m = 12 * (+x[3] + 1) + STEP[x[1]] + bend(x[2]);
        put(P.lead, t, m, strong ? 1 : 0.85, d * six); if (n === 2) put(P.lead, t, m - 12, 0.35, d * six); if (n === 3 && d >= 4 && m + 12 <= 96) put('harp', t, m + 12, 0.5, 1.1);
      }
      const under2 = under.split(' '), span = 16 / under2.length;
      under2.forEach((c, ci) => {
        const y = /^([A-G])(#|b)?(m)?$/.exec(c), pc = STEP[y[1].toLowerCase()] + bend(y[2]), third = y[3] ? 3 : 4, tc = t0 + ci * span * six, mid = near(pc, 60);
        const run = [0, third, 7, 12, third + 12, 19, 24, 19];   // the harp ripples up the chord and turns back
        for (let i = 0; i < span; i++) put('harp', tc + i * six, mid - 12 + run[i % 8], i % 8 === 0 ? 0.85 : 0.55, 1.1);
        put('deep', tc, near(pc, 45), 0.7, 2.5); for (const x of [0, third, 7]) put('pad', tc, mid + x, 0.75, span * six);
      });
    }));
    notes.sort((a, b) => a.t - b.t);
    return { mood, notes, length: 32 * bar, bounds, bpm: P.bpm, key, riff: 0, middle: 0 };
  }

  // Punches one strip. notes: { t: seconds from the start, k: 'lead', 'low' (the tune an octave down), 'high' (an
  // octave up), 'arp', 'bass', 'tap' or 'thump', m: pitch (60 is middle C; none for the last two), v: strength 0 to 1,
  // len: how long it rings }, in order of time. bounds: the times of every fourth bar, where the song may be cut short.
  function strip(mood, seed) {
    const name = MOODS[mood] ? mood : 'calm', M = MOODS[name]; if (M.piece) return written(name, M.piece, M.keys[0]);
    const r = rng(M.tune ? 1 : seed), pick = (a) => a[Math.floor(r() * a.length)];
    const scale = M.minor ? MIN : MAJ, up = (i) => 12 * Math.floor(i / 7) + scale[((i % 7) + 7) % 7];   // semitones above the home note for step i of the scale
    const key = pick(M.keys), bpm = Math.round(M.bpm[0] + r() * (M.bpm[1] - M.bpm[0])), slots = M.beats * 2, slot = 30 / bpm, bar = slots * slot, notes = [];
    const near = (m, c) => { while (m < c - 6) m += 12; while (m >= c + 6) m -= 12; return m; };
    const tone = (c, d, center) => near(key + up(c), center) + up(c + d) - up(c);   // step d above chord c's own note, with that note placed near center
    const put = (k, t, m, v, len) => notes.push({ t: Math.max(0, t + (m == null ? 0 : (r() - 0.5) * 0.01)), k, m, v: v * (0.92 + r() * 0.16), len });   // a hand on the crank is never quite even
    const riffs = RIFFS[name] || [null, null], ri = Math.floor(r() * riffs.length), rj = (ri + 1 + Math.floor(r() * (riffs.length - 1))) % riffs.length, chA = pick(M.A), chB = pick(M.B);
    // the song: two bars to set the time, the riff twice over, a middle part on another riff, and the riff again to end at home
    const plan = [{ part: 'in', chords: [0, 0] }, { part: 'A', n: 1, chords: chA, riff: riffs[ri] }, { part: 'A', n: 2, chords: chA, riff: riffs[ri] }, { part: 'B', chords: chB, riff: riffs[rj] }, { part: 'A', n: 3, chords: chA.slice(0, 6).concat([4, 0]), riff: riffs[ri] }];
    const home = near(key, M.center + 4);   // the home note the written-out tune counts from
    const bounds = []; let b0 = 0;
    for (const S of plan) {
      const t0 = b0 * bar;
      for (let b = 0; b < S.chords.length; b++) {
        const c = S.chords[b], t = t0 + b * bar, full = S.part === 'A', quiet = S.part === 'in' && b === 0;
        if (S.part !== 'in' && b % 4 === 0) bounds.push(t);
        // under the tune: a plucked low note, the chord's other notes answering off the beat, and a card tapped on the Table's edge
        if (name === 'war') {
          [1, 0.5, 0.65, 0.9, 0.5, 0.65, 0.9, 0.6].forEach((v, s) => put('bass', t + s * slot, tone(c, s === 2 || s === 5 || s === 7 ? 7 : 0, 46), v, 0.42));
          for (const s of [0, 4]) { put('arp', t + s * slot, tone(c, 2, 60), 0.7, 0.8); put('arp', t + s * slot, tone(c, 4, 60), 0.7, 0.8); }
          if (!quiet) { for (const s of [2, 6]) put('tap', t + s * slot, null, 1, 0.06); put('tap', t + 7 * slot, null, 0.45, 0.06); }
          if (S.part !== 'B' && !quiet) { put('thump', t, null, 1, 0.18); put('thump', t + 3 * slot, null, 0.7, 0.18); if (full) put('thump', t + 6 * slot, null, 0.7, 0.18); }
        } else {
          put('bass', t, tone(c, 0, 48), 1, 0.8); put('bass', t + 4 * slot, tone(c, 4, 48), 0.75, 0.6); put('bass', t + 6 * slot, tone(c, 0, 48), 0.55, 0.5);
          [2, 4, 7, 4].forEach((d, i) => put('arp', t + (2 * i + 1) * slot, tone(c, d, 60), 0.7, 0.5));
          if (!quiet) for (const s of [2, 6]) put('tap', t + s * slot, null, 0.7, 0.06);
          if (full) { put('thump', t, null, 0.7, 0.18); put('thump', t + 5 * slot, null, 0.4, 0.18); }
        }
      }
      // the tune: the riff over each pair of chords, the third time lifted a third, the fourth time closed with three falling notes
      if (S.part !== 'in' && M.tune) {
        const lead = (t, m, v, du) => { const len = Math.min(2.1, 0.55 + du * slot * 1.1); put('lead', t, m, v * (S.part === 'B' ? 0.9 : 1), len); if (S.n === 2) put('low', t, m - 12, v * 0.3, len * 0.8); if (S.n === 3 && du >= 2 && m + 12 <= 98) put('high', t, m + 12, v * 0.26, len * 0.7); };
        M.tune[S.part].forEach((notes, b) => { for (const [sl, st, du] of notes) lead(t0 + (b * slots + sl) * slot, home + up(st), sl === 0 ? 1 : sl % 2 === 0 ? 0.85 : 0.72, du); });
      } else if (S.riff) {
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
    return { mood: name, notes, length: b0 * bar, bounds, bpm, key, riff: ri, middle: rj };
  }

  // ---------- playing ----------
  const LOUD = 0.11;   // one note of the tune at full strength; several things sound at once
  let on = true; try { on = root.localStorage.getItem('kindlemark.music') !== '0'; } catch (e) { /* no storage: music stays on */ }
  let ctx = null, out = null, timer = 0, mood = 'title', seen = 'title', cur = null, next = 0, start = 0, played = 0, strips = 0, tap = null, thump = null;
  // the two knocks are worked out once: a card's edge on wood, and the flat of a hand on the Table
  function kit() {
    const rate = ctx.sampleRate, make = (secs, fn) => { const b = ctx.createBuffer(1, Math.ceil(secs * rate), rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fn(i / rate, i); return b; };
    let s = 9, prev = 0, ph = 0; const noise = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
    tap = make(0.06, (t) => { const x = noise(), y = x - prev; prev = x; return y * 0.5 * Math.exp(-t / 0.011); });
    thump = make(0.18, (t, i) => { ph += (58 + 70 * Math.exp(-t / 0.03)) / rate; return Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.05) * Math.min(1, i / 40); });
  }
  const ring = (type, f, t, v, len, attack) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); };
  // a held note: it swells, holds and lets go
  const hold = (type, f, t, to, v, attack, release) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.setValueAtTime(v, Math.max(t + attack, to - 0.01)); g.gain.linearRampToValueAtTime(0.0001, to + release); o.connect(g); g.connect(out); o.start(t); o.stop(to + release + 0.02); return o; };
  const knock = (buf, t, v) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = v; s.connect(g); g.connect(out); s.start(t); };
  function sound(n, t) {
    const v = LOUD * n.v; played++;
    if (n.k === 'tap') return knock(tap, t, v * 1.1);
    if (n.k === 'thump') return knock(thump, t, v * 1.5);
    const f = hz(n.m);
    if (n.k === 'flute') {   // the pipe: a soft reedy note with its octave, and a slow waver on the long ones
      const to = t + n.len * 0.95, o = hold('triangle', f, t, to, v * 0.68, 0.045, 0.09); hold('sine', f * 2, t, to, v * 0.136, 0.05, 0.08);
      if (n.len > 0.42) { let tt = t + 0.2, up = 1; o.frequency.setValueAtTime(f, tt); while (tt + 0.09 < to) { tt += 0.09; o.frequency.linearRampToValueAtTime(f * (1 + 0.006 * up), tt); up = -up; } }
      return;
    }
    if (n.k === 'pad') return void hold('triangle', f, t, t + n.len, v * 0.1, 0.14, 0.22);
    if (n.k === 'harp') { ring('sine', f, t, v * 0.34, n.len, 0.006); return ring('sine', f * 2, t, v * 0.073, 0.5, 0.006); }
    if (n.k === 'deep') return ring('triangle', f, t, v * 0.77, n.len, 0.006);
    if (n.k === 'bass') return ring('triangle', f, t, v * 1.25, n.len, 0.008);   // a plucked low string
    if (n.k === 'arp') return ring('sine', f, t, v * 0.5, n.len, 0.006);
    // one tine of the comb: a pure note, its octave for body, and a brief bright edge from the pluck
    ring('sine', f, t, v, n.len, 0.006); ring('sine', f * 2, t, v * 0.2, n.len * 0.55, 0.005); if (n.k === 'lead') ring('sine', f * 4, t, v * 0.14, 0.2, 0.004);
  }
  function tick() {
    timer = 0; if (!on || !ctx) return;
    timer = setTimeout(tick, 180);
    if (ctx.state !== 'running' || (root.document && root.document.hidden)) return;
    const now = ctx.currentTime, moved = seen !== mood && (seen === 'title' || mood === 'title'); seen = mood;
    if (moved) { cur = null; start = now + 0.5; }   // leaving or reaching the title screen changes the song at once
    if (!cur) { if (now < start - 0.6) return; if (start < now) start = now + 0.12; cur = strip(mood, (Math.random() * 0x7fffffff) | 0); next = 0; strips++; }   // the next strip is ready before the last one ends, so there is no gap
    if (cur.mood !== mood && !cur.cut) { cur.cut = true; const b = cur.bounds.find((x) => x > now + 0.6 - start); if (b != null) { cur.notes = cur.notes.filter((n) => n.t < b - 0.02); cur.length = b; } }   // war or peace: the song changes at its next fourth bar
    if (next < cur.notes.length && start + cur.notes[next].t < now - 0.25) start = now + 0.05 - cur.notes[next].t;   // the box was held still (a hidden window): carry on from here
    while (next < cur.notes.length && start + cur.notes[next].t < now + 0.5) { const n = cur.notes[next++]; sound(n, Math.max(now + 0.01, start + n.t)); }
    if (next >= cur.notes.length) { start += cur.length; cur = null; }
  }
  K.music = {
    strip, MOODS, RIFFS, TUNES,
    on: () => on,
    // Turns the music on or off and remembers the choice.
    set(v) { on = !!v; try { root.localStorage.setItem('kindlemark.music', on ? '1' : '0'); } catch (e) { /* not remembered */ } if (out) out.gain.value = on ? 1 : 0; if (on) { cur = null; start = 0; if (ctx && !timer) tick(); } else { clearTimeout(timer); timer = 0; cur = null; } },
    // Which kind of song to play: 'title', 'calm' or 'war'.
    mood(m) { if (MOODS[m]) mood = m; },
    // Called on a click or key (a browser lets a page make sound only after one) with the function that gives the sound output.
    wake(audio) { if (!on || timer) return; try { ctx = audio(); if (!out) { out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination); kit(); } if (!start) start = ctx.currentTime + 0.4; tick(); } catch (e) { /* no sound output: the game plays without music */ } },
    state: () => ({ on, mood, playing: !!cur, strips, played, bpm: cur ? cur.bpm : 0 }),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
