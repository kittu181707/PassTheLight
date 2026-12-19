import { expect, it } from "vitest";
import { cities } from "@ptl/shared";
import { fps, rate, storyboard, type Holder } from "./timeline";
const host: Holder = {
  id: "A",
  name: "Noor",
  city: cities[0]!,
  color: "#ffffff",
  isBot: false,
  isHost: true,
  contributed: true,
};
const guest: Holder = {
  ...host,
  id: "B",
  name: "Sam",
  isHost: false,
  voice: new Int16Array(rate * 30),
};
const hops = Array.from({ length: 4 }, (_, i) => ({
  fromId: i % 2 ? "B" : "A",
  toId: i % 2 ? "A" : "B",
  at: i,
}));
it("gives each holder one portrait and bounds long voice excerpts", () => {
  const shots = storyboard([host, guest], hops);
  expect(
    shots.filter((s) => s.kind === "memory").map((s) => s.who.name),
  ).toEqual(["Noor", "Sam"]);
  expect(
    shots.find((s) => s.kind === "memory" && s.who === guest)!.frames,
  ).toBe(4 * fps);
  expect(shots.filter((s) => s.kind === "crossing").map((s) => s.pass)).toEqual(
    [1, 2, 3, 4],
  );
  expect(shots.slice(-2).map((s) => s.kind)).toEqual(["lighting", "closing"]);
  for (const [i, s] of shots.entries())
    if (i) expect(s.start).toBe(shots[i - 1]!.start + shots[i - 1]!.frames);
});
it("preserves the first arrival and final return on long routes", () => {
  const shots = storyboard([host, guest], Array(10).fill(hops).flat());
  expect(shots.filter((s) => s.kind === "crossing").map((s) => s.pass)).toEqual(
    [1, 40],
  );
});

it.each([2, 5, 8, 20])("bounds the duration for %i people", (n) => {
  const cast = Array.from({ length: n }, (_, i) => ({
    ...host,
    id: String(i),
    isHost: i === 0,
  }));
  const shots = storyboard(
    cast,
    cast.map((p, i) => ({ fromId: p.id, toId: String((i + 1) % n), at: i })),
  );
  expect(shots.filter((s) => s.kind === "memory")).toHaveLength(n);
  const seconds = shots.reduce((a, s) => a + s.frames, 0) / fps;
  expect(seconds).toBeGreaterThanOrEqual(28);
  expect(seconds).toBeLessThanOrEqual(n === 20 ? 45 : 34);
});
