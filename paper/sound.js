// Paper: sound for the Windows app.
// The game makes its sounds on the spot with the browser's audio building blocks (tone makers, volume ramps,
// a filter, a limiter). The app only plays ready-made sample buffers, so this file works each sound out itself:
// every sound started in one go is worked out as samples, mixed, and handed over as one buffer.
(function (root) {
  'use strict';
  const P = root.Paper;

  // A setting that can change over time: fixed values, straight ramps and curved (exponential) ramps.
  class Param {
    constructor(v) { this.value = v; this.ev = []; }
    setValueAtTime(v, t) { this.ev.push([+t, +v, 0]); return this; }
    linearRampToValueAtTime(v, t) { this.ev.push([+t, +v, 1]); return this; }
    exponentialRampToValueAtTime(v, t) { this.ev.push([+t, +v, 2]); return this; }
    setTargetAtTime(v, t) { this.ev.push([+t, +v, 0]); return this; }
    cancelScheduledValues() { this.ev = []; return this; }
    // the value at each of out.length samples starting at time t0
    // Worked out a stretch at a time (the stretch between two changes), so a long note costs little.
    fill(out, t0, rate) {
      const ev = this.ev.slice().sort((a, b) => a[0] - b[0]), n = out.length;
      if (!ev.length) { out.fill(this.value); return out; }
      // the first sample at or after time T
      const at = (T) => { let i = Math.ceil((T - t0) * rate); while (i > 0 && t0 + (i - 1) / rate >= T) i--; while (t0 + i / rate < T) i++; return Math.max(0, Math.min(n, i)); };
      let i = 0, end = at(ev[0][0]);
      for (; i < end; i++) out[i] = this.value;
      for (let k = 0; k < ev.length && i < n; k++) {
        const a = ev[k], b = ev[k + 1]; end = b ? at(b[0]) : n; if (end <= i) continue;
        if (b && b[2]) {
          const span = Math.max(1e-9, b[0] - a[0]);
          if (b[2] === 2 && a[1] > 0 && b[1] > 0) { const step = Math.pow(b[1] / a[1], 1 / (span * rate)); let v = a[1] * Math.pow(b[1] / a[1], (t0 + i / rate - a[0]) / span); for (; i < end; i++) { out[i] = v; v *= step; } }
          else { const d = b[1] - a[1]; for (; i < end; i++) out[i] = a[1] + d * ((t0 + i / rate - a[0]) / span); }
        } else for (; i < end; i++) out[i] = a[1];
      }
      return out;
    }
    // true when the value never changes while it plays
    get steady() { return this.ev.every((e) => e[2] === 0 && e[1] === this.ev[0][1]); }
  }
  class Node {
    constructor(ctx) { this.context = ctx; this._out = []; }
    connect(d) { if (d && !this._out.includes(d)) this._out.push(d); return d; }
    disconnect(d) { this._out = d ? this._out.filter((x) => x !== d) : []; }
    work(x) { return x; }   // x: the samples coming in; changed in place
  }
  class Gain extends Node {
    constructor(ctx) { super(ctx); this.gain = new Param(1); }
    work(x, t0, rate) { if (!this.gain.ev.length) { const g = this.gain.value; for (let i = 0; i < x.length; i++) x[i] *= g; return x; } const g = this.gain.fill(new Float32Array(x.length), t0, rate); for (let i = 0; i < x.length; i++) x[i] *= g[i]; return x; }
  }
  // a filter that keeps a band of pitches (or the lows, or the highs); its pitch can slide while it plays
  class Biquad extends Node {
    constructor(ctx) { super(ctx); this.type = 'lowpass'; this.frequency = new Param(350); this.Q = new Param(1); this.gain = new Param(0); this.detune = new Param(0); }
    work(x, t0, rate) {
      const n = x.length, f = this.frequency.fill(new Float32Array(n), t0, rate), q = this.Q.fill(new Float32Array(n), t0, rate);
      let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) {
        if (i % 32 === 0) {
          const w = 2 * Math.PI * Math.min(rate * 0.49, Math.max(10, f[i])) / rate, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.max(0.0001, this.type === 'bandpass' ? q[i] : Math.pow(10, q[i] / 20)));
          let a0 = 1 + al;
          if (this.type === 'bandpass') { b0 = al; b1 = 0; b2 = -al; } else if (this.type === 'highpass') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
          b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * cs) / a0; a2 = (1 - al) / a0;
        }
        const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
      }
      return x;
    }
  }
  // the limiter: quiet sound is lifted, loud peaks are held down so nothing clips
  class Compressor extends Node {
    constructor(ctx) { super(ctx); this.threshold = new Param(-24); this.knee = new Param(30); this.ratio = new Param(12); this.attack = new Param(0.003); this.release = new Param(0.25); this.reduction = 0; }
    work(x, t0, rate) {
      const T = this.threshold.value, K = Math.max(0, this.knee.value), R = Math.max(1, this.ratio.value), s = 1 / R - 1;
      const curve = (d) => (d <= T ? d : d < T + K ? d + (s * (d - T) * (d - T)) / (2 * K) : T + K + (s * K) / 2 + (d - T - K) / R);   // level out for level in, in decibels
      const lift = Math.pow(1 / Math.pow(10, curve(0) / 20), 0.6), up = Math.exp(-1 / (rate * Math.max(0.0005, this.attack.value))), down = Math.exp(-1 / (rate * Math.max(0.005, this.release.value)));
      let env = 0;
      for (let i = 0; i < x.length; i++) {
        const a = Math.abs(x[i]); env = a > env ? a + (env - a) * up : a + (env - a) * down;
        const d = 20 * Math.log10(Math.max(1e-6, env)), g = d > T ? Math.pow(10, (curve(d) - d) / 20) : 1;
        x[i] *= g * lift;
      }
      return x;
    }
  }
  class Out extends Node { constructor(ctx) { super(ctx); this.maxChannelCount = 2; this.channelCount = 2; } }
  class Buffer {
    constructor(ch, len, rate) { this.numberOfChannels = ch || 1; this.length = len | 0; this.sampleRate = +rate; this.duration = this.length / this.sampleRate; this._ch = []; for (let i = 0; i < this.numberOfChannels; i++) this._ch.push(new Float32Array(this.length)); }
    getChannelData(i) { return this._ch[i]; } copyToChannel(src, i, at = 0) { this._ch[i].set(src, at); }
  }
  class Source extends Node {
    constructor(ctx) { super(ctx); this._t = -1; this._end = Infinity; this.onended = null; }
    start(t = 0) { if (this._t >= 0) return; this._t = Math.max(+t || 0, this.context.currentTime); this.context._queue(this); }
    stop(t = 0) { this._end = Math.max(+t || 0, this._t); }
  }
  class Osc extends Source {
    constructor(ctx) { super(ctx); this.type = 'sine'; this.frequency = new Param(440); this.detune = new Param(0); }
    _len(rate) { return Math.ceil(Math.min(6, this._end - this._t) * rate); }
    _make(n, rate) {
      const x = new Float32Array(n), ty = this.type; let ph = 0;
      if (ty === 'sine' && this.frequency.steady) {   // a pure note at one pitch: turned a step at a time, with no sine worked out per sample
        const w = (2 * Math.PI * (this.frequency.ev.length ? this.frequency.ev[0][1] : this.frequency.value)) / rate, cw = Math.cos(w), sw = Math.sin(w); let s = 0, c = 1;
        for (let i = 0; i < n; i++) { x[i] = s; const s2 = s * cw + c * sw; c = c * cw - s * sw; s = s2; }
        return x;
      }
      const f = this.frequency.fill(new Float32Array(n), this._t, rate);
      // the corners of square and saw waves are rounded off by one sample so they do not ring
      const blep = (t, dt) => (t < dt ? ((t /= dt), t + t - t * t - 1) : t > 1 - dt ? ((t = (t - 1) / dt), t * t + t + t + 1) : 0);
      for (let i = 0; i < n; i++) {
        const dt = f[i] / rate;
        x[i] = ty === 'square' ? (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt) : ty === 'sawtooth' ? 2 * ((ph + 0.5) % 1) - 1 - blep((ph + 0.5) % 1, dt) : ty === 'triangle' ? 1 - 4 * Math.abs(((ph + 0.25) % 1) - 0.5) : Math.sin(2 * Math.PI * ph);
        ph += dt; if (ph >= 1) ph -= 1;
      }
      return x;
    }
  }
  class Clip extends Source {
    constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.playbackRate = new Param(1); }
    _len(rate) { return this.buffer ? Math.min(this.buffer.length, Math.ceil(Math.min(30, this._end - this._t) * rate)) : 0; }
    _make(n) { return this.buffer.getChannelData(0).slice(0, n); }
  }

  // Host: the app's own AudioContext class, which plays buffers.
  function install(Host) {
    return class AudioContext {
      constructor() { this._h = new Host(); this.sampleRate = this._h.sampleRate; this.destination = new Out(this); this._wait = null; }
      get currentTime() { return this._h.currentTime; } get state() { return this._h.state; }
      resume() { return this._h.resume(); } suspend() { return this._h.suspend(); } close() { return this._h.close(); }
      createGain() { return new Gain(this); } createOscillator() { return new Osc(this); } createBiquadFilter() { return new Biquad(this); }
      createDynamicsCompressor() { return new Compressor(this); } createBufferSource() { return new Clip(this); } createBuffer(ch, len, rate) { return new Buffer(ch, len, rate); }
      // Sources started in the same go are worked out together, once the code that set them up has finished.
      _queue(src) { if (!this._wait) { this._wait = []; Promise.resolve().then(() => { const list = this._wait; this._wait = null; try { this._render(list); } catch (e) { if (P && P.platform) P.platform.error(e); } }); } this._wait.push(src); }
      _render(list) {
        const rate = this.sampleRate, live = list.filter((s) => s._len(rate) > 0); if (!live.length) return;
        const t0 = Math.min(...live.map((s) => s._t)), n = Math.max(...live.map((s) => Math.round((s._t - t0) * rate) + s._len(rate))) + Math.round(rate * 0.02);
        // every node a source can reach, with what feeds it
        const feeds = new Map(), seen = new Set(), walk = (a) => { if (seen.has(a)) return; seen.add(a); for (const b of a._out) { if (!feeds.has(b)) feeds.set(b, []); feeds.get(b).push(a); walk(b); } };
        for (const s of live) walk(s);
        const done = new Map(), busy = new Set();
        const pull = (node) => {
          if (done.has(node)) return done.get(node); if (busy.has(node)) return new Float32Array(n); busy.add(node);
          let x;
          if (node instanceof Source) { x = new Float32Array(n); if (live.includes(node)) x.set(node._make(node._len(rate), rate), Math.round((node._t - t0) * rate)); }
          else { x = new Float32Array(n); for (const f of feeds.get(node) || []) { const y = pull(f); for (let i = 0; i < n; i++) x[i] += y[i]; } x = node.work(x, t0, rate); }
          busy.delete(node); done.set(node, x); return x;
        };
        if (!feeds.has(this.destination)) return;
        const mix = pull(this.destination); for (let i = 0; i < n; i++) mix[i] = Math.max(-1, Math.min(1, mix[i]));
        const h = this._h, buf = h.createBuffer(1, n, rate), src = h.createBufferSource(); buf.getChannelData(0).set(mix); src.buffer = buf; src.connect(h.destination); src.start(t0);
        for (const s of live) if (typeof s.onended === 'function') setTimeout(() => s.onended({ type: 'ended', target: s }), Math.max(0, (s._t - h.currentTime) * 1000 + (s._len(rate) / rate) * 1000));
      }
    };
  }
  P.sound = { install, Param, Gain, Biquad, Compressor, Osc, Clip, Buffer };
})(typeof globalThis !== 'undefined' ? globalThis : window);
