/* Small synthesised sounds and the background music, no files.
   Everything uses one scale: C major pentatonic (C D E G A). */
(function (root) {
  const HF = root.HF;
  let ctx = null;
  // on = everything, fx = sound effects. Music has its own switches in game.js.
  const A = (HF.audio = { on: true, fx: true });

  function context() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    A.wake();
    return ctx;
  }
  // iPhones start silent, and go silent again after a call or a locked screen, until
  // sound is resumed from inside a tap. game.js calls this on every tap.
  A.wake = () => { if (ctx && ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } };
  // An iPhone on silent mutes web sound, unless the page says it plays media (iOS 17 and up).
  // That also pauses the player's own music, so only ask for it while the game makes sound.
  A.media = (loud) => { const s = navigator.audioSession; if (s) s.type = loud && A.on ? 'playback' : 'ambient'; };
  const ready = () => !!(A.on && A.fx && context());
  function tone(freq, at, len, vol, type) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  }
  const SCALE = [0, 2, 4, 7, 9];
  const note = (n) => 262 * Math.pow(2, (SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12); // 0 = middle C

  A.pick = () => ready() && tone(392, 0, 0.07, 0.06);
  A.nope = () => ready() && tone(150, 0, 0.12, 0.1);
  // Pitch climbs with the colour chain; the last colour gets a chord.
  A.fold = (color, land, last) => {
    if (!ready()) return;
    tone(note(color * 2), land, 0.28, 0.13);
    if (last) { tone(note(color * 2 + 2), land + 0.05, 0.4, 0.1); tone(note(color * 2 + 4), land + 0.1, 0.5, 0.08); }
  };
  A.unlock = () => ready() && [5, 7, 9].forEach((n, i) => tone(note(n), 0.25 + i * 0.06, 0.3, 0.08));
  A.win = (pace = 1) => ready() && [5, 7, 8, 10, 12].forEach((n, i) => tone(note(n), (0.3 + i * 0.08) / pace, 0.5, 0.1));
  A.ring = (pace = 1) => ready() && [10, 12, 13, 15, 17].forEach((n, i) => tone(note(n), (0.95 + i * 0.07) / pace, 0.7, 0.07));
  A.apart = (times) => ready() && [9, 8, 7, 5, 4, 2].forEach((n, i) => tone(note(n), times[i], 0.7, 0.035, 'sine')); // the sides of the ring coming loose
  A.over = () => ready() && [5, 3, 1, 0].forEach((n, i) => tone(note(n), i * 0.13, 0.4, 0.1));
  A.tick = () => ready() && tone(880, 0, 0.04, 0.05, 'square');

  /* ---------- Easter egg, see eggs.js ----------
     A piece = { notes, beats, length }. Times in seconds, pitches in half steps
     from middle C.
       notes  [voice, pitch, start, length, volume]   voices: key, bass, pad, rush
       beats  [start, title tile 0-6, ripple?]         what the title does meanwhile; tile -1 = the big ripple */
  const KEYS = A.keys = [0, 4, 9, 14, 19, 24, 28]; // the title tiles H E X F O L D
  A.key = (i) => ready() && tone(note(i * 2), 0, 0.34, 0.13);

  const PIECES = {
    /* A waltz, six bars and a last chord. Bass on the 1, short chords on the 2 and 3.
       HEX, FOL, D: the title goes up. Then HELLO in double time: five notes in a bar
       that has room for six, and the sixth is silent. D-L-O goes down, and a last bar
       climbs to the end while the strings step down towards it. */
    title() {
      const notes = [], beats = [], q = 60 / 176, bar = 3 * q; // q = one count
      const tune = [[0, 4, 9], [14, 19, 24], [28], 'HELLO', [28, 24, 19], [19, 21, 23]];
      const show = [[0, 1, 2], [3, 4, 5], [6], [0, 1, 5, 5, 4], [6, 5, 4], [4, 5, 6]]; // the tiles that light up
      const chords = [[0, 4, 7], [-5, 2, 5], [-3, 0, 4], [0, 4, 7], [0, 4, 7], [-5, 2, 5]];
      tune.forEach((m, b) => {
        const t = b * bar, [root, mid, high] = chords[b], hello = m === 'HELLO';
        if (hello) show[b].forEach((i, n) => notes.push(['key', KEYS[i], t + n * q / 2, q / 2 * (n === 4 ? 0.95 : 1.5), 0.15]));
        else m.forEach((p, n) => notes.push(['key', p, t + n * q, m.length === 1 ? bar * 0.95 : q * 1.5, 0.12]));
        show[b].forEach((i, n) => beats.push([t + n * (hello ? q / 2 : q), i, hello || n === 0]));
        notes.push(['bass', root - 12, t, q * (hello ? 0.9 : 1.3), 0.13]);
        for (const n of [1, 2]) for (const p of [root < -3 ? root + 12 : root, mid, high]) notes.push(['key', p, t + n * q, hello && n === 2 ? q * 0.45 : q * 0.6, 0.04]);
        if (b === 5) for (const [p, n, len] of [[-1, 0, bar - 0.2], [9, 0, q - 0.12], [7, 1, q - 0.12], [5, 2, q - 0.15]]) notes.push(['pad', p, t + n * q, len, 0.03]);
        else if (!hello) for (const p of [mid, high]) notes.push(['pad', p, t, bar - 0.3, 0.016]);
      });
      const end = 6 * bar; notes.push(['bass', -12, end, 2.4, 0.14], ['key', 24, end, 2.4, 0.09]);
      [0, 4, 7, 12, 16, 24].forEach((p, n) => notes.push(['key', p, end + n * 0.03, 2.2, 0.06], ['pad', p, end, 2, 0.016]));
      for (let i = 0; i < 7; i++) beats.push([end, i, i % 3 === 0]);
      return { notes, beats, length: end + 2.2 };
    },
    // Eight fast bars: running chords, a melody in two voices, bass and strings.
    symphony() {
      const notes = [], beats = [], bar = 0.96, step = bar / 8;
      const chords = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2], [0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
      const tune = [[[0, 19, 16], [4, 24, 19]], [[0, 24, 21], [3, 26, 23], [4, 28, 24]], [[0, 24, 21], [4, 21, 17]], [[0, 23, 19], [3, 24, 21], [4, 26, 23]],
        [[0, 28, 24], [4, 24, 19]], [[0, 28, 24], [3, 26, 23], [4, 24, 21]], [[0, 29, 24], [4, 33, 29]], [[0, 31, 26], [3, 29, 26], [5, 26, 23]]];
      chords.forEach((ch, b) => {
        const t = b * bar, loud = 0.7 + b * 0.045;
        for (let n = 0; n < 8; n++) {
          const up = [0, 1, 2, 3, 4, 5, 4, 2][n];
          notes.push(['key', ch[up % 3] + 12 * Math.floor(up / 3), t + n * step, 0.32, 0.06 * loud]);
          beats.push([t + n * step, b % 2 ? 6 - [0, 1, 2, 3, 4, 5, 6, 3][n] : [0, 1, 2, 3, 4, 5, 6, 3][n], n === 0 || n === 4]);
        }
        notes.push(['bass', ch[0] - 12, t, 0.44, 0.12 * loud], ['bass', ch[0] - 12 + 7, t + bar / 2, 0.44, 0.09 * loud]);
        ch.forEach((p) => notes.push(['pad', p, t, bar, 0.02 * loud]));
        tune[b].forEach(([n, hi, lo], k) => { const len = ((tune[b][k + 1] || [8])[0] - n) * step + 0.25; notes.push(['key', hi, t + n * step, len, 0.1 * loud], ['key', lo, t + n * step, len, 0.055 * loud]); });
      });
      const end = 8 * bar; notes.push(['bass', -12, end, 2.4, 0.14], ['bass', -24, end, 2.4, 0.08]);
      [0, 4, 7, 12, 19, 24, 28].forEach((p, i) => { notes.push(['key', p, end + i * 0.03, 2.2, 0.065], ['pad', p, end, 2, 0.016]); beats.push([end + i * 0.03, i, i % 3 === 0]); });
      return { notes, beats, length: end + 2 };
    },
    /* One long climb over a low G: higher, faster and louder. A moment of silence.
       Then the C chord everything was waiting for. */
    buildup() {
      const notes = [], beats = [], climb = [7, 9, 11, 14, 17, 19, 21, 23, 26, 29, 31, 33, 35];
      let t = 0, n = 0; const top = 5.4;
      while (t < top) {
        const p = t / top, i = Math.floor(p * climb.length);
        notes.push(['key', climb[i], t, 0.3, 0.035 + 0.075 * p]);
        if (p > 0.45) notes.push(['key', climb[Math.max(0, i - 3)], t, 0.25, 0.05 * p]);
        beats.push([t, n % 7, p < 0.6 || n % 4 === 0]);
        t += 0.42 * Math.pow(0.2, p); n++;
      }
      [[0, -17], [1.4, -17], [2.8, -17], [3.7, -17], [4.4, -17], [4.9, -17]].forEach(([s, p], k) => notes.push(['bass', p, s, 1, 0.07 + k * 0.012]));
      [[0, [-5, 2, 5]], [1.8, [-5, 0, 5]], [3.6, [-5, -1, 5]]].forEach(([s, ps], k) => ps.forEach((p) => notes.push(['pad', p, s, 1.8, 0.016 + k * 0.008])));
      notes.push(['rush', 0, 1.6, top - 1.6, 0.05]);
      const end = top + 0.42;
      notes.push(['bass', -24, end, 3.2, 0.13], ['bass', -12, end, 3.2, 0.13]);
      [0, 7, 12, 16, 19, 24, 28].forEach((p, i) => { notes.push(['key', p, end, 2.8, 0.075], ['pad', p, end, 2.6, 0.02]); beats.push([end, i, 0]); });
      beats.push([end, -1]); // the drop: one big ripple through the whole background
      [6, 5, 4, 3, 2, 1, 0].forEach((i, k) => { const s = end + 0.75 + k * 0.17; notes.push(['key', KEYS[i] + 12, s, 0.9, 0.045]); beats.push([s, i, 0]); });
      return { notes, beats, length: end + 3 };
    },
  };
  A.pieces = Object.keys(PIECES);
  A.piece = (name) => PIECES[name]();

  // Play notes on any context, from time t0. Returns the volume knob of the piece.
  function orchestra(c, notes, t0) {
    const out = c.createGain(), glue = c.createDynamicsCompressor(), low = c.createBiquadFilter();
    low.type = 'lowpass'; low.frequency.value = 1500; low.connect(out); out.connect(glue).connect(c.destination);
    glue.threshold.value = -14; glue.ratio.value = 5;
    const osc = (type, f, t, len, vol, rise, to, bend) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = bend || 0;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + rise);
      if (rise > 0.05) g.gain.setValueAtTime(vol, t + Math.max(rise, len - 0.1));
      g.gain.exponentialRampToValueAtTime(0.0001, t + len + (rise > 0.05 ? 0.35 : 0));
      o.connect(g).connect(to); o.start(t); o.stop(t + len + 0.4);
    };
    for (const [voice, p, s, len, vol] of notes) {
      const f = 262 * Math.pow(2, p / 12), t = t0 + s;
      if (voice === 'key') osc('triangle', f, t, len, vol, 0.008, out);
      else if (voice === 'bass') { osc('triangle', f, t, len, vol, 0.015, low); osc('sine', f * 2, t, len * 0.6, vol * 0.4, 0.015, low); }
      else if (voice === 'pad') for (const b of [-6, 6]) osc('sawtooth', f, t, len, vol, Math.min(0.12, len / 3), low, b);
      else { // rush: wind that swells
        const n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0), q = c.createBiquadFilter(), g = c.createGain();
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        n.buffer = b; n.loop = true; q.type = 'bandpass'; q.Q.value = 1.2; q.frequency.setValueAtTime(300, t); q.frequency.exponentialRampToValueAtTime(5000, t + len);
        g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(vol, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.03);
        n.connect(q).connect(g).connect(out); n.start(t); n.stop(t + len + 0.05);
      }
    }
    return out;
  }
  A.orchestra = orchestra;

  // The background music steps aside while a piece plays.
  let knob = null, back = 0;
  const background = (on, s) => { if (mix && mode) { const t = ctx.currentTime; mix.out.gain.cancelScheduledValues(t); mix.out.gain.setTargetAtTime(on ? MUSIC.volume : 0, t, s); } };
  A.perform = (piece) => { // returns the wait before the first note, in seconds
    A.hush();
    if (ready()) {
      knob = orchestra(ctx, piece.notes, ctx.currentTime + 0.25); background(false, 0.12);
      back = setTimeout(() => { back = 0; background(true, 0.9); }, piece.length * 1000 + 250);
    }
    return 0.25;
  };
  A.hush = () => {
    if (knob) { const g = knob.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.05); knob = null; }
    if (back) { clearTimeout(back); back = 0; background(true, 0.6); }
  };
  A.hello = () => ready() && [0, 4, 12, 12, 7].forEach((p, i) => tone(262 * Math.pow(2, (p + 12) / 12), 0.15 + i * 0.13, 0.5, 0.08));
  A.greet = () => ready() && [0, 4, 7, 12, 16, 19, 24].forEach((p, i) => tone(262 * Math.pow(2, p / 12), 0.1 + i * 0.09, i > 5 ? 1.2 : 0.6, 0.08));
  A.shimmer = () => ready() && [5, 7, 8, 9, 10, 12, 13, 15].forEach((n, i) => tone(note(n), i * 0.07, 0.6, 0.055, 'sine'));
  A.crack = (gone) => ready() && (gone ? [7, 5, 2, 0] : [5, 2]).forEach((n, i) => tone(note(n), 0.05 + i * 0.09, 0.3, 0.07));

  /* ---------- Music ----------
     A loop of 32 beats: slow chords underneath, single notes on top. The menu
     gets a real melody; while playing only a few low notes remain, so the fold
     chimes stay in front. Numbers are steps of the scale, 0 = middle C. */
  const MUSIC = {
    beat: 1.05,    // seconds
    volume: 1,     // 0-1, all music
    chords: [[-10, -7, -4, 1], [-11, -8, -5, 3], [-9, -6, -3, 2], [-12, -9, -6, -2]], // eight beats each
    menu: [[0, 7], [1.5, 5], [3, 4], [5, 6], [8, 4], [9.5, 7], [11, 8], [14, 6], [16, 9], [17.5, 7], [19, 6], [22, 5], [24, 8], [26, 6], [27.5, 4], [30, 5]],
    play: [[1, 2], [6, 4], [9, 3], [14, 1], [17, 4], [22, 2], [25, 1], [29, 3]],
  };
  const LOOP = 32 * MUSIC.beat;

  // The mixer. Works on any context, so it can also be rendered offline (tests).
  function band(c) {
    const out = c.createGain(), low = c.createBiquadFilter(), room = c.createConvolver(), wet = c.createGain();
    const menu = c.createGain(), play = c.createGain();
    out.gain.value = menu.gain.value = play.gain.value = 0;
    low.type = 'lowpass'; low.frequency.value = 900; wet.gain.value = 0.55;
    const len = Math.floor(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate); // a soft hall
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    room.buffer = ir;
    low.connect(out); menu.connect(out); play.connect(out);
    for (const n of [low, menu, play]) n.connect(room);
    room.connect(wet).connect(out); out.connect(c.destination);
    const voice = (to, type, freq, t, rise, hold, fall, vol, bend) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq; o.detune.value = bend || 0;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + rise);
      g.gain.setValueAtTime(vol, t + rise + hold); g.gain.exponentialRampToValueAtTime(0.00005, t + rise + hold + fall);
      o.connect(g).connect(to); o.start(t); o.stop(t + rise + hold + fall + 0.05);
    };
    return { out, menu, play,
      chord: (ns, t) => ns.forEach((n) => [-4, 4].forEach((bend) => voice(low, 'triangle', note(n), t, 2.6, 8 * MUSIC.beat - 3, 3.4, 0.0085, bend))),
      pluck: (to, n, t) => { voice(to, 'sine', note(n), t, 0.03, 0, 2.6, 0.03); voice(to, 'sine', note(n) * 2, t, 0.02, 0, 0.9, 0.005); } };
  }
  const SCORE = [
    ...MUSIC.chords.map((ns, i) => ({ at: i * 8 * MUSIC.beat, run: (b, t) => b.chord(ns, t) })),
    ...MUSIC.menu.map(([at, n]) => ({ at: at * MUSIC.beat, run: (b, t) => b.pluck(b.menu, n, t) })),
    ...MUSIC.play.map(([at, n]) => ({ at: at * MUSIC.beat, run: (b, t) => b.pluck(b.play, n, t) })),
  ].sort((x, y) => x.at - y.at);

  let mix = null, mode = null, timer = 0, start = 0, next = 0;
  function pump() { // plan about a second ahead
    while (start + Math.floor(next / SCORE.length) * LOOP + SCORE[next % SCORE.length].at < ctx.currentTime + 1.2) {
      const t = start + Math.floor(next / SCORE.length) * LOOP + SCORE[next % SCORE.length].at;
      if (t > ctx.currentTime - 0.1) SCORE[next % SCORE.length].run(mix, Math.max(t, ctx.currentTime));
      next++;
    }
  }
  /* want = 'menu', 'play' or null. Fades between them; the loop itself runs on,
     so going from menu to game does not restart the tune. */
  A.music = (want) => {
    if (!A.on) want = null;
    if (want === mode) return;
    if (want && !context()) return;
    mode = want;
    if (!ctx) return;
    if (!mix) mix = band(ctx);
    const t = ctx.currentTime, to = (g, v, s) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, s); };
    to(mix.out, want ? MUSIC.volume : 0, want ? 0.9 : 0.35);
    if (want) {
      to(mix.menu, want === 'menu' ? 1 : 0, 0.8); to(mix.play, want === 'play' ? 0.75 : 0, 0.8);
      if (!timer) { start = t + 0.15; next = 0; timer = setInterval(pump, 300); pump(); }
    } else { clearInterval(timer); timer = 0; }
  };
  A.score = { SCORE, LOOP, band, note, MUSIC };
})(window);
