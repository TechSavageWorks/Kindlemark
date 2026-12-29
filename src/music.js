// Kindlemark: music. Beside the Table sits a strip box, a small hand-cranked music box that plays punched paper
// strips. Every strip is punched fresh from a few rules (a key, a short run of chords, two short ideas that come
// back), so no two are the same. The box runs down at the end of a strip and rests before the next one.
// There are three kinds of strip: a waltz for the title, a calm one for peace and a darker one for war.
(function (root) {
  'use strict';
  const K = root.K, MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  // key: the home note (60 is middle C). chords: runs of eight bars, as steps of the scale counted from 0.
  // rest: how long the box rests between strips, in seconds (shortest, longest).
  const MOODS = {
    title: { key: 62, minor: false, beats: 3, bpm: 96, passes: 2, chords: [[0, 5, 3, 4, 0, 5, 1, 4], [0, 3, 0, 4, 5, 3, 4, 4]], rest: [5, 9] },
    calm: { key: 55, minor: false, beats: 4, bpm: 66, passes: 1, chords: [[0, 4, 5, 3, 0, 4, 3, 4], [0, 5, 3, 4, 5, 3, 1, 4], [3, 0, 4, 5, 3, 0, 1, 4]], rest: [10, 18] },
    war: { key: 50, minor: true, beats: 4, bpm: 80, passes: 1, chords: [[0, 5, 6, 4, 0, 5, 3, 4], [0, 3, 6, 4, 0, 6, 5, 4]], rest: [7, 12] },
  };
  // Which half-beats of a bar carry a tune note. The first of each bar always does.
  const RHYTHMS = { 3: [[1, 0, 1, 0, 1, 0], [1, 0, 0, 0, 1, 0], [1, 0, 1, 1, 0, 0], [1, 0, 0, 1, 1, 0], [1, 0, 1, 0, 0, 0]], 4: [[1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 1, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 1, 1, 0, 0]] };
  const STEPS = [-2, -1, -1, -1, 0, 1, 1, 1, 2];   // how far the tune moves along its five notes from one note to the next
  const rng = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // Punches one strip: a list of notes { t: seconds from the start, m: pitch (60 is middle C), v: loudness 0 to 1,
  // len: how long it rings }, in order of time, and how long the strip lasts.
  function strip(mood, seed) {
    const M = MOODS[mood] || MOODS.calm, r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)];
    const scale = M.minor ? MIN : MAJ, five = M.minor ? [0, 2, 3, 4, 6] : [0, 1, 2, 4, 5], pc = (deg) => (M.key + scale[((deg % 7) + 7) % 7]) % 12;
    const chords = pick(M.chords), slots = M.beats * 2, slot = 30 / M.bpm, bar = slots * slot, notes = [];
    // the tune keeps to five notes of the scale, between the G above middle C and two octaves up
    const ladder = []; for (let m = 67; m <= 91; m++) if (five.some((d) => pc(d) === m % 12)) ladder.push(m);
    const inChord = (c) => { const t = [c, c + 2, c + 4].map(pc); return (m) => t.includes(m % 12); };
    const near = (i, ok) => { for (let d = 0; d < ladder.length; d++) { if (i + d < ladder.length && ok(ladder[i + d])) return i + d; if (i - d >= 0 && ok(ladder[i - d])) return i - d; } return i; };
    const low = (deg, from) => from + ((pc(deg) - (from % 12) + 12) % 12);   // that step of the scale, in the octave starting at `from`
    const ring = (m) => Math.max(0.9, Math.min(2.6, 2.6 - (m - 48) * 0.035));   // low notes ring longer
    const put = (t, m, v) => notes.push({ t: Math.max(0, t + (r() - 0.5) * 0.014), m, v: v * (0.9 + r() * 0.2), len: ring(m) });   // a hand on the crank is never quite even
    const idea = () => ({ rhythm: pick(RHYTHMS[M.beats]), steps: Array.from({ length: slots }, () => pick(STEPS)) });
    const A = idea(), B = idea(), form = [A, A, B, A, A, B, B, A];
    let at = near(Math.floor(ladder.length / 2), inChord(chords[0]));
    const bars = chords.length * M.passes;
    for (let b = 0; b < bars; b++) {
      const c = chords[b % chords.length], t0 = b * bar, ok = inChord(c), I = form[b % form.length], again = b >= chords.length;
      // under the tune: the chord's lowest note on the first beat, then a light answer
      put(t0, low(c, 48), 0.85);
      if (M.beats === 3) { put(t0 + 2 * slot, low(c + 2, 60), 0.4); put(t0 + 4 * slot, low(c + 4, 60), 0.4); }
      else { put(t0 + 4 * slot, low(c + 4, 53), 0.5); if (mood === 'war') put(t0 + 6 * slot, low(c, 48), 0.55); }
      for (let s = 0; s < slots; s++) {
        if (!I.rhythm[s]) continue;
        at += again && r() < 0.3 ? pick(STEPS) : I.steps[s];   // the second time through, the idea is bent a little
        if (at < 0) at = -at; if (at >= ladder.length) at = 2 * (ladder.length - 1) - at; at = Math.max(0, Math.min(ladder.length - 1, at));
        if (s === 0) at = near(at, ok);   // the first note of a bar belongs to its chord
        put(t0 + s * slot, ladder[at], s === 0 ? 1 : 0.78);
      }
    }
    // the last bar: home, with the box running down
    const end = bars * bar, home = inChord(0); let i = near(Math.max(0, at - 3), home);
    put(end, low(0, 48), 0.85);
    for (let k = 0; k < 4; k++) { notes.push({ t: end + slot * (k + 0.22 * k * k), m: ladder[i], v: 0.9 - k * 0.1, len: ring(ladder[i]) * (k === 3 ? 1.5 : 1) }); i = near(Math.min(ladder.length - 1, i + 1), home); }
    notes.sort((a, b) => a.t - b.t);
    return { mood, notes, length: notes[notes.length - 1].t + 3, rest: M.rest[0] + r() * (M.rest[1] - M.rest[0]) };
  }

  // ---------- playing ----------
  const LOUD = 0.14;   // one note at full strength; several ring at once
  let on = true; try { on = root.localStorage.getItem('kindlemark.music') !== '0'; } catch (e) { /* no storage: music stays on */ }
  let ctx = null, out = null, timer = 0, mood = 'title', seen = 'title', cur = null, next = 0, start = 0, played = 0, strips = 0;
  // one tine of the comb: a soft pure note with a brief bright edge two octaves up, struck hard and left to ring
  function tine(n, t) {
    const f = hz(n.m), v = LOUD * n.v, o = ctx.createOscillator(), g = ctx.createGain(), e = ctx.createOscillator(), h = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + n.len);
    e.type = 'sine'; e.frequency.setValueAtTime(f * 4, t); h.gain.setValueAtTime(0.0001, t); h.gain.linearRampToValueAtTime(v * 0.16, t + 0.004); h.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(out); e.connect(h); h.connect(out);
    o.start(t); o.stop(t + n.len + 0.02); e.start(t); e.stop(t + 0.24);
    played++;
  }
  function tick() {
    timer = 0; if (!on || !ctx) return;
    timer = setTimeout(tick, 180);
    if (ctx.state !== 'running' || (root.document && root.document.hidden)) return;
    const now = ctx.currentTime, moved = seen !== mood && (seen === 'title' || mood === 'title'); seen = mood;
    if (moved) { cur = null; start = now + 2.5; }   // leaving or reaching the title screen changes the strip at once; war and peace wait for the strip to end
    if (!cur) { if (now < start) return; cur = strip(mood, (Math.random() * 0x7fffffff) | 0); next = 0; start = now + 0.12; strips++; }
    if (next < cur.notes.length && start + cur.notes[next].t < now - 0.25) start = now + 0.05 - cur.notes[next].t;   // the box was held still (a hidden window): carry on from here
    while (next < cur.notes.length && start + cur.notes[next].t < now + 0.5) { const n = cur.notes[next++]; tine(n, Math.max(now + 0.01, start + n.t)); }
    if (next >= cur.notes.length) { start += cur.length + cur.rest; cur = null; }
  }
  K.music = {
    strip, MOODS,
    on: () => on,
    // Turns the music on or off and remembers the choice.
    set(v) { on = !!v; try { root.localStorage.setItem('kindlemark.music', on ? '1' : '0'); } catch (e) { /* not remembered */ } if (out) out.gain.value = on ? 1 : 0; if (on) { cur = null; start = 0; if (ctx && !timer) tick(); } else { clearTimeout(timer); timer = 0; cur = null; } },
    // Which kind of strip to play: 'title', 'calm' or 'war'.
    mood(m) { if (MOODS[m]) mood = m; },
    // Called on a click or key (a browser lets a page make sound only after one) with the function that gives the sound output.
    wake(audio) { if (!on || timer) return; try { ctx = audio(); if (!out) { out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination); } if (!start) start = ctx.currentTime + 1.2; tick(); } catch (e) { /* no sound output: the game plays without music */ } },
    state: () => ({ on, mood, playing: !!cur, strips, played }),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
