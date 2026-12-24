/* Level 0: a fixed little board that explains the game one fold at a time and
   ends on the gold ring. Only the fold that is being explained is accepted. */
(function (root) {
  const HF = root.HF, $ = (id) => document.getElementById(id);

  // [q, r, colour, crease]. Two pairs of the last colour; tile 3 has the ring.
  const TILES = [[2, -1, 2, 1], [2, 0, 2, 0], [1, 0, 3, 2], [0, 0, 4, 1], [0, 1, 3, 0], [-1, 1, 3, 2], [-2, 1, 4, 1]];
  const LEVEL = {
    tiles: TILES.map(([q, r, color, axis]) => ({ q, r, color, axis, lock: -1, way: -1 })), seams: [], goal: 3,
    solution: [[0, 1], [1, 2], [4, 5], [5, 6], [2, 3]],
  };
  // a folds onto b. how = tap or swipe, any = the player's choice. side = where the balloon goes.
  const STEPS = [
    { a: 0, b: 1, how: 'tap', side: 'above', text: 'These two have the same colour, so they can fold. Tap tile 1.', then: 'Now tap tile 2 to fold onto it.' },
    { a: 1, b: 2, how: 'swipe', side: 'above', text: 'They became one tile of the next colour, and it matches its neighbour. This time, swipe it to the left.' },
    { a: 4, b: 5, how: 'any', side: 'below', text: 'You can always do either. Fold tile 1 onto tile 2: swipe, or tap 1 and then 2.', then: 'Now tap tile 2.' },
    { a: 5, b: 6, how: 'any', side: 'below', text: 'This is the last colour in the row below. Two of these disappear. Fold them, but save the gold one for last.', then: 'Now tap tile 2.' },
    { a: 2, b: 3, how: 'any', side: 'above', text: 'One fold left. Land on the tile with the gold outline to earn the gold ring!', then: 'Now tap the tile with the gold outline.' },
  ];

  HF.Tutorial = class {
    constructor(view) { this.view = view; this.on = false; this.level = LEVEL; }
    get step() { return STEPS[this.at]; }
    start() { this.on = true; this.at = 0; this.busy = true; clearTimeout(this.timer); }
    stop() { this.on = false; clearTimeout(this.timer); $('guide').hidden = true; }
    allows(m) { return !this.busy && !!m && m.a === this.step.a && m.b === this.step.b; }
    // Explain step n once the tiles have settled.
    show(wait) {
      this.busy = true; $('guide').hidden = true; clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        if (!this.on) return;
        const s = this.step, dir = HF.DIRS.findIndex(([q, r]) => TILES[s.a][0] + q === TILES[s.b][0] && TILES[s.a][1] + r === TILES[s.b][1]);
        this.busy = false; this.view.hint = { a: s.a, b: s.b, dir }; this.view.poke();
        this.say(s.text);
        $('guide').hidden = false; this.place();
      }, wait);
    }
    next(wait) { this.at++; if (this.step) this.show(wait); else $('guide').hidden = true; }
    say(text) { $('balloon').firstElementChild.textContent = text; }
    // The first of two taps.
    picked() { if (this.step.then) this.say(this.step.then); $('finger').hidden = true; this.place(); }
    place() {
      if (!this.on || !this.step || $('guide').hidden) return;
      const s = this.step, v = this.view, S = v.view.S, picked = v.sel === s.a;
      const at = (i) => [v.view.x + S * Math.sqrt(3) * (TILES[i][0] + TILES[i][1] / 2), v.view.y + S * 1.5 * TILES[i][1]];
      const [ax, ay] = at(s.a), [bx, by] = at(s.b), put = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
      put($('mark1'), ax, ay - S * 0.95); put($('mark2'), bx, by - S * 0.95);
      $('mark1').hidden = $('mark2').hidden = s.how === 'swipe';
      const f = $('finger'); f.hidden = s.how === 'tap' || picked; put(f, ax, ay);
      f.style.setProperty('--dx', bx - ax + 'px'); f.style.setProperty('--dy', by - ay + 'px');
      // The balloon points at the tile to touch next.
      const el = $('balloon'), [tx] = picked ? [bx] : [ax], w = el.offsetWidth, x = Math.max(12, Math.min(v.W - w - 12, (ax + bx) / 2 - w / 2));
      el.className = 'balloon ' + s.side; el.style.left = x + 'px';
      el.style.setProperty('--tail', Math.max(18, Math.min(w - 18, tx - x)) + 'px');
      const gap = S * 0.95 + (s.side === 'above' && s.how !== 'swipe' ? 30 : 18);
      el.style.top = s.side === 'above' ? Math.max(8, Math.min(ay, by) - gap - el.offsetHeight) + 'px' : Math.max(ay, by) + gap + 'px';
    }
  };
})(window);
