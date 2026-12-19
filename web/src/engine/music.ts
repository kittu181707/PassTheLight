// Looping Web Audio arrangement of "We Wish You a Merry Christmas" (public domain)
// Voice palette: warm felted upright piano, acoustic harp chords, soft pad, delicate celesta sparkle.

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const BEAT = 0.5; // Gentle, relaxing 3/4 waltz feel (~120 BPM)
const LOOP_BEATS = 26;
const LOOP_SEC = LOOP_BEATS * BEAT; // 13s phrase with warm overlapping reverb tail

// [midi, beat, lenBeats]
const MELODY: [number, number, number][] = [
  // We wish you a merry Christmas
  [62, 0, 1],
  [67, 1, 1],
  [67, 2, 0.5],
  [69, 2.5, 0.5],
  [67, 3, 0.5],
  [66, 3.5, 0.5],
  [64, 4, 1],
  [64, 5, 1],
  // We wish you a merry Christmas
  [64, 6, 1],
  [69, 7, 1],
  [69, 8, 0.5],
  [71, 8.5, 0.5],
  [69, 9, 0.5],
  [67, 9.5, 0.5],
  [66, 10, 1],
  [62, 11, 1],
  // We wish you a merry Christmas
  [62, 12, 1],
  [71, 13, 1],
  [71, 14, 0.5],
  [72, 14.5, 0.5],
  [71, 15, 0.5],
  [69, 15.5, 0.5],
  [67, 16, 1],
  [64, 17, 1],
  // And a happy new year!
  [62, 18, 0.5],
  [62, 18.5, 0.5],
  [64, 19, 1],
  [69, 20, 1],
  [66, 21, 1],
  [67, 22, 3.4],
];

const CHORDS: [number, number, number[]][] = [
  [1, 3, [43, 50, 55, 59]], // G
  [4, 3, [48, 55, 60, 64]], // C
  [7, 3, [45, 52, 57, 60]], // Am
  [10, 3, [50, 57, 62, 66]], // D
  [13, 3, [47, 54, 59, 62]], // Bm
  [16, 3, [48, 55, 60, 64]], // C
  [19, 3, [45, 52, 57, 60]], // Am/D
  [22, 3.6, [43, 50, 55, 59]], // G
];

function createHallImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.7) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      // Warm damped hall tail (gentle filtered noise)
      const raw = Math.random() * 2 - 1;
      data[i] = (i > 0 ? data[i - 1]! * 0.58 + raw * 0.42 : raw) * env;
    }
  }
  return impulse;
}

export class CarolLoop {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private dry?: GainNode;
  private wet?: GainNode;
  private reverb?: ConvolverNode;
  private filter?: BiquadFilterNode;
  private timer?: number;
  private nextLoop = 0;
  private running = false;
  private muted = false;
  private ducked = false;

  attach(ctx: AudioContext, dest: AudioNode) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    const bus = ctx.createGain();
    bus.gain.value = this.targetGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 3000;
    filter.Q.value = 0.5;
    const dry = ctx.createGain();
    dry.gain.value = 0.62;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    const reverb = ctx.createConvolver();
    reverb.buffer = createHallImpulse(ctx, 2.5, 2.8);

    filter.connect(dry).connect(bus);
    filter.connect(reverb).connect(wet).connect(bus);
    bus.connect(dest);

