/* Everything you are likely to tweak lives here. */
(function (root) {
  const HF = (root.HF = root.HF || {});

  /* Countdown mode. All times in seconds. These are also the sliders in the
     tuning panel (press T, or open index.html?tune). */
  HF.COUNTDOWN = {
    start: 60,        // clock at the start of a run
    fold: 3,          // time earned per fold on board 1
    foldDecay: 0.1,   // how much less each fold earns on every next board
    foldMin: 1.5,     // a fold never earns less than this
    board: 8,         // bonus for clearing a board
    hintCost: 5,      // price of a hint
    max: 99,          // the clock never goes above this
  };

  /* After a perfect level the next one starts by itself (switch in the settings).
       until  last level that uses this line
       wait   seconds from the last fold landing to the next level
       pace   speed of the PERFECT ending; 1 = normal. It takes 1.8 / pace seconds,
              so keep wait above that.
     Flash 1.0 / 2.2   Quick 1.7 / 1.5   Steady 2.2 / 1   Relaxed 3.0 / 1   Slow 4.2 / 1 */
  HF.AUTO_NEXT = [
    { until: 1, wait: 3, pace: 1 },            // Relaxed: the first time a player sees the ending
    { until: Infinity, wait: 1.7, pace: 1.5 }, // Quick
  ];
  HF.autoNext = (n) => HF.AUTO_NEXT.find((a) => n <= a.until);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Which elements level n has. One line per ten levels:
       L locks   S seams   O arrow tiles   W wild tiles   - nothing extra
     Every element first appears on its own, in its own group of ten. Pairs start
     at level 42, three at once at 62, all four at 80. The last line repeats. */
  HF.ELEMENTS = [
    '-   -    -  -    -    L   -    L    -    L',
    'S   S    -  S    L    S   -    S    L    S',
    'O   O    -  O    S    O   L    O    S    O',
    'W   W    -  W    O    W   L    W    S    W',
    'S   LS   -  SO   W    LO  O    SW   L    LW',
    'LS  OW   -  SW   LO   SO  W    LW   OW   SW',
    'SO  LSO  -  LW   LSW  SW  LOW  OW   SOW  LSO',
    'LSW LOW  -  SOW  LSO  LW  LSW  SOW  LOW  LSOW',
    'LSO LSOW -  SOW  LSOW LSW LOW  LSOW SO   LSOW',
  ].map((line) => line.split(/ +/));
  HF.off = {}; // elements the player switched off in the settings, e.g. {S: 1}
  HF.elementsAt = (n) => n < 1 ? '' : HF.ELEMENTS[Math.min(HF.ELEMENTS.length - 1, Math.floor((n - 1) / 10))][(n - 1) % 10]
    .split('').filter((k) => k !== '-' && !HF.off[k]).join('');

  /* Classic mode: what level n looks like. Each group of ten starts a bit
     easier than the previous one ended, then climbs.
       tiles   tiles on the board
       colors  length of the colour chain, 2-5
       pairs   how many pairs of the last colour the board boils down to
               (more pairs = shorter chains = easier)
       locks, seams, ways (arrow tiles), wilds   how many of each element
       risk    target share of legal folds that quietly ruin the board
               (0 = cannot go wrong, 0.4 = think before every fold) */
  HF.levelSpec = function (n) {
    const group = Math.floor((n - 1) / 10), i = (n - 1) % 10;
    if (n === 1) return { tiles: 4, colors: 2, pairs: 1, locks: 0, seams: 0, ways: 0, wilds: 0, risk: 0, shape: 'blob' };
    if (n === 2) return { tiles: 6, colors: 2, pairs: 2, locks: 0, seams: 0, ways: 0, wilds: 0, risk: 0.1, shape: 'blob' };
    if (n === 3) return { tiles: 7, colors: 3, pairs: 1, locks: 0, seams: 0, ways: 0, wilds: 0, risk: 0.15, shape: 'blob' };
    const tiles = clamp(Math.round(6 + group * 3 + i * 1.1), 8, 38);
    const colors = n < 6 ? 3 : n < 10 ? 4 : n % 4 === 1 ? 4 : 5;
    const pairs = Math.max(2, Math.round(tiles / (n % 3 === 0 ? 5.5 : 4.3)));
    const kinds = HF.elementsAt(n), many = kinds.length;
    // Fewer of each when they are combined, and never more than the board can hold.
    const some = (k, amount, max) => (kinds.includes(k) ? Math.max(1, Math.round(clamp(amount, 1, max) * (1 - 0.15 * (many - 1)))) : 0);
    const locks = some('L', 1 + Math.floor(group * 0.6 + i / 4), 7);
    const seams = some('S', 1 + Math.floor(group * 0.7 + i / 3), 9);
    const ways = some('O', Math.floor(group * 0.6 + i / 4) + 1, 7);
    const wilds = some('W', 1 + Math.floor(Math.max(0, group - 3) / 2 + i / 6), 4);
    const risk = clamp(0.12 + group * 0.03 + i * 0.018, 0.1, 0.45);
    const shapes = ['blob', 'hexagon', 'blob', 'diamond', 'ring', 'blob', 'wings'];
    return { tiles, colors, pairs, locks, seams, ways, wilds, risk, shape: n < 6 ? 'blob' : shapes[n % shapes.length] };
  };

  /* Countdown mode: board b of a run. Kept forgiving, speed is the challenge. */
  HF.countdownSpec = function (b) {
    const tiles = clamp(Math.round(5 + b * 1.2), 6, 22);
    return {
      tiles,
      colors: b < 3 ? 2 : b < 6 ? 3 : b < 11 ? 4 : 5,
      pairs: Math.max(2, Math.round(tiles / 3.5)),
      locks: !HF.off.L && b >= 5 && b % 2 === 1 ? clamp(Math.floor(b / 4), 1, 3) : 0,
      risk: clamp(0.04 + b * 0.012, 0, 0.25),
      shape: ['blob', 'hexagon', 'blob', 'diamond', 'wings'][b % 5],
    };
  };

  /* The biomes: one palette per ten levels, then round again. Each palette is a single
     colour family. The tiles are the colour chain and always run from light to
     deep: each folds into the next, the last one disappears.
     line = gaps between cells, cell = empty cell, ink = text and selection. */
  HF.PALETTES = [
    { name: 'Ember',    line: '#2A1020', cell: '#3A172C', ink: '#FFFFFF', tiles: ['#F7EBDD', '#FFD166', '#FF8E4A', '#FF4F4F', '#B3264A'] }, // reds
    { name: 'Lagoon',   line: '#071A2B', cell: '#0D273D', ink: '#FFFFFF', tiles: ['#EAF6F4', '#8FE3EA', '#35B4E6', '#2B78DC', '#3547A8'] }, // blues
    { name: 'Forest',   line: '#0C1F1A', cell: '#142E26', ink: '#FFFFFF', tiles: ['#F4F6DC', '#CFE66A', '#7CC74A', '#2F9E58', '#1F6B55'] }, // greens
    { name: 'Nocturne', line: '#170F2B', cell: '#231840', ink: '#FFFFFF', tiles: ['#F5ECFA', '#DDB6F5', '#C48AF4', '#A650EA', '#54229A'] }, // purples
    { name: 'Blossom',  line: '#2B0E22', cell: '#3D1631', ink: '#FFFFFF', tiles: ['#FCEFF1', '#FFBFD0', '#FF80AE', '#E8408F', '#A32275'] }, // pinks
    { name: 'Reef',     line: '#041716', cell: '#092423', ink: '#FFFFFF', tiles: ['#EFF7EA', '#B2EFC0', '#48CBB0', '#13969C', '#115560'] }, // teals
    { name: 'Canyon',   line: '#21130D', cell: '#321E15', ink: '#FFFFFF', tiles: ['#F8EFDC', '#EFCB8B', '#E0A050', '#B8642A', '#74371F'] }, // browns
  ];
  HF.biomeFor = (n) => HF.PALETTES[Math.floor((n - 1) / 10) % HF.PALETTES.length];

  /* Secret palettes, from the easter egg (src/eggs.js). While one is on, it replaces
     the biome colours everywhere. These may mix colour families, but still run
     from light to deep. HF.secret: 0 = the biome's own colours, 1 = the first one below. */
  HF.SECRETS = [
    { name: 'Aurora', line: '#0B1030', cell: '#161D4A', ink: '#FFFFFF', tiles: ['#F1FBDC', '#A6F0C2', '#4CCFD9', '#5F80EE', '#8238BE'] },
    { name: 'Sorbet', line: '#1C1030', cell: '#2A1947', ink: '#FFFFFF', tiles: ['#FFF6D6', '#FFC79C', '#FF87A0', '#C557C6', '#6B3FC0'] },
    { name: 'Midas',  line: '#0A0A0C', cell: '#1A1A1E', ink: '#FFFFFF', tiles: ['#FFFAE8', '#FFE07A', '#E5AC2E', '#A2600F', '#5C2E12'] },
    { name: 'Arcade', line: '#08080F', cell: '#15152A', ink: '#FFFFFF', tiles: ['#F8FFB8', '#7DF59A', '#17C3D6', '#F0318F', '#6A22C9'] },
  ];
  HF.secret = 0;
  HF.paletteFor = (n) => HF.SECRETS[HF.secret - 1] || HF.biomeFor(n);
})(typeof window !== 'undefined' ? window : globalThis);
