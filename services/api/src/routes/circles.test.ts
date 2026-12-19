import { MAX_PARTICIPANTS } from "@ptl/shared";
import { memberColor } from "../domain/circle";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import {
  QueryCommand,
  GetCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { cities, Snapshot, Envelope } from "@ptl/shared";
import { db, contention } from "../lib/db";
import { publish } from "../lib/events";
import { authenticate, session } from "../lib/auth";
import { handler } from "../handler";
vi.mock("../lib/events", () => ({ publish: vi.fn() }));
const mocked = mockClient(db);
type Row = { sk: string; revision?: number; [key: string]: unknown };
const rows = new Map<string, Row>();
let code: string, host: string, guest: string, other: string;
const pid = (token: string) => token.split(".")[0]!;
const person = { name: "Ada", city: cities[0] };
async function api(op: string, token = "", body: unknown = {}) {
  const request = {
    rawPath: op === "create" ? "/circles" : "/circles/" + code + "/" + op,
    requestContext: {
      http: { method: op === "state" || op === "journey" ? "GET" : "POST" },
    },
    body: JSON.stringify(body),
    headers: { authorization: "Bearer " + token },
  };
  const result = await handler(request);
  return { status: result.statusCode, ...JSON.parse(result.body) };
}
const toss = async (to = "ANY") => api("throw", host, { to, edge: "right" });
const take = (token: string, transferId: string) =>
  api("catch", token, { transferId });
beforeEach(async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocked.reset();
  rows.clear();
  mocked.on(QueryCommand).callsFake(({ ExpressionAttributeValues }) => ({
    Items: [...rows.values()]
      .filter((r) =>
        ExpressionAttributeValues[":history"]
          ? r.sk.startsWith("H#")
          : r.sk >= "META",
      )
      .sort((a, b) => a.sk.localeCompare(b.sk)),
  }));
  mocked.on(GetCommand).callsFake(({ Key }) => ({ Item: rows.get(Key.sk) }));
  mocked.on(TransactWriteCommand).callsFake(({ TransactItems }) => {
    const expected = TransactItems[0]?.Put?.ExpressionAttributeValues?.[":r"];
    if (expected !== undefined && expected !== rows.get("META")?.revision) {
      throw Object.assign(Error("stale"), {
        name: "TransactionCanceledException",
        CancellationReasons: [{ Code: "ConditionalCheckFailed" }],
      });
    }
    for (const w of TransactItems)
      if (w.Put)
        rows.set(w.Put.Item.sk, JSON.parse(JSON.stringify(w.Put.Item)));
    return {};
  });
  const created = await api("create", "", person);
  code = created.code;
  host = created.token;
  guest = (await api("join", "", person)).token;
  other = (await api("join", "", person)).token;
  await api("begin", host);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("only stores a hash and rejects incorrect tokens", async () => {
  expect(JSON.stringify([...rows.values()])).not.toContain(host.split(".")[1]);
  expect(
    (await api("state", pid(host) + "." + session().token.split(".")[1]))
      .status,
  ).toBe(401);
  expect(authenticate("Bearer short", () => undefined)).toBeUndefined();
});
it("keeps the private snapshot free of tokens and hashes", async () => {
  const { status, ...state } = await api("state", guest);
  expect(status).toBe(200);
  expect(Snapshot.parse(state).ornaments).toHaveLength(1);
  expect(state.circle.readyAt).toBeUndefined();
});
it("rejects invalid coordinates, forged identities and over-capacity joins", async () => {
  expect(
    (await api("join", "", { ...person, city: { ...person.city, lat: 91 } }))
      .status,
  ).toBe(400);
  expect(
    (await api("throw", host, { to: "ANY", edge: "top", actor: pid(guest) }))
      .status,
  ).toBe(400);
  for (let i = 0; i < MAX_PARTICIPANTS - 3; i++)
    expect((await api("join", "", person)).status).toBe(201);
  expect((await api("join", "", person)).status).toBe(409);
});
it("checks both ends of the transfer", async () => {
  expect((await toss(pid(host))).status).toBe(400);
  expect((await toss("ABCDEFGH")).status).toBe(400);
  expect((await api("throw", guest, { to: "ANY", edge: "left" })).status).toBe(
    409,
  );
  const { transferId } = await toss(pid(guest));
  expect((await take(host, transferId)).status).toBe(409);
  expect((await take(other, transferId)).state.star.state).toBe("in_flight");
  expect((await take(guest, "wrong")).status).toBe(409);
  expect((await toss()).status).toBe(409);
});
it("commits one version, one ornament and one history entry on a repeat catch", async () => {
  const { transferId } = await toss();
  expect((await take(guest, transferId)).version).toBe(3);
  expect((await take(guest, transferId)).alreadyCaught).toBe(true);
  expect((await take(other, transferId)).status).toBe(409);
  expect(rows.get("H#000003")?.transferId).toBe(transferId);
  expect((await api("state", host)).ornaments).toHaveLength(2);
  const writes = mocked.commandCalls(TransactWriteCommand).at(-1)!.args[0].input
    .TransactItems!;
  expect(writes).toHaveLength(5);
  expect(writes[1]!.Put!.ConditionExpression).toContain("transferId = :tid");
  for (const [, ...events] of vi.mocked(publish).mock.calls)
    for (const e of events) Envelope.parse(e);
});
it("requires a matching flight for recall and permits host or sender", async () => {
  const { transferId } = await toss();
  expect((await api("recall", guest, { transferId })).status).toBe(403);
  expect((await api("recall", host, { transferId: "old" })).status).toBe(409);
  expect((await api("recall", host, { transferId })).version).toBe(3);
  expect((await take(guest, transferId)).status).toBe(409);
  await take(guest, (await toss()).transferId);
  const flight = await api("throw", guest, { to: "ANY", edge: "left" });
  await api("recall", host, { transferId: flight.transferId });
  expect((await api("state", host)).star.ownerId).toBe(pid(guest));
});
it("only permits personal ornament edits and scoped uploads", async () => {
  const wish = { text: "Hello", color: "#ffeeaa" };
  expect((await api("ornaments", guest, wish)).status).toBe(409);
  expect((await api("ornaments", host, wish)).ornament.text).toBe("Hello");
  expect(
    (await api("ornaments", host, { ...wish, photoKey: "outside" })).status,
  ).toBe(400);
  expect(
    (await api("throw", host, { to: "ANY", edge: "left", voiceKey: "outside" }))
      .status,
  ).toBe(400);
});
it("lights only once for the host and reopens readiness after a late join", async () => {
  expect((await api("light", guest)).status).toBe(403);
  expect((await api("light", host, { at: 1 })).status).toBe(400);
  expect((await api("light", host)).status).toBe(409);
  let sender = host;
  for (const token of [guest, other, host]) {
    const flight = await api("throw", sender, { to: pid(token), edge: "left" });
    await take(token, flight.transferId);
    sender = token;
  }
  const state = await api("state", host);
  expect(state.ornaments).toHaveLength(3);
  expect(state.circle.readyAt).toBeTruthy();
  const late = (await api("join", "", person)).token;
  expect((await api("light", host)).status).toBe(409);
  await take(late, (await toss()).transferId);
  const start = Date.now();
  expect((await api("light", host)).lightAt).toBeGreaterThanOrEqual(
    start + 4000,
  );
  expect((await api("light", host)).status).toBe(409);
  expect((await api("join", "", person)).status).toBe(409);
});
it("retains committed changes after publish failure", async () => {
  vi.mocked(publish).mockRejectedValueOnce(Error("offline"));
  expect((await toss()).status).toBe(200);
  expect(rows.get("STAR")?.state).toBe("in_flight");
});
it("separates write contention from service errors", async () => {
  const failure = (Code: string) =>
    Object.assign(Error(), {
      name: "TransactionCanceledException",
      CancellationReasons: [{ Code }],
    });
  expect(contention(failure("TransactionConflict"))).toBe(true);
  expect(contention(failure("ValidationError"))).toBe(false);
  mocked.on(TransactWriteCommand).rejects(failure("ValidationError"));
  expect((await toss()).status).toBe(500);
});
it("refuses expired circles before the TTL sweep", async () => {
  rows.get("META")!.ttl = 1;
  expect((await api("state", host)).status).toBe(404);
});

it("reconciles concurrent catches when the mocked revision changes", async () => {
  const flight = await toss();
  const results = await Promise.all(
    [guest, other, guest, other].map((tok) => take(tok, flight.transferId)),
  );
  expect(
    results.filter((r) => r.status === 200 && !r.alreadyCaught),
  ).toHaveLength(1);
  expect(results.filter((r) => r.alreadyCaught)).toHaveLength(1);
  expect(results.filter((r) => r.status === 409)).toHaveLength(2);
  expect(rows.get("STAR")?.version).toBe(3);
  expect([...rows.keys()].filter((k) => k.startsWith("H#"))).toHaveLength(1);
});
it("rejects missing objects, oversized payloads and unrecognized paths", async () => {
  expect((await api("unknown", host)).status).toBe(404);
  expect((await api("join", "", { name: "x".repeat(9000) })).status).toBe(413);
  rows.clear();
  expect((await api("state", host)).status).toBe(404);
});
it("never includes private fields in published changes or logs", async () => {
  await api("ornaments", host, { text: "Personal text", color: "#ffffff" });
  await take(guest, (await toss()).transferId);
  const events = JSON.stringify(vi.mocked(publish).mock.calls);
  expect(events).not.toMatch(/tokenHash|voiceKey|voiceUrl|photoUrl|photoKey/);
  const logs = JSON.stringify(vi.mocked(console.info).mock.calls);
  expect(logs).not.toContain(host);
  expect(logs).not.toContain("Personal text");
});

it("preserves the recall clock and shares only public hop details", async () => {
  const { transferId } = await toss();
  expect((await api("state", guest)).star.thrownAt).toEqual(expect.any(Number));
  await take(guest, transferId);
  expect((await api("journey", host)).hops).toEqual([
    { fromId: pid(host), toId: pid(guest), at: expect.any(Number) },
  ]);
  expect((await api("journey")).status).toBe(401);
});

it("creates three simulated participants with usable private sessions", async () => {
  rows.clear();
  const response = await handler({
    rawPath: "/demo",
    requestContext: { http: { method: "POST" } },
    body: JSON.stringify(person),
  });
  expect(response.statusCode).toBe(201);
  const demo = JSON.parse(response.body);
  code = demo.code;
  host = demo.token;
  const state = await api("state", host);
  expect(state.circle.isDemo).toBe(true);
  expect(state.circle.startedAt).toBeTypeOf("number");
  expect(state.circle.readyAt).toBeUndefined();
  expect(
    state.participants
      .filter((p: { isBot: boolean }) => p.isBot)
      .map((p: { name: string }) => p.name),
  ).toEqual(["Amma", "Priya", "Arjun"]);
  expect(demo.botTokens).toHaveLength(3);
  const bot = demo.botTokens[0];
  expect(JSON.stringify(state)).not.toContain(bot.token);
  const sent = await toss(bot.participantId);
  expect((await take(bot.token, sent.transferId)).status).toBe(200);
  expect((await api("light", bot.token)).status).toBe(403);
});

it("guards begin and preserves the shared start across retries and late joins", async () => {
  const meta = rows.get("META")!;
  delete meta.startedAt;
  expect((await api("begin", guest)).status).toBe(403);
  expect((await toss()).status).toBe(409);
  vi.mocked(publish)
    .mockClear()
    .mockRejectedValueOnce(Error("missed first broadcast"));
  const start = await api("begin", host);
  expect(start.status).toBe(200);
  expect((await api("begin", host)).startedAt).toBe(start.startedAt);
  expect(publish).toHaveBeenCalledTimes(2);
  expect(vi.mocked(publish).mock.calls[0]).toEqual(
    vi.mocked(publish).mock.calls[1],
  );
  const late = await api("join", "", person);
  expect((await api("state", late.token)).circle.startedAt).toBe(
    start.startedAt,
  );
  rows.get("META")!.status = "lit";
  expect((await api("begin", host)).status).toBe(409);
});
it("requires a second participant", async () => {
  delete rows.get("META")!.startedAt;
  for (const token of [guest, other]) rows.delete("P#" + pid(token));
  expect((await api("begin", host)).status).toBe(409);
});

it("assigns distinct high contrast colours", () => {
  const colors = Array.from({ length: MAX_PARTICIPANTS }, (_, i) =>
    memberColor(i),
  );
  expect(new Set(colors).size).toBe(MAX_PARTICIPANTS);
  function luminance(hex: string) {
    return hex
      .slice(1)
      .match(/../g)!
      .reduce((sum, v, i) => {
        const x = parseInt(v, 16) / 255;
        return (
          sum +
          [0.2126, 0.7152, 0.0722][i]! *
            (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
  }
  for (const c of colors)
    expect(
      (luminance(c) + 0.05) / (luminance("#081930") + 0.05),
    ).toBeGreaterThan(4.5);
});

it("allows only the host to light early with explicit force", async () => {
  expect((await api("light", guest, { force: true })).status).toBe(403);
  expect((await api("light", host)).status).toBe(409);
  expect((await api("light", host, { force: true })).status).toBe(200);
});
