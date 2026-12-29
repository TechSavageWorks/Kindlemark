// Writes docs/LORE.md from src/lore.js, so the story is kept in one place. Run: node tools/lore-doc.js
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
for (const f of ['data', 'lore']) require(path.join(root, 'src', f + '.js'));
const K = globalThis.K, L = K.LORE, ps = (l) => l.join('\n\n'), out = [];
out.push('# Kindlemark: the story', '', 'This is the lore, plot and background of Kindlemark. The game shows it a piece at a time: the background on the start screen, a chapter as each age begins, and pages of the old chronicle as you find them. The words live in `src/lore.js`; this file is written from it by `node tools/lore-doc.js`.', '', '**Spoilers:** the chapters, the pages and the endings give away the mystery. To find it out by playing, stop after "The peoples".', '');
out.push('## The world before', '', ps(L.world), '');
const list = (l) => l.map(([k, v]) => `- **${k}.** ${v}`);
out.push('## How the world works', '', ps(L.keeping.rule), '', '### What each part of the game is', '', ...list(L.keeping.doing), '', '### What it is made of, and why', '', ...list(L.keeping.made), '');
out.push('## The peoples', '');
for (const f of K.FACTIONS) { const p = L.peoples[f.key], g = f.start; out.push(`### ${f.name}`, '', `*Led by ${f.leader}. ${f.trait}: ${f.blurb} Starts with ${[g.tech && K.TECHS[g.tech].name, ...(g.units || []).map((t) => 'a second ' + K.UNITS[t].name), g.embers && g.embers + ' more embers'].filter(Boolean).join(' and ')}.*`, '', p.from, '', p.now, '', `**What they kept.** ${p.kept}`, '', `**Theirs alone.** ${[K.UNITS, K.BUILDINGS].map((tab) => Object.values(tab).find((o) => o.only === f.key)).map((o) => `The ${o.name}: ${o.d}`).join(' ')}`, '', `> ${p.creed}`, ''); }
out.push('## The Gloam', '', 'What the peoples believe when the game begins:', '', ps(L.gloam), '');
out.push('## The plot', '', 'One chapter for each age.', '');
L.chapters.forEach((c, k) => out.push(`### Chapter ${k + 1}: ${c.title}`, '', `*Opens with the age of ${K.ERAS[k]}.*`, '', ps(c.text), ''));
out.push('## The old chronicle', '', `Twelve pages. The first ${K.PAGES} are found in play, in order: one in each sunken archive you search, one each time a foreign town receives your Envoy, and one each time you finish a great work. The last is not found. Your scholars work it out when you learn ${K.TECHS.heliology.name}.`, '');
L.pages.forEach((p, k) => out.push(`**Page ${k + 1}. ${p.title}**`, '', `> ${p.text}`, ''));
out.push('### What the pages add up to', '', 'The Daystar did not burn wood or oil. It burned whatever people cared about: records, songs, names, and the books in which crafts were kept. The tower fed it the archives of the whole realm, and each thing it burned was forgotten by everyone. That was the Thinning, and it is why your people begin the game having to learn weaving and herding over again. The Gloam is the smoke of all of that, and the shades are what was forgotten, still looking for whoever lost it. When there was nothing left to burn, the Lampwrights fed the flame their own names. They are the tall ones that come at the end.', '', 'This is also why the keepers\' rule works. The smoke settles wherever a thing is kept again: a fire tended, a river named, a craft pinned to the Wall. One lamp that consumed care made the Gloam. Many hands spending care unmake it.', '', L.umbral, '');
out.push('## Endings', '');
for (const [k, h] of [['radiance', 'Radiance: you light two thirds of the land'], ['daystar', 'The Daystar: you build it again'], ['conquest', 'Conquest: yours is the last realm'], ['legacy', 'Legacy: the best score when the turns run out'], ['lost', 'Another people wins'], ['fallen', 'Your last town falls']]) out.push(`### ${h}`, '', ps(L.endings[k]), '');
fs.writeFileSync(path.join(root, 'docs', 'LORE.md'), out.join('\n').replace(/\n{3,}/g, '\n\n'));
console.log('wrote docs/LORE.md,', out.join(' ').split(/\s+/).length, 'words');
