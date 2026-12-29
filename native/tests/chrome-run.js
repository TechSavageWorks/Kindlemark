// Runs a page function in the headless Chrome of the test rig and saves what it returns.
// usage: node chrome-run.js <rig dir> <url> <expression returning JSON {png, ...}> <out base path>
const fs = require('fs'), path = require('path');
(async () => {
  const [rig, url, expr, out] = process.argv.slice(2);
  const { open } = require(path.join(rig, 'cdp.js'));
  const c = await open('about:blank'); await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.size(1500, 950); await c.send('Page.navigate', { url }); await c.sleep(1500);
  const r = JSON.parse(await c.ev(expr));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (r.png) { fs.writeFileSync(out + '.png', Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; }
  fs.writeFileSync(out + '.json', JSON.stringify(r, null, 1));
  console.log(JSON.stringify({ saved: out + '.png', errors: r.errors, page: c.errors.slice(0, 5) }));
  c.close();
})().catch((e) => { console.error(e); process.exit(1); });
