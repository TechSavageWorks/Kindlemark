// The real game, started the way its own title page starts it, for a picture to set beside Chrome's.
// The same steps run in the app (through --eval and KTest) and in Chrome (tests/game-chrome.js).
//   Kindlemark.exe --hidden --calm --size 1500x950 --dev ..\src --data <empty dir> --eval tests\game.js -- game <out dir>
(function (G) {
  const $ = (id) => document.getElementById(id);
  const steps = {
    // title page: the same choices on both sides, then its own "begin" button
    begin() { $('seed').value = '77'; $('rivals').value = '3'; $('size').value = 'standard'; $('level').value = 'steady'; $('begin').onclick(); },
    // settle the founders where they stand and show the whole map
    settle() { const S = K.get(), me = S.players.find((p) => p.human), u = S.units.find((x) => x.p === me.id && x.ty === 'founders'); if (u) K.found(u); me.seen.fill(1); K.board.refresh(); },
    state() { const S = K.get(), me = S.players.find((p) => p.human); return { turn: S.turn, cities: S.cities.length, units: S.units.length, cam: [Math.round(K.board.cam.x), Math.round(K.board.cam.y), +K.board.cam.z.toFixed(3)], seen: me.seen.reduce((a, b) => a + (b ? 1 : 0), 0), size: [innerWidth, innerHeight, devicePixelRatio] }; },
  };
  G.gameSteps = steps;
  if (!G.KTest || KTest.args[0] !== 'game') return;
  const out = KTest.args[1] || '.';
  (async () => {
    await KTest.frames(20);
    steps.begin(); await KTest.frames(20);
    KTest.shot(out + '/host-1-begun.png');
    KTest.key('Escape'); await KTest.frames(10);
    steps.settle(); await KTest.frames(30);
    KTest.key('Escape'); await KTest.frames(30);
    KTest.shot(out + '/host-2-map.png');
    const board = document.getElementById('board'); KTest.shot(out + '/host-board.png', board.raw || board);
    KTest.write(out + '/host-state.json', JSON.stringify(steps.state()));
    console.log(JSON.stringify(steps.state()));
    KTest.exit(0);
  })().catch((e) => { console.error(e && e.stack || e); KTest.exit(1); });
})(globalThis);
