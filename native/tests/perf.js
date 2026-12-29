// Frame times on the real game. Run after tests/game.js:
//   Kindlemark.exe --hidden --fast --sync-gpu [--profile] --size 1920x1080 --dev ..\src --data <empty dir> --eval tests\game.js --eval tests\perf.js -- perf <out.json> [frames]
// Phases: the map standing still, the map panned every frame, the map zoomed every frame, the research sheet open.
(function () {
  if (!globalThis.KTest || KTest.args[0] !== 'perf') return;
  const out = KTest.args[1], N = +(KTest.args[2] || 240), steps = globalThis.gameSteps, res = { size: [innerWidth, innerHeight, devicePixelRatio], gpu: KHost.gpu, frames: N, phases: {} };
  const phase = async (name, each) => {
    await KTest.frames(10); KHost.stats(true); const t0 = performance.now();
    for (let i = 0; i < N; i++) { if (each) each(i); await KTest.frames(1); }
    const s = KHost.stats(true), wall = performance.now() - t0, r = { workMsPerFrame: +(s.workMs / s.frames).toFixed(3), workMaxMs: +s.workMaxMs.toFixed(2), drawMsPerFrame: +(s.drawMs / s.frames).toFixed(3), gpuMsPerFrame: +(s.gpuMs / s.frames).toFixed(3), jsAndRestMsPerFrame: +((s.workMs - s.drawMs - s.gpuMs) / s.frames).toFixed(3), opsPerFrame: Math.round(s.ops / s.frames), flushesPerFrame: +(s.flushes / s.frames).toFixed(1), framesDrawn: s.frames, wallMsPerFrame: +(wall / N).toFixed(3), canvases: s.canvases, gpuCacheMB: Math.round(s.gpuCacheBytes / 1048576) };
    if (s.byOp) r.byOp = Object.fromEntries(Object.entries(s.byOp).map(([k, v]) => [k, [Math.round(v[0] / s.frames), +(v[1] / s.frames).toFixed(3)]]).filter((e) => e[1][1] >= 0.02).sort((a, b) => b[1][1] - a[1][1]));
    res.phases[name] = r; console.log(name + ' ' + JSON.stringify(r));
  };
  (async () => {
    await KTest.frames(20); steps.begin(); await KTest.frames(20); KTest.key('Escape'); await KTest.frames(10); steps.settle(); await KTest.frames(30); KTest.key('Escape'); await KTest.frames(60);
    await phase('map-still');
    await phase('map-pan', (i) => K.board.pan(Math.sin(i / 20) * 14, Math.cos(i / 20) * 9));
    await phase('map-zoom', (i) => K.board.zoom(i % 40 < 20 ? 1.01 : 1 / 1.01));
    KTest.key('t'); await KTest.frames(40);
    await phase('research-sheet');
    KTest.write(out, JSON.stringify(res, null, 1)); KTest.exit(0);
  })().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
})();
