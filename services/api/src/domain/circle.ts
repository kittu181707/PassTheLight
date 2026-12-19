import { cities, MAX_PARTICIPANTS } from "@ptl/shared";
import type { Items, Envelope, RequestBody, Participant } from "@ptl/shared";
export type Room = {
  meta: Items["circle"];
  star: Items["star"];
  people: Items["participant"][];
  ornaments: Items["ornament"][];
};
export type Identity = { participantId: string; tokenHash: string };
type Action =
  "begin" | "join" | "throw" | "catch" | "recall" | "light" | "ornaments";
export type Move = {
  [K in Action]: { action: K; body: RequestBody<K> };
}[Action];
export type Change = {
  meta: Items["circle"];
  star?: Items["star"];
  person?: Items["participant"];
  ornament?: Items["ornament"];
  history?: Items["history"];
  events: Envelope[];
  result: object;
  voiceKey?: string;
};
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code.replaceAll("_", " "));
  }
}
function guard(ok: unknown, code: string, status = 409): asserts ok {
  if (!ok) throw new Problem(status, code);
}
const colors = [
  "#ffcc73",
  "#7edbd5",
  "#f197ac",
  "#aac2ff",
  "#b7e591",
  "#fb996c",
  "#e6bcff",
  "#ffe8ba",
];
export function memberColor(index: number) {
  if (colors[index]) return colors[index]!;
  const hue = (index * 137.507764) % 360,
    light = 0.73,
    sat = 0.78;
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(
      255 *
        (light -
          sat *
            Math.min(light, 1 - light) *
            Math.max(-1, Math.min(k - 3, 9 - k, 1))),
    )
      .toString(16)
      .padStart(2, "0");
  };
  return "#" + channel(0) + channel(8) + channel(4);
}
function member(
  meta: Room["meta"],
  identity: Identity,
  data: RequestBody<"join">,
  index: number,
  now: number,
): Items["participant"] {
  const { participantId, tokenHash } = identity;
  return {
    pk: meta.pk,
    sk: "P#" + participantId,
    ttl: meta.ttl,
    name: data.name,
    city: data.city,
    color: memberColor(index),
    isHost: index === 0,
    isBot: false,
    tokenHash,
    joinedAt: now,
    contributed: index === 0,
  };
}
export const pidOf = (p: Items["participant"]) => p.sk.slice(2);
export function visible(p: Items["participant"]): Participant {
  const { name, city, color, isHost, isBot, contributed } = p;
  return { id: pidOf(p), name, city, color, isHost, isBot, contributed };
}
function ornamentFor(p: Items["participant"], now: number): Items["ornament"] {
  const pid = pidOf(p);
  return {
    pk: p.pk,
    sk: "O#" + pid,
    ttl: p.ttl,
    pid,
    color: p.color,
    createdAt: now,
  };
}
export function publicMemory(o: Items["ornament"]) {
  const { pid, text, color, createdAt } = o;
  return { pid, text, color, createdAt };
}
export function initial(
  code: string,
  identity: Identity,
  data: RequestBody<"create">,
  now: number,
): Room {
  const pk = "C#" + code,
    ttl = Math.floor(now / 1000) + 604800,
    hostId = identity.participantId;
  const meta: Room["meta"] = {
    pk,
    sk: "META",
    ttl,
    revision: 1,
    name: data.circleName ?? "Christmas circle",
    hostId,
    createdAt: now,
    status: "gathering",
    maxParticipants: MAX_PARTICIPANTS,
    isDemo: false,
    readyAt: now,
  };
  const host = member(meta, identity, data, 0, now);
  return {
    meta,
    star: {
      pk,
      sk: "STAR",
      ttl,
      state: "held",
      version: 1,
      hop: 0,
      ownerId: hostId,
      updatedAt: now,
    },
    people: [host],
    ornaments: [ornamentFor(host, now)],
  };
}
export function transition(
  room: Room,
  move: Move,
  me: string,
  now: number,
  tid: string,
  identity?: Identity,
): Change {
  const { star: s, people, ornaments } = room;
  const meta = { ...room.meta, revision: room.meta.revision + 1 };
  const { pk, ttl } = meta;
  const events: Envelope[] = [],
    base = { circle: pk.slice(2), at: now };
  guard(meta.status === "gathering", "circle_already_lit");
  if (move.action === "join") {
    guard(people.length < MAX_PARTICIPANTS, "circle_full");
    guard(
      identity && !people.some((p) => pidOf(p) === identity.participantId),
      "participant_conflict",
    );
    const person = member(meta, identity, move.body, people.length, now);
    delete meta.readyAt;
    events.push({ ...base, type: "participant.joined", data: visible(person) });
    return { meta, person, events, result: {} };
  }
  const participant = people.find((p) => pidOf(p) === me);
  guard(participant, "invalid_session", 401);
  if (move.action === "begin") {
    guard(me === meta.hostId, "host_only", 403);
    guard(people.length >= 2, "not_enough_people");
    meta.startedAt ??= now;
    const result = { startedAt: meta.startedAt };
    if (!room.meta.startedAt)
      events.push({ ...base, type: "circle.begun", data: result });
    return { meta, events, result };
  }
  guard(meta.startedAt !== undefined, "journey_not_started");
  if (move.action === "light") {
    guard(me === meta.hostId, "host_only", 403);
    const at = move.body.at;
    if (at !== undefined) {
      guard(
        at >= now + 180000 && at < ttl * 1000 - 60000,
        "invalid_light_time",
        400,
      );
      meta.scheduledFor = at;
    }
    guard(
      (move.body.force || meta.readyAt) && s.state === "held",
      "circle_not_ready",
    );
    meta.status = "lit";
    if (at !== undefined) {
      events.push({
        ...base,
        type: "tree.scheduled",
        data: { scheduledFor: at },
      });
      return { meta, events, result: { lightAt: at } };
    }
    meta.lightAt = now + 4000;
    meta.filmAttempt = 1;
    meta.filmStatus = "rendering";
    events.push({
      ...base,
      type: "tree.countdown",
      data: { lightAt: meta.lightAt, serverNow: now },
    });
    return { meta, events, result: { lightAt: meta.lightAt } };
  }
  const version = s.version + 1;
  const common = {
    pk,
    sk: "STAR" as const,
    ttl,
    updatedAt: now,
    version,
    hop: s.hop,
  };
  if (move.action === "catch" || move.action === "recall") {
    guard(
      s.state === "in_flight" && move.body.transferId === s.transferId,
      "transfer_closed",
    );
    const { fromId, transferId } = s;
    if (move.action === "recall") {
      guard(me === fromId || me === meta.hostId, "recall_forbidden", 403);
      events.push({
        ...base,
        type: "star.recalled",
        version,
        data: { transferId, ownerId: fromId },
      });
      return {
        meta,
        star: { ...common, state: "held", ownerId: fromId },
        events,
        result: { version },
      };
    }
    guard(
      me !== fromId && (s.toId === "ANY" || s.toId === me),
      "not_recipient",
    );
    const hop = s.hop + 1;
    const history = {
      pk,
      sk: "H#" + String(version).padStart(6, "0"),
      ttl,
      transferId,
      fromId,
      toId: me,
      at: now,
      voiceKey: s.voiceKey,
    };
    events.push({
      ...base,
      type: "star.caught",
      version,
      data: { transferId, fromId, toId: me, hop },
    });
    const change: Change = {
      meta,
      star: {
        ...common,
        state: "held",
        ownerId: me,
        hop,
        lastTransferId: transferId,
      },
      history,
      events,
      result: { version },
      voiceKey: s.voiceKey,
    };
    if (!participant.contributed) {
      change.person = { ...participant, contributed: true };
      change.ornament = ornamentFor(participant, now);
      events.push({
        ...base,
        type: "ornament.added",
        data: publicMemory(change.ornament),
      });
      if (people.every((p) => p.contributed || pidOf(p) === me)) {
        meta.readyAt = now;
        events.push({ ...base, type: "circle.ready", data: {} });
      }
    }
    return change;
  }
  guard(s.state === "held" && s.ownerId === me, "not_holding_star");
  const current = ornaments.find((o) => o.pid === me);
  guard(current, "missing_ornament", 500);
  if (move.action === "ornaments") {
    const ornament = { ...current, ...move.body };
    events.push({
      ...base,
      type: "ornament.added",
      data: publicMemory(ornament),
    });
    return { meta, ornament, events, result: {} };
  }
  const { to, voiceKey, edge, spin } = move.body;
  guard(
    people.length > 1 &&
      to !== me &&
      (to === "ANY" || people.some((p) => pidOf(p) === to)),
    "invalid_recipient",
    400,
  );
  const data = {
    fromId: me,
    toId: to,
    edge,
    spin,
    transferId: tid,
    hasVoice: !!voiceKey,
  };
  events.push({ ...base, type: "star.thrown", version, data });
  const ornament = voiceKey ? { ...current, voiceKey } : undefined;
  if (ornament)
    events.push({
      ...base,
      type: "ornament.added",
      data: publicMemory(ornament),
    });
  return {
    meta,
    star: {
      ...common,
      state: "in_flight",
      ownerId: me,
      thrownAt: now,
      voiceKey,
      ...data,
    },
    ornament,
    events,
    result: { transferId: tid, version },
  };
}

// Create the complete cast in the same transaction as the host. Only hashes
// reach the participant rows. Bot credentials are returned once to the host.
export function guidedCircle(
  code: string,
  host: Identity,
  guests: Identity[],
  data: RequestBody<"demo">,
  now: number,
) {
  const room = initial(
    code,
    host,
    { ...data, circleName: "Christmas across the miles" },
    now,
  );
  room.meta.isDemo = true;
  room.meta.startedAt = now;
  delete room.meta.readyAt;
  const cast = [
    ["Amma", "Vijayawada"],
    ["Priya", "Bengaluru"],
    ["Arjun", "London"],
  ] as const;
  cast.forEach(([name, place], i) => {
    const city = cities.find((c) => c.name === place)!;
    room.people.push({
      ...member(room.meta, guests[i]!, { name, city }, i + 1, now + i + 1),
      isBot: true,
    });
  });
  return room;
}
