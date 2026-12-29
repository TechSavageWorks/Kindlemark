// How long a frame takes when an offscreen canvas the size of the window is redrawn and then copied to the
// screen canvas with one drawImage, every frame.
//   Kindlemark.exe --hidden --fast --sync-gpu --size 1920x1080 --dev tests\empty --eval tests\blit.js -- blit <out.json>
(async () => {
  if (KTest.args[0] !== 'blit') return;
  const screen = KHost.dom.document.getElementById('board'); screen.width = Math.round(innerWidth * devicePixelRatio); screen.height = Math.round(innerHeight * devicePixelRatio); const W = screen.width, H = screen.height, g = screen.getContext('2d');
  const off = KHost.dom.document.createElement('canvas'); off.width = W; off.height = H; const o = off.getContext('2d');
  const tick = () => requestAnimationFrame(tick); tick();   // keeps frames coming
  const res = { size: [W, H], dpr: devicePixelRatio, gpu: KHost.gpu };
  const run = async (name, each, N = 300) => {
    await KTest.frames(10); KHost.stats(true);
    for (let i = 0; i < N; i++) { each(i); await KTest.frames(1); }
    const s = KHost.stats(true), r = { workMsPerFrame: +(s.workMs / s.frames).toFixed(3), workMaxMs: +s.workMaxMs.toFixed(2), drawMs: +(s.drawMs / s.frames).toFixed(3), gpuMs: +(s.gpuMs / s.frames).toFixed(3), ops: Math.round(s.ops / s.frames), frames: s.frames };
    res[name] = r; console.log(name + ' ' + JSON.stringify(r));
  };
  const redraw = (i) => { o.fillStyle = `hsl(${i % 360} 60% 50%)`; o.fillRect(0, 0, W, H); o.fillStyle = '#fff'; for (let k = 0; k < 40; k++) o.fillRect((i * 7 + k * 97) % W, (k * 53) % H, 60, 40); };
  await run('screen only: one fillRect', (i) => { g.fillStyle = i & 1 ? '#234' : '#243'; g.fillRect(0, 0, W, H); });
  await run('offscreen redrawn, then drawImage to screen', (i) => { redraw(i); g.drawImage(off, 0, 0); });
  await run('offscreen unchanged, drawImage to screen', (i) => { g.drawImage(off, 0, 0); g.fillStyle = '#fff'; g.fillRect(i % W, 0, 4, 4); });
  await run('offscreen redrawn, drawImage scaled 0.5 with smoothing', (i) => { redraw(i); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.drawImage(off, 0, 0, W / 2, H / 2); });
  await run('offscreen redrawn, drawImage at alpha 0.5 over a fill', (i) => { redraw(i); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 0.5; g.drawImage(off, 0, 0); g.globalAlpha = 1; });
  KTest.write(KTest.args[1], JSON.stringify(res, null, 1)); KTest.exit(0);
})().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
