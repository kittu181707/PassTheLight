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
it("gives each holder one portrait and preserves full voice duration", () => {
  const shots = storyboard([host, guest], hops);
  expect(
    shots.filter((s) => s.kind === "memory").map((s) => s.who.name),
  ).toEqual(["Noor", "Sam"]);
  expect(
    shots.find((s) => s.kind === "memory" && s.who === guest)!.frames,
  ).toBeGreaterThan(31 * fps);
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
