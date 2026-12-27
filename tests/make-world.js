/* Fills the world map of the easter egg with colours, so that it can be cleared.
   Run with:  node tests/make-world.js [seed] [traps] [colours]
   and paste the result into the list in src/world.js. traps = share of folds that ruin
   the board (0.27), colours = length of the colour chain (3-5).

   Works like the generator in core.js, back to front, but inside a fixed outline:
   put back pairs of the last colour and split tiles until every cell is filled.
   Each landmass has to work out on its own, because tiles never cross the sea. */
globalThis.HF = undefined; require('../src/config.js'); require('../src/core.js'); require('../src/world.js');
const HF = globalThis.HF, { DIRS, LAST, Board } = HF;
const MAP = HF.WORLD.outline;
const RISK = +(process.argv[3] || 0.27), FIRST = 5 - +(process.argv[4] || 5), rand = HF.rng(+(process.argv[2] || 1)), key = (q, r) => q + ',' + r;
const cells = []; MAP.forEach((line, r) => [...line].forEach((ch, x) => { if (ch === '#') cells.push({ q: x - (r - (r & 1)) / 2, r, x }); }));
const at = new Map(cells.map((c, i) => [key(c.q, c.r), i])), near = cells.map((c) => DIRS.map(([q, r]) => at.get(key(c.q + q, c.r + r))).filter((i) => i !== undefined));
const lands = [], seen = new Set();
cells.forEach((_, i) => { if (seen.has(i)) return; const g = [i]; seen.add(i); for (const a of g) for (const b of near[a]) if (!seen.has(b)) { seen.add(b); g.push(b); } lands.push(g); });

function fill(land) { // colours for one landmass, or null when it gets stuck
  const color = new Map(), open = new Set(land), pick = (l) => l[Math.floor(rand() * l.length)];
  const want = Math.max(1, Math.round(land.length / (4 + rand() * 1.5))); let pairs = 0;
  const free = (i) => near[i].filter((j) => open.has(j));
  const put = (i, c) => { color.set(i, c); open.delete(i); };
  while (open.size) {
    const splits = [...color].filter(([, c]) => c > FIRST).flatMap(([i, c]) => free(i).map((j) => ({ i, j, s: free(j).length + (LAST - c) * 0.5 + rand() * 2.5 })));
    if (!splits.length || (pairs < want && rand() < 0.35)) { // corners first, so nothing is left over
      const two = [...open].flatMap((a) => free(a).map((b) => ({ a, b, s: free(a).length + free(b).length + rand() * 4 })));
      if (!two.length && !splits.length) return null;
      if (two.length) { const { a, b } = two.reduce((x, y) => (y.s < x.s ? y : x)); put(a, LAST); put(b, LAST); pairs++; continue; }
    }
    const { i, j } = splits.reduce((x, y) => (y.s < x.s ? y : x)), c = color.get(i) - 1; color.set(i, c); put(j, c);
  }
  return color;
}
function risk(b0, path) { // share of possible folds that ruin the board, along the solution
  const b = b0.clone(); let bad = 0, all = 0;
  path.forEach((m, s) => { if (s % 5 === 0) { const ms = b.moves(); for (let k = 0; k < 10 && ms.length; k++) { const u = b.apply(ms.splice(Math.floor(rand() * ms.length), 1)[0]), r = HF.solve(b, 3000); b.undo(u); all++; if (!r.path && r.sure) bad++; } } b.apply(b.foldBetween(m.a, m.b)); });
  return bad / all;
}
let best = null;
for (let n = 0; n < 60; n++) {
  const color = [];
  for (const land of lands) { let c; do c = fill(land); while (!c); for (const [i, v] of c) color[i] = v; }
  const count = [0, 1, 2, 3, 4].slice(FIRST).map((c) => color.filter((x) => x === c).length); if (Math.min(...count) < 4) continue;
  const b = new Board({ tiles: cells.map((c, i) => ({ q: c.q, r: c.r, color: color[i], axis: 0, lock: -1, way: -1 })) }), s = HF.solve(b); if (!s.path) continue;
  const k = risk(b, s.path), off = Math.abs(k - RISK) + (Math.max(...count) - Math.min(...count)) * 0.004;
  if (!best || off < best.off) best = { off, k, color, count, nodes: s.nodes, folds: s.path.length, moves: b.moves().length };
}
console.log(`      '${best.color.join('')}',`);
console.error(`${cells.length} tiles, landmasses ${lands.map((l) => l.length).join(' ')}, colours ${best.count.join(' ')}, folds ${best.folds}, first folds ${best.moves}, traps ${Math.round(best.k * 100)}%, solver ${best.nodes} steps`);
