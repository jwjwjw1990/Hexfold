/* Draws everything on the canvas: the endless grid, tiles, folds, waves. */
(function (root) {
  const HF = root.HF;
  const R3 = Math.sqrt(3), TILE = 0.928; // tile radius relative to its cell
  // Animations are part of the game, so they run unless the player switches them off
  // in the settings. The device's own "reduce motion" is not used: phones also turn
  // that on by themselves, for example to save battery.
  const calm = (HF.calm = { matches: false });

  /* ---------- Colour ---------- */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
  const shade = (h) => hex(rgb(h).map((v) => v * 0.8));
  const lum = (h) => { const [r, g, b] = rgb(h); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
  const over = (h) => (lum(h) > 0.45 ? mix(h, '#000000', 0.78) : mix(h, '#FFFFFF', 0.85)); // readable on h

  /* ---------- Shapes ---------- */
  const V = [0, 1, 2, 3, 4, 5].map((k) => { const a = (k * 60 - 90) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; });
  // The two halves of a tile per axis: [light, dark].
  const HALF = [[[3, 4, 5, 0], [0, 1, 2, 3]], [[5, 0, 1, 2], [2, 3, 4, 5]], [[4, 5, 0, 1], [1, 2, 3, 4]]];
  const angle = (dir) => -dir * Math.PI / 3; // screen angle of a direction

  function poly(c, x, y, r, idx) {
    idx.forEach((k, i) => c[i ? 'lineTo' : 'moveTo'](x + V[k][0] * r, y + V[k][1] * r));
    c.closePath();
  }
  const ALL = [0, 1, 2, 3, 4, 5];
  function hexagon(c, x, y, r, fill) { c.beginPath(); poly(c, x, y, r, ALL); c.fillStyle = fill; c.fill(); }

  function face(c, x, y, r, color, axis) {
    hexagon(c, x, y, r, color);
    c.beginPath(); poly(c, x, y, r, HALF[axis][1]); c.fillStyle = shade(color); c.fill();
  }

  // Every colour has a fixed value, doubling along the chain: 1, 2, 4, 8, 16.
  // Two tiles add up to the next one, so the game can be played without colour.
  function number(c, x, y, size, n, color) {
    c.fillStyle = color; c.font = `700 ${size}px 'Chakra Petch', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText(1 << n, x, y + size * 0.355);
  }
  function padlock(c, x, y, s, color) {
    c.save(); c.translate(x, y + s * 0.15); c.fillStyle = c.strokeStyle = color; c.lineWidth = s * 0.3;
    c.fillRect(-s * 0.75, -s * 0.15, s * 1.5, s * 1.05);
    c.beginPath(); c.arc(0, -s * 0.3, s * 0.45, Math.PI, 0); c.lineTo(s * 0.45, 0); c.moveTo(-s * 0.45, -s * 0.3); c.lineTo(-s * 0.45, 0); c.stroke();
    c.restore();
  }

  // A wild tile shows the whole colour chain (first = lowest colour in the level).
  function wild(c, x, y, r, pal, first, mark) {
    const n = 5 - first;
    for (let i = 0; i < 6; i++) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + V[i][0] * r, y + V[i][1] * r); c.lineTo(x + V[(i + 1) % 6][0] * r, y + V[(i + 1) % 6][1] * r); c.closePath();
      c.fillStyle = pal.tiles[first + i % n]; c.fill();
    }
    // dark lines between the wedges, so it never reads as a plain tile
    c.beginPath(); for (let i = 0; i < 6; i++) { c.moveTo(x, y); c.lineTo(x + V[i][0] * r, y + V[i][1] * r); }
    c.strokeStyle = pal.line; c.lineWidth = r * 0.07; c.stroke();
    hexagon(c, x, y, r * (mark ? 0.5 : 0.36), pal.line); hexagon(c, x, y, r * (mark ? 0.42 : 0.27), pal.ink);
    if (mark) { c.fillStyle = pal.line; c.font = `700 ${r * 0.6}px 'Chakra Petch', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('?', x, y + r * 0.21); }
  }

  // Arrow tile: a chevron on both sides, pointing out along the axis it can fold.
  function arrows(c, x, y, r, axis, color, small) {
    c.save(); c.translate(x, y); c.rotate(angle(axis)); c.strokeStyle = color; c.lineWidth = r * 0.13; c.lineCap = c.lineJoin = 'round';
    const at = r * (small ? 0.68 : 0.5), h = r * (small ? 0.18 : 0.27);
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * (at - h * 0.5), -h); c.lineTo(d * (at + h * 0.5), 0); c.lineTo(d * (at - h * 0.5), h); c.stroke(); }
    c.restore();
  }

  // The gold ring, around the cells where the last fold should land.
  const GOLD = '#FFC531';
  function ring(c, x, y, r, width) {
    c.beginPath(); poly(c, x, y, r, ALL); c.strokeStyle = GOLD; c.lineWidth = width; c.lineJoin = 'round'; c.stroke();
  }

  /* A seam between two cells: a low wall in a muted tint of the board, with the
     tiles' light and dark half. (x, y) = middle of the edge, dir = direction
     across it, S = cell size. */
  function seam(c, x, y, S, dir, pal) {
    const g = mix(pal.cell, '#FFFFFF', 0.5), h = S * 0.5, lit = dir % 3 ? 1 : -1; // lit side as on the tiles
    const shape = (pts, fill) => { c.beginPath(); pts.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](a, b)); c.closePath(); c.fillStyle = fill; c.fill(); };
    const o = h - S * 0.04, w = S * 0.167, p = S * 0.1, e = h - S * 0.026, f = h - S * 0.08;
    c.save(); c.translate(x, y); c.rotate(angle(dir % 3));
    shape([[0, -o - w * 0.58], [w, -o], [w, o], [0, o + w * 0.58], [-w, o], [-w, -o]], pal.line);
    shape([[0, -e], [lit * p, -f], [lit * p, f], [0, e]], g);
    shape([[0, -e], [-lit * p, -f], [-lit * p, f], [0, e]], mix(g, '#000000', 0.3));
    c.restore();
  }

  /* A complete tile. o: {locked: 0..1, numbers, first} */
  function tile(c, x, y, r, t, pal, o) {
    if (t.color === HF.WILD) return wild(c, x, y, r, pal, o.first || 0, o.numbers);
    const col = pal.tiles[t.color];
    face(c, x, y, r, col, t.axis);
    const k = o.locked || 0, ink = over(col);
    if (k > 0 && o.numbers) {
      // With numbers on: the tile keeps its colour and value, and carries a
      // padlock whose body shows the colour and value it waits for.
      const key = pal.tiles[t.lock], ky = y + r * 0.43, kr = r * 0.35 * k;
      c.strokeStyle = ink; c.lineWidth = r * 0.1 * k; c.beginPath();
      c.moveTo(x - r * 0.17 * k, ky - r * 0.2 * k); c.lineTo(x - r * 0.17 * k, ky - r * 0.38 * k); c.arc(x, ky - r * 0.38 * k, r * 0.17 * k, Math.PI, 0); c.lineTo(x + r * 0.17 * k, ky - r * 0.2 * k); c.stroke();
      hexagon(c, x, ky, kr * 1.2, ink); face(c, x, ky, kr, key, 1);
      number(c, x, ky, r * 0.43 * k, t.lock, over(key));
    } else if (k > 0) {
      const inner = r * 0.74 * k;
      hexagon(c, x, y, inner, pal.cell);
      const [a, b] = [HALF[t.axis][0][0], HALF[t.axis][0][3]];
      c.beginPath(); c.moveTo(x + V[a][0] * inner, y + V[a][1] * inner); c.lineTo(x + V[b][0] * inner, y + V[b][1] * inner);
      c.strokeStyle = col; c.lineWidth = r * 0.05; c.stroke();
      const key = pal.tiles[t.lock];
      hexagon(c, x, y, r * 0.52 * k, mix(pal.cell, pal.ink, 0.4));
      face(c, x, y, r * 0.44 * k, key, 1);
      padlock(c, x, y, r * 0.17 * k, over(key));
    }
    if (o.numbers) number(c, x, y - r * 0.47 * k, r * (0.78 - 0.2 * k), t.color, ink);
    if (t.way >= 0) arrows(c, x, y, r, t.way, over(col), o.numbers);
    if (t.letter) {
      c.fillStyle = over(col); c.font = `700 ${r * 0.98}px 'Chakra Petch', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText(t.letter, x, y + r * 0.35);
    }
  }

  /* Run draw() squashed by k along a direction; k < 0 shows it mirrored. */
  function squash(c, x, y, ang, k, draw) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(k, 1); c.rotate(-ang); draw(); c.restore();
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const out = (t) => 1 - Math.pow(1 - t, 3);

  /* Room kept free above and below the board, per screen. Low windows (or a page
     that is zoomed in) get tighter bars, see the matching rules in style.css. */
  const PADS = {
    home: (h) => ({ top: h * 0.13, bottom: h * 0.5 }),
    play: (h, w) => (h < 560 ? { top: 62, bottom: w < 620 ? 158 : 118 } : { top: 84, bottom: 178 }),
    tutorial: (h) => ({ top: Math.min(224, h * 0.3), bottom: Math.min(290, h * 0.38) }),
    cleared: (h) => (h < 560 ? { top: 20, bottom: 80 } : { top: 70, bottom: 104 }),
  };

  /* ---------- Renderer ---------- */
  HF.Renderer = class {
    constructor(canvas) {
      this.cv = canvas; this.c = canvas.getContext('2d');
      this.pal = HF.PALETTES[0]; this.wave = null;
      this.view = { S: 60, x: 0, y: 0 }; this.from = null;
      this.tiles = []; this.board = null; this.screen = 'home'; this.word = null; this.spots = null;
      this.sel = -1; this.cursor = -1; this.hint = null; this.numbers = false;
      this.goal = []; this.prize = null; this.endAt = 0; // ringed tile, the trophy once won, moment of clearing
      this.fx = []; this.until = 0; this.dirty = true; this.focus = -1; // cell in the middle once the level is cleared
      const loop = (now) => { requestAnimationFrame(loop); if (this.dirty || now < this.until) { this.dirty = now < this.until || !!this.hint || (!!this.prize && !calm.matches); this.draw(now); } };
      requestAnimationFrame(loop);
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
    }
    poke(ms) { this.dirty = true; this.until = Math.max(this.until, performance.now() + (ms || 0)); }
    resize() {
      const d = Math.min(root.devicePixelRatio || 1, 2.5);
      this.W = this.cv.clientWidth; this.H = this.cv.clientHeight; this.d = d;
      this.cv.width = Math.round(this.W * d); this.cv.height = Math.round(this.H * d);
      this.pads = this.room();
      this.view = this.focus >= 0 ? this.closeUp() : this.fit(); this.from = null; this.dirty = true;
    }
    // The bars, plus what a notch or home indicator takes beyond their usual margin.
    room() {
      const p = PADS[this.screen](this.H, this.W), css = getComputedStyle(document.documentElement), low = this.H < 560;
      const inset = (side) => parseFloat(css.getPropertyValue('--safe-' + side)) || 0;
      if (this.screen !== 'home') { p.top += Math.max(0, inset('top') - (low ? 6 : 12)); p.bottom += Math.max(0, inset('bottom') - (low ? 10 : 18)); }
      return p;
    }
    // Largest grid on which all tiles fit between the bars.
    fit() {
      if (!this.tiles.length) return { S: 56, x: this.W / 2, y: this.H / 2 };
      const xs = this.tiles.map((t) => R3 * (t.q + t.r / 2)), ys = this.tiles.map((t) => 1.5 * t.r);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      // At least half a tile stays free on both sides.
      const w = this.W, h = this.H - this.pads.top - this.pads.bottom;
      const S = Math.max(12, Math.min(w / (x1 - x0 + R3 * 2), h / (y1 - y0 + 2), 84));
      return { S, x: this.W / 2 - S * (x0 + x1) / 2, y: this.pads.top + h / 2 - S * (y0 + y1) / 2 };
    }
    pos(q, r) { const v = this.v || this.view; return [v.x + v.S * R3 * (q + r / 2), v.y + v.S * 1.5 * r]; }

    // Tile index at a screen point, or -1.
    hit(px, py) {
      let best = -1, bd = this.view.S * 0.98;
      this.tiles.forEach((t, i) => {
        if (this.board && !this.board.has(i)) return;
        const x = this.view.x + this.view.S * R3 * (t.q + t.r / 2), y = this.view.y + this.view.S * 1.5 * t.r;
        const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; }
      });
      return best;
    }

    /* Show a new set of tiles; they unfold from the middle out. */
    show(tiles, board, pal, screen) {
      const now = performance.now(), quick = calm.matches;
      if (pal !== this.pal) {
        if (!quick) { this.wave = { from: this.pal, t0: now, dur: 1100 }; this.poke(1150); }
        this.pal = pal;
      }
      this.from = this.tiles.length && !quick ? { v: this.view, t0: now } : null;
      this.first = Math.min(...tiles.map((t) => t.color)); // for wild tiles
      this.tiles = tiles; this.board = board; this.screen = screen; this.pads = this.room();
      this.sel = this.cursor = -1; this.hint = null; this.fx = [];
      this.goal = []; this.prize = null; this.endAt = 0; this.focus = -1; this.word = null; this.spots = null;
      this.view = this.fit();
      const wait = this.wave ? 450 : 150;
      let last = 0;
      this.born = tiles.map((t) => {
        const d = Math.hypot(t.q + t.r / 2, t.r * 0.87) * 45; last = Math.max(last, d);
        return quick ? -1e9 : now + wait + d;
      });
      this.unlocked = tiles.map(() => 0); // when its lock opened; tile.lock itself never changes
      this.poke(quick ? 0 : wait + last + 400);
      return quick ? 0 : wait + last + 300;
    }

    // Animate a fold. The board has already been updated; u is its undo record.
    fold(u) {
      const { m } = u, at = (i, color, axis, w) => ({ q: this.tiles[i].q, r: this.tiles[i].r, color, axis, lock: -1, way: w });
      const step = calm.matches ? 0 : 190;
      this.fx.push({ type: 'fold', ai: m.a, bi: m.b, c: u.c, a: at(m.a, u.ca, this.board.axis[m.a], this.board.way[m.a]), b: at(m.b, u.cb, u.axis, u.way), dir: m.dir, step, t0: performance.now() });
      this.poke(step + 700);
      return step;
    }
    unfold(list) { // undo
      const now = performance.now();
      for (const i of list) this.born[i] = calm.matches ? -1e9 : now;
      this.fx = this.fx.filter((f) => f.type !== 'fold' || (!list.includes(f.ai) && !list.includes(f.bi)));
      this.poke(400);
    }
    unlock(list, delay) { const t = performance.now() + delay; for (const i of list) this.unlocked[i] = t; this.poke(delay + 500); }
    relock(list) { for (const i of list) this.unlocked[i] = 0; this.poke(); }
    // Dim everything except these tiles (null = nothing).
    spot(list) { if (!list && !this.spots) return; this.spots = list; this.spotAt = performance.now(); this.poke(350); }
    shake(i, dir) { this.fx.push({ type: 'shake', i, dir, t0: performance.now() }); this.poke(300); }
    turn(i) { if (calm.matches) return; this.fx.push({ type: 'turn', i, t0: performance.now() }); this.poke(800); }
    win(delay) { this.prize = { t0: performance.now() + (calm.matches ? 0 : delay) }; this.poke(delay + 100); }

    /* Cleared, but not on the ring: the trophy shows briefly, then crumbles to
       dust. Every grain knows its place on the ring (in ring sizes), when it lets
       go and where the wind takes it. */
    lose(delay) {
      if (calm.matches) return;
      const grains = [], inside = (x, y, R) => Math.abs(x) <= R * R3 / 2 && Math.abs(y) + Math.abs(x) / R3 <= R, d = 0.036;
      for (let x = -0.9; x <= 0.9; x += d) for (let y = -1; y <= 1; y += d) {
        if (!inside(x, y, 1 + d) || inside(x, y, 0.64 - d)) continue;
        grains.push({ x, y, d, on: 0.95 + (x + 0.9) * 0.45 + (1 - y) * 0.1 + Math.random() * 0.5, life: 0.8 + Math.random() * 0.9,
          vx: 0.35 + Math.random() * 0.9, vy: -0.15 - Math.random() * 0.75, wave: Math.random() * 6.3, light: Math.random() });
      }
      this.prize = { t0: performance.now() + delay, grains };
      this.poke(delay + 4300);
    }
    dust(c, now) {
      const t = (now - this.prize.t0) / 1000; if (t < 0) return;
      const { x, y, r } = this.trophySize(out(clamp01(t / 0.5))); if (r < 1) return;
      const color = (g) => (g.x < 0 ? GOLD : shade(GOLD));
      const still = [], loose = [];
      for (const g of this.prize.grains) if (t < g.on) still.push(g); else if (t < g.on + g.life) loose.push(g);
      if (!still.length && !loose.length) { this.prize = null; return; }
      if (still.length) { // what is left of the ring keeps its clean outline
        c.save(); c.beginPath(); poly(c, x, y, r, ALL); poly(c, x, y, r * 0.64, ALL); c.clip('evenodd');
        for (const g of still) { c.fillStyle = color(g); c.fillRect(x + (g.x - g.d * 0.6) * r, y + (g.y - g.d * 0.6) * r, g.d * 1.25 * r, g.d * 1.25 * r); }
        c.restore();
      }
      for (const g of loose) {
        const a = t - g.on, p = a / g.life, s = g.d * r * (1 - p * 0.65);
        c.globalAlpha = 1 - p * p; c.fillStyle = g.light > 0.8 ? '#FFF3C9' : color(g);
        c.fillRect(x + (g.x + g.vx * a * a + Math.sin(g.wave + a * 5) * 0.03 * a) * r - s / 2, y + (g.y + g.vy * a * a * 0.8 + Math.cos(g.wave + a * 4) * 0.04 * a) * r - s / 2, s, s);
      }
      c.globalAlpha = 1;
    }
    /* After clearing, the grid moves and zooms until the ringed cell sits in the
       middle, exactly filling the hole of the trophy. Two rows higher the word
       CLEARED takes seven cells of the same grid. */
    finish(i, title, delay, dur) {
      const now = performance.now();
      this.screen = 'cleared'; this.pads = this.room();
      this.from = calm.matches ? null : { v: this.view, t0: now + delay, dur };
      this.word = { title, t0: calm.matches ? -1e9 : now + delay + dur - 60 };
      this.focus = i; this.view = this.closeUp(); this.poke(delay + dur + 1200);
    }
    // Cell size and middle of the ring: title, letters and ring are 6.7 cells high.
    closing() {
      const free = this.H - this.pads.top - this.pads.bottom, S = Math.max(12, Math.min(this.W / (8 * R3), free / 6.7, 68));
      return { S, x: this.W / 2, y: this.pads.top + free / 2 + S * 1.72 };
    }
    closeUp() {
      const { S, x, y } = this.closing(), t = this.tiles[this.focus];
      return { S, x: x - S * R3 * (t.q + t.r / 2), y: y - S * 1.5 * t.r };
    }
    trophySize(grow) { const { S, x, y } = this.closing(); return { x, y, r: S / 0.64 * grow }; }
    cheer(c, now, S) {
      const t = (now - this.word.t0) / 1000, g = this.tiles[this.focus]; if (t < 0) return;
      const [tx, ty] = this.pos(g.q + 1, g.r - 2);
      c.globalAlpha = clamp01(t / 0.3); c.fillStyle = this.pal.ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = `700 ${Math.max(20, S * 0.7)}px 'Chakra Petch', sans-serif`; c.fillText(this.word.title, tx, ty - S * 1.4); c.globalAlpha = 1;
      [...'CLEARED'].forEach((letter, i) => { // flips open one after another, with a little swing
        const p = clamp01((t - 0.1 - i * 0.07) / 0.42) - 1; if (p <= -1) return;
        const k = 1 + 2.4 * p * p * p + 1.4 * p * p, [x, y] = this.pos(g.q - 2 + i, g.r - 2);
        squash(c, x, y, 0, Math.max(0.01, k), () => tile(c, 0, 0, S * TILE, { color: [0, 1, 2, 3, 2, 1, 0][i], axis: 0, lock: -1, way: -1, letter }, this.pal, {}));
      });
    }

    /* The trophy: a still gold ring in the tiles' two shades, with a soft glint
       that keeps travelling around it. The glint depends only on where we are in
       one lap, so the last frame of a lap runs seamlessly into the first. */
    trophy(c, now) {
      const LAP = 3.2, t = (now - this.prize.t0) / 1000; if (t < 0 && !calm.matches) return;
      const grow = calm.matches ? 1 : out(clamp01(t / 0.5));
      const { x, y, r } = this.trophySize(grow);
      if (r < 1) return;
      // One outline per half, so no hairlines show between the sides.
      const half = (corners, color) => {
        c.beginPath();
        corners.forEach((k, n) => c[n ? 'lineTo' : 'moveTo'](x + V[k][0] * r, y + V[k][1] * r));
        corners.slice().reverse().forEach((k) => c.lineTo(x + V[k][0] * r * 0.64, y + V[k][1] * r * 0.64));
        c.closePath(); c.fillStyle = color; c.fill();
      };
      half([3, 4, 5, 0], GOLD); half([0, 1, 2, 3], shade(GOLD));
      if (calm.matches) return;
      const lap = (t / LAP) % 1, fade = clamp01((t - 0.4) / 0.8);
      for (let k = 0; k < 6; k++) {
        let d = Math.abs(lap * 6 - k); d = Math.min(d, 6 - d); // sides between this one and the glint
        const light = d < 1.6 ? 0.5 + 0.5 * Math.cos(Math.PI * d / 1.6) : 0;
        if (light > 0) { c.globalAlpha = light * 0.85 * fade; half([k, (k + 1) % 6], '#FFF3C9'); c.globalAlpha = 1; }
      }
    }
    celebrate(q0, r0, gold) {
      if (calm.matches) return;
      const now = performance.now();
      for (let q = -12; q <= 12; q++) for (let r = -9; r <= 9; r++) {
        const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if (d > 9) continue;
        this.fx.push({ type: 'flash', q: q0 + q, r: r0 + r, color: gold && d % 2 ? GOLD : this.pal.tiles[4 - d % 5], t0: now + d * 60, dur: 520, k: 1 - d / 11 });
      }
      this.poke(1200);
    }

    draw(now) {
      const c = this.c, pal = this.pal;
      c.setTransform(this.d, 0, 0, this.d, 0, 0);
      let v = this.view;
      if (this.from) {
        const t = ease(clamp01((now - this.from.t0) / (this.from.dur || 450))), f = this.from.v;
        v = { S: f.S + (v.S - f.S) * t, x: f.x + (v.x - f.x) * t, y: f.y + (v.y - f.y) * t };
        if (t >= 1) this.from = null;
      }
      this.v = v;
      const S = v.S, R = S * TILE;
      this.grid(c, now, v);

      this.fx = this.fx.filter((f) => now - f.t0 < (f.dur || (f.type === 'fold' ? f.step + 650 : f.type === 'turn' ? 700 : 260)));
      for (const f of this.fx) if (f.type === 'flash') {
        const t = clamp01((now - f.t0) / f.dur); if (t <= 0) continue;
        const [x, y] = this.pos(f.q, f.r);
        c.globalAlpha = f.k; hexagon(c, x, y, R * Math.sin(Math.PI * t), f.color); c.globalAlpha = 1;
      }

      const b = this.board;
      // The selected tile, and every neighbour it could fold onto. All of them
      // look the same: which one is wise is up to the player.
      const reach = new Map();
      if (b && this.sel >= 0 && b.has(this.sel)) {
        for (let d = 0; d < 6; d++) { const m = b.foldFrom(this.sel, d); if (m) reach.set(m.b, 1); }
        reach.set(this.sel, 1);
      }
      if (this.hint) { const a = 0.6 + 0.4 * Math.sin(now / 160); reach.set(this.hint.a, 1); reach.set(this.hint.b, a); }

      // Rings on emptied cells are out of play: only a faint trace is left.
      // Once the board is clear, everything on it fades out.
      if (b && !b.left && !this.endAt) this.endAt = now;
      const stay = this.endAt ? 1 - clamp01((now - this.endAt) / 450) : 1;
      if (b && stay) for (const i of this.goal) if (!b.has(i)) {
        const [x, y] = this.pos(this.tiles[i].q, this.tiles[i].r);
        c.globalAlpha = 0.22 * stay; ring(c, x, y, S * 0.84, S * 0.055); c.globalAlpha = 1;
      }
      const outlined = [];
      this.tiles.forEach((t, i) => {
        if (b && !b.has(i)) return;
        if (reach.has(i) || i === this.cursor) outlined.push(i); else this.goal.includes(i) ? this.ringed(c, i, now, S, 0.925) : this.one(c, i, now, R);
      });
      for (const i of outlined) {
        const t = this.tiles[i], [x, y] = this.pos(t.q, t.r);
        c.globalAlpha = reach.has(i) ? reach.get(i) : 0.6;
        c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = pal.ink; c.lineWidth = S * 0.08;
        c.beginPath(); poly(c, x, y, S * 0.955, ALL); c.fill(); c.stroke(); c.globalAlpha = 1;
      }
      for (const i of outlined) if (this.goal.includes(i)) this.ringed(c, i, now, S, 0.8); else this.one(c, i, now, S * (i === this.sel || this.hint ? 0.857 : 0.9)); // thin outline = possible target
      if (b && stay) for (const [i, j] of b.seams) {
        const A = this.tiles[i], B = this.tiles[j], [ax, ay] = this.pos(A.q, A.r), [bx, by] = this.pos(B.q, B.r);
        const shown = clamp01((now - Math.max(this.born[i], this.born[j])) / 300);
        c.globalAlpha = b.has(i) || b.has(j) ? shown : 0.35 * stay; // nothing left to block: fades back
        if (shown > 0) seam(c, (ax + bx) / 2, (ay + by) / 2, S, HF.DIRS.findIndex(([q, r]) => A.q + q === B.q && A.r + r === B.r), pal);
        c.globalAlpha = 1;
      }
      if (this.hint) { // an arrow on the shared edge: this one onto that one
        const A = this.tiles[this.hint.a], B = this.tiles[this.hint.b], [ax, ay] = this.pos(A.q, A.r), [bx, by] = this.pos(B.q, B.r);
        c.save(); c.translate((ax + bx) / 2, (ay + by) / 2); c.rotate(angle(this.hint.dir));
        c.fillStyle = pal.ink; c.beginPath(); c.arc(0, 0, S * 0.27, 0, 7); c.fill();
        c.strokeStyle = pal.line; c.lineWidth = S * 0.075; c.lineCap = 'round'; c.beginPath();
        c.moveTo(-S * 0.06, -S * 0.12); c.lineTo(S * 0.07, 0); c.lineTo(-S * 0.06, S * 0.12); c.stroke(); c.restore();
      }
      for (const f of this.fx) if (f.type === 'fold') this.drawFold(c, f, now, S, R);
      if (this.spots) {
        c.beginPath(); c.rect(0, 0, this.W, this.H);
        for (const i of this.spots) { const [x, y] = this.pos(this.tiles[i].q, this.tiles[i].r); poly(c, x, y, S * 0.99, ALL); }
        c.globalAlpha = 0.62 * (calm.matches ? 1 : clamp01((now - this.spotAt) / 280)); c.fillStyle = pal.line; c.fill('evenodd'); c.globalAlpha = 1;
      }
      if (this.word) this.cheer(c, now, S);
      if (this.prize) { if (this.prize.grains) this.dust(c, now); else this.trophy(c, now); }
    }

    // A tile inside its gold ring, k = size of the ring.
    ringed(c, i, now, S, k) {
      const t = this.tiles[i], [x, y] = this.pos(t.q, t.r), a = clamp01((now - this.born[i]) / 300);
      c.globalAlpha = a; hexagon(c, x, y, S * (k + 0.05), this.pal.line); ring(c, x, y, S * k, S * 0.06); c.globalAlpha = 1;
      this.one(c, i, now, S * (k - 0.085));
    }

    one(c, i, now, R) {
      const s0 = this.tiles[i], b = this.board; let [x, y] = this.pos(s0.q, s0.r);
      const t = b ? { color: b.color[i], axis: b.axis[i], lock: s0.lock, way: b.way[i] } : s0;
      const o = { numbers: this.numbers && !t.letter, locked: 0, first: this.first };
      if (t.lock >= 0) {
        const u = this.unlocked[i];
        o.locked = this.board && this.board.isLocked(i) ? 1 : u ? 1 - out(clamp01((now - u) / 380)) : 0;
      }
      let k = clamp01((now - this.born[i]) / 300); if (k <= 0) return; k = out(k);
      for (const f of this.fx) if (f.i === i) {
        const p = clamp01((now - f.t0) / (f.type === 'turn' ? 700 : 260));
        if (f.type === 'turn') k = Math.abs(Math.cos(Math.PI * ease(p)));
        else { const a = angle(f.dir), s = Math.sin(p * Math.PI * 3) * (1 - p) * R * 0.14; x += Math.cos(a) * s; y += Math.sin(a) * s; }
      }
      if (k >= 1) tile(c, x, y, R, t, this.pal, o);
      else if (k > 0.01) squash(c, x, y, angle(t.axis), k, () => tile(c, 0, 0, R, t, this.pal, o));
    }

    /* a rolls over the shared edge onto b; then they fold shut together and
       uncover what is underneath: the next colour, or an empty cell. */
    drawFold(c, f, now, S, R) {
      const e = now - f.t0, travel = f.step, pal = this.pal, o = { numbers: this.numbers, first: this.first };
      const [ax, ay] = this.pos(f.a.q, f.a.r), [bx, by] = this.pos(f.b.q, f.b.r), ang = angle(f.dir), ux = Math.cos(ang), uy = Math.sin(ang);
      if (e < travel) {
        tile(c, bx, by, R, f.b, pal, o);
        const p = ease(e / travel), k = Math.cos(Math.PI * p), lift = 1 + 0.14 * Math.sin(Math.PI * p), h = S * R3 / 2;
        squash(c, ax + ux * h * (1 - k), ay + uy * h * (1 - k), ang, k * lift, () => {
          c.scale(lift, lift); tile(c, 0, 0, R, f.a, pal, o);
          c.globalAlpha = 0.3 * Math.sin(Math.PI * p); hexagon(c, 0, 0, R, '#000000'); c.globalAlpha = 1;
        });
        return;
      }
      const t = e - travel, col = pal.tiles[f.c], crease = f.dir % 3, p = clamp01(t / 190), q = clamp01((t - 190) / 170);
      const g = clamp01(t / 600); // glow left behind in the empty cell
      if (f.c === HF.LAST) { c.globalAlpha = 0.45 * (1 - g); hexagon(c, bx, by, R, col); c.globalAlpha = 1; }
      if (q >= 1) return;
      const k = Math.cos(Math.PI * ease(p)), [light, dark] = HALF[crease];
      c.save(); c.translate(bx, by); c.rotate(ang); c.scale(1, 1 - out(q)); c.rotate(-ang);
      if (q > 0) c.scale(1 - q * 0.4, 1 - q * 0.4);
      c.beginPath(); poly(c, 0, 0, R, light); c.fillStyle = col; c.fill();
      squash(c, 0, 0, ang, k, () => { c.beginPath(); poly(c, 0, 0, R, dark); c.fillStyle = k > 0 ? shade(col) : mix(col, '#FFFFFF', 0.18); c.fill(); });
      c.restore();
    }

    grid(c, now, v) {
      const pal = this.pal, w = this.wave;
      let t = w ? (now - w.t0) / w.dur : 1;
      if (t >= 1) { this.wave = null; t = 1; }
      c.fillStyle = t < 1 ? mix(w.from.line, pal.line, t) : pal.line; c.fillRect(0, 0, this.W, this.H);
      if (!(v.S >= 4)) return; // never try to fill the screen with specks
      const R = v.S * TILE, dx = v.S * R3, dy = v.S * 1.5, far = Math.hypot(this.W, this.H) / 2;
      const r0 = Math.floor(-v.y / dy) - 1, r1 = Math.ceil((this.H - v.y) / dy) + 1;
      c.beginPath();
      for (let r = r0; r <= r1; r++) {
        const q0 = Math.floor(-v.x / dx - r / 2) - 1, q1 = Math.ceil((this.W - v.x) / dx - r / 2) + 1;
        for (let q = q0; q <= q1; q++) {
          const x = v.x + dx * (q + r / 2), y = v.y + dy * r;
          if (t >= 1) { poly(c, x, y, R, ALL); continue; }
          const d = Math.hypot(x - this.W / 2, y - this.H / 2) / far, k = clamp01((t * 1.35 - d) / 0.35);
          const s = Math.cos(Math.PI * ease(k));
          squash(c, x, y, angle(1), Math.max(0.02, Math.abs(s)), () => hexagon(c, 0, 0, R, s > 0 ? w.from.cell : k < 1 ? mix(pal.cell, pal.tiles[3], 1 - k) : pal.cell));
        }
      }
      if (t >= 1) { c.fillStyle = pal.cell; c.fill(); }
    }
  };
  Object.assign(HF, { drawTile: tile, drawSeam: seam, drawRing: ring, drawHex: hexagon, shade, over });
})(window);
