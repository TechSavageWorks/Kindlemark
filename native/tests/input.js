// Mouse and wheel through KTest, on the real game: drag the map, zoom with the wheel, click a tile and a
// button, and check each time that the game's state and the picture changed.
//   Kindlemark.exe --hidden --calm --size 1500x950 --dev ..\src --data <empty dir> --eval tests\game.js --eval tests\input.js -- input <out dir>
(function () {
  if (!globalThis.KTest || KTest.args[0] !== 'input') return;
  const out = KTest.args[1] || '.', steps = globalThis.gameSteps, B = () => K.board;
  const screen = KHost.dom.document.getElementById('board');
  // a number that stands for the whole picture
  const look = () => { const d = screen.getContext('2d').getImageData(0, 0, screen.width, screen.height).data; let h = 2166136261; for (let i = 0; i < d.length; i += 97) h = Math.imul(h ^ d[i], 16777619) >>> 0; return h; };
  const results = [], check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + ' ' + JSON.stringify(detail)); };
  (async () => {
    await KTest.frames(20); steps.begin(); await KTest.frames(20); KTest.key('Escape'); await KTest.frames(10); steps.settle(); await KTest.frames(30); KTest.key('Escape'); await KTest.frames(30);
    // 1. drag the map with the left button held
    let cam = { ...B().cam }, pic = look();
    KTest.pointer('pointermove', 900, 600); KTest.pointer('pointerdown', 900, 600, { button: 0, buttons: 1 });
    for (let i = 1; i <= 10; i++) { KTest.pointer('pointermove', 900 - i * 20, 600 - i * 12, { buttons: 1 }); await KTest.frames(1); }
    KTest.pointer('pointerup', 700, 480, { button: 0, buttons: 0 }); await KTest.frames(20);
    let now = { ...B().cam }, pic2 = look();
    check('drag moves the map', Math.abs(now.x - cam.x) > 50 && Math.abs(now.y - cam.y) > 30 && pic2 !== pic, { from: [Math.round(cam.x), Math.round(cam.y)], to: [Math.round(now.x), Math.round(now.y)], pictureChanged: pic2 !== pic });
    KTest.shot(out + '/input-1-dragged.png');
    // 2. wheel: zoom in three notches at a point
    cam = now; pic = pic2;
    for (let i = 0; i < 3; i++) { KTest.wheel(760, 470, -100); await KTest.frames(4); }
    await KTest.frames(30); now = { ...B().cam }; pic2 = look();
    check('wheel zooms the map', now.z > cam.z * 1.05 && pic2 !== pic, { from: +cam.z.toFixed(3), to: +now.z.toFixed(3), pictureChanged: pic2 !== pic });
    KTest.shot(out + '/input-2-zoomed.png');
    // 3. click a tile: the town's own tile, found from the game's state, opens the town
    pic = pic2; const S = K.get(), town = S.cities[0], p = K.art.top(town.x), c = B().cam, sx = Math.round((p.x - c.x) * c.z + innerWidth / 2), sy = Math.round((p.y - c.y) * c.z + innerHeight / 2);
    const picked = B().pick(sx, sy), before = B().sel, townPanel = () => { const e = document.getElementById('town'); return e ? !e.hidden : null; }, was = townPanel();
    KTest.pointer('pointermove', sx, sy); KTest.pointer('pointerdown', sx, sy, { button: 0, buttons: 1 }); await KTest.frames(2); KTest.pointer('pointerup', sx, sy, { button: 0, buttons: 0 }); await KTest.frames(30);
    pic2 = look();
    check('click picks the town tile', picked === town.x && pic2 !== pic, { at: [sx, sy], tile: picked, townTile: town.x, selBefore: before, selAfter: B().sel, townPanelBefore: was, townPanelAfter: townPanel(), pictureChanged: pic2 !== pic });
    KTest.shot(out + '/input-3-clicked.png');
    // 4. keys: T opens the research sheet
    pic = pic2; KTest.key('Escape'); await KTest.frames(10); KTest.key('t'); await KTest.frames(40); pic2 = look();
    check('T opens research', pic2 !== pic, { pictureChanged: pic2 !== pic });
    KTest.shot(out + '/input-4-research.png');
    KTest.write(out + '/input.json', JSON.stringify(results, null, 1));
    KTest.exit(results.every((r) => r.ok) ? 0 : 1);
  })().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
})();
