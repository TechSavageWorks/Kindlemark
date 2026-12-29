// Kindlemark: panels, menus, keyboard and saving.
(function () {
  const $ = (id) => document.getElementById(id), B = K.board, A = K.art, KEY = 'kindlemark.save';
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
  const T = (n) => `${n} turn${n === 1 ? '' : 's'}`, Y = ['harvest', 'labor', 'insight', 'embers'], mvs = (v) => n1(v / K.MV), n1 = (v) => (Math.round(v * 10) / 10).toString(), sign = (v) => (v >= 0 ? '+' : '') + n1(v);
  let S = null, me = 0, sel = null, town = null, pickF = 0, asked = null;
  const unit = () => (sel == null ? null : K.unit(sel)), P = () => S.players[me];
  const mineU = () => S.units.filter((u) => u.p === me), mineC = () => S.cities.filter((c) => c.p === me);

  const ICON = {
    harvest: '<path d="M10 18V7" stroke="#4f8a35" stroke-width="2"/><path d="M10 9C4 9 3 5 3 2c5 0 7 3 7 7zM10 13c6 0 7-4 7-7-5 0-7 3-7 7z" fill="#7fce5a"/>',
    labor: '<path d="M9 8l3 10" stroke="#8a5b36" stroke-width="3" stroke-linecap="round"/><path d="M3 7l10-5 3 5-10 4z" fill="#e8895a"/>',
    insight: '<path d="M10 1l6 7-6 11-6-11z" fill="#5cc6e8"/><path d="M10 1l2 7-2 11-6-11z" fill="#c4f0fb"/>',
    embers: '<path d="M10 1c1 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 2 4 1-2 2-4 1-8z" fill="#f08a2c"/><path d="M10 10c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z" fill="#ffe08d"/>',
    cheer: '<circle cx="10" cy="10" r="8" fill="#ffc04d"/><circle cx="7" cy="8" r="1.300" fill="#5a3a10"/><circle cx="13" cy="8" r="1.300" fill="#5a3a10"/><path d="M6 12q4 4 8 0" stroke="#5a3a10" stroke-width="1.600" fill="none" stroke-linecap="round"/>',
    light: '<circle cx="10" cy="10" r="4.500" fill="#ffc04d"/><path d="M10 1v3M10 16v3M1 10h3M16 10h3M4 4l2 2M14 14l2 2M16 4l-2 2M6 14l-2 2" stroke="#ffc04d" stroke-width="2" stroke-linecap="round"/>',
  };
  const ic = (k) => `<svg class="ic" viewBox="0 0 20 20" fill="none" aria-hidden="true">${ICON[k]}</svg>`;

  // ---------- sound: short soft notes made on the spot ----------
  // Everything plays through one volume control and a limiter, so the notes are loud enough to hear on small
  // speakers and never clip. A browser only lets a page make sound after a click or key, so the first of either wakes it.
  let ctx = null, out = null, mute = store.get('kindlemark.mute') === '1', autoEnd = store.get('kindlemark.autoend') !== '0', endT = 0, soundErr = '';
  const audio = () => {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 3.4; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.12; out.connect(lim); lim.connect(ctx.destination); }
    if (ctx.state !== 'running') ctx.resume().catch((e) => { soundErr = String(e.message || e); });
    return ctx;
  };
  const sound = (fn) => { if (mute) return; try { fn(audio()); soundErr = ''; } catch (e) { soundErr = String(e.message || e); } };
  const tone = (...notes) => sound((ctx) => notes.forEach(([f, at = 0, len = 0.16, type = 'sine', vol = 0.05]) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03); }));
  // paper tearing: a short rush of noise whose pitch climbs as the rip opens, with a few crackles in it
  const rustle = (len = 0.45, vol = 0.05) => sound((ctx) => { const n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let grit = 1; for (let i = 0; i < n; i++) { if (i % 140 === 0) grit = 0.35 + Math.random() * 0.9; d[i] = (Math.random() * 2 - 1) * grit; } const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; src.buffer = buf; band.type = 'bandpass'; band.Q.value = 0.9; band.frequency.setValueAtTime(1400, t); band.frequency.exponentialRampToValueAtTime(5200, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + len); src.connect(band); band.connect(g); g.connect(out); src.start(t); });
  const SND = { tear: (n) => rustle(Math.min(0.8, 0.3 + n * 0.03), Math.min(0.09, 0.045 + n * 0.003)), move: () => tone([392, 0, 0.09, 'triangle', 0.05]), fight: () => tone([130, 0, 0.16, 'sawtooth', 0.045], [82, 0.05, 0.22, 'square', 0.03]), tech: () => tone([523], [659, 0.1], [880, 0.2, 0.4]), town: () => tone([392, 0, 0.3], [494, 0.08, 0.3], [587, 0.16, 0.5]), turn: () => tone([330, 0, 0.14, 'sine', 0.04], [440, 0.07, 0.16, 'sine', 0.03]), fanfare: () => tone([392, 0, 0.22], [523, 0.12, 0.22], [659, 0.24, 0.24], [784, 0.36, 0.3], [1047, 0.5, 0.7, 'sine', 0.045]), stamp: () => { tone([96, 0, 0.2, 'sine', 0.1], [62, 0.015, 0.26, 'triangle', 0.07]); rustle(0.12, 0.05); }, bad: () => tone([220, 0, 0.2, 'triangle'], [165, 0.13, 0.3, 'triangle']) };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, () => { sound(() => {}); K.music.wake(audio); }, { capture: true, passive: true });
  K.snd = { state: () => (mute ? 'off' : ctx ? ctx.state : 'asleep'), out: () => out, err: () => soundErr, play: (k) => SND[k]?.(3) };

  // ---------- theme ----------
  // The panels use the map's own paper grain, fainter, and fainter still on dark paper where it shows more.
  const grains = {}; try { const src = K.art.grain(true); for (const [k, a] of [['light', 0.6], ['dark', 0.36]]) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.globalAlpha = a; x.drawImage(src, 0, 0); grains[k] = `url(${c.toDataURL()})`; } } catch (e) { /* plain paper */ }
  // Every button is a strip torn from a sheet. Its long sides were torn along a fold, so they are nearly straight. Its
  // short ends are ragged, and the pale core of the paper shows there, where the colored face came away first.
  // --tear is the outline of the whole strip and --face the colored part; style.css clips two layers with them.
  function tear(b) {
    const w = b.offsetWidth, h = b.offsetHeight; if (w < 14 || h < 14) return;
    let s = w * 73 + h * 151; for (const ch of b.dataset.t || b.dataset.open || b.dataset.tech || b.id || b.textContent.trim().slice(0, 14)) s = (s * 31 + ch.charCodeAt(0)) | 0;
    if (b._tear === s) return; b._tear = s;
    const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const side = () => { const o = []; let v = r() * 1.2; for (let x = 9; x <= w - 9; x += 7 + r() * 7) { v = Math.max(0, Math.min(1.7, v + (r() - 0.5) * 0.9)); o.push([x, v]); } return o; };
    const end = () => { const o = [], tilt = (r() - 0.5) * 4.5; let d = 2 + r() * 2; for (let y = 1; y < h - 0.5; y += 2.3 + r() * 1.9) { d = Math.max(0.4, Math.min(6, d + (r() - 0.5) * 3.6)); o.push([y, Math.max(0.3, Math.min(7, d + tilt * (y / h - 0.5))), 1.1 + r() * 2.7]); } return o; };
    const top = side(), low = side().reverse(), right = end(), left = end().reverse();
    const cut = (k) => 'polygon(' + [...top, ...right.map(([y, d, e]) => [w - d - e * k, y]), ...low.map(([x, v]) => [x, h - v]), ...left.map(([y, d, e]) => [d + e * k, y])].map(([x, y]) => `${Math.round(x * 10) / 10}px ${Math.round(y * 10) / 10}px`).join(',') + ')';
    b.style.setProperty('--tear', cut(0)); b.style.setProperty('--face', cut(1));
  }
  K.tear = tear;
  if (window.ResizeObserver) {
    const sized = new ResizeObserver((l) => { for (const e of l) tear(e.target); }), watch = (n) => { if (n.nodeType !== 1) return; if (n.tagName === 'BUTTON') sized.observe(n); for (const b of n.querySelectorAll('button')) sized.observe(b); };
    new MutationObserver((l) => { for (const m of l) m.addedNodes.forEach(watch); }).observe(document.body, { childList: true, subtree: true }); watch(document.body);
  }
  try { const f = K.art.felt(), c = document.createElement('canvas'); c.width = f.width; c.height = f.height; const x = c.getContext('2d'); x.globalAlpha = 0.5; x.drawImage(f, 0, 0); document.documentElement.style.setProperty('--felt', `url(${c.toDataURL()})`); } catch (e) { /* plain wells without it */ }
  const theme = (t) => { document.documentElement.dataset.ui = t; if (grains[t]) document.documentElement.style.setProperty('--grain', grains[t]); store.set('kindlemark.theme', t); };
  A.grid = store.get('kindlemark.grid') !== '0';
  theme(store.get('kindlemark.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  // ---------- title ----------
  function scene() {
    const c = $('scene'), w = (c.width = innerWidth * 1.5), h = (c.height = innerHeight * 1.5), g = c.getContext('2d');
    const old = K.get(), demo = K.newGame({ faction: pickF, rivals: 1, size: 'small', seed: 12, spectate: true });
    for (let k = 0; k < 45 && !demo.over; k++) K.endTurn();
    const s = A.size(), z = Math.max(w / (s.w * 0.62), h / (s.h * 0.8)), cap = demo.cities.find((x) => x.p === 0) || demo.cities[0], p = A.top(cap.x);
    const cx = Math.max(w * 0.68 / z, Math.min(s.w - w * 0.32 / z, p.x)), cy = Math.max(h * 0.5 / z, Math.min(s.h - h * 0.5 / z, p.y));
    g.setTransform(z, 0, 0, z, w * 0.68 - cx * z, h * 0.5 - cy * z);
    A.terrain(g); const every = () => true; A.sea(g, 0, every); A.flow(g, 0, every); A.grove(g, 0, every, 'title'); const see = K.look(0), seen = demo.players[0].seen;
    if (K.fog.ok) { K.fog.mask(seen, see, true); const f = K.fog.draw(w, h, cx - (w * 0.18) / z, cy, z, 40000); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(f, 0, 0, w, h); g.restore(); }
    else { const m = document.createElement('canvas'), mx = m.getContext('2d'); m.width = s.w * 0.3; m.height = s.h * 0.3; mx.setTransform(0.3, 0, 0, 0.3, 0, 0); A.mist(mx, see, seen); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, s.w, s.h); seen.forEach((v, i) => v || A.puff(g, i, 0)); }
    for (const c of demo.cities) if (demo.players[0].seen[c.x]) { const q = A.top(c.x); A.town(g, c, q.x, q.y, 0); }
    for (const u of demo.units) if (demo.players[0].seen[u.x] && !K.cityAt(u.x)) { const q = A.top(u.x); g.save(); g.translate(q.x, q.y + 8); A.stamp(g, u.ty, u.p, 0); g.restore(); }
    if (old) K.load(old);
  }
  function peoples() {
    $('peoples').querySelectorAll('button').forEach((b) => b.remove());
    $('peoples').insertAdjacentHTML('beforeend', K.FACTIONS.map((f, i) => `<button type="button" data-f="${i}" style="--c:${f.color}" class="${i === pickF ? 'on' : ''}" aria-pressed="${i === pickF}">${f.name}<small>${f.trait}. ${f.blurb} Starts with ${[f.start.tech && K.TECHS[f.start.tech].name, ...(f.start.units || []).map((t) => `a second ${K.UNITS[t].name}`), f.start.embers && `${f.start.embers} more embers`].filter(Boolean).join(' and ')}. Theirs alone: the ${own(f).map((o) => o.name).join(' and the ')}.</small></button>`).join(''));
  }
  { const k = K.FACTIONS.findIndex((f) => f.key === store.get('kindlemark.people')); if (k >= 0) pickF = k; }   // the people led last time
  $('peoples').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { pickF = +b.dataset.f; store.set('kindlemark.people', K.FACTIONS[pickF].key); peoples(); } };
  // The world settings on the title card. They are remembered for next time.
  const WKEY = 'kindlemark.world';
  { let was = {}; try { was = JSON.parse(store.get(WKEY) || '{}'); } catch (e) { was = {}; }
    $('world').innerHTML = Object.keys(K.WORLD).map((k) => { const w = K.WORLD[k], v = [0, 1, 2].includes(was[k]) ? was[k] : 1; return `<label title="${w.d}">${w.name}<select id="w-${k}">${w.opts.map((o, n) => `<option value="${n}" ${n === v ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`; }).join('');
    const say = () => { const odd = Object.keys(K.WORLD).filter((k) => +$('w-' + k).value !== 1); $('shape').querySelector('summary').textContent = odd.length ? `Shape the world: ${odd.map((k) => K.WORLD[k].opts[+$('w-' + k).value].toLowerCase()).join(', ')}` : 'Shape the world'; };
    $('world').onchange = say; say(); }
  // Challenge and rivals on the title card: the level is explained under it, and a small world has room for fewer rivals.
  { const lv = $('level'), rv = $('rivals'), sz = $('size'), keep = (k) => store.get('kindlemark.' + k);
    lv.innerHTML = Object.keys(K.LEVELS).map((k) => `<option value="${k}">${K.LEVELS[k].name}</option>`).join(''); lv.value = K.LEVELS[keep('level')] ? keep('level') : 'steady';
    if (K.SIZES[keep('size')]) sz.value = keep('size');
    const fit = () => { const max = K.RIVALS[sz.value], was = +rv.value || +keep('rivals') || 3; rv.innerHTML = Array.from({ length: max }, (_, k) => `<option>${k + 1}</option>`).join(''); rv.value = Math.min(max, was); $('levelsay').textContent = K.LEVELS[lv.value].d; };
    lv.onchange = sz.onchange = fit; fit(); }
  function showTitle() { K.music.mood('title'); S = null; foundQ.length = 0; $('hud').hidden = true; $('title').hidden = false; $('resume').hidden = !store.get(KEY); peoples(); scene(); }
  $('begin').onclick = () => {
    const go = () => { const typed = parseInt($('seed').value, 10), world = Object.fromEntries(Object.keys(K.WORLD).map((k) => [k, +$('w-' + k).value])); store.set(WKEY, JSON.stringify(world)); for (const k of ['level', 'rivals', 'size']) store.set('kindlemark.' + k, $(k).value); K.newGame({ faction: pickF, rivals: +$('rivals').value, size: $('size').value, level: $('level').value, seed: Number.isFinite(typed) ? typed | 0 : (Math.random() * 2 ** 31) | 0, world }); enter(); note('Your founders are ready. Settle where they stand, or look for better land.', mineU()[0].x); foundQ.push({ chapter: 0 }); reveal(); };
    if (store.get(KEY)) ask('Start a new world?', 'This replaces your saved game.', 'Replace saved game', go); else go();
  };
  $('lore').onclick = () => pages.story();
  $('resume').onclick = () => { try { K.load(JSON.parse(store.get(KEY))); enter(); } catch { store.del(KEY); $('resume').hidden = true; ask('That save could not be read', 'It has been cleared. Start a new world instead.', 'OK', () => {}); } };
  function enter() {
    S = K.get(); me = S.players.find((p) => p.human).id; sel = town = asked = null; $('title').hidden = true; $('hud').hidden = false; $('notes').innerHTML = '';
    B.start(me); B.cam.z = innerWidth < 720 ? 0.9 : 1.15; const at = mineC()[0]?.x ?? mineU()[0]?.x ?? 0; B.goto(at, true);
    if (!mineC().length) pick(mineU()[0]); else next(false); draw(); save();
  }
  let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => S && (S.over ? store.del(KEY) : store.set(KEY, JSON.stringify(S))), 250); };

  // ---------- events from the engine ----------
  function note(msg, x, tone = '') {
    const b = document.createElement('button'); b.className = tone; b.textContent = msg; b.append(Object.assign(document.createElement('i'), { className: 'tack' })); if (x != null) b.onclick = () => B.goto(x);
    $('notes').prepend(b); while ($('notes').children.length > (innerWidth < 720 ? 2 : 6)) $('notes').lastChild.remove(); setTimeout(() => b.remove(), 9000);
  }
  K.emit = (k, e) => {
    if (!S) return;
    if (k === 'log' && e.p === me) { note(e.msg, e.x, e.tone); if (e.tone === 'bad') { halt = true; SND.bad(); } else if (/founded|captured/.test(e.msg)) SND.town(); }
    if (k === 'move' && e.u.p === me) SND.move();
    if (k === 'move' && [e.from, ...e.route].some(B.visible)) B.moved(e.u, e.from, e.route);
    if (k === 'fight' && (e.u.p === me || K.cityAt(e.to)?.p === me || S.units.some((v) => v.x === e.to && v.p === me))) halt = true;
    if (k === 'fight' && (B.visible(e.to) || B.visible(e.u.x))) { SND.fight(); B.fight(e, e.u.x); B.float(e.to, '-' + e.deal, '#ffd56b'); if (e.take) B.float(e.u.x, '-' + e.take, '#ff8a70'); }
    if (k === 'wreck' && B.visible(e.x)) { SND.fight(); B.float(e.x, 'Wrecked', '#ff8a70'); if (S.own[e.x] != null && K.city(S.own[e.x])?.p === me) halt = true; }
    if (k === 'tech' && e.p === me) { asked = null; if ($('title').hidden) { foundQ.push(e.t); setTimeout(reveal, 420); } }
    if (k === 'page' && e.p === me && $('title').hidden) { foundQ.push({ page: e.n - 1 }); setTimeout(reveal, 420); }
    if (k === 'over') setTimeout(finale, 500);
  };

  // ---------- selection ----------
  function pick(u) { clearTimeout(endT); endT = 0; town = null; sel = u ? u.id : null; if (u && u.mv > 0 && !u.job) u.go = null; draw(); }
  function openTown(c) { clearTimeout(endT); endT = 0; if (town == null) tPend = !!todo(); sel = null; town = c.id; B.goto(c.x, false, innerWidth > 720 ? 200 : 0, innerWidth > 720 ? 0 : innerHeight * 0.22); draw(); }   // the panel covers the right side, or the lower part of a phone: keep the town clear of it
  function act(fn) { if (!S || S.over) return; fn(); B.refresh(); const u = unit(); if (!u) sel = null; draw(); save(); if (u && u.mv <= 0 && !town) setTimeout(() => sel === u.id && u.mv <= 0 && next(false, true), 450); soon(); }
  // The turn ends by itself whenever nothing is waiting for a decision: after the last unit gets its orders, after
  // the last choice of research or of a town's work, and on a turn that opens with nothing to decide. Any click, key or
  // scroll holds the turn until the player ends it or gives another order, and bad news holds it too.
  const quiet = () => autoEnd && S && !S.over && town == null && !sheet.open && $('title').hidden && !todo();
  function soon(wait = 1000) { clearTimeout(endT); endT = 0; if (!quiet()) return; $('end').textContent = 'Ending turn…'; endT = setTimeout(() => { endT = 0; if (quiet()) end(); }, wait); }
  function hold() { if (!endT) return; clearTimeout(endT); endT = 0; if (S && !S.over) $('end').textContent = 'End turn'; }
  let halt = false, tPend = false, byPlayer = false, pend0 = false;
  // Looking something up must not end the turn. Closing a page or a town's panel lets the turn end by itself only when it
  // settled the last thing the turn was waiting for.
  const closedTown = () => { const was = tPend; tPend = false; if (was && !todo()) soon(); };
  const idle = (u) => u.mv > 0 && !u.fort && !u.skip && !u.sleep && !u.ex && !u.job && !u.auto && u.go == null;
  const orders = (u) => { u.auto = u.fort = u.sleep = u.ex = false; u.go = null; };   // a new order from the player replaces any standing one
  const nextUnit = () => { const list = mineU().filter(idle); return list.find((x) => x.id > (sel ?? 0) && x.id !== sel) || list[0]; };
  function todo() {
    if (!P().cur && Object.keys(K.TECHS).some((t) => K.canLearn(me, t)) && mineC().length) return { say: 'Choose research', go: () => open('tech') };
    const c = mineC().find((c) => !c.q); if (c) return { say: `Choose work for ${c.name}`, go: () => openTown(c) };
    const u = nextUnit();
    return u ? { say: `${K.U(u).name} ${u.ty === 'founders' ? 'need' : 'needs'} orders`, go: () => { B.goto(u.x); pick(u); } } : null;
  }
  function next(force, unitsOnly) {
    if (unitsOnly) { const u = nextUnit(); if (u) { B.goto(u.x); pick(u); } else draw(); return; }
    const t = todo(); if (t) t.go(); else if (force) end();
  }
  function end() { clearTimeout(endT); endT = 0; if (!S || S.over) return; sel = town = null; SND.turn(); halt = false; K.endTurn(); B.refresh(); save(); if (!S.over) { const t = todo(); if (t && t.say.endsWith('orders')) t.go(); } draw(); if (!halt) soon(1500); }

  B.onTear = (n) => SND.tear(n);
  B.onTile = function (i, right) {
    if (!S || S.over || !$('title').hidden) return;
    clearTimeout(endT); endT = 0;
    const tc = town != null && K.city(town);
    if (tc && i !== tc.x && S.own[i] === tc.id && K.dist(i, tc.x) <= 2 && !S.units.some((v) => v.x === i && v.p === me && idle(v))) return act(() => {
      if (tc.lock.includes(i)) tc.lock = tc.lock.filter((x) => x !== i); else { tc.lock.push(i); while (tc.lock.length > tc.pop) tc.lock.shift(); }
    });
    const u = unit();
    if (u && u.p === me && i !== u.x) {
      const foe = K.targetAt(u, i);
      if (foe && B.visible(i)) {
        if (K.canHit(u, i)) return act(() => { orders(u); K.attack(u, i); });
        if (u.mv > 0) return act(() => { orders(u); K.stepNear(u, i); });
      }
      const there = !foe && B.visible(i) && K.U(u).str ? (K.cityAt(i) && K.cityAt(i).p !== me ? K.cityAt(i).p : (S.units.find((v) => v.x === i && v.p !== me) || { p: -1 }).p) : -1;
      if (there >= 0 && !K.atWar(me, there)) {
        const nm = K.fac(there).name, close = K.dist(u.x, i) <= (K.U(u).rng || 1);
        if (!close) return note(`You are at peace with the ${nm}. To attack, move next to them and click them, or declare war under Peoples.`, i);
        return ask(`Declare war on the ${nm}?`, `You are at peace with the ${nm}, so your ${K.U(u).name} will not attack. War ends any study pact with them, and they will remember it.`, 'Declare war and attack', () => act(() => { K.declare(me, there); if (K.canHit(u, i)) { orders(u); K.attack(u, i); } }));
      }
      const own = S.units.filter((v) => v.x === i && v.p === me), c = K.cityAt(i), into = c && c.p === me && !u.job && K.canEnter(u, i) && !!K.path(u, i);   // one of its own towns it can get to, this turn or later: go there
      if (right || into || (!own.length && !(c && c.p === me))) {
        if (u.job) return note('This Tender is busy. Cancel its job first.', u.x);
        if (K.canEnter(u, i) && K.path(u, i)) return act(() => { const from = u.x; orders(u); if (!K.reach(u).has(i)) u.go = i; if (u.mv > 0) K.move(u, i); if (u.x === i) u.go = null; if (u.mv > 0 && u.x === from) note('The way is blocked this turn. Move whatever is standing in it, or pick another way.', u.x, 'bad'); });
        const t = K.ter(i), d = K.U(u); return note(d.sea ? (t.water ? `A ${d.name} keeps to the shoals and lakes.` : 'Ships keep to the water and to your own harbor towns.') : d.fly && t.block ? 'Too high to fly over.' : t.water && !K.passable(me, i) ? `${t.name} needs ${K.TECHS[t.water === 2 ? 'deepkeels' : 'keelcraft'].name}.` : 'There is no way there.', i);
      }
    }
    const here = S.units.filter((v) => v.x === i && v.p === me), c = K.cityAt(i), k = here.findIndex((v) => v.id === sel);
    if (c && c.p === me && town !== c.id && k < 0) return openTown(c);
    if (here.length && k < here.length - 1) return pick(here[k + 1]);
    if (c && c.p === me && town !== c.id) return openTown(c);
    const was = town != null; town = null; pick(null); if (was) closedTown();   // closing a town's panel can be the last thing the turn was waiting for
  };
  let tipAt = -1;
  B.onHover = function (i) {
    tipAt = i; const u = unit(), t = $('tip'); B.route = null;
    if (!S || i < 0 || town || !P().seen[i]) { t.hidden = true; return; }
    const y = K.tileYield(i, me), own = K.ownerOf(i), c = K.cityAt(i), f = S.f[i], vs = B.visible(i) ? S.units.filter((v) => v.x === i) : [];
    let h = `<h3>${c ? c.name : K.ter(i).name}${S.im[i] ? ', ' + K.IMPROVE[S.im[i]].name.toLowerCase() : ''}</h3>`;
    if (S.river[i] >= 0 || S.road[i]) h += `<div>${[S.river[i] >= 0 && 'River', S.road[i] && 'Road'].filter(Boolean).join(', ')}</div>`;
    if (f) h += `<div>${K.FIND[f].name}${f === 'ruin' ? ': send a unit to search it' : ''}</div>`;
    h += `<div class="mute">${Y.map((n, k) => (y[k] ? `${ic(n)}${n1(y[k])} ${n}` : '')).filter(Boolean).join(' &nbsp;') || 'No yield'}</div>`;
    if (own >= 0) h += `<div>${K.fac(own).name}${c ? `, defense ${Math.round(K.cityStrength(c))}` : ''}</div>`;
    vs.forEach((v) => (h += `<div><b>${K.U(v).name}</b> (${K.fac(v.p).name}), health ${v.hp}</div>`));
    if (u && u.x !== i) {
      const fc = K.canHit(u, i) && K.forecast(u, i);
      const them = vs.find((v) => v.p !== me) || (c && c.p !== me ? c : null);
      if (fc) h += `<div class="bad"><b>Click to attack: deal about ${fc.deal}, take about ${fc.take}</b></div>`;
      else if (them && K.U(u).str && B.visible(i) && !K.atWar(me, them.p)) h += `<div class="mute">At peace with the ${K.fac(them.p).name}. ${K.dist(u.x, i) <= (K.U(u).rng || 1) ? 'Click to declare war and attack.' : 'Move next to them to attack.'}</div>`;
      else if (K.canEnter(u, i) && !u.job) { const p = K.path(u, i); if (p) B.route = [u.x, ...p]; if (p && vs.some((v) => v.p === me) && !(c && c.p === me)) h += '<div class="mute">Click selects the unit here. Right-click or Shift + click moves there.</div>'; }
    }
    t.innerHTML = h; t.hidden = false;
  };

  // ---------- drawing panels ----------
  const portrait = (cv, ty, p) => { cv.width = cv.height = 144; const g = cv.getContext('2d'); g.setTransform(2.3, 0, 0, 2.3, 72, 108); if (ty === 'colossus' || ty === 'dread' || ty === 'kite' || ty === 'skybarge') g.scale(0.78, 0.78); if (ty === 'umbra') g.scale(0.66, 0.66); A.stamp(g, ty, p, 0); };
  function draw() {
    if (!S) return;
    K.music.mood(S.players.some((q) => q.id !== me && q.alive && !q.gloam && K.atWar(me, q.id)) ? 'war' : 'calm');   // the strip box plays a darker strip while your people are at war
    const inc = K.income(me), p = P(), u = unit();
    $('stats').innerHTML = `<span>Turn <b class="num">${S.turn}</b></span><span title="Fire that can be carried and shared. It pays for units and can finish work early.">${ic('embers')}Embers <b class="num">${Math.floor(p.embers)}</b> <span class="${inc.embers < 0 ? 'bad' : 'mute'}">${sign(inc.embers)}</span></span><span title="The work of piecing lost crafts back together. It pays for research.">${ic('insight')}Insight <b class="num">${sign(inc.insight)}</b></span><span title="The share of all land that your fires keep.">${ic('light')}Light <b class="num">${Math.floor(K.lightShare(me) * 100)}%</b></span>`;
    const cost = p.cur && K.techCost(me, p.cur);
    $('study').innerHTML = p.cur ? `${K.TECHS[p.cur].name}, ${inc.insight > 0 ? T(Math.max(1, Math.ceil((cost - p.prog) / inc.insight))) : 'no insight yet'}${p.goal && p.goal !== p.cur ? `, for ${K.TECHS[p.goal].name}` : ''}<i style="width:${Math.min(100, (p.prog / cost) * 100)}%"></i>` : p.techs.length === Object.keys(K.TECHS).length ? 'All research complete' : 'Choose research';
    B.sel = sel; B.townTiles = null; B.route = null;
    B.reach = u && !u.job && u.mv > 0 ? K.reach(u) : null;
    B.hits = u && u.mv > 0 && K.U(u).str ? K.ring(u.x, K.U(u).rng || 1).filter((i) => B.visible(i) && K.canHit(u, i)) : null;
    drawUnit(u); drawTown();
    const t = todo(); $('end').textContent = S.over ? 'See the result' : t ? t.say : 'End turn'; $('force').hidden = !t || !!S.over; $('tip').hidden = true;
  }
  function drawUnit(u) {
    const el = $('unit'); el.hidden = !u; if (!u) return;
    const d = K.U(u), b = [], add = (id, label, on, title = '', cls = '') => b.push(`<button data-a="${id}" ${on ? '' : 'disabled'} class="${cls}" title="${title}">${label}</button>`);
    if (u.job) add('cancel', 'Cancel job', true);
    else {
      if (u.ty === 'founders') add('found', 'Found town', u.mv > 0 && K.siteOk(u.x), 'Key B. Strikes a fresh fire here and sets the kindlemark, the first stone of a town. Towns must be at least 4 tiles apart.', 'go');
      if (u.ty === 'founders' && K.cityAt(u.x)?.p === me) { const c = K.cityAt(u.x); add('join', `Join ${c.name}`, !!K.joinHere(u), K.joinHere(u) ? `The Founders settle here for good, and ${c.name} grows by one.` : `${c.name} is full. It needs ${K.popCap(c) === 7 ? 'a Cistern' : 'an Infirmary'} before it can take more people.`); }
      { const w = K.pillageHere(u); if (w) add('wreck', `Wreck the ${w.name.toLowerCase()}`, true, 'Uses the rest of this unit\'s turn. Their town loses what the tile gave, and you carry off 4 embers.'); }
      if (u.ty === 'tender') { K.jobs(u).forEach((k) => add('job:' + k, `Build ${K.jobName(k).toLowerCase()}`, u.mv > 0, `${T(K.jobTurns(k, me))}${k === 'road' ? '. Key R' : ''}`)); add('auto', u.auto ? 'Stop automatic work' : 'Work automatically', true, 'Key A', u.auto ? 'on' : ''); }
      if (d.role === 'envoy') { const o = K.parleyHere(u); add('parley', o ? `Parley in ${o.c.name}` : 'Parley', !!o, o ? (o.t ? `They will share ${K.TECHS[o.t].name}, and think better of you. The Envoy stays there.` : 'They have nothing new to teach, but will think better of you. The Envoy stays there.') : 'Walk the Envoy up to a town of a people you are not at war with.', 'go'); }
      if (!d.civ) add('explore', u.ex ? 'Stop exploring' : 'Explore', u.ex || u.mv > 0, 'Key E. It keeps exploring every turn until nothing is left to find or an enemy comes near.', u.ex ? 'on' : '');
      if (u.ty === 'packtrain') {
        const t = K.tradeHere(u); if (t) add('trade', `Trade in ${t.c.name}: ${t.n} embers`, true, t.full ? 'Then it goes home to load again.' : `This market was supplied lately. It pays full price again in ${T(t.wait)}.`, 'go');
        add('auto', u.auto ? 'Stop trading' : 'Trade automatically', true, 'Key A. It picks the best market, sells, goes home to load and sets out again, turn after turn. It stops if an enemy comes near.', u.auto ? 'on' : '');
        if (K.helpHere(u)) add('help', 'Give 38 labor to the great work', u.mv > 0, 'Uses up the Packtrain', 'go');
      }
      const rf = K.refit(u); if (rf) add('refit', `Refit to ${K.UNITS[rf.to].name}: ${rf.cost} embers`, rf.ok && P().embers >= rf.cost, 'Must be in one of your towns');
      if (d.str) add('fort', u.fort ? 'Fortified' : 'Fortify', !u.fort, 'Key F or H. Digs in: defends better and heals. It stays until you move it.', u.fort ? 'on' : '');
      add('sleep', u.sleep ? 'Wake' : 'Sleep', true, 'Key S. Stays here without asking for orders, and wakes when an enemy comes near.', u.sleep ? 'on' : '');
      add('wait', 'Wait', idle(u) && mineU().filter(idle).length > 1, 'Key W. Come back to this one later this turn.');
      add('skip', 'Skip turn', idle(u), 'Space bar. No orders this turn.');
    }
    add('disband', 'Disband', true, '', 'quiet');
    const why = u.job ? `Building ${K.jobName(u.job.k).toLowerCase()}, ${T(u.job.n)} left.` : u.ex ? 'Exploring. It carries on each turn until nothing is left to find or an enemy comes near.' : u.sleep ? 'Asleep. It wakes when an enemy comes near.' : u.auto && u.ty === 'packtrain' ? (u.empty ? `Trading automatically: going home to ${K.city(u.home) ? K.city(u.home).name : 'load'} for another load.` : K.city(u.to) ? `Trading automatically: taking a load to ${K.city(u.to).name}.` : 'Trading automatically: waiting until a market wants goods again.') : u.go != null ? 'Traveling. It keeps going each turn.' : u.ty === 'founders' && !K.siteOk(u.x) ? 'Too close to another town, or on claimed land.' : u.ty === 'tender' && !K.jobs(u).length ? (K.ownerOf(u.x) !== me ? 'Move inside your borders to build.' : 'Nothing to build here yet. Research unlocks more.') : u.ty === 'packtrain' && !K.tradeHere(u) ? (u.empty ? `Sold out. It loads again in ${K.city(u.home) && K.city(u.home).p === me ? K.city(u.home).name : 'any of your towns'}.` : 'Bring it to a town at least 4 tiles from home, or let it trade automatically. Foreign towns pay half as much again.') : d.d;
    const more = [d.guard ? `defends ×${d.guard}` : '', d.bane ? `×${d.bane} against the Gloam` : '', d.siege ? `×${d.siege} against towns` : '', d.sea ? (d.sea > 1 ? 'ship' : 'shoal boat') : '', d.fly ? 'flies' : '', d.nocap || d.sea || d.rng ? 'cannot take towns' : ''].filter(Boolean).join(', ');
    el.innerHTML = `<div class="top"><canvas class="pic"></canvas><div style="flex:1"><div class="head"><h2>${d.name}</h2><span class="num mute">Moves ${mvs(u.mv)}/${d.mv}</span></div><div>${d.str ? `Strength ${n1(K.strength(u, false))}${d.rng ? `, range ${d.rng}` : ''}${K.rank(u) ? `, rank ${K.rank(u)}` : ''}` : 'Cannot fight'}${more ? `<small class="mute"> · ${more}</small>` : ''}</div><div class="bars" role="img" aria-label="Health ${u.hp}"><i style="width:${u.hp}%"></i></div></div></div><div class="mute extra">${why}</div><div class="row">${b.join('')}</div>`;
    portrait(el.querySelector('canvas'), u.ty, u.p);
  }
  const own = (f) => [K.UNITS, K.BUILDINGS].map((tab) => Object.values(tab).find((o) => o.only === f.key));   // a people's own unit and building
  function unitAct(a) {
    const u = unit(); if (!u) return;
    if (a === 'found' && K.siteOk(u.x) && u.mv > 0) return act(() => { const c = K.found(u); if (c) openTown(c); });
    if (a.startsWith('job:')) return act(() => K.startJob(u, a.slice(4)));
    if (a === 'join') { const c = K.joinHere(u); return c ? ask(`Join ${c.name}?`, `The Founders settle in ${c.name} for good. It grows from ${c.pop} to ${c.pop + 1}, and the Founders are gone.`, 'Join the town', () => act(() => { K.join(u); sel = null; })) : null; }
    if (a === 'wreck') return act(() => { orders(u); K.pillage(u); });
    if (a === 'auto') return act(() => { const on = !u.auto; orders(u); u.auto = on; u.to = null; if (on) (u.ty === 'packtrain' ? K.autoTrade : K.autoTender)(u); });
    if (a === 'trade') return act(() => K.trade(u)); if (a === 'help') return act(() => K.help(u)); if (a === 'refit') return act(() => K.doRefit(u));
    if (a === 'parley') return act(() => { K.parley(u); sel = null; });
    if (a === 'explore') return act(() => {
      if (u.ex) { u.ex = false; return; }
      orders(u); const r = K.threat(u) ? 'foe' : K.autoExplore(u);
      if (r === 'moved') { u.ex = true; next(false, true); } else note(r === 'foe' ? 'An enemy is too near to go exploring.' : r === 'done' ? 'There is nothing left to explore from here.' : 'It cannot get any further from here.', u.x);
    });
    if (a === 'fort') return act(() => { orders(u); u.fort = true; next(false, true); });
    if (a === 'sleep') return act(() => { const on = !u.sleep; orders(u); u.sleep = on; if (on) next(false, true); });
    if (a === 'wait') return next(false, true);
    if (a === 'skip') return act(() => { u.skip = true; next(false, true); });
    if (a === 'cancel') return act(() => { u.job = null; });
    if (a === 'disband') ask(`Disband this ${K.U(u).name}?`, 'It leaves for good.', 'Disband', () => act(() => { S.units = S.units.filter((x) => x !== u); sel = null; }));
  }
  $('unit').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) unitAct(b.dataset.a); };

  let garrOpen = false; const garrSel = new Set();   // units ticked in a town's list, to give several one order
  function drawTown() {
    const el = $('town'), c = town != null && K.city(town), top = el.scrollTop; el.hidden = !c; if (!c) return;
    const { y, eat, tiles, mood, lab } = K.cityYield(c), grow = y[0] - eat, need = K.growNeed(c), cap = K.popCap(c); B.townTiles = { on: tiles, lock: c.lock, all: K.ring(c.x, 2).filter((i) => i !== c.x && S.own[i] === c.id && P().seen[i]) }; B.reach = B.hits = null;
    const left = (cost) => (cost <= c.lab ? T(1) : lab <= 0 ? 'stopped' : T(Math.ceil((cost - c.lab) / lab))), it = c.q && K.item(c.q, me), buy = K.buyCost(c), groups = { u: 'Units', b: 'Buildings', w: 'Great works', x: 'Other work' }, coal = c.q === 'x:coal', opt = K.options(c), here = S.units.filter((u) => u.x === c.x && u.p === me);
    for (const id of garrSel) if (!here.some((u) => u.id === id)) garrSel.delete(id);
    const ticked = here.filter((u) => garrSel.has(u.id)), free = ticked.filter((u) => !u.job), nFort = free.filter((u) => K.U(u).str && !u.fort).length, nSleep = free.filter((u) => !u.sleep).length;
    const box = (full) => `<i><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${full ? 'M3 8.6l3.3 3.4L13 4.4' : 'M4 8h8'}"/></svg></i>`;
    const doing = (u) => (u.job ? `Building a ${K.jobName(u.job.k).toLowerCase()}, ${T(u.job.n)} left.` : u.fort ? 'Fortified.' : u.sleep ? 'Sleeping.' : u.ex ? 'Exploring.' : u.auto ? (u.ty === 'packtrain' ? 'Trading automatically.' : 'Working automatically.') : u.go != null ? 'On its way somewhere.' : u.skip ? 'Skipping this turn.' : u.mv > 0 ? 'Waiting for orders.' : 'No moves left this turn.');
    el.innerHTML = `<div class="head"><h2>${c.name}</h2><button data-t="close">Close</button></div>
      <div>Population <b>${c.pop}</b>. ${c.pop >= cap ? (cap >= 20 ? 'As large as a town can grow.' : `Full until it has ${cap === 7 ? 'a Cistern' : 'an Infirmary'}.`) : grow > 0 ? `Grows in ${T(Math.max(1, Math.ceil((need - c.food) / grow)))}.` : grow < 0 ? '<span class="bad">Going hungry.</span>' : 'Not growing.'} Defense ${Math.round(K.cityStrength(c))}.</div>
      <div class="four">${[grow, y[1], y[2], y[3]].map((v, k) => `<div>${ic(Y[k])}<b>${sign(v)}</b>${Y[k]}</div>`).join('')}</div>
      <details ${mood.total < 1 ? 'open' : ''}><summary>${ic('cheer')}<b class="${mood.total < 0 ? 'bad' : ''}">${mood.total < 0 ? 'Unrest: no labor or embers' : mood.total >= 3 && c.pop >= 4 ? 'Jubilant: +15% labor and embers' : 'Content'}</b> <span class="num">(${sign(mood.total)})</span></summary><div class="mute">${mood.parts.map(([n, v]) => `${n} ${sign(v)}`).join(', ')}</div></details>
      <details class="garr" ${garrOpen ? 'open' : ''}><summary><b>Units here (${here.length})</b> <span class="mute">${here.length ? Object.entries(here.reduce((o, u) => { const n = K.U(u).name; o[n] = (o[n] || 0) + 1; return o; }, {})).map(([n, k]) => (k > 1 ? `${k} × ${n}` : n)).join(', ') : 'The town defends itself.'}</span></summary>${here.length ? `<div class="chips">${here.map((u) => { const d = K.U(u), on = garrSel.has(u.id); return `<span class="chip"><button class="tick ${on ? 'on' : ''}" data-t="tick:${u.id}" role="checkbox" aria-checked="${on}" aria-label="Tick ${d.name}" title="Tick to give several units one order">${box(1)}</button><button data-t="unit:${u.id}" class="${idle(u) ? 'on' : ''}" title="${d.name}. ${doing(u)}${u.hp < 100 ? ` Health ${Math.round(u.hp)}%.` : ''} Click to select it alone."><canvas class="tiny" data-u="${u.ty}"></canvas><span>${d.name}<small>${doing(u).replace(/\.$/, '')}${u.hp < 100 ? `, ${Math.round(u.hp)}%` : ''}</small></span></button></span>`; }).join('')}</div>
        <div class="row many"><button class="tick all ${ticked.length === here.length ? 'on' : ticked.length ? 'some' : ''}" data-t="tickall" role="checkbox" aria-checked="${ticked.length === here.length ? 'true' : ticked.length ? 'mixed' : 'false'}">${box(ticked.length === here.length)}All</button>${ticked.length ? `<button data-t="wake" class="go" ${free.length ? '' : 'disabled'} title="Ends Fortify, Sleep and other standing orders, so each unit asks for orders.">Activate ${free.length}</button><button data-t="gfort" ${nFort ? '' : 'disabled'}>Fortify ${nFort || ''}</button><button data-t="gsleep" ${nSleep ? '' : 'disabled'}>Sleep ${nSleep || ''}</button>` : '<span class="mute">Tick units to give several one order.</span>'}</div>` : ''}</details>
      <p class="mute">Click tiles on the map to choose what the town works. ${c.lock.length ? '<button data-t="free">Clear choices</button>' : ''}</p>
      <div><h3>Focus</h3><div class="row">${Object.keys(K.FOCUS).map((f) => `<button data-t="focus:${f}" class="${c.focus === f ? 'on' : ''}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div></div>
      <button data-t="steward" class="${c.auto ? 'on' : ''}" aria-pressed="${!!c.auto}">${c.auto ? 'A steward picks the work here' : 'Let a steward pick the work'}</button>
      ${coal ? `<div class="goal"><h3>Coalmaking</h3><div class="mute">This town's labor becomes embers, 1 for every 2. It goes on until you choose something to make.</div></div>` : it ? `<div class="goal"><div class="head"><h3>Making ${it.name}, ${left(it.cost)}</h3><button data-t="buy" ${c.q !== 'w:daystar' && P().embers >= buy && c.lab < it.cost ? '' : 'disabled'}>${c.q === 'w:daystar' ? 'Cannot be bought' : c.lab >= it.cost ? 'Ready next turn' : `Finish for ${buy} embers`}</button></div><div class="bars"><i style="width:${Math.min(100, (c.lab / it.cost) * 100)}%"></i></div></div>` : '<h3 class="bad">Choose something to make</h3>'}
      ${c.queue.length ? `<div><h3>Then</h3><div class="row">${c.queue.map((s, k) => `<button data-t="drop:${k}" title="Remove">${K.item(s, me).name} ×</button>`).join('')}</div></div>` : ''}
      ${Object.keys(groups).map((g) => { const o = opt.filter((s) => s[0] === g); return o.length ? `<div class="list"><h3>${{ u: 'Make a unit', b: 'Buildings', w: 'Great works', x: 'Other work' }[g]}</h3>${o.map((s) => { const x = K.item(s, me); return `<div class="make ${c.q === s ? 'on' : ''}"><button data-t="make:${s}">${x.kind === 'u' ? `<canvas class="tiny" data-u="${x.id}"></canvas>` : ''}${x.name}<span class="num">${x.kind === 'x' ? '' : left(x.cost)}</span><small>${x.only ? `Only the ${K.fac(me).name} make this. ` : ''}${x.kind === 'u' && x.str ? `Strength ${x.str}. ` : ''}${x.d}</small></button>${c.q && x.kind !== 'x' ? `<button data-t="queue:${s}" title="Make this afterwards" aria-label="Queue ${x.name}">+</button>` : ''}</div>`; }).join('')}${g === 'u' && c.pop < 2 ? `<div class="make"><button disabled>Founders<span class="num">${left(K.UNITS.founders.cost)}</span><small>Settles a new town. This town needs 2 people first, and it has ${c.pop}.</small></button></div>` : ''}</div>` : ''; }).join('')}
      ${c.b.length ? `<div><h3>Built here</h3>${c.b.map((b) => K.BUILDINGS[b].name).join(', ')}</div>` : ''}`;
    el.querySelectorAll('[data-u]').forEach((v) => portrait(v, v.dataset.u, me)); el.scrollTop = top;
  }
  $('town').addEventListener('toggle', (e) => { if (e.target.classList?.contains('garr')) garrOpen = e.target.open; }, true);
  $('town').onclick = (e) => {
    const b = e.target.closest('[data-t]'), c = K.city(town); if (!b || !c) return; const [a, ...r] = b.dataset.t.split(':'), v = r.join(':');
    if (a === 'close') { town = null; draw(); closedTown(); }
    if (a === 'unit') { const u = S.units.find((x) => x.id === +v); if (u) pick(u); return; }
    if (a === 'tick' || a === 'tickall') {
      const here = S.units.filter((u) => u.x === c.x && u.p === me);
      if (a === 'tick') { if (!garrSel.delete(+v)) garrSel.add(+v); } else { const all = here.every((u) => garrSel.has(u.id)); garrSel.clear(); if (!all) here.forEach((u) => garrSel.add(u.id)); }
      drawTown(); return byMouse ? undefined : $('town').querySelector(`[data-t="${b.dataset.t}"]`)?.focus();
    }
    if (a === 'wake' || a === 'gfort' || a === 'gsleep') {   // one order for every ticked unit; a Tender in the middle of a job is left to finish it
      const us = S.units.filter((u) => u.x === c.x && u.p === me && garrSel.has(u.id) && !u.job && (a !== 'gfort' || K.U(u).str)); if (!us.length) return;
      act(() => { for (const u of us) { orders(u); u.skip = false; u.to = null; if (a === 'gfort') u.fort = true; if (a === 'gsleep') u.sleep = true; } });
      garrSel.clear(); if (a === 'wake') return pick(us.find((u) => u.mv > 0) || us[0]);
      note(`${us.length} ${us.length === 1 ? 'unit' : 'units'} in ${c.name} ${a === 'gfort' ? 'fortified' : 'put to sleep'}.`, c.x); return drawTown();
    }
    if (a === 'queue') act(() => K.enqueue(c, v)); if (a === 'drop') act(() => c.queue.splice(+v, 1)); if (a === 'free') act(() => { c.lock = []; }); if (a === 'steward') act(() => { c.auto = !c.auto; if (c.auto && !c.q) K.autoTown(c); });
    if (a === 'focus') act(() => { c.focus = v; }); if (a === 'make') act(() => K.setBuild(c, v)); if (a === 'buy') act(() => K.buy(c));
  };

  // ---------- sheets ----------
  const sheet = $('sheet'), body = sheet.querySelector('.body');
  const show = (title, html) => { sheet.classList.remove('wide', 'reveal', 'story'); sheet.querySelector('h2').textContent = title; body.innerHTML = html; if (!sheet.open) sheet.showModal(); };
  sheet.querySelector('.x').onclick = () => sheet.close();
  sheet.addEventListener('close', () => setTimeout(() => { if (!S || sheet.open) return; const mine = byPlayer, was = pend0; byPlayer = pend0 = false; if (foundQ.length) reveal(); else if (!mine || (was && !todo())) soon(); if (byMouse && document.activeElement?.closest?.('#hud')) document.activeElement.blur(); }, 0));   // a choice made on a page can be the last one of the turn
  sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };
  // ---------- a discovery ----------
  // Each discovery is announced on its own card: a paper rosette fans open, its emblem is stamped onto it, the ribbon
  // tails unroll, and what the discovery gives is pinned up underneath, one slip at a time. Several discoveries in
  // one turn are shown one after another.
  const AGE = [['#d8503c', '#8f2f22'], ['#2f9e9a', '#1c615e'], ['#6a5fc0', '#40397c'], ['#e0a21b', '#93690c']];
  const SAY = {
    herding: 'The hill flocks come to a whistle now. There is wool, milk and a reason to fence the slopes.', weaving: 'Thread crossed over thread makes cloth, and cloth makes sails, tents and banners.', trailcraft: 'Your walkers stack stones where the path turns. Nobody has to find the same way twice.',
    herblore: 'Your healers learn which leaf draws a fever and which one stops a wound.', mustering: 'A drum, a roll of names and a place to stand. A crowd becomes a company.', bronzework: 'Copper and tin in one pot. The blade that comes out keeps its edge.',
    hearthrites: 'Every town keeps one fire that is never let go out, and gathers at it.', shieldcraft: 'Boards, hide and a boss of metal. Your fighters learn to stand in a line and stay there.', tallies: 'A notch for each sack and each debt. Nothing is forgotten at the market any more.',
    netcraft: 'Knotted cord and floats of cork. The shallows start to feed the coast towns.', roadcraft: 'Gravel packed over a camber, with a ditch either side. Roads go down in half the time.', papermaking: 'Rags are beaten to pulp, lifted on a screen and dried flat. There is something cheap to write on at last.',
    bowyery: 'Yew bent against its own grain throws an arrow twice as far as a sling can.', sailcloth: 'Tight-woven canvas holds the wind. Your ships can go where it blows.', greatkilns: 'Kilns the size of houses burn for a week at a time. Brick and tile are made by the cartload.',
    siegecraft: 'A tree trunk, a roof of hides and forty people pushing. Walls are no longer the end of the argument.', wardcraft: 'Stones are cut with the old signs and set at the borders. The mist is slower to cross them.', scribing: 'Trained hands copy the same page a hundred times. Knowledge can travel now.',
    heraldry: 'Each town takes a banner and each people a seal. An Envoy can be known, and trusted, from far off.', coinage: 'Stamped metal of a fixed weight. The worth of an ember can now sit in a purse.', waystations: 'A roof, a well and fresh pack beasts a day apart. The long roads become safe.',
    tidetables: 'Your harbor clerks write down every tide for years, and then start predicting them.', stirrups: 'A loop of iron for each foot. A rider can now strike hard and stay on.', bulwarks: 'Earth is packed behind the stone, so a wall can take a blow and stand.',
    mootlaw: 'One law, read aloud in every town on the same day. Far towns stop feeling far.', festivals: 'Lanterns, music and a day with no work. People remember why they stay.', almanacs: 'A year of stars, weather and planting days in one small book. Every farm owns a copy.',
    tempering: 'Heat it, quench it, then heat it again more gently. The blade comes out hard and does not snap.', drillbooks: 'What the veterans know is written down, so recruits do not have to learn it by bleeding.', lightkeeping: 'Keeping a flame is made a trade, with rules, shifts and pride. Fewer lights fail.',
    ledgers: 'Two columns, and they must agree. Your treasuries stop leaking.', windcraft: 'Sails on a tower turn a millstone, and kites lift a watcher over the hills.', boltdecks: 'A great bow is bolted to a deck. Ships can now fight without touching.',
    glassblowing: 'A breath down an iron pipe turns sand into a clear bubble. Gardens can live under it all winter.', mirrorcraft: 'Silver behind glass throws a beam where you point it. Beacons reach further.', starforts: 'Walls built in points leave an attacker nowhere to hide.',
    stormriding: 'Your boldest riders take their beasts into the thunder, and come back faster than the weather.', plating: 'Iron sheets riveted over oak. Your ships shrug off what used to sink them.', carnival: 'Kites, masks and a week of noise. Whole towns turn out, and the mist seems further away.',
    banishing: 'A struck note that the shades cannot bear. For the first time, the Gloam is the one that flinches.', concord: 'The peoples agree on one set of weights, one calendar and one way of settling a quarrel.', focusedfire: 'A lens the size of a cartwheel gathers the sun to a point. What it touches burns.',
    aegis: 'A shield polished to a mirror turns back light, and whatever else is thrown at it.', skycraft: 'Hot air in a silk bag lifts a basket, then a deck, then a crew. The sky is a road.', broadsides: 'Thunder in a bronze tube, and a row of them along each side. Nothing afloat can stand against it.',
    terracing: 'Your growers cut steps into the slopes, and the hills begin to feed the towns.', kilnwork: 'Clay goes into the fire soft and comes out as stone. Now you can build to last.', starcharts: 'Your watchers name the fixed lights and learn to find the way home by them.',
    slingcraft: 'A cord, a pouch and a river stone. Your hunters can now strike from far off.', keelcraft: 'A spine of timber under the hull keeps a boat true. The shoals are open to you.', beaconry: "A fire set high can be seen for a day's walk. The mist has to give ground.",
    barter: 'A fair measure and a kept promise. Strangers can now trade without fear.', scripts: 'Words that stay where you put them. What one mind learns, the next can read.', masonry: 'Stone cut square sits on stone. Your walls no longer fear the weather.',
    taming: 'The ridge beasts learn your voice, and your riders learn theirs.', waterworks: 'Water goes where you tell it now, along channels and over arches.', alloying: 'Two soft metals in one pot make a hard one. Your tools take a better edge.',
    guilds: 'Each craft keeps its own standards and teaches its own, and the work improves.', optics: 'Ground glass bends the light, and far things come close.', deepkeels: 'Taller masts and deeper hulls. The open water is no longer the edge of the map.',
    physic: 'Your healers write down what works and stop repeating what does not.', resonance: 'A struck bell carries further than a shout. Your builders learn why.', statecraft: 'Laws that outlive their makers. Your towns begin to act as one realm.', heliology: 'You take the measure of the sun itself. What the mist took, you know how to take back.',
  };
  const foundQ = [];
  function reveal() {
    if (!S || S.over || !$('title').hidden) { foundQ.length = 0; return; }
    if (sheet.open || !foundQ.length) return;
    const t = foundQ.shift(); if (typeof t !== 'string') return tale(t);
    const x = K.TECHS[t], p = P(), inc = K.income(me).insight, age = x.era > 0 && !p.techs.some((k) => k !== t && K.TECHS[k].era === x.era);
    const tab = { unit: K.UNITS, building: K.BUILDINGS, improvement: K.IMPROVE, 'great work': K.WORKS, charter: K.CHARTERS }, cap = (w) => w[0].toUpperCase() + w.slice(1);
    if (age) foundQ.unshift({ chapter: x.era }); if (t === 'heliology') foundQ.push({ page: K.PAGES });
    const what = (o) => { const d = tab[o.kind][o.key]; return (o.kind === 'unit' && d.str ? `Strength ${d.str}${d.rng ? `, range ${d.rng}` : ''}, moves ${d.mv}. ` : '') + (d.d || (d.y ? d.y.map((v, k) => (v ? `+${v} ${Y[k]}` : '')).filter(Boolean).join(', ') + (d.on ? ` on ${d.on.join(', ')}` : '') + '.' : '')); };
    const gains = K.unlocks(t, me).map((o) => ({ pic: o.kind === 'unit' ? 'u:' + o.key : o.kind, name: o.name, kind: cap(o.kind), text: what(o) })); if (x.d) gains.push({ pic: 'effect', name: 'Across your realm', kind: 'Effect', text: x.d });
    const left = p.cur ? Math.max(1, Math.ceil((K.techCost(me, p.cur) - p.prog) / Math.max(0.1, inc))) : 0, open2 = !p.cur && Object.keys(K.TECHS).some((k) => K.canLearn(me, k));
    const next = p.cur ? `Now studying <b>${K.TECHS[p.cur].name}</b>${inc > 0 ? `, ${T(left)}` : ''}${p.goal && p.goal !== p.cur ? `, on the way to <b>${K.TECHS[p.goal].name}</b>` : ''}.` : open2 ? 'Your scholars are waiting for a new subject.' : 'There is nothing left to discover.';
    show('Discovery', `<div class="found" style="--era:${AGE[x.era][0]};--erad:${AGE[x.era][1]}">
      <p class="ribbon">${age ? 'A new age' : x.era < 2 ? 'A craft recovered' : 'Something new'} · Turn ${S.turn}</p>
      <div class="medal"><div class="tails"><i class="tail a"></i><i class="tail b"></i></div><canvas class="pleats" width="464" height="464"></canvas><canvas class="face" width="464" height="464"></canvas></div>
      <h2>${x.name}</h2><p class="era">${age ? `The age of ${K.ERAS[x.era]} begins` : K.ERAS[x.era]}</p><p class="lede">${SAY[t] || ''}</p>
      <div class="gains">${gains.map((o, k) => `<div class="gain" style="--n:${k}"><i class="tack" style="--mark:${['#d8503c', '#e0a21b', '#2f9e9a'][k % 3]}"></i><canvas data-pic="${o.pic}"></canvas><div><b>${o.name}</b> <span class="mute">${o.kind}</span><small>${o.text}</small></div></div>`).join('')}</div>
      <p class="nextup">Its card is pinned to the Wall. ${next}</p>
      <div class="row"><button class="go" id="carry">${open2 ? 'Choose research' : 'Carry on'}</button><button id="totree">${open2 ? 'Later' : 'Research tree'}</button></div></div>`);
    sheet.classList.add('reveal'); body.onclick = null;
    for (const [cl, fn] of [['pleats', (g) => A.rosette.pleats(g, 112, ...AGE[x.era])], ['face', (g) => { A.rosette.face(g, 112); A.emblem(g, t, 138); }]]) { const g = body.querySelector('.' + cl).getContext('2d'); g.setTransform(2, 0, 0, 2, 232, 232); fn(g); }
    body.querySelectorAll('[data-pic]').forEach((cv) => { const k = cv.dataset.pic; if (k.startsWith('u:')) return portrait(cv, k.slice(2), me); cv.width = cv.height = 108; const g = cv.getContext('2d'); g.translate(54, 56); A.emblem(g, k, 138); });
    $('carry').onclick = () => (open2 ? open('tech') : sheet.close()); $('totree').onclick = () => (open2 ? sheet.close() : open('tech')); $('carry').focus({ preventScroll: true });
    SND.fanfare(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => sheet.classList.contains('reveal') && SND.stamp(), 700);
  }
  K.reveal = (t) => { foundQ.push(t); reveal(); };
  // ---------- the story: a chapter as each age begins, and pages of the old chronicle as they are found ----------
  const L = K.LORE, ps = (l) => l.map((t) => `<p>${t}</p>`).join(''), eraNow = () => Math.max(0, ...P().techs.map((t) => K.TECHS[t].era));
  const leaf = (n) => `<div class="leafw"><figure class="leaf" style="--tilt:${[-0.6, 0.5, -0.3, 0.7][n % 4]}deg"><figcaption>Page ${n + 1} · ${L.pages[n].title}</figcaption><p>${L.pages[n].text}</p></figure></div>`;
  function tale(o) {
    const ch = o.chapter != null, e = ch ? o.chapter : Math.min(3, eraNow()), c = ch && L.chapters[o.chapter], last = o.page === K.PAGES, f = K.fac(me);
    show('Chronicle', `<div class="found tale" style="--era:${AGE[e][0]};--erad:${AGE[e][1]}"><p class="ribbon">${ch ? `Chapter ${o.chapter + 1} · ${K.ERAS[o.chapter]}` : last ? 'The last page' : 'A page of the old chronicle'}</p>
      ${ch ? `<h2>${c.title}</h2>${ps(c.text)}${o.chapter === 0 ? `<p class="creed">${L.peoples[f.key].now}</p>` : ''}` : `${leaf(o.page)}<p class="mute">${last ? 'Your scholars have worked out the page that could never be found.' : `Page ${o.page + 1} of ${L.pages.length}. More lie in sunken archives, in foreign towns that receive your Envoys, and under great works.`}</p>`}
      <div class="row"><button class="go" id="carry">${ch && o.chapter === 0 ? 'Begin' : 'Carry on'}</button><button id="tobook">Open the Chronicle</button></div></div>`);
    sheet.classList.add('reveal', 'story'); body.onclick = null; $('carry').onclick = () => sheet.close(); $('tobook').onclick = () => pages.story(); $('carry').focus({ preventScroll: true }); if (!ch) SND.stamp();
  }

  function ask(title, text, yes, fn) { if (!sheet.open) { byPlayer = true; pend0 = false; } show(title, `<p>${text}</p><div class="row"><button class="go" id="yes">${yes}</button><button id="no">Cancel</button></div>`); $('yes').onclick = () => { sheet.close(); fn(); }; $('no').onclick = () => sheet.close(); }
  const meter = (v, max) => `<div class="bars"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div>`;
  const pages = {
    tech() {
      const p = P(), inc = K.income(me).insight, TE = K.TECHS, all = Object.keys(TE), kn = (t) => K.has(me, t), nm = (l, sep = ' and ') => l.map((t) => TE[t].name).join(sep);
      const tab = { unit: K.UNITS, building: K.BUILDINGS, improvement: K.IMPROVE, 'great work': K.WORKS, charter: K.CHARTERS }, aim = p.goal ? K.pathTo(me, p.goal) : [], when = (n) => (inc > 0 ? T(Math.max(1, Math.ceil(n / inc))) : 'no insight yet'), sum = (l) => l.reduce((a, k) => a + K.techCost(me, k), 0) - p.prog;
      const what = (o) => { const d = tab[o.kind][o.key]; return (o.kind === 'unit' && d.str ? `Strength ${d.str}${d.rng ? `, range ${d.rng}` : ''}, moves ${d.mv}. ` : '') + (d.d || (d.y ? d.y.map((v, k) => (v ? `+${v} ${Y[k]}` : '')).filter(Boolean).join(', ') + (d.on ? ` on ${d.on.join(', ')}` : '') + '.' : '')); };
      // Each era is a column. Its cards are ordered by where their prerequisites sit, so the yarn crosses as little as it can;
      // a card that needs another in its own era sits straight under it.
      const row = {}, COLS = K.TIER_COST.length; for (let e = 0; e < COLS; e++) {
        const ts = all.filter((t) => TE[t].tier === e), o = ts.map((t, k) => { const r = TE[t].req.filter((x) => TE[x].tier < e); return [t, r.length ? r.reduce((a, x) => a + row[x], 0) / r.length : k]; }).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
        o.forEach((t, k) => (row[t] = k));
      }
      const card = (t) => {
        const x = TE[t], known = kn(t), cur = p.cur === t, un = K.unlocks(t, me), step = aim.indexOf(t), way = K.pathTo(me, t);
        const find = [x.name, K.ERAS[x.era], x.d, ...un.flatMap((o) => [o.name, o.kind, what(o)])].filter(Boolean).join(' ').toLowerCase().replace(/"/g, '');
        return `<button class="tech ${known ? 'known' : cur ? 'on' : K.canLearn(me, t) ? '' : 'far'}" data-tech="${t}" data-find="${find}" style="grid-column:${x.tier + 1};grid-row:${row[t] + 2}">
          <span>${x.name}${p.goal === t ? '<em>Goal</em>' : step >= 0 && !cur ? `<em>Step ${step + 1}</em>` : ''}</span><span class="num">${known ? 'Known' : inc > 0 ? when(sum(way)) : `${K.techCost(me, t)} insight`}</span>
          <small>${un.length ? un.map((o) => o.name).join(' · ') : x.d || ''}</small></button>`;
      };
      // The slip under the tree says everything about one discovery: the last one pointed at, tapped or found by the search.
      const info = (t) => {
        const x = TE[t], known = kn(t), cur = p.cur === t, can = K.canLearn(me, t), cost = K.techCost(me, t), way = K.pathTo(me, t), next = all.filter((k) => TE[k].req.includes(t));
        const st = known ? 'Known.' : cur ? `Researching now, ${when(cost - p.prog)} left.` : can ? `Ready to research: ${cost} insight, ${when(cost - p.prog)}.` : `${way.length} steps away: ${nm(way, ', then ')}. ${when(sum(way))} in all.`;
        return `<div class="head"><h3>${x.name} <span class="mute">${K.ERAS[x.era]}</span></h3>${known || cur || p.goal === t ? '' : `<button class="go" data-pick="${t}">${can ? 'Research' : 'Aim for'} ${x.name}</button>`}</div><p><b>${st}</b></p>
          ${K.unlocks(t, me).map((o) => `<p><b>${o.name}</b>, ${o.kind}. ${what(o)}</p>`).join('')}${x.d ? `<p>${x.d}</p>` : ''}<p class="mute">${x.req.length ? `Needs ${nm(x.req)}. ` : 'Needs nothing. '}${next.length ? `Leads to ${nm(next)}.` : ''}</p>`;
      };
      const now = p.cur ? `Researching <b>${TE[p.cur].name}</b>, ${when(K.techCost(me, p.cur) - p.prog)} left.${p.goal ? ` Aiming for <b>${TE[p.goal].name}</b>: ${aim.length} steps, ${when(sum(aim))}.` : ''}` : all.every(kn) ? 'Everything is known. Your insight now comes in as embers, 1 for every 2.' : 'Nothing is being researched.';
      show('Research: the Wall', `<div class="treetop"><input type="search" id="seek" placeholder="Search discoveries, units, buildings…" aria-label="Search research" autocomplete="off"><span id="hits" class="mute" aria-live="polite"></span><span class="keyrow"><span><i class="k known"></i>Known</span><span><i class="k on"></i>Researching</span><span><i class="k"></i>Ready</span><span><i class="k far"></i>Further off</span></span></div>
        <p>${now} Insight ${sign(inc)} a turn.<span class="mute hint">${matchMedia('(pointer:coarse)').matches ? 'Swipe to move along the Wall.' : 'Turn the mouse wheel or drag to move along the Wall.'}</span></p>
        <div class="treewrap" id="wall"><div class="tree" id="tree"><canvas class="threads" aria-hidden="true"></canvas>${K.ERAS.map((e, k) => `<h3 style="grid-column:${k * 2 + 1}/span 2"><span>${e} <small class="mute">${k < 2 ? 'recovered' : 'new'}</small></span></h3>`).join('')}${all.map(card).join('')}<svg class="pins" aria-hidden="true"></svg></div></div>
        <div class="slip" id="slip" aria-live="polite"></div>`);
      sheet.classList.add('wide');
      const tree = $('tree'), yarn = tree.querySelector('.threads'), links = [], tacks = tree.querySelector('.pins'), seek = $('seek'), slip = $('slip'), cards = [...tree.querySelectorAll('.tech')], touch = matchMedia('(pointer:coarse)').matches;
      const up = (t, o = new Set()) => { for (const r of TE[t].req) if (!o.has(r)) { o.add(r); up(r, o); } return o; }, down = (t, o = new Set()) => { for (const k of all) if (TE[k].req.includes(t) && !o.has(k)) { o.add(k); down(k, o); } return o; };
      // Yarn is strung from a tack on each discovery to a tack on everything that needs it. A length that has to pass a
      // whole column runs along the gap between two rows, so none of it is hidden under a card.
      const draw = () => {
        const R = {}, rows = [], L = [], E = [], used = {}, pins = new Map(); if (!tree.offsetWidth) return; links.length = 0;
        const bend = (o, a, b, c, d) => { for (let k = o.length ? 1 : 0; k <= 22; k++) { const t = k / 22, u = 1 - t; o.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); } return o; };
        // layout positions, not screen ones: the sheet is still dropping into place when this first runs
        for (const b of cards) { const x = b.offsetLeft, y = b.offsetTop, w = b.offsetWidth, h = b.offsetHeight, t = b.dataset.tech, q = (R[t] = { l: x, r: x + w, t: y, b: y + h, y: y + h / 2, x: x + w * 0.3 }), k = row[t], e = TE[t].tier; rows[k] = rows[k] ? [Math.min(rows[k][0], q.t), Math.max(rows[k][1], q.b)] : [q.t, q.b]; L[e] = Math.min(L[e] ?? 1e9, q.l); E[e] = Math.max(E[e] ?? 0, q.r); }
        const lg = rows[1] ? Math.max(2.5, Math.min(7, (rows[1][0] - rows[0][1]) / 3.2)) : 5, lanes = [rows[0][0] - 8, ...rows.map((r, k) => (rows[k + 1] ? (r[1] + rows[k + 1][0]) / 2 : r[1] + 8))], tack = (x, y, t) => pins.set(`${x},${y}`, kn(t) ? '#2f9e9a' : p.cur === t ? '#e0a21b' : '#d8503c');
        for (const t of all) for (const r of TE[t].req) {
          const a = R[r], b = R[t], ea = TE[r].tier, eb = TE[t].tier, x1 = a.r - 2, x2 = b.l + 2; let d;
          if (ea === eb) { d = [[a.x, a.b - 2], [a.x, b.t + 2]]; tack(a.x, a.b - 2, r); tack(a.x, b.t + 2, t); }
          else {
            tack(x1, a.y, r); tack(x2, b.y, t);
            if (eb - ea === 1) { const c = (x2 - x1) / 2; d = bend([], [x1, a.y], [x1 + c, a.y], [x2 - c, b.y], [x2, b.y]); }
            else {
              let k = 0; lanes.forEach((y, n) => { if (Math.abs(y - a.y) + Math.abs(y - b.y) < Math.abs(lanes[k] - a.y) + Math.abs(lanes[k] - b.y) - 0.5) k = n; });
              const y = lanes[k] + [0, -lg, lg][(used[k] = (used[k] || 0) + 1) % 3], xa = L[ea + 1], xb = E[eb - 1], m1 = (x1 + xa) / 2, m2 = (xb + x2) / 2;
              d = bend(bend([], [x1, a.y], [m1, a.y], [m1, y], [xa, y]), [xb, y], [m2, y], [m2, b.y], [x2, b.y]);
            }
          }
          links.push({ a: r, b: t, pts: d, c: kn(t) ? 0 : aim.includes(t) || p.cur === t ? 1 : 2 });
        }
        tacks.innerHTML = '<defs><radialGradient id="dome" cx=".33" cy=".29" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".24" stop-color="#fff" stop-opacity=".2"/><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs>' + [...pins].map(([k, c]) => `<g transform="translate(${k.replace(',', ' ')})"><circle class="sh" cx="2.4" cy="3.6" r="6"/><circle class="sh" cx="1.7" cy="2.6" r="5.5"/><circle r="5.5" fill="${c}"/><circle r="5.5" fill="url(#dome)"/><circle r="3.5" fill="none" stroke="rgba(0,0,0,.16)" stroke-width=".6"/></g>`).join('');
      };
      // The yarn is drawn with the same plies, shading and loose fibers as the yarn on the map: teal where the way is
      // known, gold along the way to what is being studied, lavender for the rest.
      const WOOLS = ['#2f9e9a', '#e2a51e', '#8f80cc'];
      const paint = (on) => {
        const k = Math.min(2, devicePixelRatio || 1), w = tree.offsetWidth, h = tree.offsetHeight, g = yarn.getContext('2d'); if (yarn.width !== Math.round(w * k) || yarn.height !== Math.round(h * k)) { yarn.width = Math.round(w * k); yarn.height = Math.round(h * k); }
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
        for (const pass of [0, 1]) for (const l of links) { const hl = !!on && on.has(l.a) && on.has(l.b); if (hl !== !!pass) continue; g.globalAlpha = on && !hl ? 0.16 : 1; K.art.yarn(g, [l.pts], hl ? 3.9 : 2.7, WOOLS[l.c], 'wool'); }
        g.globalAlpha = 1;
      };
      let shown = null, tapped = null, lit = null;
      const tell = (t) => { if (t === shown && slip.firstChild) return; shown = t; slip.scrollTop = 0; slip.innerHTML = t ? info(t) : '<p class="mute">This is the Wall. Every craft your people piece back together is pinned here, with yarn strung to what it leads to. The first two ages are crafts the Thinning took; the last two have never been known. Point at a card to read about it. Click one to research it, or one further off to aim for it: each step then starts by itself.</p>'; };
      const light = (t) => { if (t === lit) return; lit = t; const on = t ? new Set([t, ...up(t), ...down(t)]) : null; tree.classList.toggle('pick', !!on); for (const b of cards) b.classList.toggle('hl', !!on && on.has(b.dataset.tech)); paint(on); };
      const choose = (t) => { if (kn(t)) return; act(() => K.setGoal(me, t)); sheet.close(); };
      let rest = 0;   // the note changes only once the pointer rests on a card, so crossing other cards on the way down to read it leaves it alone
      tree.onfocusin = (e) => { const b = e.target.closest?.('.tech'); light(b ? b.dataset.tech : null); if (b) tell(b.dataset.tech); };
      tree.onmouseover = (e) => { const b = e.target.closest?.('.tech'); clearTimeout(rest); light(b ? b.dataset.tech : null); if (b) rest = setTimeout(() => tell(b.dataset.tech), shown ? 160 : 0); };
      tree.onmouseleave = tree.onfocusout = () => { clearTimeout(rest); light(null); };
      tree.onclick = (e) => { const b = e.target.closest('[data-tech]'); if (!b || dragged) return; const t = b.dataset.tech; if (touch && tapped !== t) { tapped = t; tell(t); return light(t); } choose(t); };
      slip.onclick = (e) => { const b = e.target.closest('[data-pick]'); if (b) choose(b.dataset.pick); };
      seek.oninput = () => { const q = seek.value.toLowerCase().split(/\s+/).filter(Boolean), hits = []; tree.classList.toggle('find', q.length > 0); for (const b of cards) { const hit = q.length > 0 && q.every((w) => b.dataset.find.includes(w)); b.classList.toggle('hit', hit); if (hit) hits.push(b.dataset.tech); } $('hits').textContent = q.length ? (hits.length ? `${hits.length} of ${all.length} match` : 'Nothing matches') : ''; if (hits.length) { tell(hits[0]); tree.querySelector('.tech.hit').scrollIntoView({ block: 'nearest', inline: 'center' }); } };
      seek.onkeydown = (e) => { if (e.key === 'Enter') tree.querySelector('.tech.hit')?.focus(); };
      // The Wall is wider than the window. The wheel moves along it, a held mouse button drags it, and it opens at the
      // column being worked on.
      const wall = $('wall'); let grab = null, dragged = false;
      wall.addEventListener('wheel', (e) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || wall.scrollWidth <= wall.clientWidth + 1) return; const d = e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? wall.clientWidth : 1), was = wall.scrollLeft; wall.scrollLeft += d; if (wall.scrollLeft === was) wall.scrollTop += d;   // at either end the wheel carries on down or up, for a window too short to show every row
        e.preventDefault(); }, { passive: false });
      wall.onpointerdown = (e) => { const r = wall.getBoundingClientRect(); if (e.pointerType !== 'mouse' || e.button || e.clientX - r.left > wall.clientWidth || e.clientY - r.top > wall.clientHeight) return; grab = { x: e.clientX, y: e.clientY, l: wall.scrollLeft, t: wall.scrollTop, on: false }; };
      wall.onpointermove = (e) => { if (!grab) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (!grab.on) { if (Math.hypot(dx, dy) < 6) return; grab.on = true; wall.classList.add('drag'); wall.setPointerCapture(e.pointerId); light(null); } wall.scrollLeft = grab.l - dx; wall.scrollTop = grab.t - dy; };
      wall.onpointerup = wall.onpointercancel = () => { if (grab && grab.on) { dragged = true; setTimeout(() => (dragged = false), 0); wall.classList.remove('drag'); } grab = null; };
      const at = p.cur || all.find((t) => !kn(t)), first = at && cards.find((b) => b.dataset.tech === at);
      tell(p.cur || null); draw(); paint(null); if (first) wall.scrollLeft = Math.max(0, first.offsetLeft - Math.max(40, (wall.clientWidth - first.offsetWidth) / 3)); if (window.ResizeObserver) new ResizeObserver(() => { draw(); paint(null); }).observe(tree);
      if (!touch) seek.focus();
    },
    realm() {
      const p = P(), ch = K.CHARTERS[p.ch], inc = K.income(me), keep = Math.round((1 - p.rate.study - p.rate.feast) * 100), pc = (v) => Math.round(v * 100);
      const rate = (k, name, icon, v, d) => `<div class="rate"><h3>${ic(icon)}${name}</h3>${k ? `<div class="row"><button data-r="${k}:-0.1" aria-label="Less ${name}">−</button><b class="num">${v}%</b><button data-r="${k}:0.1" aria-label="More ${name}">+</button></div>` : `<b class="num">${v}%</b>`}<p class="mute">${d}</p></div>`;
      show('Realm', `<h3>Where the embers go</h3><div class="split"><i style="width:${pc(p.rate.study)}%;background:#5cc6e8"></i><i style="width:${pc(p.rate.feast)}%;background:#ffc04d"></i><i style="width:${keep}%;background:#f08a2c"></i></div>
        <div class="guide">${rate('study', 'Study', 'insight', pc(p.rate.study), `Turns embers into insight. ${ch.name} allows up to ${pc(ch.max)}%.`)}${rate('feast', 'Feasts', 'cheer', pc(p.rate.feast), 'Each ember spent in a town adds 1 cheer there.')}${rate('', 'Treasury', 'embers', keep, 'What is left pays for units and rush work.')}</div>
        <p>Each turn: <b>${sign(inc.embers)}</b> embers after ${K.upkeep(me)} for units, and <b>${sign(inc.insight)}</b> insight. ${mineC().filter((c) => K.cityYield(c).mood.total < 0).map((c) => `<b class="bad">${c.name} is in unrest.</b>`).join(' ')}</p>
        <h3>How you govern</h3><div class="guide">${Object.keys(K.CHARTERS).map((k) => { const c = K.CHARTERS[k], on = p.ch === k; return `<button class="tech ${on ? 'known' : ''}" data-ch="${k}" ${K.canCharter(me, k) ? '' : 'disabled'}>${c.name}${on ? ' (now)' : ''}<small>${c.d}</small><small>Study up to ${pc(c.max)}%. ${c.garrison ? `Up to ${c.garrison} fighting ${c.garrison === 1 ? 'unit calms' : 'units calm'} each town.` : 'Troops do not calm towns.'}</small>${c.tech && !K.has(me, c.tech) ? `<small>Needs ${K.TECHS[c.tech].name}</small>` : ''}</button>`; }).join('')}</div><p class="mute">${p.turmoil ? `Research is paused for ${T(p.turmoil)} while the new charter settles.` : 'Changing pauses research for 2 turns.'}</p>`);
      body.onclick = (e) => {
        const a = e.target.closest('[data-r]'), b = e.target.closest('[data-ch]');
        if (a) { const [k, d] = a.dataset.r.split(':'), q = { ...p.rate }; q[k] += +d; act(() => K.setRates(me, q.study, q.feast)); pages.realm(); body.querySelector(`[data-r="${a.dataset.r}"]`)?.focus(); }
        if (b && !b.disabled) ask(`Proclaim ${K.CHARTERS[b.dataset.ch].name}?`, 'Research pauses for 2 turns while things settle.', 'Proclaim', () => { act(() => K.setCharter(me, b.dataset.ch)); pages.realm(); });
      };
    },
    rivals() {
      const met = (q) => S.cities.some((c) => c.p === q.id && P().seen[c.x]) || S.units.some((u) => u.p === q.id && B.visible(u.x)) || q.met;
      show('Peoples', S.players.filter((q) => !q.gloam && q.id !== me).map((q) => {
        const f = K.fac(q.id); if (!met(q)) return `<div class="people"><canvas class="pic"></canvas><h3>An unknown people</h3><p class="mute">Explore to find them.</p></div>`; q.met = true;
        const op = q.op[me], war = K.atWar(me, q.id), mood = !q.alive ? 'Gone from the world' : war ? 'At war with you' : op > 25 ? 'Friendly' : op > -8 ? 'Neutral' : 'Resentful', r = K.might(q.id) / K.might(me);
        return `<div class="people"><canvas class="pic" data-p="${q.id}"></canvas><h3>${f.name}, led by ${f.leader}</h3><p><b class="${war ? 'bad' : ''}">${mood}.</b> ${q.alive ? `${S.cities.filter((c) => c.p === q.id).length} towns, ${q.techs.length} discoveries, army ${r > 1.3 ? 'stronger than' : r < 0.75 ? 'weaker than' : 'about equal to'} yours.${q.pact[me] ? ' You share a study pact.' : ''}` : ''}</p>${q.alive ? `<div class="row">${war ? `<button data-d="peace:${q.id}">Offer peace</button>` : `<button data-d="gift:${q.id}" ${P().embers >= 50 ? '' : 'disabled'}>Gift 50 embers</button><button data-d="pact:${q.id}" ${q.pact[me] ? 'disabled' : ''} title="+10% insight for both. Needs a friendly people.">Study pact</button>${(() => { const o = K.swapOffer(me, q.id); return o ? `<button data-d="swap:${q.id}">Swap ${K.TECHS[o.give].name} for ${K.TECHS[o.get].name}</button>` : ''; })()}<button data-d="war:${q.id}">Declare war</button>`}</div>` : ''}</div>`;
      }).join('') || '<p>You are alone.</p>');
      body.querySelectorAll('canvas[data-p]').forEach((c) => portrait(c, 'warden', +c.dataset.p));
      body.onclick = (e) => {
        const b = e.target.closest('[data-d]'); if (!b) return; const [a, q] = b.dataset.d.split(':'), id = +q, nm = K.fac(id).name;
        if (a === 'war') return ask(`Declare war on the ${nm}?`, 'They will remember it, and any study pact ends.', 'Declare war', () => act(() => K.declare(me, id)));
        act(() => { if (a === 'swap') K.swap(me, id); if (a === 'gift') { K.gift(me, id, 50); note(`The ${nm} thank you.`, null, 'good'); } if (a === 'pact') note(K.pact(me, id) ? `You now study together with the ${nm}.` : `The ${nm} do not trust you enough yet. Gifts and time help.`); if (a === 'peace') { if (K.wantsPeace(id, me)) K.peace(me, id); else note(`The ${nm} refuse peace for now.`, null, 'bad'); } });
        pages.rivals();
      };
    },
    towns() {
      show('Towns', mineC().length ? `<div style="overflow-x:auto"><table><tr><th>Town</th><th>Pop.</th><th>Harvest</th><th>Labor</th><th>Insight</th><th>Embers</th><th>Cheer</th><th>Making</th></tr>${mineC().map((c) => { const { y, eat, mood } = K.cityYield(c); return `<tr><td><button data-c="${c.id}">${c.name}</button></td><td>${c.pop}</td><td>${sign(y[0] - eat)}</td><td>${n1(y[1])}</td><td>${n1(y[2])}</td><td>${n1(y[3])}</td><td class="${mood.total < 0 ? 'bad' : ''}">${sign(mood.total)}</td><td>${c.q ? K.item(c.q, me).name : 'Nothing'}</td></tr>`; }).join('')}</table></div>` : '<p>Found your first town with the Founders.</p>');
      body.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { sheet.close(); openTown(K.city(+b.dataset.c)); } };
    },
    goals() {
      const live = S.players.filter((p) => !p.gloam), rank = live.filter((p) => p.alive).sort((a, b) => K.score(b.id) - K.score(a.id)), d = mineC().find((c) => c.q === 'w:daystar'), l = K.lightShare(me);
      show('Victory', `<div class="goal"><h3>Radiance: light ${K.LIGHT_GOAL * 100}% of all land</h3>${meter(l, K.LIGHT_GOAL)}<p class="mute">You light ${Math.floor(l * 100)}%. Towns, Beacons and Lantern towers add light.</p></div>
        <div class="goal"><h3>The Daystar: complete the last great work</h3>${meter(K.has(me, 'heliology') ? (d ? 0.5 + (d.lab / K.WORKS.daystar.cost) / 2 : 0.5) : 0.5 * (1 - K.pathTo(me, 'heliology').length / (function all(t, o) { if (!o.has(t)) { o.add(t); K.TECHS[t].req.forEach((r) => all(r, o)); } return o; })('heliology', new Set()).size), 1)}<p class="mute">Research Heliology, then build the Daystar in one of your towns.</p></div>
        <div class="goal"><h3>Conquest: outlast every rival</h3>${meter(live.filter((p) => !p.alive).length, live.length - 1)}<p class="mute">${live.filter((p) => p.alive).length - 1} rival peoples remain.</p></div>
        <div class="goal"><h3>Legacy: lead when turn ${K.MAX_TURNS} ends</h3><table>${rank.map((p) => `<tr><td>${p.id === me || p.met ? K.fac(p.id).name : 'An unknown people'}</td><td class="num">${K.score(p.id)} points</td></tr>`).join('')}</table></div>`);
      body.onclick = null;
    },
    help() {
      show('Guide', `<div class="guide"><section><h3>Your first turns</h3><p>Select the Founders and choose Found town. Set what the town makes, pick research, then send the Wayfarer to explore. The big button always takes you to the next decision. Each discovery is announced on its own card, which shows what it gives you. With a unit selected, click one of your towns to send it there. Click a town with nothing selected to open it. Its panel has a \"Units here\" line: open it and click a unit to select it. When nothing is waiting for you, the turn ends by itself after a moment, and quiet turns pass on their own. Click anywhere or press a key to hold the turn; bad news holds it too. You can switch this off in the Menu.</p></section>
        <section><h3>What towns produce</h3><p>Harvest grows the town, and each person eats 2. Labor makes units and buildings. Insight pays for research. Embers pay for units and can finish work early.</p></section>
        <section><h3>Keeping people happy</h3><p>Every town is content up to 5 people. Beyond that it needs cheer from a Hearth hall, feasts, great works or a garrison. A town below zero falls into unrest and stops working. At +3 it is jubilant.</p></section>
        <section><h3>Ruling the realm</h3><p>The Realm page splits embers between study, feasts and the treasury, and sets how you govern. Each charter suits a different plan.</p></section>
        <section><h3>Roads and trade</h3><p>Moving along a road costs a third of a move. A Packtrain sells a load in a town at least 4 tiles from its home town for embers and insight, then goes home to load again. Foreign towns pay half as much again. Tell it to trade automatically (key A) and it runs its route by itself. A market pays full price once every 16 turns, so more routes need more towns. A loaded Packtrain can also give its labor to a great work, which uses it up. Friendly peoples will swap discoveries.</p></section>
        <section><h3>Other peoples</h3><p>The Peoples page shows what each people thinks of you. There you can declare war, make peace, send a gift, agree a pact or swap discoveries. Walk an Envoy up to a foreign town and choose Parley: they think better of you and share a discovery. Every people has one unit and one building nobody else can make, in place of a common one; the Chronicle names yours.</p></section>
        <section><h3>Ships and kites</h3><p>A town on the coast builds ships once you know Keelcraft, and a Slipway gives each new ship a rank. Ships stay on the water and in your own harbors; Skiffs keep to shoals and lakes. Cloud kites and Sky barges fly over anything but peaks. Ships and fliers cannot take a town. Lakes are fresh water: boats can cross them, but no fleet is built there.</p></section>
        <section><h3>The story</h3><p>You are your people's Keeper. The board is their Table, the map they are piecing back together by hand, and the research tree is the Wall, where each recovered craft is pinned. The Chronicle explains the one rule behind all of it, and holds the story so far. A new chapter opens with each age. Pages of the old chronicle turn up in sunken archives, when an Envoy is received, and when you finish a great work.</p></section>
        <section><h3>Light and mist</h3><p>Towns and Beacons cast light. Your units fight 20% better in your own light and heal faster there. The Gloam rises from unlit land, and is 25% weaker inside any light.</p></section>
        <section><h3>Fighting</h3><p>Select a fighting unit, then click an enemy next to it. Archers and other ranged units reach two tiles or more. Tiles you can strike are marked red; point at one first to see the forecast. Shades can always be attacked. Another people can only be attacked while you are at war with them: click one of their units or towns beside your unit and the game asks whether to declare war, or declare it under Peoples. Highlands, groves and Fortify help defenders. Only close fighters can capture a town, once its health runs out, and a captured town gives up part of its people's embers. A river helps whoever defends behind it. A town's defense counts half of its best defender, so a fortified shield unit inside is worth having. At war, a fighting unit standing on the other people's land can wreck the improvement or the road there.</p></section>
        <section><h3>Growing</h3><p>A town holds any number of your units. They are listed under Units here in the town's panel: click one to select it, or tick several and Activate, Fortify or Sleep them together. Borders widen at population 4. Tenders improve land and lay roads, by hand or automatically. Each extra town makes research 6% dearer. Founders standing in one of your towns can join it instead, adding one to its population. A town with nothing worth making can do Coalmaking, which turns its labor into embers.</p></section>
        <section><h3>Keys</h3><table><tr><td>Enter</td><td>Next decision or end turn</td></tr><tr><td>Shift + Enter</td><td>End turn now</td></tr><tr><td>N or W</td><td>Next unit; this one waits for later</td></tr><tr><td>Space</td><td>Skip this unit's turn</td></tr><tr><td>B</td><td>Found town</td></tr><tr><td>F or H</td><td>Fortify: defend here until moved</td></tr><tr><td>S</td><td>Sleep until an enemy comes near</td></tr><tr><td>E</td><td>Explore by itself, turn after turn</td></tr><tr><td>A</td><td>Automatic work for a Tender, explore for the rest</td></tr><tr><td>R</td><td>Build road</td></tr><tr><td>G</td><td>Show or hide the grid</td></tr><tr><td>T / M / P / C / V / L</td><td>Research / Realm / Peoples / Towns / Victory / Chronicle</td></tr><tr><td>Right-click, Shift + click or a long press</td><td>Move onto a tile that holds another of your units</td></tr><tr><td>Arrows, + and -</td><td>Move and zoom the map</td></tr></table></section></div>`);
      body.onclick = null;
    },
    story() {
      const f = S ? K.fac(me) : K.FACTIONS[pickF], era = S ? eraNow() : -1, n = S ? P().pages || 0 : 0, last = !!S && K.has(me, 'heliology'), sec = (h, inner) => `<section><h3>${h}</h3>${inner}</section>`, who = L.peoples[f.key], dl = (l) => `<dl class="craft">${l.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
      show('Chronicle', `<div class="book">${sec('The world before', ps(L.world))}
        ${sec('How the world works', ps(L.keeping.rule) + `<h4>What you are doing</h4>${dl(L.keeping.doing)}<h4>What it is made of, and why</h4>${dl(L.keeping.made)}`)}
        ${sec(`${S ? 'Your people' : 'The people you will lead'}: the ${f.name}`, `<p>${who.from}</p><p>${who.now}</p><p><b>What they kept.</b> ${who.kept}</p><p><b>Theirs alone.</b> ${own(f).map((o) => `The ${o.name}: ${o.d}`).join(' ')}</p><p class="creed">“${who.creed}”</p>`)}
        ${S ? sec('The story so far', L.chapters.map((c, k) => (k <= era ? `<details ${k === era ? 'open' : ''}><summary>Chapter ${k + 1}: ${c.title}</summary>${ps(c.text)}</details>` : `<p class="mute">Chapter ${k + 1} opens with the age of ${K.ERAS[k]}.</p>`)).join('')) : ''}
        ${S ? sec(`The old chronicle: ${n + (last ? 1 : 0)} of ${L.pages.length} pages`, `<p class="mute">Pages turn up in sunken archives, when a foreign town receives your Envoy, and when you finish a great work. The last page cannot be found. It has to be worked out.</p><div class="leaves">${L.pages.map((pg, k) => (k < n || (k === K.PAGES && last) ? leaf(k) : `<figure class="leaf blank"><figcaption>Page ${k + 1}</figcaption><p>${k === K.PAGES ? 'Not yet worked out.' : 'Not yet found.'}</p></figure>`)).join('')}</div>`) : ''}
        ${sec('The other peoples', K.FACTIONS.filter((x) => x !== f).map((x) => `<p><b>${x.name}.</b> ${L.peoples[x.key].from} <span class="creed">“${L.peoples[x.key].creed}”</span></p>`).join(''))}
        ${sec('The Gloam', ps(L.gloam) + (era >= 3 ? `<p>${L.umbral}</p>` : ''))}</div>`);
      body.onclick = null;
    },
    menu() {
      const dark = document.documentElement.dataset.ui === 'dark';
      show('Menu', `<p>${K.app ? K.app.saved : 'The game saves itself in this browser after every action.'}</p><div class="row"><button data-m="theme">${dark ? '☀ Light panels' : '☾ Dark panels'}</button><button data-m="sound">${mute ? 'Sound is off: turn on' : 'Sound is on: turn off'}</button><button data-m="hear"${mute ? ' disabled' : ''}>Test sound</button><button data-m="music">${K.music.on() ? 'Music is on: turn off' : 'Music is off: turn on'}</button><button data-m="grid">${A.grid ? 'Hide grid' : 'Show grid'}</button><button data-m="autoend" aria-pressed="${autoEnd}" title="When on, the turn ends by itself whenever nothing is waiting for you. A click or key holds it.">Automatic turn end: ${autoEnd ? 'on' : 'off'}</button><button data-m="title">Leave to title</button>${K.app ? K.app.menu() : ''}</div><h3>What happened</h3><div>${S.log.filter((l) => l.p === me).slice(-25).reverse().map((l) => { const d = document.createElement('div'); d.textContent = `Turn ${l.t}: ${l.msg}`; return d.outerHTML; }).join('') || 'Nothing yet.'}</div>`);
      body.onclick = (e) => { const m = e.target.closest('[data-m]')?.dataset.m; if (m === 'theme') { theme(dark ? 'light' : 'dark'); pages.menu(); } if (m === 'sound') { mute = !mute; store.set('kindlemark.mute', mute ? '1' : '0'); if (!mute) SND.town(); pages.menu(); } if (m === 'hear') SND.tech(); if (m === 'music') { K.music.set(!K.music.on()); K.music.wake(audio); pages.menu(); } if (m === 'grid') { A.grid = !A.grid; store.set('kindlemark.grid', A.grid ? '1' : '0'); B.refresh(); pages.menu(); } if (m === 'autoend') { autoEnd = !autoEnd; store.set('kindlemark.autoend', autoEnd ? '1' : '0'); pages.menu(); } if (m === 'title') { if (!S.over) store.set(KEY, JSON.stringify(S)); sheet.close(); showTitle(); } if (K.app && m) K.app.click(m, () => pages.menu()); };
    },
  };
  function open(k) { clearTimeout(endT); endT = 0; if (S) { byPlayer = true; pend0 = !!todo(); pages[k](); } }
  function finale() {
    const o = S.over, won = o.p === me, how = { radiance: 'light', daystar: 'the Daystar', conquest: 'conquest', legacy: 'legacy' }[o.how]; store.del(KEY);
    show(won ? 'The mist is broken' : 'Another people prevails', `<p>${won ? `Your ${K.fac(me).name} won by ${how} on turn ${o.turn}.` : P().alive ? `The ${K.fac(o.p).name} won by ${how} on turn ${o.turn}.` : `Your people fell on turn ${o.turn}.`}</p><div class="book">${ps(L.endings[won ? o.how : P().alive ? 'lost' : 'fallen'])}</div><p>Your score: <b>${K.score(me)}</b></p><div class="row"><button class="go" id="again">New world</button><button id="stay">Look at the map</button></div>`);
    body.onclick = null; $('again').onclick = () => { sheet.close(); showTitle(); }; $('stay').onclick = () => sheet.close();
  }
  document.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => open(b.dataset.open)));
  $('study').onclick = () => open('tech');
  for (const ev of ['pointerdown', 'wheel']) addEventListener(ev, hold, { capture: true, passive: true });
  $('end').onclick = () => (S.over ? finale() : next(true));
  $('force').onclick = end;

  let byMouse = false;
  addEventListener('pointerdown', () => { byMouse = true; }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Tab') byMouse = false; }, true);
  addEventListener('click', (e) => { if (byMouse && e.detail > 0) e.target.closest?.('#hud button')?.blur(); }, true);
  addEventListener('keydown', (e) => {
    if (!S || sheet.open || e.ctrlKey || e.metaKey || e.altKey || /SELECT|INPUT/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(), u = unit(), pan = { arrowleft: [-70, 0], arrowright: [70, 0], arrowup: [0, -70], arrowdown: [0, 70] }[k];
    hold();
    if (pan) { e.preventDefault(); return B.pan(...pan); }
    if (k === ' ') { if (e.target.closest?.('button')) return; e.preventDefault(); return u && unitAct('skip'); }
    if (k === 'enter') { if (e.target.closest?.('button') && e.target.id !== 'end') return; e.preventDefault(); return e.shiftKey ? end() : next(true); }
    if (k === 'escape') { const was = town != null; town = null; pick(null); return was && closedTown(); }
    if (k === '+' || k === '=') return B.zoom(1.15); if (k === '-') return B.zoom(1 / 1.15);
    if (k === 'g') { A.grid = !A.grid; store.set('kindlemark.grid', A.grid ? '1' : '0'); return B.refresh(); }
    if (u && k === 'r' && K.jobs(u).includes('road') && u.mv > 0) return unitAct('job:road');
    if (k === 'n') return next(false, true);
    const page = { t: 'tech', m: 'realm', p: 'rivals', c: 'towns', v: 'goals', l: 'story' }[k]; if (page) return open(page);
    if (u) { if (k === 'b' && u.ty === 'founders') unitAct('found'); if (u.job) return; if ((k === 'h' || k === 'f') && K.U(u).str) unitAct('fort'); if (k === 'w') unitAct('wait'); if (k === 's') unitAct('sleep'); if (k === 'e' && !K.U(u).civ) unitAct('explore'); if (k === 'a') unitAct(u.ty === 'tender' || u.ty === 'packtrain' ? 'auto' : !K.U(u).civ ? 'explore' : ''); }
  });
  // the Windows app shows its own pages (about, updates) on the same sheet, and saves before it closes
  K.ui = { show: (title, html) => { if (!sheet.open) { byPlayer = true; pend0 = false; } show(title, html); body.onclick = null; return body; }, save: () => { if (S && !S.over) store.set(KEY, JSON.stringify(S)); } };
  window.claude?.hot?.snapshot?.(() => (S && !S.over ? { game: S } : {}));
  const boot = (d) => { if (d?.game) { K.load(d.game); enter(); } else showTitle(); };
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
})();
