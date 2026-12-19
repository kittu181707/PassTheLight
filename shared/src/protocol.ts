import cities from "./cities.json";
export { cities };
import { z } from "zod";
export const MAX_PARTICIPANTS = 20;
export const APP_NAME = "Pass the Light";
export const Health = z.strictObject({ ok: z.literal(true) });
export const Id = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/);
const str = z.string().min(1);
const name = z.string().trim().min(1).max(24);
const time = z.int().nonnegative();
const version = z.int().positive();
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const recipient = z.union([Id, z.literal("ANY")]);
const edge = z.enum(["left", "right", "top", "bottom"]);
const atServer = { serverNow: time };
const url = z.url();
const placeText = z
  .string()
  .max(80)
  .regex(/^[^\p{Cc}<>]*$/u)
  .trim();
export const placeName = placeText.min(1);
export const City = z.strictObject({
  name: placeName,
  country: placeName,
  region: placeText.optional(),
  approximate: z.boolean().optional(),
  nearest: placeName.optional(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type City = z.infer<typeof City>;
const person = {
  name,
  city: City,
};
export const Participant = z.strictObject({
  ...person,
  id: Id,
  color,
  isHost: z.boolean(),
  isBot: z.boolean(),
  contributed: z.boolean(),
});
export type Participant = z.infer<typeof Participant>;
export const Circle = z.strictObject({
  code: Id,
  name: str,
  status: z.enum(["gathering", "lit"]),
  startedAt: time.optional(),
  filmStatus: z.enum(["rendering", "ready", "failed", "exhausted"]).optional(),
  lightAt: time.optional(),
  readyAt: time.optional(),
  scheduledFor: time.optional(),
  isDemo: z.boolean(),
});
export type Circle = z.infer<typeof Circle>;
const flight = {
  transferId: str,
  fromId: Id,
  toId: recipient,
  edge,
  spin: z.number().optional(),
  hasVoice: z.boolean(),
};
const base = { ownerId: Id, version, hop: z.int().nonnegative() };
export const Star = z
  .discriminatedUnion("state", [
    z.strictObject({
      ...base,
      state: z.literal("held"),
      lastTransferId: str.optional(),
    }),
    z.strictObject({
      ...base,
      state: z.literal("in_flight"),
      thrownAt: time.optional(),
      ...flight,
    }),
  ])
  .refine(
    (s) =>
      s.state === "held" || (s.fromId === s.ownerId && s.toId !== s.fromId),
    "Invalid flight participants",
  );
export type Star = z.infer<typeof Star>;
const text = z.string().trim().min(1).max(140);
const publicOrnament = z.strictObject({
  pid: Id,
  color,
  text: text.optional(),
  createdAt: time,
});
export const Ornament = publicOrnament.extend({
  voiceUrl: url.optional(),
  photoUrl: url.optional(),
});
export type Ornament = z.infer<typeof Ornament>;
export const Hop = z.strictObject({ fromId: Id, toId: Id, at: time });
export const Snapshot = z.strictObject({
  circle: Circle,
  participants: z.array(Participant).min(1).max(MAX_PARTICIPANTS),
  star: Star,
  ornaments: z.array(Ornament).max(MAX_PARTICIPANTS),
  ...atServer,
});
export type Snapshot = z.infer<typeof Snapshot>;

// Database-only attributes must never appear in client snapshots.
const row = { pk: z.string().regex(/^C#[A-HJ-NP-Z2-9]{8}$/), ttl: time };
const keys = { voiceKey: str.optional(), photoKey: str.optional() };
export const CircleItem = Circle.omit({ code: true }).extend({
  ...row,
  sk: z.literal("META"),
  hostId: Id,
  revision: z.int().positive(),
  filmAttempt: z.int().min(1).max(3).optional(),
  createdAt: time,
  maxParticipants: z.int().min(2).max(MAX_PARTICIPANTS),
});
export const ParticipantItem = Participant.omit({ id: true }).extend({
  ...row,
  sk: z.string().regex(/^P#[A-HJ-NP-Z2-9]{8}$/),
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),
  joinedAt: time,
});
const dbStar = {
  ...row,
  ...base,
  sk: z.literal("STAR"),
  updatedAt: time,
  lastTransferId: str.optional(),
};
export const StarItem = z.discriminatedUnion("state", [
  z.strictObject({ ...dbStar, state: z.literal("held") }),
  z.strictObject({
    ...dbStar,
    state: z.literal("in_flight"),
    ...flight,
    voiceKey: keys.voiceKey,
    thrownAt: time,
  }),
]);
export const OrnamentItem = publicOrnament.extend({
  ...row,
  sk: z.string().regex(/^O#[A-HJ-NP-Z2-9]{8}$/),
  ...keys,
});
export const HistoryItem = Hop.extend({
  ...row,
  sk: z.string().regex(/^H#[0-9]{6,}$/),
  transferId: str,
  voiceKey: keys.voiceKey,
});
export type Items = {
  circle: z.infer<typeof CircleItem>;
  participant: z.infer<typeof ParticipantItem>;
  star: z.infer<typeof StarItem>;
  ornament: z.infer<typeof OrnamentItem>;
  history: z.infer<typeof HistoryItem>;
};

const empty = z.strictObject({});
const join = z.strictObject(person);
const session = { participantId: Id, token: str };
const transfer = z.strictObject({ transferId: str.max(64) });
const upload = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("voice"),
    contentType: z.enum(["audio/mp4", "audio/webm", "audio/webm;codecs=opus"]),
  }),
  z.strictObject({
    kind: z.literal("photo"),
    contentType: z.literal("image/jpeg"),
  }),
]);
const response = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject({ ...shape, ...atServer });
// Route names represent the operation. The circle code is a path parameter.
const filmState = response({
  status: z.enum(["idle", "rendering", "ready", "failed", "exhausted"]),
  url: url.optional(),
  download: url.optional(),
});
export const routes = {
  film: [empty, filmState],
  render: [empty, filmState],
  time: [empty, response({})],
  create: [
    join.extend({ circleName: name.optional() }),
    response({ ...session, code: Id }),
  ],
  begin: [empty, response({ startedAt: time })],
  join: [join, response(session)],
  state: [empty, Snapshot],
  throw: [
    z.strictObject({
      to: recipient,
      edge,
      spin: z.number().optional(),
      voiceKey: keys.voiceKey,
    }),
    response({ transferId: str, version }),
  ],
  catch: [
    transfer,
    response({
      version,
      alreadyCaught: z.boolean().optional(),
      voiceUrl: url.optional(),
    }),
  ],
  recall: [transfer, response({ version })],
  uploads: [
    upload,
    response({ url, fields: z.record(str, z.string()), key: str }),
  ],
  ornaments: [
    z.strictObject({ ...keys, text: text.optional(), color }),
    response({ ornament: Ornament }),
  ],
  light: [
    z.strictObject({ at: time.optional(), force: z.literal(true).optional() }),
    response({ lightAt: time }),
  ],
  journey: [empty, response({ hops: z.array(Hop) })],
  demo: [
    join,
    response({
      ...session,
      code: Id,
      botTokens: z.array(z.strictObject(session)).length(3),
    }),
  ],
} as const;
export type Operation = keyof typeof routes;
export type RequestBody<K extends Operation> = z.infer<(typeof routes)[K][0]>;
export type ResponseBody<K extends Operation> = z.infer<(typeof routes)[K][1]>;
export const ApiError = response({
  error: z.strictObject({ code: str, message: str }),
  state: Snapshot.optional(),
});
export type ApiError = z.infer<typeof ApiError>;
const event = <T extends string, D extends z.ZodType>(type: T, data: D) =>
  z.strictObject({ type: z.literal(type), circle: Id, at: time, data });
export const Envelope = z.discriminatedUnion("type", [
  event("participant.joined", Participant),
  event("star.thrown", z.strictObject(flight)).extend({ version }),
  event(
    "star.caught",
    z.strictObject({ transferId: str, fromId: Id, toId: Id, hop: version }),
  ).extend({ version }),
  event(
    "star.recalled",
    z.strictObject({ transferId: str, ownerId: Id }),
  ).extend({ version }),
  event("ornament.added", publicOrnament),
  event("circle.begun", z.strictObject({ startedAt: time })),
  event("film.started", empty),
  event("film.ready", empty),
  event("film.failed", empty),
  event("circle.ready", empty),
  event("tree.scheduled", z.strictObject({ scheduledFor: time })),
  event("tree.countdown", response({ lightAt: time })),
]);
export type Envelope = z.infer<typeof Envelope>;
