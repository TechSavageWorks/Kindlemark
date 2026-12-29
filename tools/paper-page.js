// Writes paper/page.js: the game's own page markup and stylesheet, packed for the Windows app's drawing layer.
// Run after changing index.html or src/style.css:  node tools/paper-page.js   (add --check to only compare)
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const body = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, '').trim();
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const out = `// Made by tools/paper-page.js from index.html and src/style.css. Do not edit by hand.\n(function (root) { root.Paper.page = ${JSON.stringify({ html: body, css, scripts })}; })(typeof globalThis !== 'undefined' ? globalThis : window);\n`;
const file = path.join(root, 'paper/page.js');
if (process.argv.includes('--check')) { const ok = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === out; console.log(ok ? 'paper/page.js is up to date' : 'paper/page.js is out of date: run node tools/paper-page.js'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(file, out); console.log('wrote paper/page.js', out.length, 'bytes;', scripts.join(' '));
