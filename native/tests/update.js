// Tests of KHost.update, driven by tests/update-run.py:
//   Kindlemark.exe --hidden --eval tests/update.js --update-feed <feed> --version-as 0.9.0 -- <mode> <result.json>
(async () => {
  const [mode, out] = KTest.args, U = KHost.update, R = { mode, current: U.current, version: KHost.version };
  const done = (code = 0) => { KTest.write(out, JSON.stringify(R, null, 1)); KTest.exit(code); };
  try {
    if (mode === 'misc') {
      R.dataDir = KHost.dataDir; R.logPath = KHost.logPath; R.appId = KTest.appId();
      R.openLog = KHost.openPath(KHost.logPath); R.openDir = KHost.openPath(KHost.dataDir); R.openMissing = KHost.openPath(KHost.dataDir + '\\no-such-file.txt'); R.openRelative = KHost.openPath('Kindlemark.log');
      const n = KHost.notices(); R.noticesLength = n.length; R.noticesStart = n.split('\n')[0]; R.noticesNames = ['V8', 'Skia', 'Alegreya Sans', 'Grenze Gotisch', 'winit', 'Apache License', 'SIL OPEN FONT LICENSE'].filter((x) => n.includes(x));
      R.showNotices = KHost.showNotices();
      R.state = U.state(); R.result = U.result; R.last = U.last();
      R.downloadFirst = await U.download(); R.installFirst = await U.install(); U.cancel();
    } else if (mode === 'check') {
      const a = U.check(true), b = U.check(true); R.singleFlight = a === b; R.phaseWhileChecking = U.state().phase;
      R.first = await a; R.phaseAfter = U.state().phase;
      R.again = await U.check(false);        // inside a minute: the kept answer, no request
      R.forced = await U.check(true);        // a request with If-None-Match; 304 gives the kept answer
      R.last = U.last();
    } else if (mode === 'fail') {
      R.first = await U.check(true); R.state = U.state();
      R.again = await U.check(false);
      R.forced = await U.check(true);        // while the server asked to be left alone this must not send a request
    } else if (mode === 'download' || mode === 'cancel') {
      R.check = await U.check(true);
      const seen = [], phases = new Set(), t0 = performance.now(); let canceled = false;
      const watch = setInterval(() => phases.add(U.state().phase), 5);
      const a = U.download((got, total) => { seen.push([Math.round(performance.now() - t0), got, total]); phases.add(U.state().phase); if (mode === 'cancel' && !canceled && got > 0) { canceled = true; U.cancel(); } });
      const b = U.download(); R.joined = a === b;
      R.download = await a; clearInterval(watch);
      R.progressCalls = seen.length; R.progressFirst = seen[0]; R.progressLast = seen[seen.length - 1];
      R.fastestGapMs = seen.length > 2 ? Math.min(...seen.slice(1, -1).map((x, i) => x[0] - seen[i][0])) : null;
      R.phases = [...phases]; R.state = U.state(); R.ms = Math.round(performance.now() - t0);
      if (mode === 'cancel') { try { KTest.read(KHost.dataDir + '\\update\\Kindlemark-' + R.check.latest + '.exe.part'); R.partFile = 'still there'; } catch (e) { R.partFile = /cannot find/.test(String(e)) ? 'gone' : String(e); } }
      R.again = await U.download();          // ready: answers at once; failed or canceled: tries again
      R.stateAgain = U.state();
    } else if (mode === 'install') {
      if (U.result) {                        // the second start, after the swap
        R.result = U.result; R.state = U.state();
        KTest.write(out, JSON.stringify(R, null, 1));
        await KTest.sleep(12500);            // ten seconds into a healthy run the leftovers go
        R.waited = true; done();
        return;
      }
      R.check = await U.check(true); R.download = await U.download(); R.stateBefore = U.state();
      KTest.write(out + '.before.json', JSON.stringify(R, null, 1));
      R.install = await U.install();         // does not come back when it works
    } else if (mode === 'facts') {
      R.files = KTest.args.slice(2).map((p) => Object.assign({ path: p }, KTest.fileFacts(p)));
    } else R.error = 'unknown mode';
  } catch (e) { R.error = String((e && e.stack) || e); }
  done(R.error ? 1 : 0);
})();
