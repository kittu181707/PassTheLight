import { it, expect } from "vitest";
import type { Snapshot } from "@ptl/shared";
import { deriveView } from "./phase";
it("derives the shared stage on entry, during delivery and after lighting", () => {
  const s = {
    circle: { status: "gathering" },
    star: { ownerId: "a", state: "held" },
  } as Snapshot;
  expect(deriveView(s, "a", 0)).toBe("lobby");
  s.circle.startedAt = 1;
  expect(deriveView(s, "a", 2)).toBe("holding");
  expect(deriveView(s, "b", 2)).toBe("stage");
  Object.assign(s.star, { state: "in_flight", fromId: "a", toId: "ANY" });
  expect(deriveView(s, "b", 2)).toBe("incoming");
  expect(deriveView(s, "a", 2)).toBe("stage");
  Object.assign(s.circle, { status: "lit", lightAt: 100 });
  expect(deriveView(s, "b", 99)).toBe("countdown");
  expect(deriveView(s, "b", 100)).toBe("lit");
  expect(deriveView(s, "b", 101, "route")).toBe("route");
  expect(deriveView(s, "b", 101, "film")).toBe("film");
});
