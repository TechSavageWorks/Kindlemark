// Chrome's side of the real-game picture: the same steps as tests/game.js, in the browser version of the game.
// usage: node tests/game-chrome.js <rig dir> <game url> <out dir> [light|dark]
const fs = require('fs'), path = require('path');
(async () => {
  const [rig, url, out, scheme = 'dark'] = process.argv.slice(2);
  const { open } = require(path.join(rig, 'cdp.js'));
  const c = await open('about:blank'); await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.size(1500, 950);
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await c.send('Page.navigate', { url }); await c.sleep(2500);
  await c.ev('localStorage.clear(); "ok"'); await c.send('Page.navigate', { url }); await c.sleep(3500);
  await c.ev(fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8') + '; "ok"');
  const png = async (file) => { const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  const key = async (k) => { for (const type of ['keyDown', 'keyUp']) await c.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: 27 }); };
  fs.mkdirSync(out, { recursive: true });
  await c.ev('gameSteps.begin(); "ok"'); await c.sleep(1200); await png(out + '/chrome-1-begun.png');
  await key('Escape'); await c.sleep(600);
  await c.ev('gameSteps.settle(); "ok"'); await c.sleep(1500);
  await key('Escape'); await c.sleep(1500);
  await png(out + '/chrome-2-map.png');
  const board = await c.ev('document.getElementById("board").toDataURL("image/png")'); fs.writeFileSync(out + '/chrome-board.png', Buffer.from(board.split(',')[1], 'base64'));
  const state = await c.ev('JSON.stringify(gameSteps.state())'); fs.writeFileSync(out + '/chrome-state.json', state);
  console.log(state, JSON.stringify(c.errors.slice(0, 5)));
  c.close();
})().catch((e) => { console.error(e); process.exit(1); });
