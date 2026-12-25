/* The easter egg: press H-E-L-L-O on the title. One of three things happens:
     say      the title turns into another text, with googly eyes on empty tiles
     colours  the whole game gets the next secret palette (HF.SECRETS), or its own colours again
     play     the title performs a piece; after that every tile you press sends out a ripple
   Colours and ripples stay until the egg button switches them off. */
(function (root) {
  const HF = root.HF;

  // Seven tiles: three above four. @ = a tile with googly eyes.
  const TEXTS = ['HEYYOU@', 'HEXYEAH', 'OH@WOW@', 'YOUROCK', 'BOO@@@@', 'HI@PAL@'];
  const KINDS = ['say', 'colours', 'play'], WORD = 'HELLO';
  const PAUSE = 4000, ECHO = 1700; // ms: a longer pause starts the word over; silence before the title answers

  /* Picks at random, but never the same twice in a row and nothing a second time
     until everything has been seen once. */
  function picker(list) {
    let bag = [], last;
    return () => {
      if (!bag.length) bag = list.slice();
      const options = bag.filter((x) => x !== last || bag.length === 1);
      last = options[Math.floor(Math.random() * options.length)];
      bag.splice(bag.indexOf(last), 1);
      return last;
    };
  }

  /* o: { view, state (saved), store(), recolour(from), changed() } */
  HF.Eggs = class {
    constructor(o) {
      Object.assign(this, o);
      this.typed = ''; this.at = 0; this.run = 0; this.busy = 0; this.heard = []; this.timer = 0;
      this.kind = picker(KINDS); this.text = picker(TEXTS); this.piece = picker(HF.audio.pieces);
    }
    get on() { return !!(this.state.palette || this.state.ripples); }

    // Every pressed title tile comes through here: its place in the title and its letter.
    press(i, letter) {
      const now = performance.now(), { view, state } = this;
      if (now - this.at > PAUSE) this.typed = '';
      this.at = now; this.typed = (this.typed + letter).slice(-WORD.length);
      clearTimeout(this.timer);
      if (view.saying) view.hop(i); else if (state.ripples || this.busy > now) view.beat(i, 0, state.ripples); else view.turn(i);
      HF.audio.key(i);
      if (this.typed === WORD) {
        this.typed = ''; this.heard = [];
        const run = ++this.run;
        this.timer = setTimeout(() => { if (run === this.run) this.hatch(this.kind(), i); }, 420);
      } else if (state.ripples && !view.saying) {
        this.heard = this.heard.filter((h) => now - h[0] < 12000).concat([[now, i]]).slice(-16);
        if (this.heard.length > 2) this.timer = setTimeout(() => this.answer(), ECHO);
      }
    }

    hatch(kind, from) {
      const { view, state } = this, fresh = !state.found;
      this.quiet(); state.found = true;
      if (kind === 'say') {
        this.busy = performance.now() + view.say(this.text()); HF.audio.hello();
      } else if (kind === 'colours') {
        state.palette = (state.palette + 1) % (HF.SECRETS.length + 1);
        this.recolour(from); HF.audio.shimmer();
      } else {
        state.ripples = true; this.perform(HF.audio.piece(this.piece()));
      }
      this.store(); this.changed(fresh);
    }

    // Show and sound of one piece: { notes, beats: [[seconds, tile, ripple]], length }
    perform(piece) {
      const lead = HF.audio.perform(piece) * 1000;
      for (const [t, i, wave] of piece.beats) if (i < 0) this.view.drop(lead + t * 1000); else this.view.beat(i, lead + t * 1000, wave);
      this.busy = performance.now() + lead + piece.length * 1000;
    }
    answer() { // the title plays back what it heard
      const h = this.heard, beats = []; let t = 0; this.heard = [];
      h.forEach(([at, i], n) => { if (n) t += Math.min(0.9, (at - h[n - 1][0]) / 1000); beats.push([t, i, 1]); });
      this.perform({ beats, notes: beats.map(([s, i]) => ['key', HF.audio.keys[i], s, 0.6, 0.09]), length: t + 0.7 });
    }

    // Stop whatever is going on, for example because a level starts.
    quiet() {
      this.run++; clearTimeout(this.timer); this.typed = ''; this.heard = []; this.busy = 0;
      HF.audio.hush(); this.view.calmDown();
    }

    /* The egg button. One tap: back to normal. Two quick taps: also forget that
       the egg was ever found, so the button goes away. Returns true if it did. */
    tap() {
      const now = performance.now(), twice = now - (this.tapped || -1e9) < 400, { state } = this;
      this.tapped = twice ? 0 : now;
      this.quiet();
      const had = state.palette; state.palette = 0; state.ripples = false;
      if (twice) state.found = false;
      if (had) this.recolour(-1);
      HF.audio.crack(twice);
      this.store(); this.changed(false);
      return twice;
    }
  };
  HF.Eggs.TEXTS = TEXTS;
})(window);
