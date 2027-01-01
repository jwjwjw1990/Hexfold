/* Screens, input, progress and the two modes. */
(function (root) {
  const HF = root.HF, $ = (id) => document.getElementById(id), body = document.body;
  const now = () => performance.now();

  /* ---------- Saved progress ---------- */
  const KEY = 'hexfold-2'; // 2 = colour chain; levels from version 1 were different
  const save = { level: 1, rings: {}, seen: {}, best: { boards: 0, folds: 0 }, sound: true, fx: true, musicMenu: true, musicPlay: true, numbers: false, motion: true, auto: true, off: {}, tune: {}, welcomed: false, egg: {}, hints: { n: HF.HINTS.max, t: 0 } };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* private window */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* same */ } };
  // Arrow tiles got a stricter rule: explain them once more to players who know the old one.
  if (!save.arrows2) { delete save.seen.O; save.arrows2 = true; }
  // The easter egg used to have secret palettes, second of four; they are biomes now.
  if ('palette' in save.egg) { const { next, world, menu } = save.egg; save.egg = { next: [0, 1, 1, 2][next] || 0, world, menu }; }
  const T = Object.assign({}, HF.COUNTDOWN, save.tune); // live countdown settings

  const view = new HF.Renderer($('board')), tut = new HF.Tutorial(view);
  const G = (HF.game = { mode: 'classic', screen: 'home', board: null, view, T });

  /* ---------- Look ---------- */
  function paint(pal) {
    const s = document.documentElement.style, a = pal.tiles[3];
    for (const k of ['line', 'cell', 'ink']) s.setProperty('--' + k, pal[k]);
    s.setProperty('--accent', a); s.setProperty('--accent-d', HF.shade(a)); s.setProperty('--on-accent', HF.over(a));
    document.querySelector('meta[name=theme-color]').content = pal.line;
  }
  const caption = (html) => { $('caption').classList.remove('sr'); if ($('caption').innerHTML !== html) $('caption').innerHTML = html; };
  const chip = (color) => `<i style="background:${view.pal.tiles[color]}"></i>`;
  const news = new HF.Intro(view, chip, (k) => { if (!G.dev) { save.seen[k] = 1; store(); } });
  function toggles() {
    view.numbers = save.numbers; HF.audio.on = save.sound;
    $('b-numbers').setAttribute('aria-pressed', save.numbers);
    HF.calm.matches = !save.motion; body.classList.toggle('calm', !save.motion);
    HF.audio.fx = save.fx; HF.off = save.off; music(); if (!save.sound || !save.fx) HF.audio.hush();
    $('b-sound').setAttribute('aria-pressed', save.sound);
    view.poke();
  }

  // Browsers only allow sound after the first tap or key.
  let touched = false;
  function music() {
    const home = G.screen === 'home';
    HF.audio.media(save.fx || (home ? save.musicMenu : save.musicPlay));
    HF.audio.music(touched && !document.hidden && (home ? save.musicMenu : save.musicPlay) ? (home ? 'menu' : 'play') : null);
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (!touched) { touched = true; music(); } HF.audio.wake(); }, true);
  document.addEventListener('visibilitychange', music);

  /* ---------- Easter egg: HELLO on the title, see eggs.js ---------- */
  const eggs = new HF.Eggs({ view, state: save.egg, store, world: () => world() });
  /* The egg button and its menu are on the title screen, from the moment the world has been opened. */
  const SONGS = { title: 'Waltz', symphony: 'Symphony', buildup: 'Build-up' };
  function eggMenu(open) {
    const m = $('egg-menu'), b = $('b-egg'), had = m.contains(document.activeElement);
    b.setAttribute('aria-expanded', !!open); m.hidden = !open;
    if (!open) { if (had) b.focus({ preventScroll: true }); return; }
    const item = (kind, which, label) => `<button data-egg="${kind}" data-which="${which}">${label}</button>`;
    const group = (name, list) => `<h3>${name}</h3><div>${list.join('')}</div>`;
    m.innerHTML = `<button class="world" data-egg="world">World level<small>Map ${worldNo() + 1} of ${HF.WORLD.colours.length}</small></button>`
      + group('Songs', HF.audio.pieces.map((p) => item('play', p, SONGS[p] || p)))
        + group('Greets', HF.Eggs.TEXTS.map((t) => item('say', t, HF.Eggs.label(t)))
          .concat(item('hello', '', 'HELLO WORLD')));
    m.scrollTop = 0; m.style.top = b.getBoundingClientRect().bottom + 6 + 'px';
    m.querySelector('button').focus({ preventScroll: true });
  }
  $('egg-menu').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const { egg, which } = b.dataset;
    eggMenu(false);
    if (egg === 'world') world();
    else if (egg === 'hello') eggs.hatch('world');
    else eggs.hatch(egg, which);
  };
  // Closes with a tap beside it (which does nothing else) and with Escape.
  addEventListener('pointerdown', (e) => { if (!$('egg-menu').hidden && !e.target.closest('#egg-menu, #b-egg')) { eggMenu(false); if (e.target === view.cv) e.stopPropagation(); } }, true);
  addEventListener('keydown', (e) => { if (!$('egg-menu').hidden) { if (e.key === 'Escape') { e.preventDefault(); eggMenu(false); } e.stopPropagation(); } }, true);
  addEventListener('resize', () => eggMenu(false));

  // Any button also ends HELLO WORLD.
  addEventListener('click', (e) => { if (view.greeting && e.target.closest('button')) eggs.quiet(); }, true);
  $('b-egg').onclick = () => eggMenu($('egg-menu').hidden);
  $('b-egg').onanimationend = () => $('b-egg').classList.remove('hatch');
  addEventListener('pointermove', (e) => { if (view.saying) view.look = { x: e.clientX, y: e.clientY, at: now() }; });

  /* ---------- Home ---------- */
  function home() {
    eggs.quiet(); closeSheet(); stopClock(); tut.stop(); news.stop();
    G.screen = body.dataset.screen = 'home'; G.board = null; body.dataset.mode = 'classic'; music();
    const pal = HF.paletteFor(save.level);
    paint(pal); view.snug = false;
    const L = (letter, q, r, color, axis) => ({ letter, q, r, color, axis, lock: -1 });
    view.show([
      L('H', -1, -1, 0, 0), L('E', 0, -1, 2, 1), L('X', 1, -1, 3, 0),
      L('F', -2, 0, 3, 2), L('O', -1, 0, 1, 1), L('L', 0, 0, 4, 0), L('D', 1, 0, 0, 2),
    ], null, pal, 'home');
    playLabel();
  }
  setInterval(() => { if (G.screen === 'home' && !document.hidden && now() > eggs.busy && now() > eggs.at + 1500) view.turn(Math.floor(Math.random() * 7)); }, 2200);

  /* ---------- Starting a board ---------- */
  function begin(level, pal, screen) {
    eggs.quiet(); tut.stop(); news.stop();
    G.screen = body.dataset.screen = 'play'; body.dataset.mode = G.mode; music();
    closeSheet();
    G.level = level; G.board = new HF.Board(level); G.past = []; G.lost = false;
    $('tools').hidden = $('chain').hidden = $('title').hidden = false; $('won').hidden = $('b-skip').hidden = true;
    paint(pal);
    view.snug = !!level.snug;
    const wait = view.show(level.tiles, G.board, pal, screen || 'play');
    if (ringOn()) view.goal = [level.goal];
    G.readyAt = now() + wait;
    chain(); buttons(); view.cv.focus({ preventScroll: true });
  }

  const ringOn = () => G.mode === 'classic' && (G.n === 0 || !HF.off.G);

  // Level 0. Leaves room above and below the board for the balloons.
  function tutorial() {
    G.mode = 'classic'; G.n = 0; G.dev = false; stopClock(); save.welcomed = true; store();
    begin(tut.level, HF.paletteFor(1), 'tutorial');
    $('t-main').textContent = 'Level 0'; $('t-sub').textContent = 'Tutorial';
    caption(''); $('tools').hidden = true; $('b-skip').hidden = false;
    tut.start(); tut.show(G.readyAt - now() + 250);
  }
  function welcome() {
    sheet(`<h2>Welcome to Hexfold!</h2><p>Would you like a short tutorial?</p>
      <div class="row"><button class="btn primary" data-do="tutorial">Yes</button><button class="btn" data-do="no-tutorial">No</button></div>`);
  }

  // Bigger boards get an upright shape on an upright screen.
  const sized = (spec) => Object.assign(spec, { tall: spec.tiles > 14 && view.H > view.W * 1.2 });

  // dev = opened from the dev menu: plays the same, saves nothing.
  function classic(n, dev, again) {
    G.mode = 'classic'; stopClock(); G.n = n; G.dev = !!dev;
    begin(HF.generate(sized(HF.levelSpec(n)), n), HF.paletteFor(n));
    $('t-main').textContent = 'Level ' + n; $('t-sub').textContent = view.pal.name;
    intro(); explain(again);
  }
  // The secret level of the easter egg. Not part of the progress.
  // Every visit has the next set of colours, and the first one brings the egg button.
  const worldNo = () => (save.egg.world || 0) % HF.WORLD.colours.length;
  function world() {
    const n = worldNo(), e = save.egg;
    e.world = (n + 1) % HF.WORLD.colours.length; if (!e.menu) $('b-egg').classList.add('hatch'); // seen on the way back to the title
    e.menu = true; $('b-egg').hidden = false; store();
    G.mode = 'world'; stopClock(); G.n = 0; G.dev = false;
    begin(HF.WORLD.level(n), HF.WORLD.pal);
    $('t-main').textContent = 'Hello world'; $('t-sub').textContent = `Map ${n + 1} of ${HF.WORLD.colours.length}`; caption('');
  }
  function intro() {
    if (G.n === 0) return caption('');
    if (G.mode === 'countdown') return caption('');
    if (G.dev) return caption(HF.devInfo(G));
    caption(['', 'Tap a tile, then a neighbour of the same colour. Two become one of the next colour.',
      `Two ${chip(HF.LAST)} disappear. Clear the whole board.`, 'The tile you fold onto is the one that stays.',
      'Not every match is a good one. Think ahead, or undo.'][G.n] || '');
  }

  // First level that has element k.
  const debut = (k) => { let n = 1; while (n < 200 && !HF.elementsAt(n).includes(k)) n++; return n; };
  /* A balloon explains an element in the level that introduces it, and in any other
     level if this player has not had the explanation yet. Not again on a retry. */
  function explain(again) {
    const seen = (k) => save.seen[k] || G.dev;
    const kinds = again ? [] : HF.elementsAt(G.n).split('').filter((k) => debut(k) === G.n || !seen(k));
    if (!again && !kinds.length && G.n > 4 && ringOn() && !seen('G')) kinds.push('G');
    news.open(kinds, G.board, G.level.goal, Math.max(0, G.readyAt - now()) + 100);
  }

  // The colour order of this level, above the buttons.
  function chain() {
    const k = $('chain'), pal = view.pal, first = Math.min(...G.level.tiles.map((t) => t.color)), n = HF.LAST - first + 1;
    const d = Math.min(devicePixelRatio || 1, 2.5), step = 42, w = n * step + 56, h = 40, c = k.getContext('2d');
    k.width = w * d; k.height = h * d; k.style.width = w + 'px'; c.scale(d, d);
    for (let i = 0; i <= n; i++) {
      const x = 28 + i * step;
      if (i) arrow(c, x - step / 2, h / 2, 4, pal.ink);
      if (i < n) HF.drawTile(c, x, h / 2, 15, { color: first + i, axis: 1, lock: -1 }, pal, { numbers: save.numbers });
      else { HF.drawHex(c, x, h / 2, 15, pal.ink); HF.drawHex(c, x, h / 2, 12.5, pal.line); }
    }
    k.setAttribute('aria-label', `Colour order: ${n} colours, each folds into the next, the last one disappears`);
  }
  function arrow(c, x, y, s, color) {
    c.strokeStyle = color; c.lineWidth = s * 0.5; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x - s * 0.45, y - s); c.lineTo(x + s * 0.45, y); c.lineTo(x - s * 0.45, y + s); c.stroke();
  }

  /* ---------- Countdown ---------- */
  function countdown() {
    G.mode = 'countdown'; G.dev = false; G.time = T.start; G.b = 0; G.folds = 0; G.seed = Math.floor(Math.random() * 1e9);
    nextBoard();
  }
  const countdownLevel = () => 1 + (G.b - 1) * 3 + (save.level - 1); // whose colours this board has
  function nextBoard() {
    G.b++;
    begin(HF.generate(sized(HF.countdownSpec(G.b)), G.seed + G.b), HF.paletteFor(countdownLevel()));
    caption(''); $('t-sub').textContent = 'Board ' + G.b;
    startClock();
  }
  const foldTime = () => Math.max(T.foldMin, T.fold - T.foldDecay * (G.b - 1));
  function addTime(s) {
    G.time = Math.min(T.max, G.time + s);
    const g = $('gain'); g.textContent = (s > 0 ? '+' : '−') + Math.abs(s).toFixed(1); g.classList.remove('go'); void g.offsetWidth; g.classList.add('go');
  }
  let ticking = 0, last = 0;
  function startClock() { stopClock(); last = now(); ticking = requestAnimationFrame(tick); }
  function stopClock() { cancelAnimationFrame(ticking); ticking = 0; }
  function tick(t) {
    const dt = Math.max(0, Math.min(0.25, (t - last) / 1000)); last = t;
    const before = G.time;
    // The clock waits for the tiles to appear, and while a menu or balloon is open.
    if (t > G.readyAt && G.board.left && $('overlay').hidden && !news.on && !document.hidden) G.time -= dt;
    if (G.time < 6 && Math.ceil(G.time) < Math.ceil(before)) HF.audio.tick();
    const v = Math.max(0, G.time);
    const clock = v < 10 ? v.toFixed(1) : String(Math.ceil(v));
    // Digits differ in width in this font; equal boxes keep the clock from jittering.
    if ($('t-main').textContent !== clock) $('t-main').innerHTML = clock.replace(/\d/g, '<i>$&</i>');
    $('title').classList.toggle('low', v < 10);
    $('clockbar').firstElementChild.style.transform = `scaleX(${v / T.max})`;
    if (v <= 0) return timeUp();
    ticking = requestAnimationFrame(tick);
  }
  function timeUp() {
    stopClock(); HF.audio.over();
    const boards = G.b - 1, best = save.best, record = boards > best.boards || (boards === best.boards && G.folds > best.folds);
    if (record) { save.best = { boards, folds: G.folds }; store(); }
    sheet(`<h2>Time’s up</h2><div><div class="score">${boards}</div>${boards === 1 ? 'board' : 'boards'} cleared, ${G.folds} folds</div>
      <p>${record ? 'Your best run so far.' : `Best run: ${best.boards} ${best.boards === 1 ? 'board' : 'boards'}, ${best.folds} folds`}</p>
      <div class="row"><button class="btn primary" data-do="again">Play again</button><button class="btn" data-do="home">Menu</button></div>`, false);
  }

  /* ---------- Playing ---------- */
  function buttons() {
    $('b-undo').disabled = $('b-restart').disabled = !G.past.length;
    $('b-undo').classList.toggle('call', G.lost);
    hintLabel();
  }
  const hintsNow = () => HF.hintsAt(save.hints, Date.now());
  const hintLimit = () => G.mode !== 'countdown' && !G.dev; // Countdown charges time, the dev menu saves nothing
  function hintLabel() {
    const text = hintLimit() ? `Hints (${hintsNow().n}/${HF.HINTS.max})` : 'Hint';
    if ($('b-hint').textContent !== text) $('b-hint').textContent = text;
  }
  setInterval(hintLabel, 5000); // one may have come back
  // For small tiles: which ones is the player likely to mean? See Renderer.hit.
  const likely = (i) => { const b = G.board, s = view.sel; return s >= 0 && b.has(s) && i !== s && !!b.foldBetween(s, i) ? true : s < 0 && [0, 1, 2, 3, 4, 5].some((d) => b.foldFrom(i, d)); };
  const over = () => !G.board || !G.board.left || (G.mode === 'countdown' && G.time <= 0);

  function doFold(m) {
    const b = G.board, u = b.apply(m);
    const gain = G.mode === 'countdown' ? foldTime() : 0;
    G.past.push({ u, gain }); G.folds++;
    view.sel = -1; view.hint = null;
    const land = view.fold(u);
    HF.audio.fold(u.c, land / 1000, u.c === HF.LAST);
    if (u.opened) { view.unlock(u.opened, land + 200); HF.audio.unlock(); }
    if (gain) addTime(gain);
    if (!b.left) return cleared(m, land);
    G.lost = !b.moves().length;
    if (G.lost) caption('No folds left. Undo a few, or restart.');
    else if (G.mode === 'countdown' || (G.n > 1 && !G.dev)) caption('');
    else intro();
    buttons();
    if (tut.on) return tut.next(land + 450);
    const known = view.stuck.length; warn(land + 380);
    // The first stuck tile ever is explained; after that only when it is tapped.
    if (view.stuck.length > known && !save.seen.X && !told) { told = true; news.open(['X'], b, G.level.goal, land + 750); }
  }
  let told = false; // for the dev menu, which saves nothing
  const warn = (delay) => view.warn(G.board.stuck(), delay);

  function cleared(m, land) {
    const t = G.board.tiles[m.b], board = G.board, world = G.mode === 'world';
    const gold = ringOn() && m.b === G.level.goal; // the last fold landed on the ringed tile
    const auto = gold && save.auto && HF.autoNext(G.n), pace = view.pace = auto ? auto.pace : 1;
    HF.audio.win(pace); caption('');
    if (G.mode !== 'countdown') view.finish(world ? m.b : G.level.goal, world ? 'Hello world' : 'Level ' + G.n, gold ? 'PERFECT' : 'CLEARED', land + 200 / pace, 700 / pace);
    if (gold) { view.win(land + 900 / pace); HF.audio.ring(pace); }
    setTimeout(() => view.board === board && view.celebrate(t.q, t.r, gold || world), land + 200 / pace);
    if (G.mode === 'countdown') {
      addTime(T.board);
      setTimeout(() => { if (G.board === board && G.mode === 'countdown' && G.screen === 'play') nextBoard(); }, land + 700);
      return;
    }
    if (!G.dev) {
      if (gold && G.n) save.rings[G.n] = 1;
      for (const k of HF.elementsAt(G.n)) save.seen[k] = 1;
      if (gold) save.seen.G = 1;
      save.level = Math.max(save.level, G.n + 1); store();
    }
    $('tools').hidden = true;
    if (tut.on) { tut.stop(); $('b-skip').hidden = true; }
    const had = !G.dev && save.rings[G.n];
    if (ringOn() && !gold) HF.audio.apart(view.lose(land + 900));
    $('chain').hidden = true;
    caption(`${world ? 'The world' : 'Level ' + G.n}${gold ? ', perfect' : ' cleared'}!`); $('caption').classList.add('sr'); // the board shows it, this is for screen readers
    $('title').hidden = true;
    $('b-retry').hidden = world || gold || had || !!HF.off.G;
    const nextPal = HF.paletteFor(G.n + 1);
    $('b-next').textContent = G.n === 0 ? 'Play level ' + save.level : nextPal !== view.pal ? 'On to ' + nextPal.name : 'Next level';
    $('won').hidden = false;
    $('b-next').focus({ preventScroll: true });
    if (auto) setTimeout(() => goOn(board), land + auto.wait * 1000);
  }
  // The next level by itself, unless the player already left. Waits while a menu is open or the game is out of sight.
  function goOn(board) {
    if (G.board !== board || G.screen !== 'play' || !save.auto) return;
    if (!$('overlay').hidden || document.hidden) return setTimeout(() => goOn(board), 500);
    $('b-next').click();
  }

  function undo(times) {
    if (!G.board || !G.board.left || !G.past.length || tut.on) return;
    const b = G.board;
    for (let k = 0; k < (times || 1) && G.past.length; k++) {
      const { u, gain } = G.past.pop();
      b.undo(u); G.folds--;
      if (gain) addTime(-gain);          // no farming time with undo
      view.unfold([u.m.a, u.m.b]);
      if (u.opened) view.relock(u.opened);
    }
    view.sel = -1; view.hint = null; G.lost = false; warn();
    HF.audio.pick(); intro(); buttons();
  }

  const wayOut = (b) => HF.solve(b).path;

  function hint() {
    if (over() || tut.on) return;
    view.sel = -1;
    const path = wayOut(G.board);
    if (G.mode === 'countdown') addTime(-T.hintCost);
    if (path) {
      const spot = JSON.stringify(G.board);
      if (hintLimit() && G.hinted !== spot) { // asking again in the same position is free
        const h = hintsNow();
        if (!h.n) {
          const min = Math.ceil((h.t + HF.HINTS.every - Date.now()) / 60000);
          return caption(`No hints left. You get a new one in ${min} ${min === 1 ? 'minute' : 'minutes'}.`);
        }
        save.hints = { n: h.n - 1, t: h.t }; store(); G.hinted = spot; hintLabel();
      }
      view.hint = path[0]; view.poke(); caption(''); return;
    }
    // A lost position stays lost, so the last good one can be found by halving.
    let lo = 1, hi = G.past.length;
    const back = (k) => { const c = G.board.clone(); for (let i = 0; i < k; i++) c.undo(G.past[G.past.length - 1 - i].u); return c; };
    while (lo < hi) { const mid = (lo + hi) >> 1; if (wayOut(back(mid))) hi = mid; else lo = mid + 1; }
    G.rewind = lo;
    caption(`This board can’t be cleared any more. <button data-rewind>Go back ${lo} ${lo === 1 ? 'fold' : 'folds'}</button>`);
  }

  function restart() {
    if (over() || !G.past.length) return;
    undo(G.past.length);
  }

  function choose(i) {
    const b = G.board, sel = view.sel;
    view.poke();
    if (tut.on) return guided(i);
    if (i < 0) { view.sel = -1; return; }
    if (sel >= 0 && sel !== i) { const m = b.foldBetween(sel, i); if (m) return doFold(m); }
    if (view.stuck.includes(i)) { view.sel = -1; view.hint = null; HF.audio.pick(); return news.open(['X'], b, G.level.goal, 0, i); }
    if (b.isLocked(i)) {
      view.sel = -1; view.shake(i, 0); HF.audio.nope();
      return caption(`Locked until there is no ${chip(b.lock[i])} left.`);
    }
    view.sel = sel === i ? -1 : i; view.hint = null; HF.audio.pick();
  }

  // Level 0: only the tiles that are being explained respond.
  function guided(i) {
    if (tut.busy || i < 0) return;
    const { a, b } = tut.step;
    if (i === b && view.sel === a) return doFold(G.board.foldBetween(a, b));
    if (i !== a) { view.shake(i, 0); return HF.audio.nope(); }
    if (view.sel !== a) { view.sel = a; HF.audio.pick(); tut.picked(); }
  }

  /* ---------- Pointer ---------- */
  let press = null;
  const cv = view.cv;
  cv.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    if (G.screen === 'home') { const i = view.hit(e.clientX, e.clientY); if (i >= 0) { view.look = { x: e.clientX, y: e.clientY, at: now() }; eggs.press(i, view.tiles[i].letter); } return; }
    if (over() || !$('overlay').hidden) return;
    view.cursor = -1;
    press = { i: view.hit(e.clientX, e.clientY, likely), x: e.clientX, y: e.clientY, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') cv.style.cursor = !over() && view.hit(e.clientX, e.clientY) >= 0 ? 'pointer' : 'default';
    if (!press || press.id !== e.pointerId || press.i < 0) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (Math.hypot(dx, dy) < Math.max(18, view.view.S * 0.6)) return;
    // Swipe: fold in the nearest of the six directions.
    const d = ((Math.round(-Math.atan2(dy, dx) / (Math.PI / 3)) % 6) + 6) % 6, { x, y } = press;
    // On small tiles: the nearest tile that can go this way.
    const near = view.small ? view.hit(x, y, (k) => !!G.board.foldFrom(k, d)) : press.i, i = near >= 0 ? near : press.i;
    press = null;
    const m = !over() && G.board.foldFrom(i, d);
    if (m && (!tut.on || tut.allows(m))) doFold(m); else { view.shake(i, d); HF.audio.nope(); }
  });
  cv.addEventListener('pointerup', () => { const p = press; press = null; if (p && !over()) choose(p.i); });
  cv.addEventListener('pointercancel', () => { press = null; });

  /* ---------- Keyboard ---------- */
  function moveCursor(dx, dy) {
    const b = G.board, S = (t) => [Math.sqrt(3) * (t.q + t.r / 2), 1.5 * t.r];
    let cur = view.cursor; if (cur < 0 || !b.has(cur)) cur = view.sel;
    const from = cur >= 0 ? S(b.tiles[cur]) : [0, 0];
    let best = -1, bs = Infinity;
    b.tiles.forEach((t, i) => {
      if (!b.has(i) || i === cur) return;
      const [x, y] = S(t), fx = (x - from[0]) * dx + (y - from[1]) * dy, side = Math.abs((x - from[0]) * dy) + Math.abs((y - from[1]) * dx);
      if (cur >= 0 && fx < 0.5) return;
      const s = cur >= 0 ? fx + side * 1.8 : Math.hypot(x, y);
      if (s < bs) { bs = s; best = i; }
    });
    if (best >= 0) { view.cursor = best; view.poke(); }
  }
  addEventListener('keydown', (e) => {
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey && e.key !== 'z' || e.metaKey && e.key !== 'z' || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 't') return tunePanel();
    if (!$('overlay').hidden) { if (k === 'escape' && !$('sheet').dataset.stay) closeSheet(); return; }
    if (G.screen === 'home') { // the title can be typed too
      const i = e.repeat || k.length > 1 ? -1 : view.tiles.findIndex((t) => t.letter === k.toUpperCase());
      if (i >= 0) eggs.press(i, view.tiles[i].letter);
      else if (view.greeting && (k === 'enter' || k === ' ') && !e.target.closest('button')) { e.preventDefault(); return world(); }
    }
    if (G.screen !== 'play') return;
    if (news.on) { if (k === 'escape') news.next(); return; }
    if (k === 'escape') return home();
    if (over()) return;
    const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (arrows[k]) { e.preventDefault(); return moveCursor(...arrows[k]); }
    if (k === 'z') undo(); else if (k === 'h') hint(); else if (k === 'r') restart();
    else if ((k === 'enter' || k === ' ') && e.target === cv && view.cursor >= 0) { e.preventDefault(); const c = view.cursor; choose(c); if (G.board.has(c)) view.cursor = c; else view.cursor = -1; }
  });

  /* ---------- Sheets ---------- */
  let opener = null;
  function sheet(html, canClose) {
    if ($('overlay').hidden) opener = document.activeElement;
    eggs.quiet();
    $('sheet').innerHTML = html; $('sheet').dataset.stay = canClose === false ? '1' : '';
    $('overlay').hidden = false;
    const f = $('sheet').querySelector('.primary, [autofocus], button:not(:disabled)'); if (f) f.focus({ preventScroll: true });
  }
  // Title bar with the page's one back button. It stays put while the page scrolls.
  const bar = (title) => `<div class="bar"><button class="icon" data-do="close" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M14.500 5 8 12l6.500 7"/></svg></button><h2>${title}</h2></div>`;
  function closeSheet() {
    if ($('overlay').hidden) return;
    $('overlay').hidden = true; paint(view.pal);
    // An element of this very level was switched on or off: deal the level again.
    if ($('sheet').querySelector('.set') && G.screen === 'play' && G.mode === 'classic' && $('sheet').dataset.level !== HF.elementsAt(G.n)) { $('sheet').innerHTML = ''; return classic(G.n, G.dev); }
    if (opener && opener.isConnected) opener.focus({ preventScroll: true }); }

  /* The level picker shows one biome (ten levels, one palette) at a time and takes
     on its colours. Back is a button here: a third arrow next to the two for the
     biomes was confusing. closeSheet puts the colours of the screen underneath back. */
  function levels(b) {
    const pal = HF.paletteFor(b * 10 + 1), last = Math.floor((save.level - 1) / 10);
    paint(pal);
    const cell = (i) => {
      const n = b * 10 + i, open = n <= save.level, c = pal.tiles[i % 5];
      return `<button data-level="${n}" ${open ? '' : 'disabled'} aria-label="Level ${n}${!n ? ', tutorial' : n < save.level ? ', cleared' : ''}${save.rings[n] ? ', gold ring' : ''}"
        class="${n === save.level ? 'now' : save.rings[n] && !HF.off.G ? 'gold' : ''}"
        style="${n < save.level ? `--a:${c};--b:${HF.shade(c)};--c:${HF.over(c)}` : '--a:var(--cell);--b:var(--cell)'}"><span>${n}</span></button>`;
    };
    const row = (a, b) => '<div>' + Array.from({ length: b - a + 1 }, (_, i) => cell(a + i)).join('') + '</div>';
    sheet(`<div class="bar"><h2>Levels</h2></div><div class="biome"><button class="icon" data-biome="${b - 1}" ${b ? '' : 'style="visibility:hidden"'} aria-label="Previous biome"><svg viewBox="0 0 24 24"><path d="M14.500 5 8 12l6.500 7"/></svg></button>
      <h3 aria-live="polite">${HF.paletteFor(b * 10 + 1).name}</h3><button class="icon" data-biome="${b + 1}" ${b < last ? '' : 'style="visibility:hidden"'} aria-label="Next biome"><svg viewBox="0 0 24 24"><path d="M9.500 5 16 12l-6.500 7"/></svg></button></div>
      <div class="comb">${b ? row(1, 3) + row(4, 7) + row(8, 10) : row(0, 3) + row(4, 6) + row(7, 10)}</div>
      ${HF.off.G ? '' : `<p class="rings">${Object.keys(save.rings).length}/${save.level - 1} ${$('b-retry').querySelector('svg').outerHTML}<span class="sr">gold rings</span> collected</p>`}
      <button class="btn small back" data-do="close">Back</button>`);
  }

  function how() {
    sheet(`${bar('How to play')}<ul class="how">
      <li><canvas></canvas><span>Fold a tile onto a neighbour of the same colour. They become one tile of the next colour.</span></li>
      <li><canvas></canvas><span>Only the last colour disappears. Clear the whole board to win.</span></li>
      <li><canvas></canvas><span>The tile you fold onto stays, so the direction matters. A tile that can never match again is stuck and gets an exclamation mark.</span></li>
      <li data-el="L"><canvas></canvas><span>A lock opens once the colour on it is off the board.</span></li>
      <li data-el="S"><canvas></canvas><span>No fold can cross a wall.</span></li>
      <li data-el="O"><canvas></canvas><span>A tile with arrows only folds in those two directions, and one of them is right. Others can only fold onto it along that same line.</span></li>
      <li data-el="W"><canvas></canvas><span>A wild tile matches any colour except another wild. Waste it and the level may be lost.</span></li>
      <li data-el="G"><canvas></canvas><span>Let your very last fold land on the tile with the gold outline to earn the level’s gold ring.</span></li></ul>
      <p>Tap two tiles, or swipe one onto the other.</p>
      <button class="btn" data-do="tutorial">Play the tutorial</button>`);
    // [column, colour, outlined, lock]; '>' = arrow; '^' = possible fold; colour -1 = empty cell
    const pal = view.pal, demo = [
      [[0, 0, 1], [1, 0], '^', '>', [2.7, 1]],
      [[0, 4, 1], [1, 4], '^', '>', [2.7, -1]],
      [[0, 0, 1], [1, 0], '^', [2, 1]],
      [[0, 0], [1, 0], [2, 2, 0, 0]],
      [[0, 1], [1, 1], '|'],
      [[0, 1, 0, undefined, 0], [1, 1], '>', [2.7, 2]],
      [[0, HF.WILD, 1], [1, 3], '^', '>', [2.7, 4]],
      [[0, 4], [1, 4, 'gold'], '>', [2.7, -2]],
    ];
    $('sheet').querySelectorAll('[data-el]').forEach((li) => { li.hidden = !!HF.off[li.dataset.el]; });
    $('sheet').querySelectorAll('canvas').forEach((k, n) => {
      if (k.parentNode.hidden) return;
      const d = Math.min(devicePixelRatio || 1, 2.5), w = k.clientWidth, h = k.clientHeight, c = k.getContext('2d');
      k.width = w * d; k.height = h * d; c.scale(d, d);
      const S = w / 6.6, dx = S * Math.sqrt(3), X = (i) => S + i * dx;
      demo[n].forEach((t) => {
        if (t === '>') return arrow(c, X(1.85), h / 2, S * 0.3, pal.ink);
        if (t === '^') return HF.drawCrossing(c, X(0.5), h / 2, S, 0, pal);
        if (t === '|') return HF.drawSeam(c, X(0.5), h / 2, S, 0, pal);
        const [i, color, on, lock, way] = t, x = X(i);
        if (color === -2) return HF.drawRing(c, x, h / 2, S * 0.8, S * 0.2);
        if (on === 'gold') { HF.drawHex(c, x, h / 2, S * 0.97, pal.line); HF.drawRing(c, x, h / 2, S * 0.9, S * 0.1); }
        else if (color < 0) { HF.drawHex(c, x, h / 2, S * 0.928, pal.ink); return HF.drawHex(c, x, h / 2, S * 0.8, pal.line); }
        else if (on) HF.drawHex(c, x, h / 2, S * 0.99, pal.ink);
        HF.drawTile(c, x, h / 2, S * (on === 'gold' ? 0.78 : on ? 0.84 : 0.928), { color, axis: way === undefined ? 1 : 0, lock: lock === undefined ? -1 : lock, way: way === undefined ? -1 : way }, pal, { locked: lock === undefined ? 0 : 1, numbers: save.numbers });
      });
    });
  }

  /* ---------- Settings ---------- */
  function settings() {
    const box = (key, on, label, note) => `<label><span>${label}</span><input type="checkbox" data-set="${key}" ${on ? 'checked' : ''}>${note ? `<small>${note}</small>` : ''}</label>`;
    sheet(`${bar('Settings')}<div class="set">
      <fieldset><legend>Sound</legend>
        ${box('fx', save.sound && save.fx, 'Sound effects')}
        ${box('musicMenu', save.sound && save.musicMenu, 'Music in the menu')}
        ${box('musicPlay', save.sound && save.musicPlay, 'Music while playing')}</fieldset>
      <fieldset><legend>Display</legend>
        ${box('numbers', save.numbers, 'Numbers', 'Every colour gets a number, so you don’t need to tell the colours apart.')}
        ${box('motion', save.motion, 'Animations', 'Turn off for less movement.')}</fieldset>
      <fieldset><legend>Levels</legend>
        ${box('auto', save.auto, 'Start the next level by itself', 'After a perfect level, so when you earn the gold ring.')}</fieldset>
      <fieldset><legend>Elements</legend>
        ${box('off-L', !HF.off.L, 'Locks', 'Tiles that wait for another colour to be gone.')}
        ${box('off-S', !HF.off.S, 'Seams', 'Walls that no fold can cross.')}
        ${box('off-O', !HF.off.O, 'Arrow tiles', 'Tiles that only fold along their arrows.')}
        ${box('off-W', !HF.off.W, 'Wild tiles', 'Tiles that match any colour.')}
        ${box('off-G', !HF.off.G, 'Gold ring', 'The extra goal for your last fold. Rings you have are kept.')}
        <p>This applies to all levels.${G.screen === 'play' && G.mode === 'classic' ? ' If it changes the level you are playing, that level starts again.' : ''}</p></fieldset>
      <fieldset><legend>Move your progress</legend>
        <p>Copy the code here, then paste it in Hexfold on another device or in another version and press Add.</p>
        <textarea id="code" rows="3" aria-label="Progress code" placeholder="HEXFOLD1-..." autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
        <div class="row"><button class="btn small" data-do="copy-code">Copy code</button><button class="btn small" data-do="add-code">Add</button></div>
        <p id="code-note" role="status"></p></fieldset></div>`);
    $('sheet').dataset.level = G.screen === 'play' && G.mode === 'classic' ? HF.elementsAt(G.n) : '';
    $('overlay').scrollTop = 0;
  }
  $('sheet').addEventListener('change', (e) => {
    const k = e.target.dataset.set, on = e.target.checked; if (!k) return;
    if (k.startsWith('off-')) { if (on) delete save.off[k[4]]; else save.off[k[4]] = 1; }
    else if (!['numbers', 'motion', 'auto'].includes(k) && !save.sound) { // everything was muted: only bring back what was asked for
      save.sound = true; save.fx = save.musicMenu = save.musicPlay = false; save[k] = on;
    } else save[k] = on;
    store(); toggles();
    if (k === 'fx' && on) HF.audio.pick();
    if (G.screen === 'play') { chain(); if (G.mode === 'classic') view.goal = ringOn() ? [G.level.goal] : []; }
  });

  const playLabel = () => { $('h-play').textContent = save.level > 1 ? 'Play level ' + save.level : 'Play'; };
  function copyCode() {
    const t = $('code'); t.value = HF.packProgress(save); t.focus(); t.select();
    $('code-note').textContent = document.execCommand('copy') ? 'Copied.' : 'Select the code and copy it.'; // works in the Android app too, unlike navigator.clipboard
  }
  function addCode() {
    const ok = HF.addProgress(save, $('code').value);
    if (ok) { store(); playLabel(); $('b-egg').hidden = !save.egg.menu; }
    $('code-note').textContent = ok ? `Added. You are at level ${save.level} with ${Object.keys(save.rings).length} gold rings.` : 'This is not a complete progress code.';
  }

  /* ---------- Tuning panel (T) ---------- */
  function tunePanel() {
    const p = $('tune'); if (!p.hidden) { p.hidden = true; return; }
    const rows = [['start', 'Start time', 10, 120, 1], ['fold', 'Per fold', 0, 8, 0.1], ['foldDecay', 'Less per board', 0, 0.5, 0.01], ['foldMin', 'Per fold, minimum', 0, 3, 0.1],
      ['board', 'Per cleared board', 0, 20, 0.5], ['hintCost', 'Hint costs', 0, 20, 1], ['max', 'Clock maximum', 30, 180, 5]];
    p.innerHTML = '<strong>Countdown tuning (seconds)</strong>' + rows.map(([k, l, a, b, s]) =>
      `<label>${l}<output>${T[k]}</output><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${T[k]}"></label>`).join('') +
      '<button data-t="copy">Copy as config</button><button data-t="reset">Back to config.js values</button><button data-t="close">Close (T)</button>';
    p.hidden = false;
  }
  $('tune').addEventListener('input', (e) => {
    const k = e.target.dataset.k; T[k] = +e.target.value; e.target.previousElementSibling.textContent = T[k];
    save.tune = Object.assign({}, T); store();
  });
  $('tune').addEventListener('click', (e) => {
    const a = e.target.dataset.t; if (!a) return;
    if (a === 'close') $('tune').hidden = true;
    if (a === 'reset') { Object.assign(T, HF.COUNTDOWN); save.tune = {}; store(); $('tune').hidden = true; tunePanel(); }
    if (a === 'copy') {
      const text = 'HF.COUNTDOWN = ' + JSON.stringify(T, null, 2) + ';';
      const done = (ok) => { e.target.textContent = ok ? 'Copied. Paste it into src/config.js' : 'Could not copy'; };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); else done(false);
    }
  });

  /* ---------- Buttons ---------- */
  $('h-play').onclick = () => classic(save.level);
  $('h-count').onclick = countdown;
  $('h-levels').onclick = () => levels(Math.floor((save.level - 1) / 10));
  $('h-how').onclick = how;
  $('b-home').onclick = home;
  $('b-undo').onclick = () => undo(1);
  $('b-hint').onclick = hint;
  $('b-restart').onclick = restart;
  $('b-next').onclick = () => (G.n === 0 ? classic(save.level) : classic(G.n + 1, G.dev));
  $('b-skip').onclick = () => classic(save.level);
  $('b-numbers').onclick = () => { save.numbers = !save.numbers; store(); toggles(); chain(); };
  $('b-retry').onclick = () => classic(G.n, G.dev, true);
  $('b-sound').onclick = () => { save.sound = !save.sound; store(); toggles(); HF.audio.pick(); };
  $('b-settings').onclick = settings;
  $('caption').onclick = (e) => { if (e.target.dataset.rewind !== undefined) undo(G.rewind); };
  $('overlay').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.level) { if (+b.dataset.level) classic(+b.dataset.level); else tutorial(); }
    else if (b.dataset.biome) { // stay on the arrow, or on the other one at either end
      const from = +$('sheet').querySelector('[data-biome]').dataset.biome + 1, to = +b.dataset.biome; levels(to);
      const [prev, next] = $('sheet').querySelectorAll('[data-biome]');
      ((to > from ? next : prev).style.visibility ? (to > from ? prev : next) : to > from ? next : prev).focus({ preventScroll: true });
    }
    else if (b.dataset.do === 'close') closeSheet();
    else if (b.dataset.do === 'copy-code') copyCode();
    else if (b.dataset.do === 'add-code') addCode();
    else if (b.dataset.do === 'tutorial') tutorial();
    else if (b.dataset.do === 'no-tutorial') { save.welcomed = true; store(); closeSheet(); }
    else if (b.dataset.do === 'again') countdown();
    else if (b.dataset.do === 'home') home();
  };

  // Android's back button (see android/): true = handled, false = leave the app.
  G.back = () => {
    if (!$('egg-menu').hidden) { eggMenu(false); return true; }
    if (!$('overlay').hidden) { if ($('sheet').dataset.stay) home(); else closeSheet(); return true; }
    if (G.screen !== 'play') return false;
    $('b-home').click(); return true;
  };
  Object.assign(G, { eggs, world, sheet, tut, news, tutorial, classic, countdown, home, save, choose, doFold, hint, undo });
  $('b-egg').hidden = !save.egg.menu; toggles(); home();
  if (!save.welcomed && save.level === 1) welcome();
  if (/[?&]tune\b/.test(location.search)) tunePanel();
  if (document.fonts) document.fonts.load("700 40px 'Chakra Petch'").then(() => view.poke());
  addEventListener('resize', () => {
    requestAnimationFrame(() => requestAnimationFrame(() => { tut.place(); news.place(); })); // after the board has resized
  });
})(window);
