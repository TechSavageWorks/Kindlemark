// A hidden or --eval run must be silent, with AudioContext still behaving as if it played.
(async () => {
  const ctx = new AudioContext(), t0 = ctx.currentTime, buf = ctx.createBuffer(1, 4800, 48000), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(i * 0.2) * 0.8;
  const src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = buf; src.connect(gain); gain.connect(ctx.destination);
  let ended = false; src.onended = () => { ended = true; };
  src.start(); await KTest.sleep(300);
  console.log(JSON.stringify({ state: ctx.state, sampleRate: ctx.sampleRate, advanced: +(ctx.currentTime - t0).toFixed(2), ended }));
  KTest.exit(0);
})().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
