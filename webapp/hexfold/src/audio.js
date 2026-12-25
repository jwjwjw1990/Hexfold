/* Small synthesised sounds and the background music, no files.
   Everything uses one scale: C major pentatonic (C D E G A). */
(function (root) {
  const HF = root.HF;
  let ctx = null, noise = null;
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
  function ready() {
    if (!A.on || !A.fx || !context()) return false;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return true;
  }
  function tone(freq, at, len, vol, type) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  }
  function paper(at, vol) {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g).connect(ctx.destination); s.start(t);
  }
  const SCALE = [0, 2, 4, 7, 9];
  const note = (n) => 262 * Math.pow(2, (SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12); // 0 = middle C

  A.pick = () => ready() && tone(392, 0, 0.07, 0.06);
  A.nope = () => ready() && tone(150, 0, 0.12, 0.1);
  // Pitch climbs with the colour chain; the last colour gets a chord.
  A.fold = (color, land, last) => {
    if (!ready()) return;
    paper(0, 0.042); paper(land, 0.06); // the soft tick of the fold
    tone(note(color * 2), land, 0.28, 0.13);
    if (last) { tone(note(color * 2 + 2), land + 0.05, 0.4, 0.1); tone(note(color * 2 + 4), land + 0.1, 0.5, 0.08); }
  };
  A.unlock = () => ready() && [5, 7, 9].forEach((n, i) => tone(note(n), 0.25 + i * 0.06, 0.3, 0.08));
  A.win = () => ready() && [5, 7, 8, 10, 12].forEach((n, i) => tone(note(n), 0.3 + i * 0.08, 0.5, 0.1));
  A.ring = () => ready() && [10, 12, 13, 15, 17].forEach((n, i) => tone(note(n), 0.95 + i * 0.07, 0.7, 0.07));
  A.apart = (times) => ready() && [9, 8, 7, 5, 4, 2].forEach((n, i) => tone(note(n), times[i], 0.7, 0.035, 'sine')); // the sides of the ring coming loose
  A.over = () => ready() && [5, 3, 1, 0].forEach((n, i) => tone(note(n), i * 0.13, 0.4, 0.1));
  A.tick = () => ready() && tone(880, 0, 0.04, 0.05, 'square');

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
