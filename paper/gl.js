// Paper: the mist's stand-in for WebGL in the Windows app.
// src/fog.js draws the mist with a WebGL shader. The app has no WebGL, only Skia, so this file answers the few
// WebGL calls fog.js makes and runs the same shader written in Skia's shading language. fog.js itself is untouched.
// Skia has no dFdx/dFdy, so the slope of each torn edge is measured from the pixel to the right and the one below.
// MIST_SIGN is a fingerprint of the shader in fog.js. If that shader changes, port the change to SKSL below and
// update the fingerprint (tests/paper.js prints the new one); until then the app falls back to the plain mist.
(function (root) {
  'use strict';
  const P = root.Paper;
  const MIST_SIGN = 1286992056;
  const SKSL = `
uniform shader noise, was, now;
uniform float2 res, cam, size, wasSz, nowSz;
uniform float scale, time, blend, old;
vec4 acc;
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return noise.eval(i+f+.5).r; }
const mat2 R = mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float s = .55*n1(p); p = R*p*2.03; s += .28*n1(p); p = R*p*2.01; return s + .17*n1(p); }
vec2 mask(vec2 w, float pick){
  vec2 u = w/size; vec4 a = was.eval(u*wasSz), b = now.eval(u*nowSz);
  vec2 m = vec2(mix(b.r, a.r, pick), mix(a.g, b.g, blend*(1.-pick)));
  float o = max(max(-w.x, w.x-size.x), max(-w.y, w.y-size.y));
  m.r = max(m.r, smoothstep(-16., 30., o)); m.g *= 1.-smoothstep(-16., 30., o);
  return m;
}
vec4 cA; float cB;
void over(vec3 c, float a){ acc = vec4(c*a + acc.rgb*(1.-a), a + acc.a*(1.-a)); }
float inside(vec2 w, float m, vec2 seed, vec2 vel, float f, float th){
  return m + (fbm(w/vec2(230.,185.)*f + seed + vel*time)-.5)*1.3*smoothstep(0.,.3,m) - th;
}
// How far inside a sheet the point is, in screen pixels. m holds the mask here, one pixel right and one pixel down.
// Far from any edge the exact slope cannot change the picture, so it is not measured there.
float px(vec2 w, vec3 m, vec2 seed, vec2 vel, float f, float th){
  float d = 1./scale, e = inside(w, m.x, seed, vel, f, th);
  if (abs(e) > .36) return e*scale*70.;
  vec2 s = vec2(inside(w+vec2(d,0.), m.y, seed, vel, f, th), inside(w+vec2(0.,d), m.z, seed, vel, f, th)) - e;
  return e/max(length(s), .0011/scale);
}
float sheet(vec2 w, vec2 o, vec3 m, vec3 mo, float rag, float rago, vec2 seed, vec2 vel, float f, float th, vec3 c, float pale, float g){
  over(vec3(.09,.06,.17), clamp(px(w-o, mo, seed, vel, f, th) + rago*scale + .5, 0., 1.)*.36);
  float d = px(w, m, seed, vel, f, th) + rag*scale;
  float rim = 1.-smoothstep(.5, .5+2.4*scale, d);
  float a = clamp(d+.5, 0., 1.);
  over(mix(c, mix(c, vec3(1.,.97,.93), pale), rim) + g, a);
  return d;
}
void paint(vec2 w, vec2 o, float pick, float g, float rag, float rago){
  float d = 1./scale; vec2 dx = vec2(d,0.), dy = vec2(0.,d), q = w-o, m = mask(w, pick);
  vec3 mr = vec3(m.r, mask(w+dx, pick).r, mask(w+dy, pick).r), mo = vec3(mask(q, pick).r, mask(q+dx, pick).r, mask(q+dy, pick).r);
  acc = vec4(0.);
  if (old < 1.5) over(vec3(.16,.15,.31) + g, m.g*.42);
  cA.x = sheet(w, o, mr, mo, rag, rago, vec2(1.7,9.2), vec2(.013,.004), 1., .38, vec3(.60,.56,.82), .85, g);
  cA.y = sheet(w, o, mr, mo, rag, rago, vec2(5.1,2.3), vec2(-.009,.006), 1.15, .56, vec3(.47,.43,.70), .7, g);
  cA.z = sheet(w, o, mr, mo, rag, rago, vec2(8.4,6.6), vec2(.007,-.008), .9, .74, vec3(.35,.31,.57), .5, g);
  cA.w = sheet(w, o, mr, mo, rag, rago, vec2(3.3,7.7), vec2(-.006,-.005), .75, .95, vec3(.27,.24,.47), .36, g);
  cB = sheet(w, o, mr, mo, rag, rago, vec2(6.9,1.2), vec2(.01,.007), .6, 1.12, vec3(.21,.185,.385), .28, g);
}
float most(vec4 a, float b){ return max(max(max(a.x, a.y), max(a.z, a.w)), b); }
half4 main(float2 xy){
  vec2 w = (xy-res*.5)/scale + cam, o = vec2(6.,9.);
  float g = (n1(w*1.31)-.5)*.045 + (n1(w*.37+3.)-.5)*.016;
  float rag = (n1(w/3.)-.5)*2.2 + (n1(w/11.+7.)-.5)*3., rago = (n1((w-o)/3.)-.5)*2.2 + (n1((w-o)/11.+7.)-.5)*3.;
  if (old > 1.5) {
    paint(w, o, 0., g, rag, rago); vec4 nA = clamp(cA+.5, 0., 1.); float nB = clamp(cB+.5, 0., 1.), nAl = acc.a, pad = 3.*scale + 1.5;
    vec4 nP = clamp(cA+.5-pad, 0., 1.); float nQ = clamp(cB+.5-pad, 0., 1.);
    paint(w, o, 1., g, rag, rago); vec4 oA = clamp(cA+.5, 0., 1.); float oB = clamp(cB+.5, 0., 1.);
    float piece = most(oA*(1.-nA), oB*(1.-nB)), hole = min(piece, most(oA, oB)*(1.-most(nA, nB)));
    if (old > 2.5) return half4(vec4(vec3(hole), piece));
    return half4(acc*max(most(oA*(1.-nP), oB*(1.-nQ)), clamp((acc.a-nAl)/max(acc.a, .001), 0., 1.)));
  }
  paint(w, o, old, g, rag, rago);
  return half4(acc);
}`;
  // a short fingerprint of a text (FNV-1a)
  const sign = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const C = { VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, LINK_STATUS: 35714, ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, FLOAT: 5126, TEXTURE0: 33984, TEXTURE_2D: 3553, TEXTURE_MIN_FILTER: 10241, TEXTURE_MAG_FILTER: 10240, LINEAR: 9729, NEAREST: 9728, TEXTURE_WRAP_S: 10242, TEXTURE_WRAP_T: 10243, REPEAT: 10497, CLAMP_TO_EDGE: 33071, UNPACK_ALIGNMENT: 3317, LUMINANCE: 6409, UNSIGNED_BYTE: 5121, RGBA: 6408, TRIANGLES: 4, COLOR_BUFFER_BIT: 16384 };

  // cv: the canvas the mist is drawn on. pen: gives its 2D drawing context. compile: turns shader text into a shader. mk: makes a canvas.
  function make(cv, pen, compile, mk) {
    let unit = 0, fx = null; const bound = [], U = {}, pick = {};
    const fill = (t, w, h, px) => { if (!t.cv) t.cv = mk(w, h); if (t.cv.width !== w || t.cv.height !== h) { t.cv.width = w; t.cv.height = h; } const g = t.cv.getContext('2d'); g.putImageData(px, 0, 0); };
    return Object.assign({ canvas: cv, mist: true }, C, {
      getExtension: (name) => (name === 'OES_standard_derivatives' ? {} : null),
      createShader: (kind) => ({ kind, src: '' }), shaderSource: (s, src) => { s.src = String(src); }, compileShader() {},
      createProgram: () => ({ fs: null, fx: null, log: '' }), attachShader: (p, s) => { if (s.kind === C.FRAGMENT_SHADER) p.fs = s; },
      linkProgram: (p) => {
        const got = sign(p.fs ? p.fs.src : '');
        if (got !== P.gl.sign) { p.log = 'the mist shader in fog.js has changed (fingerprint ' + got + '); paper/gl.js needs the same change'; return; }
        try { p.fx = compile(SKSL); } catch (e) { p.log = String((e && e.message) || e); }
      },
      getProgramParameter: (p) => !!p.fx, getProgramInfoLog: (p) => p.log,
      useProgram: (p) => { fx = p.fx; },
      createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, getAttribLocation: () => 0, enableVertexAttribArray() {}, vertexAttribPointer() {},
      getUniformLocation: (p, name) => name,
      uniform1i: (name, v) => { pick[name] = v | 0; }, uniform1f: (name, v) => { U[name] = +v; }, uniform2f: (name, a, b) => { U[name] = [+a, +b]; },
      createTexture: () => ({ cv: null, wrap: C.CLAMP_TO_EDGE }), activeTexture: (n) => { unit = n - C.TEXTURE0; }, bindTexture: (kind, t) => { bound[unit] = t; },
      texParameteri: (kind, k, v) => { const t = bound[unit]; if (t && (k === C.TEXTURE_WRAP_S || k === C.TEXTURE_WRAP_T)) t.wrap = v; },
      pixelStorei() {},
      texImage2D: (...a) => {
        const t = bound[unit]; if (!t) return;
        if (a.length < 9) { const src = a[5]; fill(t, src.width, src.height, src); return; }   // a picture
        const w = a[3], h = a[4], data = a[8], px = pen().createImageData(w, h), d = px.data;     // raw bytes
        if (a[6] === C.LUMINANCE) for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = data[i]; d[i * 4 + 3] = 255; } else d.set(data.subarray(0, w * h * 4));
        fill(t, w, h, px);
      },
      viewport() {}, clearColor() {}, clear: () => { const g = pen(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); },
      drawArrays: () => {
        if (!fx) return; const g = pen(), kids = {}, un = Object.assign({}, U);
        for (const name of fx.children) { const t = bound[pick[name] | 0], c = t && t.cv; kids[name] = c ? { canvas: c, repeat: t.wrap === C.REPEAT ? 'repeat' : 'clamp', filter: 'linear' } : null; un[name + 'Sz'] = c ? [c.width, c.height] : [1, 1]; }
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cv.width, cv.height);
        g.fillShader(fx, un, kids, 0, 0, cv.width, cv.height);
      },
      // reading a pixel back waits for the graphics card, which is what fog.js uses to time the shader
      readPixels: (x, y, w, h, f, ty, out) => { out.set(pen().getImageData(x, cv.height - y - h, w, h).data.subarray(0, out.length)); },
    });
  }
  P.gl = { make, sign: MIST_SIGN, fingerprint: sign, SKSL };
})(typeof globalThis !== 'undefined' ? globalThis : window);
