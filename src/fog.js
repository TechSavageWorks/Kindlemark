// Kindlemark: the mist, rendered on the graphics card as drifting sheets of torn paper.
// If WebGL is missing, K.fog.ok is false and the board uses the plain mist in art.js.
(function () {
  const A = K.art, F = (K.fog = { ok: false }), MS = 0.3, cv = document.createElement('canvas');
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  // The mist is five sheets of torn paper. Each is cut by its own noise, has a pale torn rim, slides slowly
  // at its own speed and throws a shadow on what lies beneath.
  const FS = (gl.getExtension('OES_standard_derivatives') ? '#extension GL_OES_standard_derivatives : enable\n#define DERIV\n' : '') + `
precision highp float;
uniform sampler2D noise, was, now;
uniform vec2 res, cam, size;
uniform float scale, time, blend, old;
vec4 acc;
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture2D(noise, (i+f+.5)/256.).r; }
const mat2 R = mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float s = .55*n1(p); p = R*p*2.03; s += .28*n1(p); p = R*p*2.01; return s + .17*n1(p); }
// Mist that is removed goes at once: the board draws the piece that covered it and peels that off.
// pick 1 reads the mist as it was before the last change, pick 0 as it is now.
vec2 mask(vec2 w, float pick){
  vec2 u = w/size; vec4 a = texture2D(was,u), b = texture2D(now,u);
  vec2 m = vec2(mix(b.r, a.r, pick), mix(a.g, b.g, blend*(1.-pick)));
  float o = max(max(-w.x, w.x-size.x), max(-w.y, w.y-size.y));   // the world's rim is always mist
  m.r = max(m.r, smoothstep(-16., 30., o)); m.g *= 1.-smoothstep(-16., 30., o);
  return m;
}
vec4 cA; float cB;                                                 // how far inside each of the five sheets this point lies, in screen pixels
void over(vec3 c, float a){ acc = vec4(c*a + acc.rgb*(1.-a), a + acc.a*(1.-a)); }
// how far the point w lies inside a sheet; above zero is paper
float inside(vec2 w, float m, vec2 seed, vec2 vel, float f, float th){
  return m + (fbm(w/vec2(230.,185.)*f + seed + vel*time)-.5)*1.3*smoothstep(0.,.3,m) - th;   // no stray scraps over land in plain sight
}
// e is how far inside a sheet we are, in noise units; dividing by its slope turns that into screen pixels,
// so every torn edge and every shadow is equally crisp whether the noise is steep or shallow there
float px(float e){
#ifdef DERIV
  return e/max(length(vec2(dFdx(e), dFdy(e))), .0011/scale);   // the floor stops specks where the noise is nearly flat
#else
  return e*scale*70.;
#endif
}
float sheet(vec2 w, vec2 o, float m, float mo, float rag, float rago, vec2 seed, vec2 vel, float f, float th, vec3 c, float pale, float g){
  over(vec3(.09,.06,.17), clamp(px(inside(w-o, mo, seed, vel, f, th)) + rago*scale + .5, 0., 1.)*.36);
  float d = px(inside(w, m, seed, vel, f, th)) + rag*scale;
  float rim = 1.-smoothstep(.5, .5+2.4*scale, d);
  float a = clamp(d+.5, 0., 1.);
  over(mix(c, mix(c, vec3(1.,.97,.93), pale), rim) + g, a);
  return d;
}
void paint(vec2 w, vec2 o, float pick, float g, float rag, float rago){
  vec2 m = mask(w, pick), mo = mask(w-o, pick);
  acc = vec4(0.);
  if (old < 1.5) over(vec3(.16,.15,.31) + g, m.g*.42);             // explored, but out of sight
  cA.x = sheet(w, o, m.r, mo.r, rag, rago, vec2(1.7,9.2), vec2(.013,.004), 1., .38, vec3(.60,.56,.82), .85, g);
  cA.y = sheet(w, o, m.r, mo.r, rag, rago, vec2(5.1,2.3), vec2(-.009,.006), 1.15, .56, vec3(.47,.43,.70), .7, g);
  cA.z = sheet(w, o, m.r, mo.r, rag, rago, vec2(8.4,6.6), vec2(.007,-.008), .9, .74, vec3(.35,.31,.57), .5, g);
  cA.w = sheet(w, o, m.r, mo.r, rag, rago, vec2(3.3,7.7), vec2(-.006,-.005), .75, .95, vec3(.27,.24,.47), .36, g);
  cB = sheet(w, o, m.r, mo.r, rag, rago, vec2(6.9,1.2), vec2(.01,.007), .6, 1.12, vec3(.21,.185,.385), .28, g);
}
float most(vec4 a, float b){ return max(max(max(a.x, a.y), max(a.z, a.w)), b); }
// old 0: the mist now. 1: the mist before the last change.
// 2: the piece that change tore out. Each of the five sheets loses whatever it had that it no longer has, and the
//    piece is all of those together, so its edge is the tear line left in the mist and nothing else.
// 3: that piece's shape in alpha, and in color the part of it that went right through to the land (the hole).
void main(){
  vec2 w = (vec2(gl_FragCoord.x, res.y-gl_FragCoord.y)-res*.5)/scale + cam, o = vec2(6.,9.);
  float g = (n1(w*1.31)-.5)*.045 + (n1(w*.37+3.)-.5)*.016;         // paper grain
  float rag = (n1(w/3.)-.5)*2.2 + (n1(w/11.+7.)-.5)*3., rago = (n1((w-o)/3.)-.5)*2.2 + (n1((w-o)/11.+7.)-.5)*3.;   // a ragged tear, in world pixels
  if (old > 1.5) {
    paint(w, o, 0., g, rag, rago); vec4 nA = clamp(cA+.5, 0., 1.); float nB = clamp(cB+.5, 0., 1.), nAl = acc.a, pad = 3.*scale + 1.5;
    vec4 nP = clamp(cA+.5-pad, 0., 1.); float nQ = clamp(cB+.5-pad, 0., 1.);
    paint(w, o, 1., g, rag, rago); vec4 oA = clamp(cA+.5, 0., 1.); float oB = clamp(cB+.5, 0., 1.);
    float piece = most(oA*(1.-nA), oB*(1.-nB)), hole = min(piece, most(oA, oB)*(1.-most(nA, nB)));
    if (old > 2.5) gl_FragColor = vec4(vec3(hole), piece);
    else gl_FragColor = acc*max(most(oA*(1.-nP), oB*(1.-nQ)), clamp((acc.a-nAl)/max(acc.a, .001), 0., 1.));   // lying flat it also hides the pale fiber of the fresh tear, and it keeps the shadow its old edge threw
  } else { paint(w, o, old, g, rag, rago); gl_FragColor = acc; }
}`;
  const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Mist shader unavailable:', gl.getProgramInfoLog(pr)); return; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const k of ['noise', 'was', 'now', 'res', 'cam', 'size', 'scale', 'time', 'blend', 'old']) U[k] = gl.getUniformLocation(pr, k);
  const tex = (unit, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  tex(0, gl.REPEAT); { const b = new Uint8Array(256 * 256); let s = 7; for (let i = 0; i < b.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; b[i] = s >>> 24; } gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, b); }
  let was = tex(1, gl.CLAMP_TO_EDGE), now = tex(2, gl.CLAMP_TO_EDGE), changed = -1e9, dims = { w: 1, h: 1 }, last = '', lastSeen = null;
  F.ok = true;
  // Time the shader once on solid mist, then size the mist so a frame of it stays cheap on slow graphics cards.
  let budget = 1.6e6;
  try {
    const one = new Uint8Array([255, 0, 0, 255]), out = new Uint8Array(4);
    for (const u of [1, 2]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, one); }
    cv.width = cv.height = 512; gl.viewport(0, 0, 512, 512); gl.uniform1i(U.noise, 0); gl.uniform1i(U.was, 1); gl.uniform1i(U.now, 2);
    gl.uniform2f(U.res, 512, 512); gl.uniform2f(U.cam, 0, 0); gl.uniform2f(U.size, 1, 1); gl.uniform1f(U.scale, 1); gl.uniform1f(U.time, 0); gl.uniform1f(U.blend, 1);
    const run = () => { gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); };
    run(); const t = performance.now(); for (let n = 0; n < 4; n++) run();
    F.ms = (performance.now() - t) / 4; budget = Math.max(2.4e5, Math.min(1.6e6, (512 * 512 / Math.max(0.05, F.ms)) * 5));
  } catch (e) { /* keep the default */ }
  cv.addEventListener('webglcontextlost', () => { F.ok = false; K.board?.refresh(); });

  // red = never seen, green = seen but out of sight; blurred so the shader has a slope to work on.
  // Returns the newly seen tiles: { i, from (the tile it was reached from), depth (rings out from known land) }.
  F.mask = function (seen, vis, instant) {
    const key = seen.join('') + '|' + Array.from(vis).join(''); if (key === last && !instant) return null; last = key;
    const n = seen.length, depth = new Uint8Array(n), from = new Int32Array(n).fill(-1), torn = []; let deep = 1;
    if (!instant && lastSeen && lastSeen.length === n) {             // newly seen tiles, in rings outward from known land
      let ring = [];
      for (let i = 0; i < n; i++) if (seen[i] && !lastSeen[i]) { const j = K.nb(i).find((j) => lastSeen[j]); if (j !== undefined) { depth[i] = 1; from[i] = j; ring.push(i); } }
      for (let d = 2; ring.length && d < 9; d++) { const next = []; for (const i of ring) for (const j of K.nb(i)) if (seen[j] && !lastSeen[j] && !depth[j]) { depth[j] = d; from[j] = i; next.push(j); } ring = next; }
      for (let i = 0; i < n; i++) if (seen[i] && !lastSeen[i]) { if (!depth[i]) depth[i] = 1; deep = Math.max(deep, depth[i]); torn.push(i); }
    }
    lastSeen = Array.from(seen);
    dims = A.size(); const w = Math.ceil(dims.w * MS), h = Math.ceil(dims.h * MS), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#f00'; g.fillRect(0, 0, w, h); g.setTransform(MS, 0, 0, MS, 0, 0);
    for (let i = 0; i < n; i++) if (seen[i]) { const p = A.top(i), b = A.pos(i); g.fillStyle = vis[i] ? '#000' : '#0f0'; A.hex(g, b.x, b.y, 1.03); g.fill(); A.hex(g, p.x, p.y, 1.03); g.fill(); A.across(i).forEach((j, k) => { if (j < 0) { const e = A.PT[k], f = A.PT[(k + 1) % 6]; A.hex(g, b.x + e[0] + f[0], b.y + e[1] + f[1], 1.2); g.fill(); } }); }   // rim tiles clear the mask past the edge, so the rim is no zigzag
    const img = g.getImageData(0, 0, w, h), d = img.data, r = 6, line = new Float32Array(Math.max(w, h));
    const blur = (n, m, step, jump, ch) => { for (let k = 0; k < m; k++) { const o = k * jump + ch, v = (i) => d[o + Math.max(0, Math.min(n - 1, i)) * step]; let s = 0; for (let i = -r; i <= r; i++) s += v(i); for (let i = 0; i < n; i++) { line[i] = s / (2 * r + 1); s += v(i + r + 1) - v(i - r); } for (let i = 0; i < n; i++) d[o + i * step] = line[i]; } };
    for (const ch of [0, 1]) for (let k = 0; k < 3; k++) { blur(w, h, 4, w * 4, ch); blur(h, w, w * 4, 4, ch); }
    [was, now] = [now, was];
    const put = (t, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
    put(was, 1); put(now, 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    changed = instant ? -1e9 : performance.now();
    return torn.map((i) => ({ i, from: from[i], depth: depth[i] }));
  };
  // Returns a canvas of mist for a view w by h pixels, centered on world point x, y.
  F.draw = function (w, h, x, y, scale, t, old) {
    const k = Math.min(1, Math.sqrt(budget / (w * h))), cw = Math.round(w * k), ch = Math.round(h * k);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    gl.viewport(0, 0, cw, ch); gl.uniform1i(U.noise, 0); gl.uniform1i(U.was, 1); gl.uniform1i(U.now, 2);
    gl.uniform2f(U.res, cw, ch); gl.uniform2f(U.cam, x, y); gl.uniform2f(U.size, dims.w, dims.h); gl.uniform1f(U.scale, scale * (cw / w)); gl.uniform1f(U.time, t / 1000);
    const f = Math.min(1, (performance.now() - changed) / 600); gl.uniform1f(U.blend, f * f * (3 - 2 * f)); gl.uniform1f(U.old, +old || 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv;
  };
})();
