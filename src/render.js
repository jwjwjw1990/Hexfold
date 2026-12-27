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
  const INSIDE = (small) => ({ at: small ? 0.68 : 0.5, h: small ? 0.18 : 0.27, line: 0.13 }); // relative to the tile
  function arrows(c, x, y, r, axis, color, small) {
    c.save(); c.translate(x, y); c.rotate(angle(axis)); c.strokeStyle = color; c.lineWidth = r * 0.13; c.lineCap = c.lineJoin = 'round';
    const at = r * INSIDE(small).at, h = r * INSIDE(small).h;
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * (at - h * 0.5), -h); c.lineTo(d * (at + h * 0.5), 0); c.lineTo(d * (at - h * 0.5), h); c.stroke(); }
    c.restore();
  }

  // A possible fold: the arrow tile's chevron, on the border where the fold crosses over.
  // (x, y) = middle of the shared edge.
  const CROSS = { h: 0.2, line: 0.13, edge: 0.29 }; // half height, line and dark edge, relative to the cell
  function crossing(c, x, y, S, dir, pal) {
    const h = S * CROSS.h;
    c.save(); c.translate(x, y); c.rotate(angle(dir)); c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-h * 0.5, -h); c.lineTo(h * 0.5, 0); c.lineTo(-h * 0.5, h);
    c.strokeStyle = pal.line; c.lineWidth = S * CROSS.edge; c.stroke(); // keeps it apart from the outline and the tiles
    c.strokeStyle = pal.ink; c.lineWidth = S * CROSS.line; c.stroke();
    c.restore();
  }

  /* The exclamation mark of a tile that can never fold again. In the middle of a
     plain tile; as a badge in the corner when something else is already there. */
  function alarm(c, x, y, r, k, color, pal, corner) {
    if (corner) { x += r * 0.56; y -= r * 0.56; hexagon(c, x, y, r * 0.4 * k, pal.line); hexagon(c, x, y, r * 0.33 * k, pal.ink); color = pal.line; }
    const h = r * (corner ? 0.2 : 0.52) * k, w = h * 0.3;
    c.fillStyle = color; c.beginPath();
    c.moveTo(x - w, y - h); c.lineTo(x + w, y - h); c.lineTo(x + w * 0.62, y + h * 0.32); c.lineTo(x - w * 0.62, y + h * 0.32); c.closePath();
    c.rect(x - w * 0.8, y + h * 0.58, w * 1.6, h * 0.42); c.fill();
  }

  // The gold ring, around the cells where the last fold should land.
  const GOLD = '#FFC531';
  // A missed ring falls apart: how long it stays whole, the speed of the fall, and when each side lets go (seconds).
  const HOLD = 0.6, FALL = 1.5, LOOSE = [0.1, 0.42, 0.62, 0.5, 0.2, 0].map((s) => s / FALL);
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
    if (t.play) { const s = r * 0.42; c.beginPath(); c.moveTo(x - s * 0.62, y - s); c.lineTo(x + s * 1.02, y); c.lineTo(x - s * 0.62, y + s); c.closePath(); c.fillStyle = c.strokeStyle = pal.ink; c.lineWidth = r * 0.1; c.lineJoin = 'round'; c.fill(); c.stroke(); }
    if (t.eyes) googly(c, x, y, r, t.eyes, pal);
    if (t.letter) {
      c.fillStyle = over(col); c.font = `700 ${r * 0.98}px 'Chakra Petch', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText(t.letter, x, y + r * 0.35);
    }
  }

  // Googly eyes. e: {x, y} = where they look (-1 to 1), open = 0..1
  function googly(c, x, y, r, e, pal) {
    for (const side of [-1, 1]) {
      c.save(); c.translate(x + side * r * 0.34, y - r * 0.04); c.scale(1, Math.max(0.07, e.open));
      c.beginPath(); c.arc(0, 0, r * 0.29, 0, 7); c.fillStyle = '#FFFFFF'; c.fill();
      c.beginPath(); c.arc(e.x * r * 0.13, e.y * r * 0.13, r * 0.145, 0, 7); c.fillStyle = pal.line; c.fill();
      c.restore();
    }
  }

  /* Run draw() squashed by k along a direction; k < 0 shows it mirrored. */
  function squash(c, x, y, ang, k, draw) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(k, 1); c.rotate(-ang); draw(); c.restore();
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const out = (t) => 1 - Math.pow(1 - t, 3);
  const bump = (t) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t)); // up and down again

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
      this.pace = 1; // speed of the ending, see HF.AUTO_NEXT
      this.slides = new Map(); // tiles whose arrows are on the border, or on their way to or from it
      this.stuck = []; this.stuckAt = 0; this.walls = []; // tiles with an exclamation mark, state of each seam
      this.goal = []; this.prize = null; this.endAt = 0; // ringed tile, the trophy once won, moment of clearing
      this.fx = []; this.until = 0; this.dirty = true; this.focus = -1; // cell in the middle once the level is cleared
      const loop = (now) => { requestAnimationFrame(loop); if (this.dirty || now < this.until) { this.dirty = now < this.until || !!this.hint || (((this.saying && this.saying.world) || this.stuck.length > 0) && !calm.matches) || (!!this.prize && !calm.matches); this.draw(now); } };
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
      const all = this.tiles.filter((t) => !t.gone), xs = all.map((t) => R3 * (t.q + t.r / 2)), ys = all.map((t) => 1.5 * t.r);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      // At least half a tile stays free on both sides; less for the world, which needs the width.
      const w = this.W, h = this.H - this.pads.top - this.pads.bottom;
      const S = Math.max(12, Math.min(w / (x1 - x0 + R3 * (this.snug ? 1.3 : 2)), h / (y1 - y0 + 2), 84));
      return { S, x: this.W / 2 - S * (x0 + x1) / 2, y: this.pads.top + h / 2 - S * (y0 + y1) / 2 };
    }
    pos(q, r) { const v = this.v || this.view; return [v.x + v.S * R3 * (q + r / 2), v.y + v.S * 1.5 * r]; }

    get small() { return this.view.S < 20; } // tiles narrower than a fingertip
    /* Tile index at a screen point, or -1. On small tiles a finger often lands just beside
       the right one, so there the tiles for which likely(i) is true reach a bit further. */
    hit(px, py, likely) {
      const S = this.view.S, wide = likely && this.small;
      let best = -1, bd = S * (wide ? 1.5 : 0.98);
      this.tiles.forEach((t, i) => {
        if (t.gone || (this.board && !this.board.has(i))) return;
        const x = this.view.x + this.view.S * R3 * (t.q + t.r / 2), y = this.view.y + this.view.S * 1.5 * t.r;
        const d = Math.hypot(px - x, py - y) + (wide && !likely(i) ? S * 0.7 : 0); if (d < bd) { bd = d; best = i; }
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
      this.sel = this.cursor = -1; this.hint = null; this.fx = []; this.stuck = []; this.walls = []; this.slides.clear();
      this.goal = []; this.prize = null; this.endAt = 0; this.focus = -1; this.word = null; this.spots = null; this.saying = null;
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
      const step = calm.matches ? 0 : 190, a = at(m.a, u.ca, this.board.axis[m.a], this.board.way[m.a]);
      if (this.slides.has(m.a)) a.way = -1; // its arrows were on the border: they have done their job
      this.slides.delete(m.a); this.slides.delete(m.b);
      this.fx.push({ type: 'fold', ai: m.a, bi: m.b, c: u.c, a, b: at(m.b, u.cb, u.axis, u.way), dir: m.dir, step, t0: performance.now() });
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
    // Tiles that get an exclamation mark, once the fold has landed.
    warn(list, delay) { this.stuckAt = performance.now() + (calm.matches ? 0 : delay || 0); this.stuck = list; this.poke((delay || 0) + 100); }
    // Dim everything except these tiles (null = nothing).
    spot(list) { if (!list && !this.spots) return; this.spots = list; this.spotAt = performance.now(); this.poke(350); }
    shake(i, dir) { this.fx.push({ type: 'shake', i, dir, t0: performance.now() }); this.poke(300); }
    turn(i) { if (calm.matches) return; this.fx.push({ type: 'turn', i, t0: performance.now() }); this.poke(800); }

    /* ---------- Easter egg, see eggs.js ---------- */
    hop(i) { this.fx.push({ type: 'hop', i, t0: performance.now(), dur: calm.matches ? 0 : 480 }); this.poke(500); }
    // A title tile lights up and dips, and may send a ripple of its colour through the grid.
    beat(i, delay, wave) {
      const t0 = performance.now() + delay;
      this.fx.push({ type: 'beat', i, t0, dur: 600 });
      if (wave && !calm.matches) this.fx.push({ type: 'ripple', of: i, t0, dur: 1600 });
      this.poke(delay + (wave ? 1650 : 650));
    }
    // One big ripple in all colours, from the title to the corners of the screen.
    drop(delay) {
      if (calm.matches) return;
      this.fx.push({ type: 'drop', t0: performance.now() + delay, dur: 2300 }); this.poke(delay + 2350);
    }
    /* The title says something else for a few seconds: seven characters, @ = eyes.
       Returns how long it takes. */
    say(text) {
      this.ungreet(); this.saying = { text, t0: performance.now(), dur: 6400 }; this.poke(6500);
      return 6400;
    }
    /* HEX FOLD becomes HELLO WORLD: the seven tiles turn over and four more join them,
       the last one a play button. It stays until calmDown(). */
    greet() {
      this.ungreet();
      const now = performance.now(), quick = calm.matches, extra = (q, r, color, axis, letter) => ({ q, r, color, axis, letter, lock: -1, way: -1, play: !letter });
      this.saying = { text: 'ELLORLD', t0: now, dur: Infinity, world: true };
      [extra(-2, -1, 0, 1, 'H'), extra(2, -1, 2, 2, 'O'), extra(-3, 0, 1, 0, 'W'), extra(2, 0, 3, 1, '')].forEach((t, n) => {
        this.tiles.push(t); this.born.push(quick ? -1e9 : now + [250, 700, 350, 1150][n]); this.unlocked.push(0);
      });
      this.from = quick ? null : { v: this.view, t0: now, dur: 700 }; this.view = this.fit(); this.poke(1600);
    }
    get greeting() { return !!(this.saying && this.saying.world && !this.saying.over); }
    ungreet() { if (this.tiles.length > 7 && !this.board) this.tiles.length = this.born.length = this.unlocked.length = 7; }
    calmDown() {
      const w = this.saying, now = performance.now();
      if (w && w.world && !calm.matches) { // turn back, and let the extra tiles go
        if (!w.over) { w.over = true; w.dur = now - w.t0 + 1100; for (const t of this.tiles.slice(7)) t.gone = now; this.from = { v: this.view, t0: now + 200, dur: 700 }; this.view = this.fit(); }
      } else { this.saying = null; if (w && w.world) { this.ungreet(); this.view = this.fit(); } }
      this.fx = this.fx.filter((f) => !['beat', 'ripple', 'hop', 'drop'].includes(f.type) || f.t0 <= now); this.poke(1700);
    }
    // Other colours, spreading from tile i (-1 = from the middle).
    recolour(pal, i) {
      if (pal === this.pal) return;
      if (!calm.matches) { this.wave = { from: this.pal, t0: performance.now(), dur: 1300, at: i, tiles: true }; this.poke(1350); }
      this.pal = pal; this.poke();
    }
    // How far the wave of new colours has got at (x, y), 0..1.
    passed(x, y, t) {
      const at = this.wave.at >= 0 && this.tiles[this.wave.at], [ox, oy] = at ? this.pos(at.q, at.r) : [this.W / 2, this.H / 2];
      const far = Math.hypot(Math.max(ox, this.W - ox), Math.max(oy, this.H - oy));
      return clamp01((t * 1.35 - Math.hypot(x - ox, y - oy) / far) / 0.35);
    }
    /* What title tile i shows while the title says something: its character, how
       far it is turned, and its height above its place. */
    spoken(i, now, x, y, R) {
      const w = this.saying, t = (now - w.t0) / 1000, end = w.dur / 1000;
      const a = calm.matches ? 1 : clamp01((t - i * 0.11) / 0.42), b = calm.matches ? 0 : clamp01((t - end + 1.1 - i * 0.09) / 0.42);
      if (a < 0.5 || b >= 0.5) return { k: Math.abs(Math.cos(Math.PI * (a < 1 ? a : b))) };
      const ch = w.text[i], s = { k: Math.abs(Math.cos(Math.PI * (a < 1 ? a : b))), up: calm.matches ? 0 : 0.36 * R * bump((t - 1.7 - i * 0.09) / 0.45), color: [1, 2, 3, 2, 3, 1, 0][i], letter: ch };
      if (ch === '@') {
        // Look at the mouse or the last touch; when that is still for a while, look around.
        const seen = this.look && now - this.look.at < 1500, g = Math.floor(t / 0.9 + i * 0.13) * 2.4;
        let dx = seen ? this.look.x - x : Math.cos(g) * R, dy = seen ? this.look.y - y : Math.sin(g) * R;
        const h = Math.hypot(dx, dy) || 1, f = Math.min(1, h / (R * 0.7)) / h;
        s.letter = ''; if (i === 6) s.color = 3;
        s.eyes = { x: calm.matches ? 0 : dx * f, y: calm.matches ? 0 : dy * f, open: calm.matches ? 1 : 1 - Math.max(bump((t - 1.4 - i * 0.05) / 0.17), bump((t - 2.9 - i * 0.12) / 0.17), bump((t - 4.4) / 0.17)) };
      }
      return s;
    }
    win(delay) { this.prize = { t0: performance.now() + (calm.matches ? 0 : delay) }; this.poke(delay + 100); }

    /* Cleared, but not on the ring: the trophy shows briefly, then its six sides
       come loose one by one, tumble down and shrink away. Returns when each side
       lets go, in seconds from now, so the sound can follow. */
    lose(delay) {
      if (!calm.matches) { this.prize = { t0: performance.now() + delay, lost: true }; this.poke(delay + 100); }
      return LOOSE.map((s) => delay / 1000 + HOLD + s).sort((a, b) => a - b);
    }
    fallApart(c, now) {
      const t = (now - this.prize.t0) / 1000, LIFE = 0.85; if (t < 0) return; // LIFE and q: seconds at normal speed
      if (t >= HOLD + Math.max(...LOOSE) + LIFE / FALL) { this.prize = null; return; }
      const { x, y, r } = this.trophySize(out(clamp01(t / 0.5))); if (r < 1) return;
      const tone = (k) => (k < 3 ? shade(GOLD) : GOLD); // the tiles' dark and light half
      for (let k = 0; k < 6; k++) {
        const q = Math.max(0, t - HOLD - LOOSE[k]) * FALL, size = 1 - q / LIFE; if (size <= 0) continue;
        const A = V[k], B = V[(k + 1) % 6], mx = (A[0] + B[0]) * 0.41, my = (A[1] + B[1]) * 0.41; // middle of this side
        const spin = Math.cos(q * 7), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
        squash(c, x + mx * (1 + q * 0.35) * r, y + (my + 3.1 * q * q) * r, ang + Math.PI / 2, spin, () => {
          c.beginPath();
          [[A, 1], [B, 1], [B, 0.64], [A, 0.64]].forEach(([p, e], n) => c[n ? 'lineTo' : 'moveTo']((p[0] * e - mx) * size * r, (p[1] * e - my) * size * r));
          c.closePath(); c.fillStyle = tone(spin > 0 ? k : (k + 3) % 6); c.fill(); // the back has the other shade
          if (!q) { c.strokeStyle = c.fillStyle; c.lineWidth = 0.8; c.lineJoin = 'round'; c.stroke(); } // no hairlines while it is whole
        });
      }
    }
    /* After clearing, the grid moves and zooms until the ringed cell sits in the
       middle, exactly filling the hole of the trophy. Two rows higher the word
       (PERFECT or CLEARED) takes seven cells of the same grid. */
    finish(i, title, word, delay, dur) {
      const now = performance.now();
      this.screen = 'cleared'; this.pads = this.room();
      this.from = calm.matches ? null : { v: this.view, t0: now + delay, dur };
      let was = -1; // every letter tile has its own crease, never the same as the one before
      const axes = [...word].map(() => (was = was < 0 ? Math.floor(Math.random() * 3) : (was + 1 + Math.floor(Math.random() * 2)) % 3));
      this.word = { title, letters: [...word], axes, t0: calm.matches ? -1e9 : now + delay + dur - 60 };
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
      const t = (now - this.word.t0) / 1000 * this.pace, g = this.tiles[this.focus]; if (t < 0) return;
      const [tx, ty] = this.pos(g.q + 1, g.r - 2);
      c.globalAlpha = clamp01(t / 0.3); c.fillStyle = this.pal.ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = `700 ${Math.max(20, S * 0.7)}px 'Chakra Petch', sans-serif`; c.fillText(this.word.title, tx, ty - S * 1.4); c.globalAlpha = 1;
      this.word.letters.forEach((letter, i) => { // flips open one after another, with a little swing
        const p = clamp01((t - 0.1 - i * 0.07) / 0.42) - 1; if (p <= -1) return;
        const k = 1 + 2.4 * p * p * p + 1.4 * p * p, [x, y] = this.pos(g.q - 2 + i, g.r - 2);
        squash(c, x, y, 0, Math.max(0.01, k), () => tile(c, 0, 0, S * TILE, { color: [0, 1, 2, 3, 2, 1, 0][i], axis: this.word.axes[i], lock: -1, way: -1, letter }, this.pal, {}));
      });
    }

    /* The trophy: a still gold ring in the tiles' two shades, with a soft glint
       that keeps travelling around it. The glint depends only on where we are in
       one lap, so the last frame of a lap runs seamlessly into the first. */
    trophy(c, now) {
      const LAP = 3.2, t = (now - this.prize.t0) / 1000; if (t < 0 && !calm.matches) return;
      const grow = calm.matches ? 1 : out(clamp01(t * this.pace / 0.5));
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
        this.fx.push({ type: 'flash', q: q0 + q, r: r0 + r, color: gold && d % 2 ? GOLD : this.pal.tiles[4 - d % 5], t0: now + d * 60 / this.pace, dur: 520 / this.pace, k: 1 - d / 11 });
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
      if (this.saying && now - this.saying.t0 >= this.saying.dur) { this.saying = null; this.ungreet(); }
      this.ripples(c, now, S, R);

      const b = this.board;
      // The selected tile has an outline, with an arrow (drawn below) to every neighbour
      // it could fold onto. They all look the same: which one is wise is up to the player.
      const reach = new Map();
      if (b && this.sel >= 0 && b.has(this.sel)) reach.set(this.sel, 1);
      if (this.hint) { const a = 0.6 + 0.4 * Math.sin(now / 160); reach.set(this.hint.a, 1); reach.set(this.hint.b, a); }

      // Rings on emptied cells are out of play: only a faint trace is left.
      // Once the board is clear, everything on it fades out.
      if (b && !b.left && !this.endAt) this.endAt = now;
      const stay = this.endAt ? 1 - clamp01((now - this.endAt) / 450) : 1;
      if (b && stay) for (const i of this.goal) if (!b.has(i)) {
        const [x, y] = this.pos(this.tiles[i].q, this.tiles[i].r);
        c.globalAlpha = 0.22 * stay; ring(c, x, y, S * 0.84, S * 0.055); c.globalAlpha = 1;
      }
      if (b) this.slideArrows(now);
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
      if (b && stay) b.seams.forEach(([i, j], n) => {
        const A = this.tiles[i], B = this.tiles[j], [ax, ay] = this.pos(A.q, A.r), [bx, by] = this.pos(B.q, B.r);
        const shown = clamp01((now - Math.max(this.born[i], this.born[j])) / 300);
        const dir = HF.DIRS.findIndex(([q, r]) => A.q + q === B.q && A.r + r === B.r);
        c.globalAlpha = shown * stay * this.wall(n, i, j, dir, now);
        if (c.globalAlpha > 0) seam(c, (ax + bx) / 2, (ay + by) / 2, S, dir, pal);
        c.globalAlpha = 1;
      });
      for (const i of this.slides.keys()) this.sliding(c, i, now, S, R);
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
      if (this.prize) { if (this.prize.lost) this.fallApart(c, now); else this.trophy(c, now); }
    }

    /* A selected tile shows its possible folds with arrows on its border. On an ordinary
       tile they fade in while they move out from within, and go back the same way.
       The arrows of a selected arrow tile move to its border and become the arrows that
       show the possible folds. One that points at an empty cell moves along but fades away.
       One that points at a tile it cannot fold onto stays where it is, turns grey and wobbles.
       When the tile is let go, they come back. */
    slideArrows(now) {
      const b = this.board, on = this.hint || this.sel < 0 || !b.has(this.sel) ? -1 : this.sel;
      const go = (i, s, to) => { s.from = this.slid(s, now); s.to = to; s.t0 = calm.matches ? -1e9 : now; this.poke(400); };
      if (on >= 0) {
        let s = this.slides.get(on); if (!s) this.slides.set(on, s = { from: 0, to: 0, t0: -1e9 });
        if (!s.to) {
          s.own = b.way[on] >= 0; // has arrows of its own
          s.arrows = (s.own ? [b.way[on], b.way[on] + 3] : [0, 1, 2, 3, 4, 5]).map((d) => ({ d, kind: this.ahead(on, d) })).filter((a) => s.own || a.kind === 'fold');
          go(on, s, 1);
        }
      }
      for (const [i, s] of this.slides) {
        if (i !== on && s.to) go(i, s, 0);
        if (!b.has(i) || s.own !== b.way[i] >= 0 || (!s.to && !this.slid(s, now))) this.slides.delete(i);
      }
    }
    // What is in direction d of tile i: 'fold' = a tile it can fold onto, 'no' = another tile (also behind a seam), 'empty'.
    ahead(i, d) {
      if (this.board.foldFrom(i, d)) return 'fold';
      const t = this.tiles[i], [q, r] = HF.DIRS[d];
      return this.tiles.some((o, k) => o.q === t.q + q && o.r === t.r + r && this.board.has(k)) ? 'no' : 'empty';
    }
    slid(s, now, dur) { return s.from + (s.to - s.from) * out(clamp01((now - s.t0) / (dur || 156))); }
    sliding(c, i, now, S, R) {
      const b = this.board, s = this.slides.get(i), t = this.tiles[i], [x, y] = this.pos(t.q, t.r);
      const from = INSIDE(this.numbers), base = this.pal.tiles[b.color[i]] || this.pal.line, color = s.own ? over(base) : this.pal.ink, grey = lum(base) > 0.45 ? '#7C7C7C' : '#A2A2A2';
      s.arrows.forEach(({ d, kind }) => {
        const can = kind === 'fold', gone = kind === 'empty', p = this.slid(s, now, gone && s.to ? 288 : 156), to = (u, v) => u + (v - u) * p; // slower, so the fading is seen
        const at = can || gone ? to(from.at * R, S * R3 / 2) : from.at * R, h = can ? to(from.h * R, CROSS.h * S) : from.h * R, line = can ? to(from.line * R, CROSS.line * S) : from.line * R;
        const w = kind !== 'no' || !s.to ? 0 : clamp01((now - s.t0) / 336), shake = Math.sin(w * Math.PI * 6) * (1 - w) * R * 0.13; // three times back and forth along its own direction
        c.save(); c.translate(x, y); c.rotate(angle(d)); c.translate(shake, 0); c.lineCap = c.lineJoin = 'round';
        c.beginPath(); c.moveTo(at - h * 0.5, -h); c.lineTo(at + h * 0.5, 0); c.lineTo(at - h * 0.5, h);
        if (can) { c.globalAlpha = s.own ? p : p * p; c.strokeStyle = this.pal.line; c.lineWidth = to(line, CROSS.edge * S); c.stroke(); }
        c.globalAlpha = gone ? 1 - p : s.own ? 1 : clamp01(p * 1.7); // ahead of the dark edge, so it stays white while it fades
        c.strokeStyle = mix(color, can ? this.pal.ink : grey, p); c.lineWidth = line; c.stroke();
        c.restore();
      });
    }

    /* How visible seam n is. With nothing left to block it steps back, and once the
       two cells at its ends are empty as well it fades away. Undo brings it back. */
    wall(n, i, j, dir, now) {
      const b = this.board, A = this.tiles[i], full = (d) => { const [q, r] = HF.DIRS[(d + 6) % 6]; return this.tiles.some((t, k) => t.q === A.q + q && t.r === A.r + r && b.has(k)); };
      const to = b.has(i) || b.has(j) ? 1 : full(dir + 1) || full(dir - 1) ? 0.35 : 0;
      const w = this.walls[n] || (this.walls[n] = { from: to, to, t0: -1e9, dur: 1 });
      const at = () => w.from + (w.to - w.from) * ease(clamp01((now - w.t0) / w.dur));
      if (w.to !== to) {
        const back = to > w.to; // when fading, wait until the fold has landed
        Object.assign(w, { from: at(), to, t0: calm.matches ? -1e9 : now + (back ? 0 : 500), dur: back ? 250 : 800 }); this.poke(1400);
      }
      return at();
    }

    // A tile inside its gold ring, k = size of the ring.
    ringed(c, i, now, S, k) {
      const t = this.tiles[i], [x, y] = this.pos(t.q, t.r), a = clamp01((now - this.born[i]) / 300);
      c.globalAlpha = a; hexagon(c, x, y, S * (k + 0.05), this.pal.line); ring(c, x, y, S * k, S * 0.06); c.globalAlpha = 1;
      this.one(c, i, now, S * (k - 0.085));
    }

    // The big ripple: every cell runs through the colours, light to deep, as the front passes, and then fades.
    wash(c, f, now, S, R) {
      const age = (now - f.t0) / 1000; if (age <= 0 || !this.tiles.length) return;
      const at = this.tiles.map((t) => this.pos(t.q, t.r)), ox = at.reduce((s, p) => s + p[0], 0) / at.length, oy = at.reduce((s, p) => s + p[1], 0) / at.length;
      const far = Math.hypot(Math.max(ox, this.W - ox), Math.max(oy, this.H - oy)), v = this.v, dx = S * R3, dy = S * 1.5, EACH = 0.11;
      for (let r = Math.floor(-v.y / dy) - 1; r <= Math.ceil((this.H - v.y) / dy) + 1; r++)
        for (let q = Math.floor(-v.x / dx - r / 2) - 1; q <= Math.ceil((this.W - v.x) / dx - r / 2) + 1; q++) {
          const [x, y] = this.pos(q, r), e = age - 1.15 * Math.hypot(x - ox, y - oy) / far; // seconds since the front was here
          if (e <= 0 || e >= 1.1) continue;
          c.globalAlpha = 0.9 * clamp01(e / 0.06) * Math.pow(1 - e / 1.1, 1.3);
          hexagon(c, x, y, R * (1 + 0.07 * bump(e / 0.3)), this.pal.tiles[Math.min(4, Math.floor(e / EACH))]);
        }
      c.globalAlpha = 1;
    }
    // Rings of colour that run outwards from a title tile over the empty cells.
    ripples(c, now, S, R) {
      for (const f of this.fx) if (f.type === 'drop') this.wash(c, f, now, S, R);
      for (const f of this.fx) if (f.type === 'ripple' && this.tiles[f.of]) {
        const age = (now - f.t0) / 1000, T = f.dur / 1000; if (age <= 0 || age >= T) continue;
        const o = this.tiles[f.of], [ox, oy] = this.pos(o.q, o.r), front = age * 5.6, n = Math.ceil(front / 1.5) + 1;
        c.fillStyle = this.pal.tiles[o.color];
        for (let q = -n; q <= n; q++) for (let r = Math.max(-n, -q - n); r <= Math.min(n, -q + n); r++) {
          const dx = R3 * (q + r / 2), dy = 1.5 * r, near = 1 - Math.abs(Math.hypot(dx, dy) - front) / 1.1; if (near <= 0) continue;
          const x = ox + dx * S, y = oy + dy * S; if (x < -S || y < -S || x > this.W + S || y > this.H + S) continue;
          c.globalAlpha = 0.7 * near * (1 - age / T); c.beginPath(); poly(c, x, y, R, ALL); c.fill();
        }
        c.globalAlpha = 1;
      }
    }

    one(c, i, now, R) {
      const s0 = this.tiles[i], b = this.board; let [x, y] = this.pos(s0.q, s0.r), pal = this.pal, lit = 0;
      let t = b ? { color: b.color[i], axis: b.axis[i], lock: s0.lock, way: this.slides.has(i) ? -1 : b.way[i] } : s0;
      const o = { numbers: this.numbers && !s0.letter, locked: 0, first: this.first };
      if (t.lock >= 0) {
        const u = this.unlocked[i];
        o.locked = this.board && this.board.isLocked(i) ? 1 : u ? 1 - out(clamp01((now - u) / 380)) : 0;
      }
      let k = clamp01((now - this.born[i]) / 300); if (k <= 0) return; k = out(k);
      for (const f of this.fx) if (f.i === i) {
        const p = clamp01((now - f.t0) / (f.type === 'turn' ? 700 : 260));
        if (f.type === 'turn') k = Math.abs(Math.cos(Math.PI * ease(p)));
        else if (f.type === 'hop') y -= R * 0.6 * bump((now - f.t0) / f.dur);
        else if (f.type === 'beat') { const e = (now - f.t0) / f.dur; if (e >= 0) { lit = Math.max(lit, 1 - e); R *= 1 - 0.1 * bump(e * 2); } }
        else { const a = angle(f.dir), s = Math.sin(p * Math.PI * 3) * (1 - p) * R * 0.14; x += Math.cos(a) * s; y += Math.sin(a) * s; }
      }
      if (s0.gone) { k *= 1 - ease(clamp01((now - s0.gone) / 260)); if (k <= 0) return; }
      if (s0.play && !calm.matches) { // the play button asks for attention
        const p = ((now - this.born[i]) / 1500) % 1;
        if (!s0.gone && k >= 1) { c.globalAlpha = 0.75 * (1 - p); c.beginPath(); poly(c, x, y, R * (1 + 0.42 * out(p)), ALL); c.strokeStyle = pal.ink; c.lineWidth = R * 0.07; c.lineJoin = 'round'; c.stroke(); c.globalAlpha = 1; }
        R *= 1 + 0.06 * bump(p * 2);
      }
      let turned = angle(t.axis);
      if (this.saying && s0.letter && i < 7) { const s = this.spoken(i, now, x, y, R); k *= s.k; turned = 0; if (s.color !== undefined) { t = Object.assign({}, t, s); y -= s.up; } }
      if (this.wave && this.wave.tiles) { // turns over as the new colours come past
        const s = Math.cos(Math.PI * ease(this.passed(x, y, clamp01((now - this.wave.t0) / this.wave.dur))));
        if (s > 0) pal = this.wave.from; k *= Math.abs(s);
      }
      if (k >= 1) tile(c, x, y, R, t, pal, o);
      else if (k > 0.01) squash(c, x, y, turned, k, () => tile(c, 0, 0, R, t, pal, o));
      if (this.stuck.includes(i) && now >= this.stuckAt) {
        const s = now - this.stuckAt, size = calm.matches ? 1 : out(clamp01(s / 300)) * (1 + 0.14 * Math.sin(s / 420)); // one bounce takes 2.6 seconds
        alarm(c, x, y, R, size, t.color === HF.WILD ? pal.ink : over(pal.tiles[t.color]), pal, o.numbers || t.color === HF.WILD || (b && b.way[i] >= 0) || o.locked > 0);
      }
      if (lit) { c.beginPath(); poly(c, x, y, R, ALL); c.globalAlpha = clamp01(lit); c.strokeStyle = pal.ink; c.lineWidth = R * 0.09; c.lineJoin = 'round'; c.stroke(); c.globalAlpha = 1; }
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
      const R = v.S * TILE, dx = v.S * R3, dy = v.S * 1.5, ring = pal.tiles[3];
      const r0 = Math.floor(-v.y / dy) - 1, r1 = Math.ceil((this.H - v.y) / dy) + 1;
      c.beginPath();
      for (let r = r0; r <= r1; r++) {
        const q0 = Math.floor(-v.x / dx - r / 2) - 1, q1 = Math.ceil((this.W - v.x) / dx - r / 2) + 1;
        for (let q = q0; q <= q1; q++) {
          const x = v.x + dx * (q + r / 2), y = v.y + dy * r;
          if (t >= 1) { poly(c, x, y, R, ALL); continue; }
          const k = this.passed(x, y, t), s = Math.cos(Math.PI * ease(k));
          squash(c, x, y, angle(1), Math.max(0.02, Math.abs(s)), () => hexagon(c, 0, 0, R, s > 0 ? w.from.cell : k < 1 ? mix(pal.cell, ring, 1 - k) : pal.cell));
        }
      }
      if (t >= 1) { c.fillStyle = pal.cell; c.fill(); }
    }
  };
  Object.assign(HF, { drawTile: tile, drawSeam: seam, drawCrossing: crossing, drawRing: ring, drawHex: hexagon, shade, over });
})(window);
