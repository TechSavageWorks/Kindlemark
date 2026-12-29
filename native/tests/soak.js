// Plays for a while (pan, zoom, every sheet, end of turn) and prints memory figures every 10 seconds.
//   Kindlemark.exe --hidden --fast --size 1600x1000 --dev ..\src --data <empty dir> --eval tests\game.js --eval tests\soak.js -- soak <seconds> <out.json>
(function () {
  if (!globalThis.KTest || KTest.args[0] !== 'soak') return;
  const secs = +(KTest.args[1] || 180), out = KTest.args[2], steps = globalThis.gameSteps, MB = (b) => Math.round(b / 1048576), rows = [];
  (async () => {
    await KTest.frames(20); steps.begin(); await KTest.frames(20); KTest.key('Escape'); await KTest.frames(10); steps.settle(); await KTest.frames(30); KTest.key('Escape'); await KTest.frames(30);
    const t0 = performance.now(); let next = 0, cycle = 0, errors = 0; addEventListener('error', () => errors++);
    const sample = () => { const s = KHost.stats(true), r = { t: Math.round((performance.now() - t0) / 1000), cycle, turn: K.get().turn, canvases: s.canvases, canvasMB: MB(s.canvasBytes), gpuCacheMB: MB(s.gpuCacheBytes), workMs: +(s.workMs / Math.max(1, s.frames)).toFixed(2), workMaxMs: +s.workMaxMs.toFixed(1), frames: s.frames, errors }; rows.push(r); console.log(JSON.stringify(r)); };
    while (performance.now() - t0 < secs * 1000) {
      for (let i = 0; i < 60; i++) { K.board.pan(Math.sin(i / 10) * 20, Math.cos(i / 10) * 12); await KTest.frames(1); }
      for (let i = 0; i < 40; i++) { K.board.zoom(i < 20 ? 1.02 : 1 / 1.02); await KTest.frames(1); }
      for (const k of ['t', 'm', 'p', 'c', 'v', 'l']) { KTest.key(k); await KTest.frames(25); KTest.key('Escape'); await KTest.frames(10); }
      KTest.wheel(800, 500, cycle & 1 ? 100 : -100); await KTest.frames(10);
      if (cycle % 3 === 2) { KTest.key('Enter', { shiftKey: true }); await KTest.frames(60); KTest.key('Escape'); await KTest.frames(10); }
      cycle++;
      if ((performance.now() - t0) / 1000 >= next) { sample(); next += 10; }
    }
    sample(); if (out) KTest.write(out, JSON.stringify(rows, null, 1)); KTest.exit(0);
  })().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
})();
