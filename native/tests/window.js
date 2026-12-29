// With a visible window: full screen on and off, cursor names, clipboard round trip, KHost.dom.
//   Kindlemark.exe --dev tests\empty --data <dir> --eval tests\window.js -- <clipboard: yes|no>
(async () => {
  const r = {}, size = () => [innerWidth, innerHeight];
  await KTest.frames(5); r.start = size(); r.fullBefore = KHost.isFullscreen();
  let resized = 0; addEventListener('resize', () => resized++);
  KHost.setFullscreen(true); await KTest.sleep(700); r.full = size(); r.fullOn = KHost.isFullscreen();
  KHost.setFullscreen(false); await KTest.sleep(700); r.back = size(); r.fullOff = KHost.isFullscreen(); r.resizeEvents = resized;
  for (const c of ['default', 'pointer', 'text', 'grab', 'grabbing', 'move', 'not-allowed', 'ew-resize', 'ns-resize', 'crosshair', 'nonsense']) KHost.setCursor(c);
  r.cursors = 'accepted';
  if (KTest.args[0] === 'yes') { const was = KHost.clipboardText(); KHost.setClipboardText('Kindlemark clipboard test \u2600'); r.clipboard = KHost.clipboardText(); KHost.setClipboardText(was); r.clipboardRestored = KHost.clipboardText() === was; }
  r.dom = Object.keys(KHost.dom).join(','); r.version = KHost.version; r.gpu = KHost.gpu;
  const d = Object.getOwnPropertyDescriptor(globalThis, 'document'); r.documentWritable = !!(d && d.writable && d.configurable);
  KHost.setTitle('Kindlemark'); console.log(JSON.stringify(r)); KTest.exit(0);
})().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
