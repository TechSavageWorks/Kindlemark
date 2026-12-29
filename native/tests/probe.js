// Widths of a few symbols in several fonts, to see which fallback font each side picks.
globalThis.probeSymbols = () => {
  const c = document.createElement('canvas'); c.width = 10; c.height = 10; const g = c.getContext('2d');
  const out = {};
  for (const font of ['13px "Alegreya Sans",sans-serif', '700 13px "Grenze Gotisch",serif', '13px "Segoe UI"', '13px "Segoe UI Symbol"', '13px "Segoe UI Emoji"', '13px sans-serif', '13px serif']) {
    g.font = font; out[font] = {};
    for (const ch of ['\u2600', '\u263e', '\u2605', '\u2713', '\u2192', '\u2665', '\u2726', '\u2211', '\u29c8']) out[font][ch.codePointAt(0).toString(16)] = +g.measureText(ch).width.toFixed(3);
  }
  return out;
};
if (globalThis.KTest && KTest.args[0] === 'probe') { console.log(JSON.stringify(probeSymbols())); KTest.exit(0); }
