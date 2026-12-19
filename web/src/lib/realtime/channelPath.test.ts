import { it, expect } from "vitest";
import { channelPath } from "./channelPath";
it("produces an absolute channel for a circle", () =>
  expect(channelPath("ABCDEFGH")).toBe("/circle/ABCDEFGH"));
it("blocks wildcard subscriptions", () =>
  expect(() => channelPath("*")).toThrow());
