/* The secret level behind HELLO WORLD (see eggs.js): the world as a board.
   One outline, with ten sets of colours that take turns. Odd rows sit half a cell to
   the right. Every landmass can be cleared on its own, since no fold crosses the sea.
   Made with tests/make-world.js; after a change, tests/core.test.js checks it. */
(function (root) {
  const HF = root.HF;
  HF.WORLD = {
    outline: [ // # = land
      '..##.##..#.####', // Canada, Greenland, Scandinavia, Siberia
      '####.#.######..',
      '..###..######.#', // United States, Europe, Japan
      '..##..#.####.#.', // the hole is the Mediterranean
      '...#..####.##..', // Mexico, Sahara, Arabia, India
      '...##.###.#....',
      '....##.##...##.', // Brazil, Congo, Indonesia
      '....##.#.......',
      '.....#..#...##.', // the last three rows hold Australia (four tiles) and New Zealand
      '....#......##.#',
      '....#.........#',
    ],
    // Per tile, in reading order, its place in the colour chain (0-4). Roughly from easy to hard after the first.
    colours: [
      '1043101244220310120211411034242322233423342443331144011440132433333444',
      '2134232244210332233200033222241132122423341223432340024441141433333444',
      '3433134342211421124311241111443231121433211224322243322444323422334444',
      '2234001244110311002100023123140032244414004232401023412444222433333444',
      '3433322244244422224222223342342233322443322223222342433444232433333444',
      '3334200341012304230001104322242114332422311323331144332442422432342444',
      '1233211344214422231122431113143231221433422231144441143441132433333444',
      '1133023444320410012200031101240041113414332333424334422444423433333444',
      '1133132244211411134211421123241421233414221332413433312443433432342444',
      '0043334344200322331110041211242021122403111441220043412444423422343444',
    ],
    // Sea, ice, sand, grass, forest, mountains.
    pal: { name: 'Earth', line: '#08233F', cell: '#113A61', ink: '#FFFFFF', tiles: ['#F6F3E4', '#EFCF86', '#A9C94F', '#3F9A55', '#8C4F2B'] },
    level(n) { // n = which set of colours, from 0
      const tiles = [], rand = HF.rng(7 + n), set = this.colours[n];
      this.outline.forEach((line, y) => [...line].forEach((ch, x) => {
        if (ch === '#') tiles.push({ q: x - (y - (y & 1)) / 2 - 5, r: y - 5, color: +set[tiles.length], axis: Math.floor(rand() * 3), lock: -1, way: -1 });
      }));
      return { tiles, seams: [], snug: true };
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
