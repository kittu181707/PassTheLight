import { fps, rate, type Shot } from "./timeline";
// A stereo music box over slowly swelling fifths. Each name selects
// a note from the same scale so the cadence belongs to this circle.
export function score(shots: Shot[]) {
  const end = shots.at(-1)!,
    duration = (end.start + end.frames) / fps;
  const length = Math.ceil(duration * rate),
    left = new Float32Array(length),
    right = new Float32Array(length);
  const scale = [62, 64, 66, 69, 71, 74, 76, 78];
  function note(
    midi: number,
    at: number,
    seconds: number,
    volume: number,
    pan: number,
    bell = false,
  ) {
    const a = Math.round(at * rate),
      count = Math.min(length - a, Math.round(seconds * rate));
    const step = (440 * 2 ** ((midi - 69) / 12) * Math.PI * 2) / rate;
    for (let i = 0; i < count; i++) {
      const u = i / count,
        x = i * step;
      const env = bell
        ? Math.min(1, i / 240) * Math.exp(-5 * u)
        : Math.sin(u * Math.PI) ** 2;
      const wave = bell
        ? Math.sin(x) + 0.32 * Math.sin(2.01 * x) + 0.13 * Math.sin(3.98 * x)
        : Math.sin(x) + 0.45 * Math.sin(1.003 * x) + 0.16 * Math.sin(2 * x);
      const value = volume * env * wave;
      left[i + a] = left[i + a]! + value * (1 - pan);
      right[i + a] = right[i + a]! + value * (1 + pan);
    }
  }
  for (let bar = 0; bar * 3 < duration; bar++) {
    const root = [38, 33, 35, 31][bar % 4]!,
      t = bar * 3;
    note(root, t, 5, 0.056, -0.23);
    note(root + 7, t + 0.12, 4.8, 0.037, 0.3);
    note(root + 12, t, 4.5, 0.035, 0);
    const tune = [0, 2, 3, 5, 4, 3, 1, 3, 4, 5, 3, 2, 1, 0, 2, 3];
    for (let j = 0; j < 4; j++)
      note(
        scale[tune[(bar * 4 + j) % 16]!]!,
        t + j * 0.75,
        2.8,
        0.053,
        j % 2 ? 0.45 : -0.38,
        true,
      );
  }
  for (const s of shots) {
    const t = s.start / fps;
    if (s.kind === "memory") {
      const tone =
        Array.from(s.who.name).reduce((n, v) => n + v.codePointAt(0)!, 0) %
        scale.length;
      note(scale[tone]! + 12, t + 0.28, 2.5, 0.09, 0, true);
    } else if (s.kind === "lighting") {
      for (const [i, n] of [50, 57, 62, 66, 69, 74, 78, 81, 86].entries())
        note(
          n,
          t + 0.8 + i * 0.19,
          4.5,
          0.054 + i * 0.008,
          Math.sin(i) * 0.55,
          true,
        );
      for (const [i, n] of [38, 45, 50, 54, 57, 62].entries())
        note(n, t + 1.3, 7, 0.046, i % 2 ? 0.35 : -0.35);
    } else if (s.kind === "crossing")
      note(86, t + s.frames / fps - 0.75, 1.8, 0.061, 0.3, true);
  }
  for (const s of shots) {
    const voice = s.who.voice?.subarray(
      0,
      Math.floor(rate * (s.frames / fps - 0.32)),
    );
    if (s.kind !== "memory" || !voice?.length) continue;
    const at = Math.round((s.start / fps + 0.16) * rate);
    let energy = 0;
    for (const v of voice) energy += v * v;
    const gain =
      Math.min(3, 5000 / Math.max(1, Math.sqrt(energy / voice.length))) / 32768;
    const fade = Math.floor(rate * 0.48);
    for (let i = -fade; i < voice.length + fade; i++) {
      const k = i + at;
      if (k < 0 || k >= length) continue;
      const quiet =
        0.22 + 0.78 * Math.max(0, -i / fade, (i - voice.length) / fade);
      const spoken =
        (voice[i] ?? 0) *
        gain *
        Math.max(0, Math.min(1, i / 300, (voice.length - i) / 300));
      left[k] = left[k]! * quiet + spoken;
      right[k] = right[k]! * quiet + spoken;
    }
  }
  const audio = Buffer.alloc(length * 4);
  for (let i = 0; i < length; i++) {
    const fade = Math.min(1, i / (rate * 0.4), (length - i) / (rate * 2.6));
    audio.writeInt16LE(Math.round(31500 * fade * Math.tanh(left[i]!)), 4 * i);
    audio.writeInt16LE(
      Math.round(31500 * fade * Math.tanh(right[i]!)),
      4 * i + 2,
    );
  }
  return audio;
}
