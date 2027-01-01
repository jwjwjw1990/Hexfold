/* Rules, solver and level generator. No DOM, so it also runs in Node (see tests).

   THE RULE
   A tile folds onto any neighbour of the same colour. The folded tile is gone
   and the one underneath moves one step along the colour chain. Two tiles of
   the last colour disappear together. A cleared cell stays empty.

   Colours are numbered 0-4 along the chain; levels with fewer colours use the
   end of it, so the last colour is always the one that disappears.
   ELEMENTS
   lock     cannot fold or be folded onto until its colour is off the board
   seam     an edge between two cells that no fold can cross
   arrows   only folds along the line of its arrows, and only lets others fold
            onto it along that line; after that it is an ordinary tile again
   wild     matches any colour (but not another wild) and acts as that colour

   GOLD RING
   Every level grows from one pair of tiles; level.goal is one of them. A player
   who lets the very last fold land on that cell earns the ring. The level's own
   solution always does.

   Cells use axial coordinates (q, r) on a pointy-top grid. */
(function (root) {
  const HF = (root.HF = root.HF || {});

  // E, NE, NW, W, SW, SE.  Direction d and d+3 are opposite; axis = d % 3.
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const LAST = 4, WILD = 5, FULL = 2 << LAST; // two last-colour tiles weigh FULL
  const key = (q, r) => q + ',' + r;

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rand, list) => list[Math.floor(rand() * list.length)];

  /* ---------- Board ---------- */

  /* Can tiles worth `sum`, plus this many wild tiles, ever clear? Every step up
     the chain doubles a tile's worth, so the total has to be a multiple of FULL.
     A wild can stand in for any colour, so try them all (as a 32-bit set). */
  function addsUp(sum, wilds) {
    if (!wilds) return sum % FULL === 0;
    let set = 1 << (sum % FULL);
    while (wilds--) { let next = 0; for (let v = 1; v < FULL; v *= 2) next |= (set << v) | (set >>> (FULL - v)); set = next; }
    return (set & 1) !== 0;
  }

  class Board {
    // level: {tiles: [{q, r, color, axis, lock, way}], seams: [[i, j]]}
    // lock = colour it waits for, way = axis of its arrows (0-2), -1 = none.
    constructor(level) {
      const tiles = level.tiles;
      this.tiles = tiles; this.seams = level.seams || [];
      const at = new Map(tiles.map((t, i) => [key(t.q, t.r), i]));
      this.near = tiles.map((t) => DIRS.map(([q, r]) => { const i = at.get(key(t.q + q, t.r + r)); return i === undefined ? -1 : i; }));
      // A seam simply means these two are not neighbours.
      for (const [i, j] of this.seams) { this.near[i][this.near[i].indexOf(j)] = -1; this.near[j][this.near[j].indexOf(i)] = -1; }
      this.color = tiles.map((t) => t.color); // -1 = empty
      this.axis = tiles.map((t) => t.axis);   // crease, only for looks
      this.lock = tiles.map((t) => t.lock);
      this.way = tiles.map((t) => (t.way === undefined ? -1 : t.way));
      this.locks = tiles.filter((t) => t.lock >= 0).length;
      this.count = [0, 0, 0, 0, 0, 0];
      this.left = tiles.length;
      for (const t of tiles) this.count[t.color]++;
    }
    clone() {
      const b = Object.create(Board.prototype);
      b.tiles = this.tiles; b.seams = this.seams; b.near = this.near; b.left = this.left; b.locks = this.locks;
      for (const k of ['color', 'axis', 'lock', 'way', 'count']) b[k] = this[k].slice();
      return b;
    }
    has(i) { return this.color[i] >= 0; }
    isLocked(i) { return this.lock[i] >= 0; }
    along(i, dir) { return this.way[i] < 0 || this.way[i] === dir % 3; } // do its arrows allow a fold in this direction?
    // Fold tile i in direction dir: {a: i, b: the neighbour, dir}, or null.
    foldFrom(i, dir) {
      const j = this.near[i][dir];
      if (j < 0 || this.color[i] < 0 || this.color[j] < 0 || this.lock[i] >= 0 || this.lock[j] >= 0) return null;
      if (!this.along(i, dir) || !this.along(j, dir)) return null;
      if (this.color[i] === this.color[j] ? this.color[i] === WILD : this.color[i] !== WILD && this.color[j] !== WILD) return null;
      return { a: i, b: j, dir };
    }
    foldBetween(i, j) { const d = this.near[i].indexOf(j); return d < 0 ? null : this.foldFrom(i, d); }
    moves() {
      const out = [];
      for (let i = 0; i < this.color.length; i++) if (this.color[i] >= 0)
        for (let d = 0; d < 6; d++) { const m = this.foldFrom(i, d); if (m) out.push(m); }
      return out;
    }
    /* Tiles that can never fold again: every neighbour is empty or has a higher colour
       (colours only go up). One of these means the level is lost, but a level can also
       be lost without one. When in doubt, a tile is not in the list. */
    stuck() {
      const lone = (i, not) => !this.near[i].some((j) => j >= 0 && j !== not && this.color[j] >= 0);
      const chance = (i, d) => { // could i and its neighbour in direction d ever fold?
        const j = this.near[i][d]; if (j < 0 || this.color[j] < 0 || !this.along(i, d)) return false;
        const x = this.color[i], y = this.color[j];
        if (!this.along(j, d)) { // only after something folds onto j along its arrows, which also raises its colour
          const w = this.way[j], more = [w, w + 3].some((e) => this.near[j][e] >= 0 && this.color[this.near[j][e]] >= 0);
          return more && y < x;
        }
        if (x === WILD && y === WILD) return !lone(j, i); // another tile can still turn j into an ordinary one
        return x === WILD || y === WILD || y <= x;
      };
      return [...this.color.keys()].filter((i) => this.color[i] >= 0 && ![0, 1, 2, 3, 4, 5].some((d) => chance(i, d)));
    }
    // Changes the board and returns what undo() needs. c = colour of the fold.
    apply(m) {
      const ca = this.color[m.a], cb = this.color[m.b], c = Math.min(ca, cb); // WILD is the highest number
      const u = { m, c, ca, cb, axis: this.axis[m.b], way: this.way[m.b], opened: null };
      this.color[m.a] = -1; this.count[ca]--; this.count[cb]--; this.way[m.b] = -1;
      if (c === LAST) { this.color[m.b] = -1; this.left -= 2; }
      else { this.color[m.b] = c + 1; this.count[c + 1]++; this.axis[m.b] = m.dir % 3; this.left--; }
      // A lock opens the moment its colour is off the board, and stays open.
      if (this.locks && !this.count[c]) for (let i = 0; i < this.lock.length; i++) if (this.lock[i] === c) {
        this.lock[i] = -1; this.locks--; (u.opened = u.opened || []).push(i);
      }
      return u;
    }
    undo(u) {
      const { m, c } = u;
      if (u.opened) for (const i of u.opened) { this.lock[i] = c; this.locks++; }
      if (c === LAST) this.left += 2; else { this.count[c + 1]--; this.left++; }
      this.color[m.a] = u.ca; this.color[m.b] = u.cb; this.count[u.ca]++; this.count[u.cb]++;
      this.axis[m.b] = u.axis; this.way[m.b] = u.way;
    }
    // Connected group of tiles around i.
    group(i, seen) {
      const list = [i]; seen[i] = 1;
      for (let k = 0; k < list.length; k++) for (const j of this.near[list[k]])
        if (j >= 0 && this.color[j] >= 0 && !seen[j]) { seen[j] = 1; list.push(j); }
      return list;
    }
    // Groups never meet again, so each must add up on its own. null = lost.
    groups(within) {
      const seen = new Uint8Array(this.color.length), out = [], from = within || this.color.keys();
      for (const i of from) if (this.color[i] >= 0 && !seen[i]) {
        const g = this.group(i, seen);
        let sum = 0, wilds = 0; for (const j of g) if (this.color[j] === WILD) wilds++; else sum += 1 << this.color[j];
        if (!sum || !addsUp(sum, wilds)) return null;
        out.push(g);
      }
      return out;
    }
  }

  /* ---------- Solver ---------- */

  /* Folds of a low colour never need a fold of a higher one first, so every
     solution can be reordered colour by colour. That gives two shortcuts:
       - the lowest colour in a group can always go first, and since no new tiles
         of it will appear, each one has to pair up with a neighbour it has now
         (of its own colour, or a wild one);
       - locks can be ignored: they wait for a colour below their own tile, so in
         this order they are open before their tile is needed (see addLocks).
     Returns {path} when solved, {path: null, sure} otherwise. sure = every line
     was tried, so the position really is lost. */
  function solve(board, budget) {
    const limit = budget || 30000, dead = new Set(), log = [];
    let nodes = 0;
    const b = board.clone(); b.lock.fill(-1); b.locks = 0;
    const back = (n) => { while (log.length > n) b.undo(log.pop()); };

    function clear(group) {
      if (++nodes > limit) return false;
      const id = group.map((i) => i * 8 + b.color[i]).sort((x, y) => x - y).join();
      if (dead.has(id)) return false;
      let low = WILD; for (const i of group) low = Math.min(low, b.color[i]);
      let options = null; // of the tile with the fewest
      for (const i of group) if (b.color[i] === low) {
        const ms = [];
        for (let d = 0; d < 6; d++) {
          const j = b.near[i][d]; if (j < 0) continue;
          const to = b.foldFrom(i, d), from = b.foldFrom(j, (d + 3) % 6);
          if (to) ms.push(to);
          if (from && !(to && low === LAST)) ms.push(from); // both disappear: direction is all the same
        }
        if (!options || ms.length < options.length) options = ms;
      }
      const start = log.length;
      for (const m of options) {
        log.push(b.apply(m));
        const parts = b.groups(group);
        if (parts && parts.sort((x, y) => x.length - y.length).every(clear)) return true;
        back(start);
        if (nodes > limit) return false;
      }
      dead.add(id);
      return false;
    }
    const all = b.groups(), ok = !!all && all.every(clear);
    const path = ok ? log.map((u) => ({ m: u.m, c: u.c })).sort((x, y) => x.c - y.c).map((x) => x.m) : null;
    return { path, sure: ok || nodes <= limit, nodes };
  }

  /* How treacherous a board is: the share of legal folds that quietly make it
     impossible to finish, sampled at a few moments along the solution. */
  function riskOf(level, rand) {
    const b = new Board(level), n = level.solution.length;
    let bad = 0, all = 0;
    level.solution.forEach(([x, y], s) => {
      if (s % Math.ceil(n / 5) === 0) {
        const ms = b.moves();
        for (let k = 0; k < 8 && ms.length; k++) {
          const m = ms.splice(Math.floor(rand() * ms.length), 1)[0], u = b.apply(m), r = solve(b, 400);
          b.undo(u); all++; if (!r.path && r.sure) bad++;
        }
      }
      b.apply(b.foldBetween(x, y));
    });
    return bad / all;
  }

  /* ---------- Generator ---------- */

  // How far a cell is from the middle, per silhouette. Boards grow towards low values.
  const SHAPES = {
    blob: (x, y) => Math.hypot(x * 0.88, y),
    hexagon: (x, y, q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) + Math.hypot(x, y) * 0.02,
    diamond: (x, y) => Math.abs(x) * 0.75 + Math.abs(y),
    ring: (x, y) => { const d = Math.hypot(x * 0.92, y); return d < 0.9 ? 6 : d; },
    wings: (x, y) => Math.hypot(x * 0.75, y) + (Math.abs(x) < 1 ? Math.abs(y) * 0.8 : 0),
  };

  /* Works back to front. Start with the cleared board and undo folds:
       - put back two neighbouring tiles of the last colour, or
       - split a tile into two of the previous colour, one on an empty neighbour,
     until there are enough tiles. Read the other way round, that is a solution. */
  function grow(spec, rand) {
    const first = LAST + 1 - spec.colors, metric = SHAPES[spec.tall && spec.shape === 'hexagon' ? 'blob' : spec.shape] || SHAPES.blob;
    const noise = {}, val = (q, r) => {
      const k = key(q, r);
      if (!(k in noise)) {
        // tall = narrower and higher, for phones held upright
        const x = Math.sqrt(3) * (q + r / 2) / 1.6 * (spec.tall ? 1.4 : 1), y = 1.5 * r / 1.6 * (spec.tall ? 0.75 : 1);
        noise[k] = metric(x, y, q, r) + rand() * 0.8;
      }
      return noise[k];
    };
    const cells = new Map(), steps = [];
    const put = (q, r, color) => cells.set(key(q, r), { q, r, color });
    const free = (q, r) => DIRS.map(([a, b]) => [q + a, r + b]).filter(([a, b]) => !cells.has(key(a, b)));
    let pairs = spec.pairs;

    while (cells.size < spec.tiles) {
      const room = spec.tiles - cells.size, todo = room - pairs; // folds still to undo
      const splits = [];
      if (cells.size && room > pairs * 2) for (const c of cells.values()) if (c.color > first)
        for (const [q, r] of free(c.q, c.r)) splits.push({ c, q, r, s: val(q, r) + rand() * 1.2 });
      const pair = !cells.size || (pairs > 0 && (rand() < pairs / todo || !splits.length)) || !splits.length;
      if (pair) {
        if (room < 2) return null;
        let best = null, score = Infinity;
        const from = cells.size ? [...cells.values()].flatMap((c) => free(c.q, c.r)) : [[0, 0]];
        for (const [q, r] of from) for (const [q2, r2] of free(q, r)) {
          const s = val(q, r) + val(q2, r2) + rand() * 1.5; if (s < score) { score = s; best = [q, r, q2, r2]; }
        }
        const [q, r, q2, r2] = best;
        put(q, r, LAST); put(q2, r2, LAST); steps.push([key(q, r), key(q2, r2)]); pairs--;
      } else {
        const m = splits.reduce((x, y) => (y.s < x.s ? y : x));
        m.c.color--; put(m.q, m.r, m.c.color);
        steps.push([key(m.q, m.r), key(m.c.q, m.c.r)]);
      }
    }
    const list = [...cells.values()], index = new Map(list.map((c, i) => [key(c.q, c.r), i]));
    if (!list.some((c) => c.color === first)) return null; // use every colour asked for
    return {
      tiles: list.map((c) => ({ q: c.q, r: c.r, color: c.color, axis: Math.floor(rand() * 3), lock: -1, way: -1 })),
      seams: [],
      solution: steps.reverse().map(([a, b]) => [index.get(a), index.get(b)]),
    };
  }

  const shuffled = (rand, list) => list.map((v) => [rand(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  // Per tile: what the solution first does with it.
  function firstUse(level) {
    const use = level.tiles.map(() => null), b = new Board(level);
    level.solution.forEach(([x, y]) => {
      const m = b.foldBetween(x, y), fresh = !use[x] && !use[y];
      if (!use[x]) use[x] = { folds: true, dir: m.dir, mate: fresh ? y : -1 };
      if (!use[y]) use[y] = { folds: false, dir: m.dir, mate: fresh ? x : -1 };
      b.apply(m);
    });
    return use;
  }

  // The adders below all return how many did not fit. A tile gets at most one element.
  const plain = (t) => t.color !== WILD && t.lock < 0 && t.way < 0;

  /* Wild tiles take the place of an ordinary tile, so the solution still works.
     Best spots have neighbours of several colours: more ways to waste it. */
  function addWilds(level, n, rand) {
    const use = firstUse(level), b = new Board(level), first = Math.min(...b.color);
    const spots = level.tiles.map((t, i) => ({ t, i, s: new Set(b.near[i].filter((j) => j >= 0).map((j) => b.color[j])).size + rand() * 1.5 })).sort((x, y) => y.s - x.s);
    for (const { t, i } of spots) {
      if (!n) break;
      const mate = use[i].mate;
      if (mate >= 0 && level.tiles[mate].color === WILD) continue; // two wilds cannot fold
      if (t.color === first && level.tiles.filter((x) => x.color === first).length < 3) continue;
      t.color = WILD; n--;
    }
    return n;
  }

  // Arrows follow the line along which the solution folds the tile: four directions
  // are ruled out, one of the two that remain is right. Only tiles that nothing is
  // folded onto first, so the solution never comes in from a side that is ruled out.
  function addWays(level, n, rand) {
    const use = firstUse(level);
    for (const i of shuffled(rand, level.tiles.map((_, k) => k))) {
      if (!n) break;
      if (!use[i].folds || !plain(level.tiles[i])) continue;
      level.tiles[i].way = level.tiles[i].axis = use[i].dir % 3; n--;
    }
    return n;
  }

  // Seams go on edges the solution never crosses, first between tiles that match.
  function addSeams(level, n, rand) {
    const b = new Board(level), id = (i, j) => Math.min(i, j) * 1000 + Math.max(i, j);
    const used = new Set(level.solution.map(([x, y]) => id(x, y))), edges = [];
    b.near.forEach((js, i) => js.forEach((j) => {
      if (j <= i || used.has(id(i, j))) return;
      const x = b.color[i], y = b.color[j], gap = x === WILD || y === WILD ? 0.3 : Math.min(2, Math.abs(x - y));
      edges.push({ i, j, s: gap * 0.6 + rand() * 0.8 });
    }));
    edges.sort((x, y) => x.s - y.s);
    level.seams = edges.slice(0, n).map((e) => [e.i, e.j]);
    return n - level.seams.length;
  }

  /* A lock always waits for a colour that comes before its own tile in the chain.
     Then folding colour by colour opens it in time, so locks change the order you
     have to work in but can never make a level impossible. */
  function addLocks(level, n, rand) {
    const have = [0, 1, 2, 3, 4].filter((c) => level.tiles.some((t) => t.color === c)), keys = have.slice(0, 2);
    const spots = shuffled(rand, level.tiles.filter((t) => plain(t) && t.color > have[0]));
    for (const t of spots) { if (!n) break; t.lock = pick(rand, keys.filter((k) => k < t.color)); n--; }
    return n;
  }

  /* Same spec + seed = same level, on every machine. Makes several boards and
     keeps the one whose risk is closest to spec.risk. */
  HF.generate = function (spec, seed, tries) {
    const rand = rng(Math.imul(seed + 1, 0x9e3779b1));
    let best = null;
    for (let i = 0, made = 0; made < (tries || (spec.tiles <= 14 ? 40 : 8)) && i < 400; i++) {
      const c = grow(spec, rand); if (!c) continue;
      made++;
      const b = new Board(c); // put the solution in colour order
      c.solution = c.solution.map(([x, y]) => { const k = b.color[x]; b.apply(b.foldBetween(x, y)); return { x, y, k }; })
        .sort((p, q) => p.k - q.k).map(({ x, y }) => [x, y]);
      c.goal = c.solution[c.solution.length - 1][1]; // the last fold is the pair it all started with; this is where it lands
      const short = (spec.wilds ? addWilds(c, spec.wilds, rand) : 0) + (spec.ways ? addWays(c, spec.ways, rand) : 0)
        + (spec.seams ? addSeams(c, spec.seams, rand) : 0) + (spec.locks ? addLocks(c, spec.locks, rand) : 0);
      c.risk = riskOf(c, rand);
      c.off = Math.abs(c.risk - spec.risk) + short;
      if (!best || c.off < best.off) best = c;
      if (best.off < 0.03) break;
    }
    if (!best) throw new Error('Could not lay out a board for ' + JSON.stringify(spec));
    return best;
  };

  /* The hints a player has at time `at`, from the saved { n: how many, t: since when the next one is on its way }. */
  HF.hintsAt = function ({ n, t }, at) {
    const { max, every } = HF.HINTS;
    t = Math.min(t, at); // the device's clock was set back
    const back = Math.floor((at - t) / every);
    return n + back >= max ? { n: max, t: at } : { n: n + back, t: t + back * every };
  };

  /* Progress as a code, to move it to another device or app. Settings and hints stay behind. */
  const CODE = 'HEXFOLD1-';
  HF.packProgress = ({ level, rings, seen, best, egg }) => CODE + btoa(JSON.stringify({ level, rings, seen, best, egg }));
  /* Adds a code to the saved progress and never takes anything away. False = not a valid code. */
  HF.addProgress = function (save, code) {
    const num = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);
    let p;
    code = code.replace(/\s/g, '');
    try { p = code.startsWith(CODE) && JSON.parse(atob(code.slice(CODE.length))); } catch (e) { /* damaged */ }
    if (!p || !num(p.level)) return false;
    save.level = Math.max(save.level, p.level);
    for (const n in p.rings) if (/^[1-9]\d*$/.test(n) && +n < save.level) save.rings[n] = 1;
    for (const k in p.seen) if (/^[A-Z]$/.test(k)) save.seen[k] = 1;
    for (const k of ['boards', 'folds']) if (p.best) save.best[k] = Math.max(save.best[k], num(p.best[k]));
    if (p.egg && p.egg.menu && !save.egg.menu) Object.assign(save.egg, { next: num(p.egg.next), world: num(p.egg.world), menu: true });
    save.welcomed = true;
    return true;
  };

  Object.assign(HF, { DIRS, LAST, WILD, Board, solve, rng });
})(typeof window !== 'undefined' ? window : globalThis);
