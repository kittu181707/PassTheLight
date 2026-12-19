import { afterEach, expect, it, vi } from "vitest";
import type { Envelope, Snapshot } from "@ptl/shared";
import { Clock } from "./api";
import { save, restore, forget } from "./session";
import { localState, reconcile } from "./realtime/reconcile";
const code = "ABCDEFGH",
  owner = "JKLMNPQR",
  recipient = "STUVWXYZ";
const before: Snapshot = {
  serverNow: 1,
  circle: { name: "Family", code, status: "gathering", isDemo: false },
  star: { ownerId: owner, state: "held", version: 1, hop: 0 },
  participants: [],
  ornaments: [],
};
const flight: Envelope = {
  type: "star.thrown",
  at: 2,
  circle: code,
  version: 2,
  data: {
    transferId: "one",
    fromId: owner,
    toId: recipient,
    hasVoice: false,
    edge: "left",
  },
};
const caught: Envelope = {
  type: "star.caught",
  at: 3,
  circle: code,
  version: 3,
  data: { transferId: "one", fromId: owner, toId: recipient, hop: 1 },
};
afterEach(() => vi.unstubAllGlobals());
it("requests a snapshot on a gap without inventing a transfer", () => {
  expect(reconcile(before, caught)).toEqual({ state: before, refresh: true });
});
it("ignores duplicate, foreign and out of order events", () => {
  const sent = reconcile(before, flight).state;
  const end = reconcile(sent, caught).state;
  expect(reconcile(sent, flight).state).toBe(sent);
  expect(reconcile(end, flight).state).toBe(end);
  expect(reconcile(before, { ...flight, circle: owner }).state).toBe(before);
  expect(localState(sent.star, recipient)).toBe("incoming");
  expect(localState(sent.star, owner)).toBe("outgoing");
  expect(localState(sent.star, "someone")).toBe("watching");
  expect(localState(end.star, recipient)).toBe("holding");
});
it("uses the median midpoint offset of the five newest samples", () => {
  const clock = new Clock();
  expect(clock.offset).toBe(0);
  for (const offset of [7000, 20, 10, 30, 5, 800])
    clock.record(100, 140, 120 + offset);
  expect(clock.offset).toBe(20);
});
it("loads only sessions matching the stored circle and participant", () => {
  const s = { code, participantId: owner, token: owner + "." + "a".repeat(43) };
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  expect(save(s)).toBe(true);
  const json = store.get("ptl:circle:" + code)!;
  forget(code);
  store.set("ptl:circle:" + code, json);
  expect(restore(code)).toEqual(s);
  store.set("ptl:circle:" + owner, json);
  expect(restore(owner)).toBeUndefined();
  expect(() => save({ ...s, participantId: recipient })).toThrow();
  forget(code);
  expect(restore(code)).toBeUndefined();
});

it("applies the shared start once without resetting a later flight", () => {
  const begun: Envelope = {
    type: "circle.begun",
    circle: code,
    at: 1,
    data: { startedAt: 1 },
  };
  const started = reconcile(before, begun).state;
  expect(started.circle.startedAt).toBe(1);
  const sent = reconcile(started, flight).state;
  expect(reconcile(sent, begun).state).toBe(sent);
  expect(reconcile(before, { ...begun, circle: recipient }).state).toBe(before);
});
