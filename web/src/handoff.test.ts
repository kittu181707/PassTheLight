import { expect, it } from "vitest";
import { cities, type Participant } from "@ptl/shared";
import { nextRecipient, opposite, secondsToRecall } from "./handoff";
const people: Participant[] = ["a", "b", "c"].map((id, i) => ({
  id,
  name: id,
  isHost: i === 0,
  isBot: false,
  city: cities[0]!,
  color: "#ffffff",
  contributed: i !== 1,
}));
it("prioritizes new holders and wraps around without picking the sender", () => {
  expect(nextRecipient(people, "c")).toBe("b");
  expect(nextRecipient(people, "b")).toBe("c");
  expect(
    nextRecipient(
      people.map((p) => ({ ...p, contributed: true })),
      "c",
    ),
  ).toBe("a");
});
it("mirrors the arrival and waits a full minute for recall", () => {
  expect(opposite.left).toBe("right");
  expect(opposite.bottom).toBe("top");
  expect(secondsToRecall(2000, 61999)).toBe(1);
  expect(secondsToRecall(2000, 62000)).toBe(0);
});
