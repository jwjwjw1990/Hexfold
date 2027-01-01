/* Run with:  node tests/core.test.js */
const assert = require('assert');
require('../src/config.js'); require('../src/core.js'); require('../src/world.js');
const HF = globalThis.HF;

const first = (L) => Math.min(...L.tiles.map((t) => t.color));
function replay(L, path) {
  const b = new HF.Board(L), start = JSON.stringify(b), done = [];
  for (const [x, y] of path) {
    const m = b.foldBetween(x, y);
    assert(m, 'solution step is not a legal fold');
    done.push(b.apply(m));
  }
  assert.strictEqual(b.left, 0);
  while (done.length) b.undo(done.pop());
  assert.strictEqual(JSON.stringify(b), start, 'undo does not restore the board');
}
let slow = 0; const table = [];
function check(name, spec, seed) {
  const t = Date.now(), L = HF.generate(spec, seed), ms = Date.now() - t;
  slow = Math.max(slow, ms);
  replay(L, L.solution);
  { // the ring can be earned: the solution's last fold lands on the ringed tile
    const b = new HF.Board(L); let last; for (const [x, y] of L.solution) b.apply(last = b.foldBetween(x, y));
    assert(L.goal === last.b, name + ' ring cannot be earned');
  }
  const s = HF.solve(new HF.Board(L));
  assert(s.path, name + ': solver finds no solution');
  replay(L, s.path.map((m) => [m.a, m.b]));
  assert.strictEqual(L.tiles.length, spec.tiles);
  assert.strictEqual(first(L), 5 - spec.colors, name + ' colours');
  const locks = L.tiles.filter((t) => t.lock >= 0);
  assert.strictEqual(locks.length, spec.locks, name + ' lock count');
  assert.strictEqual(L.seams.length, spec.seams || 0, name + ' seam count');
  assert.strictEqual(L.tiles.filter((t) => t.way >= 0).length, spec.ways || 0, name + ' arrow count');
  assert.strictEqual(L.tiles.filter((t) => t.color === HF.WILD).length, spec.wilds || 0, name + ' wild count');
  for (const t of L.tiles) assert((t.lock >= 0) + (t.way >= 0) + (t.color === HF.WILD) <= 1, 'two elements on one tile');
  for (const t of locks) assert(t.lock < t.color && L.tiles.some((u) => u.color === t.lock), 'bad lock');
  assert.deepStrictEqual(HF.generate(spec, seed).tiles, L.tiles, 'not deterministic');
  return { name, tiles: L.tiles.length, colors: spec.colors, folds: L.solution.length, locks: locks.length, seams: L.seams.length, ways: spec.ways, wilds: spec.wilds, target: +spec.risk.toFixed(2), risk: +L.risk.toFixed(2), ms };
}
for (let n = 1; n <= 200; n++) for (const tall of [false, true]) {
  const r = check('level ' + n, Object.assign(HF.levelSpec(n), { tall }), n);
  if (!tall && (n <= 12 || n % 10 === 0) && n <= 120) table.push(r);
}
for (let run = 0; run < 10; run++) for (let b = 1; b <= 25; b++) for (const tall of [false, true])
  check('countdown ' + b, Object.assign(HF.countdownSpec(b), { tall }), run * 1000 + b);
// Every element is introduced alone, and nothing is combined before level 42.
{
  const seen = new Set();
  for (let n = 1; n <= 120; n++) { const e = HF.elementsAt(n); for (const k of e) if (!seen.has(k)) { assert.strictEqual(e.length, 1, k + ' is not introduced alone'); seen.add(k); } if (n < 42) assert(e.length < 2); }
  assert.strictEqual(seen.size, 4);
}
console.table(table);
console.log('All boards solvable. Slowest board:', slow, 'ms');

