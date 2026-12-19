type Point = { x: number; y: number };
export function palm(points: Point[], aspect: number) {
  const distance = (a: number, b: number) =>
    Math.hypot(
      (points[a]!.x - points[b]!.x) * aspect,
      points[a]!.y - points[b]!.y,
    );
  if (points.length < 21 || distance(0, 9) < 0.055) return;
  const open = [8, 12, 16, 20].filter(
    (i) => distance(0, i) > distance(0, i - 2) * 1.22,
  );
  if (open.length < 3) return;
  const x = (points[5]!.x + points[17]!.x + points[9]!.x) / 3;
  const y = (points[5]!.y + points[17]!.y + points[9]!.y) / 3;
  return {
    x: 1 - (x * 0.72 + points[0]!.x * 0.28),
    y: y * 0.72 + points[0]!.y * 0.28 - 0.05,
  };
}
export class Sweep {
  private samples: (Point & { t: number })[] = [];
  private start = 0;
  reset() {
    this.samples = [];
  }
  track(p: Point, now: number) {
    const prev = this.samples.at(-1);
    if (
      !prev ||
      now - prev.t > 300 ||
      Math.hypot(p.x - prev.x, p.y - prev.y) > 0.35
    ) {
      this.samples = [];
      this.start = now;
    }
    this.samples = this.samples.filter((s) => now - s.t <= 190);
    this.samples.push({ ...p, t: now });
    const first = this.samples[0]!,
      ms = now - first.t;
    const vx = ((p.x - first.x) * 1000) / Math.max(ms, 1),
      vy = ((p.y - first.y) * 1000) / Math.max(ms, 1);
    const speed = Math.hypot(vx, vy);
    const elapsed = now - this.start;
    return {
      grab: elapsed >= 300,
      catchable: elapsed >= 480 && speed < 0.65,
      throwing:
        elapsed >= 800 &&
        this.samples.length >= 3 &&
        ms >= 80 &&
        speed > 1.42 &&
        speed * ms >= 225,
      vx,
      vy,
    };
  }
}
