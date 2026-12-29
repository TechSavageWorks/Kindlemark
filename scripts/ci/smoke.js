// Plays the finished app the way a person would (mouse, wheel, keys) and writes what happened to smoke.out.
// scripts/ci/smoke.ps1 runs it inside Kindlemark.exe and reads the result.
(async () => {
  const dir = KTest.args[0] || '.', log = [], $ = (s) => document.querySelector(s), id = (s) => document.getElementById(s);
  const say = (k, v) => log.push(k + ': ' + v), wait = async (ms) => { await KTest.sleep(ms); await KTest.frames(2); };
  const mid = (sel) => { const el = typeof sel === 'string' ? $(sel) : sel; if (!el) throw new Error('nothing matches ' + sel); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const on = async (sel) => { const [x, y] = mid(sel); KTest.pointer('pointermove', x, y); KTest.pointer('pointerdown', x, y); KTest.pointer('pointerup', x, y); await wait(350); };
  const key = async (k) => { KTest.key(k); await wait(250); };
  const done = (code) => { KTest.write(dir + '/smoke.out', log.join('\n') + '\n'); KTest.exit(code); };
  try {
    await KTest.frames(20); await wait(500);
    say('version', KHost.version); say('title', !id('title').hidden && $('#title h1').textContent);
    KTest.shot(dir + '/smoke-title.png');
    await on('#peoples [data-f="2"]'); say('people', $('#peoples .on') === $('#peoples [data-f="2"]'));
    KTest.wheel(400, 400, 500); await wait(300); say('wheel', id('title').scrollTop > 0 || id('title').scrollHeight <= id('title').clientHeight); id('title').scrollTop = id('title').scrollHeight; await wait(300);
    await on('#shape summary'); say('world settings', id('shape').open); id('title').scrollTop = id('title').scrollHeight; await wait(300);
    await on('#seed'); for (const ch of '2026') await key(ch); say('seed typed', id('seed').value === '2026');
    await on('#begin'); await wait(1500); say('started', id('title').hidden && id('sheet').open);
    await key('Escape'); await wait(500); say('map', !id('hud').hidden && !id('sheet').open);
    await on('[data-open="tech"]'); await wait(600); const [wx, wy] = mid('#wall'); KTest.wheel(wx, wy, 400); await wait(400); say('research wall', id('sheet').open && id('wall').scrollLeft > 0);
    await key('Escape');
    await on('#unit [data-a="found"]'); await wait(1200); say('town founded', K.get().cities.length === 1 && !id('town').hidden);
    KTest.shot(dir + '/smoke-town.png');
    await on('[data-open="menu"]'); say('menu', !!$('[data-m="app-about"]')); await on('[data-m="app-about"]'); say('about', $('#sheet h2').textContent); await key('Escape');
    const turn = K.get().turn; await on('#end'); await wait(600); if (id('sheet').open) await key('Escape'); await on('#force'); await wait(3000); if (id('sheet').open) await key('Escape'); say('turn ended', K.get().turn > turn);
    await on('[data-open="menu"]'); say('music switch', !!$('[data-m="music"]') && K.music.on()); await key('Escape'); say('music played', K.music.state().played > 0);
    say('mist shader', K.fog.ok); say('graphics', KHost.gpu ? 'graphics card' : 'processor'); say('errors', (Paper.errors || []).length);
    say('result', 'ok'); done(0);
  } catch (e) { say('result', 'FAILED ' + (e.stack || e)); try { KTest.shot(dir + '/smoke-fail.png'); } catch (_) {} done(1); }
})();
