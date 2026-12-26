/* The balloon that explains a new element. It points at an example, dims the rest
   of the board and has to be closed with its button. Until then the #intro layer
   lies over the board, so no tap or swipe can reach a tile. */
(function (root) {
  const HF = root.HF, $ = (id) => document.getElementById(id);

  const TEXT = {
    L: ['Locked tile', (chip) => `This tile can’t fold yet. It opens as soon as there is no ${chip} left on the board.`],
    S: ['Seam', () => 'No fold can cross this wall, even when the colours match. Find a way around it.'],
    O: ['Arrow tile', () => 'This tile only folds in the two directions of its arrows, and one of them is right. Other tiles can only fold onto it along that same line.'],
    W: ['Wild tile', () => 'It matches any colour and becomes the next one. Two wild tiles can’t fold together. Use it wisely, you may need it later.'],
    X: ['Stuck tile', () => 'This tile can’t be folded any further, so the level can’t be cleared like this. Undo a few steps or restart.'],
    G: ['Gold ring', () => 'Let your very last fold land on this tile to earn the gold ring for this level.'],
  };

  HF.Intro = class {
    constructor(view, chip, done) {
      this.view = view; this.chip = chip; this.done = done; this.on = false;
      $('intro-ok').onclick = () => this.next();
      // Anywhere else: nothing happens, the balloon just draws attention to itself.
      $('intro').addEventListener('pointerdown', (e) => {
        if (e.target.closest('.balloon')) return;
        e.preventDefault();
        const b = $('intro-balloon'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
      });
    }
    // kinds = elements to explain, one after the other; wait = until the tiles are there;
    // only = point at this tile (for a stuck one that was tapped).
    open(kinds, board, goal, wait, only) {
      this.stop(); if (!kinds.length) return;
      this.on = true; this.kinds = kinds.slice(); this.board = board; this.goal = goal; this.only = only;
      $('intro').hidden = false; $('intro-balloon').style.visibility = 'hidden'; // the layer blocks from the start
      this.timer = setTimeout(() => this.show(), wait);
    }
    stop() { clearTimeout(this.timer); this.on = false; $('intro').hidden = true; this.view.spot(null); }
    next() {
      if (!this.on || $('intro-balloon').style.visibility === 'hidden') return;
      this.done(this.kinds.shift());
      if (this.kinds.length) this.show(); else { this.stop(); this.view.cv.focus({ preventScroll: true }); }
    }
    // Groups of tiles that show element k; a seam is shown by the two tiles beside it.
    examples(k) {
      const b = this.board, all = b.color.map((_, i) => i);
      if (k === 'S') return b.seams;
      if (k === 'X') return (this.only === undefined ? b.stuck() : [this.only]).map((i) => [i]);
      if (k === 'G') return [[this.goal]];
      return all.filter((i) => (k === 'L' ? b.lock[i] >= 0 : k === 'O' ? b.way[i] >= 0 : b.color[i] === HF.WILD)).map((i) => [i]);
    }
    show() {
      const k = this.kinds[0], list = this.examples(k);
      if (!list.length) { this.done(k); this.kinds.shift(); return this.kinds.length ? this.show() : this.stop(); }
      this.list = list;
      // A lock names the colour it waits for, so only light up the locks with that colour.
      const el = $('intro-balloon'), [title, text] = TEXT[k];
      this.pick = null; el.querySelector('h3').textContent = title;
      this.write = (i) => { el.querySelector('p').innerHTML = text(k === 'L' ? this.chip(this.board.lock[i]) : ''); };
      this.write(list[0][0]);
      this.view.spot([...new Set(list.flat())]);
      el.style.visibility = ''; this.place(true); $('intro-ok').focus({ preventScroll: true });
    }
    place(choose) {
      if (!this.on || !this.list || $('intro-balloon').style.visibility === 'hidden') return;
      const v = this.view, S = v.view.S, el = $('intro-balloon'), w = el.offsetWidth, h = el.offsetHeight, top = v.pads.top - 8;
      const at = (g) => { // middle of the example
        const p = g.map((i) => { const t = this.board.tiles[i]; return [v.view.x + S * Math.sqrt(3) * (t.q + t.r / 2), v.view.y + S * 1.5 * t.r]; });
        return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
      };
      // The example with most room above or below it; the balloon keeps clear of it.
      let best = null;
      for (const g of this.list) {
        const [x, y] = at(g), gap = S * (g.length > 1 ? 0.75 : 1.02) + 14;
        for (const side of ['above', 'below']) {
          const spare = side === 'above' ? y - gap - h - top : v.H - 10 - (y + gap + h);
          const score = Math.min(spare, 0) * 10 - Math.abs(x - v.W / 2) * 0.1 + (side === 'above' ? 5 : 0);
          if (!best || score > best.score) best = { g, x, y, gap, side, score };
        }
      }
      if (choose !== undefined) this.write(best.g[0]);
      const left = Math.max(12, Math.min(v.W - w - 12, best.x - w / 2));
      el.classList.toggle('above', best.side === 'above'); el.classList.toggle('below', best.side === 'below');
      el.style.left = left + 'px';
      el.style.setProperty('--tail', Math.max(18, Math.min(w - 18, best.x - left)) + 'px');
      el.style.top = Math.max(8, Math.min(v.H - h - 8, best.side === 'above' ? best.y - best.gap - h : best.y + best.gap)) + 'px';
    }
  };
})(window);
