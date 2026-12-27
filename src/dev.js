/* TEMPORARY dev menu: open any level and see what it is made of. Nothing played
   from here touches the saved progress. To remove it, delete its <script> line
   in index.html (and this file). */
(function (root) {
  const HF = root.HF, G = HF.game, $ = (id) => document.getElementById(id);
  const LIST = 150, pct = (v) => Math.round(v * 100) + '%';
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  // Line above the buttons while playing a dev level.
  HF.devInfo = ({ n, level }) => {
    const s = HF.levelSpec(n);
    return `${count(s.tiles, 'tile')}, ${s.colors} colours, ${count(s.pairs, 'final pair')}, ${count(level.solution.length, 'fold')}, ${[count(s.locks, 'lock'), count(s.seams, 'seam'), count(s.ways, 'arrow tile'), `${s.wilds} wild`].filter((x) => x[0] !== '0').join(', ') || 'no extra elements'}, ${s.shape}. Traps: ${pct(level.risk)} (target ${pct(s.risk)}).`;
  };

  function open(at) {
    const row = (n) => {
      const s = HF.levelSpec(n), pal = HF.paletteFor(n);
      return `<tr data-n="${n}"><td><button type="button" data-n="${n}">${n}</button></td><td>${s.tiles}</td><td>${s.colors}</td><td class="wide">${s.pairs}</td><td class="wide">${s.tiles - s.pairs}</td>${[s.locks, s.seams, s.ways, s.wilds].map((v) => `<td>${v || '<s>–</s>'}</td>`).join('')}<td>${pct(s.risk)}</td>
        <td class="wide">${s.shape}</td><td class="wide">${pal.name} ${pal.tiles.slice(5 - s.colors).map((c) => `<i style="background:${c}"></i>`).join('')}</td></tr>`;
    };
    G.sheet(`<div class="dev"><h2>Dev menu</h2>
      <form><label for="dev-n">Open level</label><input id="dev-n" type="number" min="1" max="9999" value="${at}" required><button class="btn small primary">Play</button><button type="button" class="btn small" id="dev-world">World</button><button type="button" class="btn small" data-do="close">Close</button></form>
      <p>Levels played from here do not change your progress.</p>
      <dl><dt>Tiles</dt><dd>Size of the board.</dd>
        <dt>Colours</dt><dd>Length of the colour chain.</dd>
        <dt>Pairs</dt><dd>Pairs of the last colour the board comes down to. Fewer pairs for the same tiles is harder.</dd>
        <dt>Locks, seams, arrows, wild</dt><dd>How many of each element.</dd>
        <dt>Traps</dt><dd>Target share of possible folds that make the level unsolvable.</dd></dl>
      <div class="list" tabindex="-1"><table><thead><tr><th>Level</th><th>Tiles</th><th>Colours</th><th class="wide">Pairs</th><th class="wide">Folds</th><th>Locks</th><th>Seams</th><th>Arrows</th><th>Wild</th><th>Traps</th><th class="wide">Shape</th><th class="wide">Palette</th></tr></thead>
      <tbody>${Array.from({ length: LIST }, (_, i) => row(i + 1)).join('')}</tbody></table></div></div>`);
    const sheet = $('sheet'), tr = sheet.querySelector(`tr[data-n="${at}"]`), list = sheet.querySelector('.list');
    if (tr) { tr.className = 'at'; list.scrollTop += tr.getBoundingClientRect().top - list.getBoundingClientRect().top - 120; }
    sheet.querySelector('form').onsubmit = (e) => { e.preventDefault(); G.classic(Math.max(1, Math.floor(+$('dev-n').value) || 1), true); };
    $('dev-world').onclick = G.world;
    sheet.querySelector('tbody').onclick = (e) => { const r = e.target.closest('tr'); if (r) { e.stopPropagation(); G.classic(+r.dataset.n, true); } };
  }

  const b = document.createElement('button');
  b.className = 'btn'; b.id = 'h-dev'; b.textContent = 'Dev menu'; b.onclick = () => open(G.save.level);
  $('home').append(b);
  // From a dev level, "back" returns to the list.
  $('b-home').onclick = () => { const n = G.dev && G.n; G.dev = false; G.home(); if (n) open(n); };
})(window);
