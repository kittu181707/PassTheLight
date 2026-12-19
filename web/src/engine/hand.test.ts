import { expect, it } from "vitest";
import { palm, Sweep } from "./hand";
it("requires an open palm and mirrors the camera x axis", () => {
  const points = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.6 }));
  expect(palm(points, 1)).toBeUndefined();
  points[0]!.y = 0.9;
  for (const tip of [8, 12, 16, 20]) points[tip]!.y = 0.2;
  expect(palm(points, 1)?.x).toBeCloseTo(0.8);
});
it("arms after a stable hold and distinguishes a sweep from a tracking jump", () => {
  const gesture = new Sweep();
  const sample = (x: number, t: number) => gesture.track({ x, y: 0.5 }, t);
  for (let t = 0; t <= 780; t += 60)
    expect(sample(0.25, t).throwing).toBe(false);
  expect(sample(0.25, 840).catchable).toBe(true);
  sample(0.37, 900);
  sample(0.51, 960);
  expect(sample(0.63, 1020).throwing).toBe(true);
  expect(sample(0.05, 1080).throwing).toBe(false);
  expect(sample(0.15, 1800).catchable).toBe(false);
});