// Solver against brute force on small boards, along random (often losing) play.
{
  const brute = (b, seen = new Map()) => {
    if (!b.left) return true;
    const k = b.color + '|' + b.lock + '|' + b.way; if (seen.has(k)) return seen.get(k);
    let ok = false;
    for (const m of b.moves()) { const u = b.apply(m); ok = brute(b, seen); b.undo(u); if (ok) break; }
    seen.set(k, ok); return ok;
  };
  const rand = HF.rng(3); let lost = 0, all = 0, stuck = 0;
  for (let s = 0; s < 400; s++) {
    const L = HF.generate({ tiles: 9 + s % 4, colors: 3 + s % 3, pairs: 2, locks: s % 3, seams: (s >> 1) % 4, ways: (s >> 2) % 3, wilds: (s >> 3) % 3, risk: 0.3, shape: 'blob' }, s, 1), b = new HF.Board(L);
    while (b.left) {
      const r = HF.solve(b), truth = brute(b); all++; if (!truth) lost++;
      if (b.stuck().length) { stuck++; assert(!truth, 'a tile is marked as stuck, but the board can still be cleared'); }
      for (const m of b.moves()) assert([m.a, m.b].every((i) => b.way[i] < 0 || b.way[i] === m.dir % 3), 'fold against the arrows');
      assert(r.sure); assert.strictEqual(!!r.path, truth, 'solver disagrees with brute force');
      if (r.path) { const c = b.clone(); for (const m of r.path) { assert(c.foldBetween(m.a, m.b)); c.apply(m); } assert.strictEqual(c.left, 0); }
      const ms = b.moves(); if (!ms.length) break;
      b.apply(ms[Math.floor(rand() * ms.length)]);
    }
  }
  console.log('Solver agrees with brute force on', all, 'positions,', lost, 'of them lost,', stuck, 'with a stuck tile');
}

// Stuck tiles, on tiny boards: [q, r, colour, arrows, lock] per tile, then seams, then the stuck ones.
for (const [name, tiles, seams, want] of [
  ['alone', [[0, 0, 3], [2, 0, 4], [3, 0, 4]], [], [0]],
  ['next to a higher one', [[0, 0, 3], [1, 0, 4], [2, 0, 4]], [], [0]],
  ['next to a lower one', [[0, 0, 4], [1, 0, 3], [2, 0, 3]], [], []],
  ['behind a seam', [[0, 0, 4], [1, 0, 4], [2, 0, 4]], [[0, 1]], [0]],
  ['next to a wild one', [[0, 0, 3], [1, 0, HF.WILD]], [], []],
  ['two wilds', [[0, 0, HF.WILD], [1, 0, HF.WILD]], [], [0, 1]],
  ['three wilds and a tile', [[0, 0, HF.WILD], [1, 0, HF.WILD], [2, 0, 4]], [], []],
  ['next to a locked one', [[0, 0, 4], [1, 0, 4, -1, 2], [0, 2, 2], [1, 2, 2]], [], []],
  ['arrows along', [[0, 0, 4, 0], [1, 0, 4]], [], []],
  ['arrows across', [[0, 0, 4, 1], [1, 0, 4]], [], [0, 1]],
  ['arrows across, free later', [[0, 0, 4], [1, 0, 3, 1], [2, -1, 3]], [], []],
]) {
  const b = new HF.Board({ tiles: tiles.map(([q, r, color, way = -1, lock = -1]) => ({ q, r, color, axis: 0, way, lock })), seams });
  assert.deepStrictEqual(b.stuck(), want, 'stuck: ' + name);
}

