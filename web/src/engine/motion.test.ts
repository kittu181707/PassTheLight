import { expect, it } from "vitest";
import { flick, stepQuality } from "./motion";
it("uses screen coordinates and caps signed spin", () => {
  expect(flick(-7000, 50)).toEqual({ edge: "left", spin: 4 });
  expect(flick(520, 0)).toEqual({ edge: "right", spin: -1 });
  expect(flick(312, 416)).toEqual({ edge: "bottom", spin: 1 });
  expect(flick(0, -520)).toEqual({ edge: "top", spin: -1 });
  expect(flick(0, 520)).toEqual({ edge: "bottom", spin: 1 });
});
it("steps one level at a time and leaves a neutral band", () => {
  expect(stepQuality(2, 36)).toBe(1);
  expect(stepQuality(0, 38)).toBe(0);
  expect(stepQuality(1, 18)).toBe(1);
  expect(stepQuality(0, 16)).toBe(1);
  expect(stepQuality(2, 15)).toBe(2);
});
