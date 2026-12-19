import { expect, it } from "vitest";
import { cities } from "@ptl/shared";
import { initial, transition } from "./circle";
const host = { participantId: "ABCDEFGH", tokenHash: "unused" };
const now = 1800000000000;
const room = initial("JKLMNPQR", host, { name: "Host", city: cities[0]! }, now);
room.meta.startedAt = now;
const light = (at?: number) =>
  transition(
    room,
    { action: "light", body: { at } },
    host.participantId,
    now,
    "request",
  );
it("keeps immediate lighting and publishes a scheduled absolute time", () => {
  expect(light().meta.lightAt).toBe(now + 8000);
  const at = now + 3600000;
  const change = light(at);
  expect(change.meta).toMatchObject({
    scheduledFor: at,
    lightAt: at,
    status: "lit",
  });
  expect(change.events[0]).toMatchObject({
    type: "tree.countdown",
    data: { lightAt: at },
  });
});
it("rejects late or expired schedules", () => {
  expect(() => light(now + 5000)).toThrow();
  expect(() => light(room.meta.ttl * 1000)).toThrow();
});
