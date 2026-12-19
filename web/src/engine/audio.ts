import { CarolLoop } from "./music";

export type Cue = "touch" | "catch" | "memory" | "finale" | "throw";
class StarSound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private sustained?: () => void;
  private music = new CarolLoop();
  muted = false;
  unlock = () => {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
      this.music.attach(this.ctx, this.master);
      this.music.setMuted(this.muted);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    this.music.start();
  };
  get unlocked() {
    return this.ctx?.state === "running";
  }
  jingle() {
    if (!this.unlocked || this.muted) return;
    [1046.5, 1318.5, 1568, 2093].forEach((hz, i) => {
      this.tone(hz, i * 0.145, 0.13, 0.58);
      this.tone(hz * 2.013, i * 0.145 + 0.023, 0.04, 0.37);
    });
  }
  mute(value: boolean) {
    this.muted = value;
    this.music.setMuted(value);
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(
        value ? 0 : 0.32,
        this.ctx.currentTime,
        0.018,
      );
  }
  duck(value: boolean) {
    this.music.setDucked(value);
  }
  private tone(hz: number, delay: number, volume: number, duration: number) {
    const c = this.ctx!;
    const o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime + delay;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  play(cue: Cue, pan = 1) {
    const c = this.ctx;
    if (!c || this.muted) return;
    if (cue === "throw") {
      const noise = c.createBuffer(
          1,
          Math.floor(c.sampleRate * 0.6),
          c.sampleRate,
        ),
        samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        g = c.createGain(),
        p = c.createStereoPanner(),
        t = c.currentTime;
      src.buffer = noise;
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(2900, t + 0.17);
      filter.frequency.exponentialRampToValueAtTime(540, t + 0.58);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.52, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
      p.pan.setValueAtTime(-pan * 0.35, t);
      p.pan.linearRampToValueAtTime(pan, t + 0.35);
      src.connect(filter).connect(g).connect(p).connect(this.master!);
      src.start();
      return;
    }
    const notes = {
      touch: [880, 1318.51],
      catch: [523.25, 784, 1046.5],
      memory: [659.25],
      finale: [261.63, 392, 523.25, 659.25, 784, 987.77, 1174.66, 1568, 2093],
    }[cue];
    notes.forEach((hz, i) => {
      const t = cue === "finale" ? i * 0.155 : i * 0.077;
      const gain = cue === "finale" ? 0.055 + i * 0.021 : 0.18;
      this.tone(hz, t, gain, 2.6);
      this.tone(hz * 2.012, t, gain * 0.29, 0.86);
    });
  }
  startHold() {
    const c = this.ctx;
    if (!c || this.sustained) return;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.041, c.currentTime, 0.18);
    g.connect(this.master!);
    const voices = [523.25, 525, 784, 1046.5, 1049].map((hz) => {
      const o = c.createOscillator();
      o.frequency.value = hz;
      o.connect(g);
      o.start();
      return o;
    });
    this.sustained = () => {
      g.gain.setTargetAtTime(0, c.currentTime, 0.064);
      voices.forEach((o) => o.stop(c.currentTime + 0.46));
    };
  }
  stopHold() {
    this.sustained?.();
    this.sustained = undefined;
  }
}
export const sound = new StarSound();