    this.bus = bus;
    this.filter = filter;
    this.dry = dry;
    this.wet = wet;
    this.reverb = reverb;
  }

  private targetGain() {
    if (this.muted) return 0;
    return this.ducked ? 0.08 : 0.48;
  }

  private applyGain() {
    if (!this.ctx || !this.bus) return;
    this.bus.gain.setTargetAtTime(
      this.targetGain(),
      this.ctx.currentTime,
      this.ducked ? 0.16 : 0.28,
    );
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyGain();
  }

  setDucked(ducked: boolean) {
    this.ducked = ducked;
    this.applyGain();
  }

  start() {
    if (!this.ctx || !this.filter || this.running) return;
    this.running = true;
    this.nextLoop = this.ctx.currentTime + 0.12;
    this.schedule();
    document.addEventListener("visibilitychange", this.onVis);
  }

  private onVis = () => {
    if (!this.ctx || !this.running) return;
    if (document.hidden) {
      clearTimeout(this.timer);
      this.timer = undefined;
    } else if (this.timer === undefined) {
      this.nextLoop = this.ctx.currentTime + 0.18;
      this.schedule();
    }
  };

  private schedule = () => {
    if (!this.ctx || !this.filter || !this.running || document.hidden) return;
    const now = this.ctx.currentTime;
    if (this.nextLoop < now) this.nextLoop = now + 0.1;
    // Schedule 1 full phrase slightly ahead of time for rock-solid gapless looping
    if (this.nextLoop - now < 2.2) {
      this.renderPhrase(this.nextLoop);
      this.nextLoop += LOOP_SEC;
    }
    this.timer = window.setTimeout(this.schedule, 650);
  };

  private renderPhrase(t0: number) {
    const ctx = this.ctx!;
    const out = this.filter!;

    for (const [startB, lenB, chord] of CHORDS) {
      const start = t0 + startB * BEAT;
      // Soft warm strings pad bed
      this.playPad(ctx, out, chord[0]! + 12, start, lenB * BEAT + 1.1, 0.042);
      // Flowing acoustic harp arpeggio
      const steps = Math.floor(lenB);
      for (let k = 0; k < steps; k++) {
        this.playHarp(
          ctx,
          out,
          chord[k % chord.length]!,
          start + k * BEAT,
          2.2,
          k === 0 ? 0.14 : 0.095,
          -0.28 + k * 0.2,
        );
      }
    }

    for (const [midi, beat, len] of MELODY) {
      const start = t0 + beat * BEAT;
      this.playFeltPiano(ctx, out, midi, start, len * BEAT + 1.15, 0.22, 0.14);
      this.playCelesta(ctx, out, midi + 12, start, len * BEAT + 0.85, 0.036, 0.34);
    }
  }

  private panNode(ctx: AudioContext, dest: AudioNode, pan: number) {
    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(dest);
      return p;
    }
    return dest;
  }

  private playFeltPiano(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    t: number,
    dur: number,
    vol: number,
    pan: number,
  ) {
    const f = midiHz(midi);
    const out = this.panNode(ctx, dest, pan);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);

    const partials: [number, number][] = [
      [1, 0.65],
      [2.0004, 0.24],
      [3.001, 0.09],
    ];
    for (const [ratio, gainVal] of partials) {
      const osc = ctx.createOscillator();
      const pg = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f * ratio;
      pg.gain.setValueAtTime(gainVal, t);
      if (ratio > 1) pg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.55);
      osc.connect(pg).connect(g);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }
  }

  private playHarp(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    t: number,
    dur: number,
    vol: number,
    pan: number,
  ) {
    const f = midiHz(midi);
    const out = this.panNode(ctx, dest, pan);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);

    for (const [ratio, gv] of [
      [1, 0.58],
      [2, 0.26],
    ] as [number, number][]) {
      const osc = ctx.createOscillator();
      const pg = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = f * ratio;
      pg.gain.value = gv;
      osc.connect(pg).connect(g);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }
  }

  private playCelesta(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    t: number,
    dur: number,
    vol: number,
    pan: number,
  ) {
    const f = midiHz(midi);
    const out = this.panNode(ctx, dest, pan);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f;
    osc.connect(g);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  private playPad(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    t: number,
    dur: number,
    vol: number,
  ) {
    const f = midiHz(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest);

    for (const detune of [-4, 4]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      osc.detune.value = detune;
      osc.connect(g);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = undefined;
    document.removeEventListener("visibilitychange", this.onVis);
    this.bus?.disconnect();
    this.dry?.disconnect();
    this.wet?.disconnect();
    this.reverb?.disconnect();
    this.filter?.disconnect();
  }
}