// The secret world level: every set of colours is complete and clearable, and Hint keeps working all the way.
assert.strictEqual(new Set(HF.WORLD.colours).size, 10);
for (let n = 0; n < 10; n++) {
  const level = HF.WORLD.level(n), b = new HF.Board(level), rand = HF.rng(5); let steps = 0, wrong = 0, most = 0;
  assert.strictEqual(level.tiles.length, 70); assert(level.tiles.every((t) => t.color >= 0 && t.color <= 4) && HF.WORLD.colours[n].length === 70); assert(HF.solve(b).path, 'the world cannot be cleared');
  for (let game = 0; game < 25; game++) {
    const c = b.clone();
    for (let ms = c.moves(); ms.length; ms = c.moves()) {
      c.apply(ms[Math.floor(rand() * ms.length)]); const s = HF.solve(c); steps++; most = Math.max(most, s.nodes);
      if (!s.sure) wrong++; if (c.stuck().length) assert(!s.path, 'stuck, but it can be cleared');
      if (!s.path) break;
    }
  }
  const c = b.clone(); while (c.left) c.apply(HF.solve(c).path[0]);
  assert.strictEqual(wrong, 0, 'the solver gives up on some world positions');
  console.log('World', n + 1 + ': solver sure on', steps, 'positions, at most', most, 'steps');
}

// Hints: one comes back per hour, up to the maximum.
{
  const H = HF.HINTS.every, max = HF.HINTS.max, t = 1e12, is = (h, at, n, since) => assert.deepStrictEqual(HF.hintsAt(h, at), { n, t: since });
  is({ n: max, t: 0 }, t, max, t);                    // full: the wait starts when one is used
  is({ n: 0, t }, t + H - 1, 0, t);
  is({ n: 0, t }, t + H, 1, t + H);
  is({ n: 0, t }, t + 1.5 * H, 1, t + H);             // half an hour already counts for the next one
  is({ n: 1, t }, t + 50 * H, max, t + 50 * H);
  is({ n: 0, t }, t - 5 * H, 0, t - 5 * H);           // clock set back: never longer than one wait
}

// Progress code: arrives whole, only ever adds, and refuses anything else.
{
  const fresh = () => ({ level: 1, rings: {}, seen: {}, best: { boards: 0, folds: 0 }, egg: {}, welcomed: false });
  const full = Object.assign(fresh(), { level: 223, seen: { L: 1, G: 1 }, best: { boards: 7, folds: 90 }, egg: { next: 2, world: 3, menu: true }, welcomed: true });
  for (let n = 1; n < 223; n++) full.rings[n] = 1;
  const code = HF.packProgress(full), moved = fresh();
  assert(HF.addProgress(moved, code.slice(0, 50) + '\n ' + code.slice(50))); assert.deepStrictEqual(moved, full);
  const ahead = Object.assign(fresh(), { level: 300, rings: { 250: 1 } });
  assert(HF.addProgress(ahead, code)); assert.strictEqual(ahead.level, 300); assert.strictEqual(Object.keys(ahead.rings).length, 223);
  const safe = fresh();
  for (const bad of ['', 'hello', code.slice(0, -30), HF.packProgress({ level: '<b>' }), HF.packProgress({ level: -1 })]) assert(!HF.addProgress(safe, bad));
  assert.deepStrictEqual(safe, fresh());
}

// Tile colours must be easy to tell apart, and visible on the empty cells.
const lab = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const X = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047), Y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), Z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
const dist = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const shade = (h) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.8).toString(16).padStart(2, '0')).join('');
for (const p of [...HF.PALETTES, HF.WORLD.pal]) {
  const c = p.tiles, steps = [], halves = [];
  for (let i = 0; i < 4; i++) {
    assert(lab(c[i])[0] - lab(c[i + 1])[0] > 6, p.name + ' does not run from light to deep');
    steps.push(dist(c[i], c[i + 1]));
    halves.push(dist(shade(c[i]), c[i + 1])); // dark half of a tile against the next colour
  }
  const cell = dist(c[4], p.cell);
  console.log(p.name.padEnd(9), 'steps', steps.map((v) => v.toFixed(0)).join(' '), '| dark half vs next', halves.map((v) => v.toFixed(0)).join(' '), '| last vs empty', cell.toFixed(0));
  assert(Math.min(...steps) >= 20, p.name + ' has two colours that look alike');
  assert(Math.min(...halves) >= 12, p.name + ': shading looks like the next colour');
  assert(cell >= 20, p.name + ': last colour fades into the board');
}
