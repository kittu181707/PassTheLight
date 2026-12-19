import { describe, it, expect } from "vitest";
import { Star, Envelope, Participant, routes, Ornament } from "./protocol";
const host = "ABCDEFGH",
  guest = "JKLMNPQR";
const flight = {
  fromId: host,
  toId: guest,
  transferId: "t1",
  edge: "right",
  hasVoice: false,
};
const star = {
  ownerId: host,
  version: 2,
  hop: 0,
  state: "in_flight",
  ...flight,
};
const event = {
  circle: host,
  at: 1,
  version: 2,
  type: "star.thrown",
  data: flight,
};
describe("handoff contract", () => {
  it("supports a silent throw", () =>
    expect(routes.throw[0].parse({ to: guest, edge: "left" })).toEqual({
      to: guest,
      edge: "left",
    }));
  it("accepts a voice wish", () =>
    expect(
      routes.throw[0].parse({ to: "ANY", edge: "top", voiceKey: "voice1" })
        .voiceKey,
    ).toBe("voice1"));
  it("keeps the exit edge for reconnects", () =>
    expect(Star.parse(star)).toEqual(star));
  it("rejects self transfers", () =>
    expect(Star.safeParse({ ...star, toId: host }).success).toBe(false));
  it("rejects incomplete flights", () =>
    expect(Star.safeParse({ ...star, edge: undefined }).success).toBe(false));
  it("accepts a versioned event", () =>
    expect(Envelope.parse(event)).toEqual(event));
  it("requires a version for throws", () =>
    expect(Envelope.safeParse({ ...event, version: undefined }).success).toBe(
      false,
    ));
  it("rejects private media keys in events", () =>
    expect(
      Envelope.safeParse({ ...event, data: { ...flight, voiceKey: "private" } })
        .success,
    ).toBe(false));
  it("allows an ornament without media", () =>
    expect(
      Ornament.safeParse({ pid: guest, color: "#ffeedd", createdAt: 1 })
        .success,
    ).toBe(true));
  it("rejects oversized wishes", () =>
    expect(
      routes.ornaments[0].safeParse({ color: "#ffeedd", text: "a".repeat(141) })
        .success,
    ).toBe(false));
  it("rejects mismatched upload types", () =>
    expect(
      routes.uploads[0].safeParse({ kind: "voice", contentType: "image/jpeg" })
        .success,
    ).toBe(false));
  it("rejects participant secrets on the wire", () => {
    const p = {
      id: host,
      name: "A",
      city: {
        name: "London",
        country: "United Kingdom",
        lat: 51.5085,
        lon: -0.1257,
      },
      color: "#ffeeaa",
      isHost: true,
      isBot: false,
      contributed: true,
    };
    expect(Participant.safeParse(p).success).toBe(true);
    expect(Participant.safeParse({ ...p, tokenHash: "secret" }).success).toBe(
      false,
    );
  });
});
