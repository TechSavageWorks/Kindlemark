// The Windows app's own screens: full screen, quit, about and updates. It runs only inside the app (KHost), after
// the game's page code, and draws everything with the game's own sheet, panels and buttons.
// Updates follow one rule: nothing is ever downloaded or installed unless the player presses the button for it.
(() => {
  const H = globalThis.KHost, K = globalThis.K; if (!H || !H.native || !K || !K.ui) return;
  const U = H.update || null, REPO = 'https://github.com/TechSavageWorks/Kindlemark';
  const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const mb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'), ver = (U && U.current) || H.version || '';
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m === 1 ? 'a minute ago' : m < 60 ? m + ' minutes ago' : 'more than an hour ago'; };
  const glyph = {
    down: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3.6v8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.9 10.4h10.2L10 16.6z" fill="currentColor"/></svg>',
    tick: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.4 10.6l3.7 3.8L15.6 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bang: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4.4v6.6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="10" cy="15" r="1.5" fill="currentColor"/></svg>',
  };

  // ---------- what is known ----------
  let known = null;    // the last answer about the latest release: { latest, newer, notes, url, asset, at }
  let fail = null;     // the last check that did not work: { error, offline, at, wait }
  let busy = '';       // '', 'checking', 'downloading', 'verifying' or 'installing'
  let ready = false, bad = '', got = 0, total = 0, lastAt = Date.now(), told = '', copied = '';
  let later = store.get('kindlemark.update.later') || '', auto = store.get('kindlemark.update.auto') !== '0', done = (U && U.result) || null;
  const fresh = () => known && known.newer ? known.latest : '';

  // Release notes are somebody else's text: everything is escaped first, and only bullets, bold, inline code and
  // headings are given a look.
  function notes(text) {
    const out = [];
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const l = raw.trim(); if (!l) continue;
      const e = esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<span class="code">$1</span>'), h = /^#{1,6}\s+(.*)$/.exec(e), b = /^[-*]\s+(.*)$/.exec(e);
      out.push(h ? { head: true, html: `<div class="h">${h[1]}</div>` } : { html: b ? `<div class="li"><span>•</span><span>${b[1]}</span></div>` : `<p>${e}</p>`, plain: l.replace(/^[-*]\s+/, '').replace(/[*`]/g, '') });
    }
    return out;
  }
  const tags = () => (fresh() ? `<span class="vtag">${esc(ver)}</span><span class="mute">→</span><span class="vtag new">${esc(known.latest)}</span>${known.asset ? `<span class="vtag size">${mb(known.asset.size)}</span>` : ''}`
    : done && !done.failed ? `<span class="vtag">${esc(done.from)}</span><span class="mute">→</span><span class="vtag new">${esc(ver)}</span>` : `<span class="vtag">Installed ${esc(ver)}</span>`);
  function whatsNew(max) {
    if (!fresh() || !known.notes) return '';
    const all = notes(known.notes); let n = 0, cut = all.length; if (max) for (let i = 0; i < all.length; i++) if (!all[i].head && ++n > max) { cut = i; break; }
    return `<div class="unotes"><div class="vtags"><b>What's new</b>${tags()}</div>${all.slice(0, cut).map((x) => x.html).join('')}${cut < all.length ? `<details data-k="notes"><summary>All release notes</summary>${all.slice(cut).map((x) => x.html).join('')}</details>` : ''}</div>`;
  }

  // ---------- one card, drawn the same way in the corner notice, on the About page and in the install sheet ----------
  function view() {
    if (busy === 'installing') return { icon: 'down', rock: true, title: 'Installing update', say: 'Kindlemark will close and open again in a moment.' };
    if (busy === 'downloading') return { icon: 'down', title: 'Downloading update', say: 'You can keep playing while it downloads.', bar: true };
    if (busy === 'verifying') return { cls: 'ok', icon: 'tick', title: 'Verifying update', say: 'Checking the download against the release.', bar: true };
    if (done && done.failed) return { cls: 'err', icon: 'bang', title: 'Update needs attention', say: `The update could not be installed: ${done.failed} Kindlemark is still version ${ver} and nothing was lost.`, acts: ['dismiss'] };
    if (ready) return { cls: 'ok', icon: 'tick', title: 'Ready to install', say: 'Review it and restart when it suits you. Your game is saved.', acts: ['review', 'later'] };
    if (bad) return { cls: 'err', icon: 'bang', title: 'Update needs attention', say: bad, acts: ['retry', 'later'] };
    if (busy === 'checking') return { icon: 'down', rock: true, title: 'Checking for updates', say: 'Asking for the latest release.' };
    if (fresh()) return known.asset ? { icon: 'down', title: 'Update available', say: 'Nothing is downloaded or installed until you choose to.', acts: ['download', 'later'] }
      : { icon: 'down', title: 'Update available', say: 'This release has no file the app can check, so get it from the release page.', acts: ['page', 'later'] };
    if (done) return { cls: 'ok', icon: 'tick', title: 'Kindlemark was updated', say: 'Your saved game and settings were kept.', acts: ['dismiss'] };
    if (fail && (!known || fail.at >= known.at)) return { cls: 'err', icon: 'bang', title: 'Update needs attention', say: (fail.offline ? 'The release list could not be reached, so it is not known whether there is an update.' : `The check for updates did not work: ${fail.error}`) + (fail.wait ? ` Try again in ${Math.ceil(fail.wait / 60)} min.` : ''), acts: ['again'] };
    if (known) return { cls: 'ok', icon: 'tick', title: 'You are up to date', say: `Checked ${ago(known.at)}.` };
    return { icon: 'down', title: 'Updates', say: auto ? 'Not checked yet.' : 'Automatic checks are off.' };
  }
  const BTN = {
    download: '<button class="go" data-u="download">Download update</button>', retry: '<button class="go" data-u="download">Retry download</button>', review: '<button class="go" data-u="review">Review and restart</button>',
    page: '<button class="go" data-u="page">Open the release page</button>', again: '<button data-u="check">Check again</button>', dismiss: '<button data-u="dismiss">Close</button>',
  };
  function card(where) {
    const v = view(), pct = total ? Math.min(100, Math.floor((got / total) * 100)) : 0, first = where === 'notice' && fresh() && !v.bar ? notes(known.notes).find((x) => !x.head) : null;
    const acts = (v.acts || []).map((a) => (a === 'later' ? `<button class="quiet" data-u="later">${where === 'notice' ? 'Later' : 'Not now'}</button>` : BTN[a])).join('') + (where === 'notice' && !(v.acts || []).includes('dismiss') ? '<button class="quiet" data-u="about">Details</button>' : '');
    return `<div class="upd ${v.cls || ''}"><div class="uh"><div class="tile${v.rock ? ' rock' : ''}">${glyph[v.icon]}</div><div><div class="kick">Kindlemark</div><div class="state" role="status">${v.title}</div></div></div>
      <div class="say">${esc(v.say)}</div><div class="vtags">${tags()}</div>${first ? `<div class="usum">${esc(first.plain.length > 64 ? first.plain.slice(0, 62) + '…' : first.plain)}</div>` : ''}
      ${v.bar ? `<div class="ulabel"><span>${busy === 'verifying' ? 'Verifying download' : `${mb(got)} of ${total ? mb(total) : '…'}`}</span><b>${pct}%</b></div><div class="ubar" role="progressbar" aria-label="Download progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${got}"><i style="width:${pct}%"></i></div><div class="usafe">Checked against the release's SHA-256 digest before it can be installed.</div>` : ''}
      ${acts ? `<div class="row">${acts}</div>` : ''}</div>`;
  }
  const about = () => `<div id="updsec"><div class="row uhead"><h3>App updates</h3><button data-u="check"${busy || !U ? ' disabled' : ''}>Check for updates</button></div>
    ${U ? card('section') : '<p class="mute">This copy cannot check for updates.</p>'}${whatsNew(4)}
    <div class="row"><button data-u="auto" aria-pressed="${auto}" title="When on, Kindlemark asks for the latest release when it starts and now and then while it is open. It never downloads or installs by itself.">Check automatically: ${auto ? 'on' : 'off'}</button><button class="quiet" data-u="history">Release history</button></div>
    <details data-k="info"><summary>Update information</summary><p class="mute">Last check: ${known || fail ? ago(Math.max(known ? known.at : 0, fail ? fail.at : 0)) + (fail && (!known || fail.at >= known.at) ? ', which did not work' : '') : 'not yet'}. ${auto ? 'Kindlemark checks when it starts, every five minutes while you play, and when you come back to it.' : 'Automatic checks are off.'}</p><p class="mute">Before an update can be installed, the app checks the download's size and SHA-256 digest against the release, that it really is Kindlemark at the expected version, and that it is signed by the same publisher. The version you have now is kept as a backup.</p></details></div>
    <h3>About</h3><p>Kindlemark ${esc(ver)}. An original paper-craft strategy game.</p><p class="mute">Built with the V8 and Skia libraries and the typefaces Alegreya Sans and Grenze Gotisch. Their licenses come with the app.</p>
    <div class="row"><button data-u="notices">License notices</button><button data-u="site">Kindlemark on GitHub</button>${H.logPath ? '<button data-u="logs">Show the log file</button>' : ''}</div>
    ${H.dataDir ? `<p class="mute">Saved game and settings are kept in:</p><div class="row"><button class="quiet upath" data-u="copy" data-v="${esc(H.dataDir)}" title="Click to copy">${esc(H.dataDir)}</button><span class="mute" id="updcopied">${copied === H.dataDir ? 'Copied' : ''}</span></div>` : ''}`;
  const review = () => `<div id="upddlg" class="upd"><p>Review the update before restarting.</p>${whatsNew(0)}
    <div class="usure">${['Kindlemark closes, installs the checked update and opens again.', 'Your game is saved after every action and will be waiting on the title screen.', 'Your settings and saved game stay where they are, and the version you have now is kept as a backup.'].map((t) => `<div><i>${glyph.tick}</i><span>${t}</span></div>`).join('')}</div>
    <p class="mute">Close any other copy of Kindlemark first.</p><p class="ualert" role="alert" id="updalert"${bad ? '' : ' hidden'}>${esc(bad)}</p>
    <div class="row"><button data-u="about"${busy ? ' disabled' : ''}>Cancel</button><button class="go" data-u="install"${busy ? ' disabled' : ''}>${busy === 'installing' ? 'Installing…' : 'Install and restart'}</button></div></div>`;

  // ---------- drawing again without disturbing what the player is doing ----------
  let box = null;
  function render() {
    const act = document.activeElement, focus = act && act.dataset && act.dataset.u && act.closest && act.closest('#update,#updsec,#upddlg') ? [act.closest('#update,#updsec,#upddlg').id, act.dataset.u] : null;
    const open = [...document.querySelectorAll('details[data-k]')].filter((d) => d.open).map((d) => d.dataset.k), body = $('sheet').querySelector('.body'), top = body.scrollTop;
    if (box) { const show = !!U && busy !== 'installing' && !$('title').hidden && !!(done || busy === 'downloading' || busy === 'verifying' || (fresh() && fresh() !== later)); if (show) box.innerHTML = card('notice'); box.hidden = !show; }
    const sec = $('updsec'), dlg = $('upddlg'); if (sec) body.innerHTML = about(); else if (dlg) body.innerHTML = review();
    for (const d of document.querySelectorAll('details[data-k]')) if (open.includes(d.dataset.k)) d.open = true;
    if (sec || dlg) body.scrollTop = top;
    if (focus) { const el = $(focus[0]) && $(focus[0]).querySelector(`[data-u="${focus[1]}"]`); if (el && !el.disabled) el.focus(); }
  }
  // while a download runs only the numbers and the bar change, so nothing else moves
  function tick() {
    const pct = total ? Math.min(100, Math.floor((got / total) * 100)) : 0;
    for (const b of document.querySelectorAll('.ubar')) { b.setAttribute('aria-valuenow', got); b.setAttribute('aria-valuemax', total); b.firstChild.style.width = pct + '%'; const l = b.previousElementSibling; if (l && l.className === 'ulabel') { l.firstChild.textContent = `${mb(got)} of ${total ? mb(total) : '…'}`; l.lastChild.textContent = pct + '%'; } }
  }
  function slip(text, fn) {   // a note pinned with the game's other notes
    const b = document.createElement('button'); b.className = 'good'; b.textContent = text; b.append(Object.assign(document.createElement('i'), { className: 'tack' })); b.onclick = () => { b.remove(); fn(); };
    $('notes').prepend(b); setTimeout(() => b.remove(), 14000);
  }
  function tell() { const v = fresh(); if (v && v !== later && v !== told && !$('hud').hidden && !ready && !busy) { told = v; slip(`Kindlemark ${v} is out. Click to see what is new.`, showAbout); } }

  // ---------- doing things ----------
  async function check(manual) {
    if (!U || busy || (!manual && !auto)) return; if (!manual && fail && fail.wait && Date.now() < fail.at + fail.wait * 1000) return;
    lastAt = Date.now(); if (manual) { busy = 'checking'; render(); }
    let r; try { r = await U.check(!!manual); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (busy === 'checking') busy = '';
    if (r && r.ok) { known = Object.assign({}, r, { at: Date.now() }); fail = null; const s = U.state ? U.state() : null; ready = !!(r.newer && s && s.phase === 'ready' && s.version === r.latest); if (!r.newer) bad = ''; }
    else fail = { error: (r && r.error) || 'There was no answer.', offline: !!(r && r.offline), wait: (r && r.retryAfter) || 0, at: Date.now() };
    render(); tell();
  }
  async function download() {
    if (!U || busy || !fresh()) return; busy = 'downloading'; bad = ''; ready = false; got = 0; total = (known.asset && known.asset.size) || 0; render();
    let r; try { r = await U.download((a, b) => { got = a; total = b || total; if (busy === 'downloading' && total && a >= total) { busy = 'verifying'; render(); } else tick(); }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    busy = ''; if (r && r.ok) ready = true; else bad = `The download did not pass: ${(r && r.error) || 'no reason was given.'}`; render();
  }
  async function install() {
    if (!U || busy || !ready) return; busy = 'installing'; bad = ''; K.ui.save(); render();
    let r; try { r = await U.install(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    busy = ''; bad = `The update was not installed: ${(r && r.error) || 'no reason was given.'}`; render();   // install only comes back when it was refused
  }
  function click(e) {
    const b = e.target.closest && e.target.closest('[data-u]'); if (!b || b.disabled) return; const u = b.dataset.u;
    if (u === 'check') check(true); if (u === 'download') download(); if (u === 'install') install();
    if (u === 'review') { bad = ''; showSheet(`Install Kindlemark ${known.latest}?`, review()); }
    if (u === 'about') showAbout();
    if (u === 'later') { later = fresh(); store.set('kindlemark.update.later', later); render(); }
    if (u === 'dismiss') { done = null; render(); }
    if (u === 'auto') { auto = !auto; store.set('kindlemark.update.auto', auto ? '1' : '0'); render(); if (auto) check(false); }
    if (u === 'page') H.openExternal((known && known.url) || REPO + '/releases/latest'); if (u === 'history') H.openExternal(REPO + '/releases'); if (u === 'site') H.openExternal(REPO);
    if (u === 'notices') (H.showNotices ? H.showNotices() : H.openExternal(REPO + '/blob/main/native/THIRD-PARTY-NOTICES.txt'));
    if (u === 'logs' && H.openPath) H.openPath(H.logPath);
    if (u === 'copy') { const v = b.dataset.v; const put = (n) => { try { H.setClipboardText(v); copied = v; const c = $('updcopied'); if (c) c.textContent = 'Copied'; setTimeout(() => { copied = ''; const d = $('updcopied'); if (d) d.textContent = ''; }, 2500); } catch (err) { if (n) setTimeout(() => put(n - 1), 120); } }; put(3); }
  }
  function showSheet(title, html) { const body = K.ui.show(title, html); body.onclick = click; }
  function showAbout() { later = later === fresh() ? '' : later; showSheet('About and updates', about()); }

  // ---------- where the game lets the app in: its Menu, and the title screen ----------
  K.app = {
    saved: 'The game saves itself on this computer after every action.',
    menu: () => `<button data-m="app-full">Full screen: ${H.isFullscreen() ? 'on' : 'off'}</button><button data-m="app-about">About and updates</button><button data-m="app-quit">Quit Kindlemark</button>`,
    click(m, again) { if (m === 'app-full') { H.setFullscreen(!H.isFullscreen()); setTimeout(again, 150); } if (m === 'app-about') showAbout(); if (m === 'app-quit') quit(); },
    about: showAbout, check, state: () => ({ known, fail, busy, ready, bad, later, auto, done }),
  };
  function quit() { K.ui.save(); H.quit(0); }
  const row = document.createElement('div'); row.id = 'appbar'; row.innerHTML = '<button data-app="full">Full screen</button><button data-app="about">About and updates</button><button data-app="quit">Quit</button>';   // the title screen's corner
  row.onclick = (e) => { const a = e.target.closest && e.target.closest('[data-app]'); if (!a) return; if (a.dataset.app === 'full') H.setFullscreen(!H.isFullscreen()); if (a.dataset.app === 'about') showAbout(); if (a.dataset.app === 'quit') quit(); };
  document.body.append(row);
  let onTitle = null, away = false; const watch = () => { const t = !$('title').hidden; if (t !== onTitle) { onTitle = t; row.hidden = !t; render(); tell(); } if (U && auto && !busy && !away && Date.now() - lastAt >= 5 * 60000) check(false); setTimeout(watch, 400); };
  watch();
  if (U) {
    box = document.createElement('div'); box.id = 'update'; box.className = 'panel'; box.hidden = true; box.onclick = click; document.body.append(box);
    addEventListener('focus', () => { away = false; if (Date.now() - lastAt >= 2 * 60000) check(false); }); addEventListener('blur', () => { away = true; });
    setTimeout(() => check(false), 1500);
    if (done) render();
  }
})();
