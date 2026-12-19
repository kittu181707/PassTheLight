import { launch, film } from "../lib/film";
import { scheduleReminder } from "../lib/lighting";
import { setTimeout as delay } from "node:timers/promises";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import {
  routes,
  Id,
  Envelope,
  type Operation,
  type RequestBody,
} from "@ptl/shared";
import {
  pidOf,
  initial,
  guidedCircle,
  transition,
  Problem,
  type Move,
  type Room,
} from "../domain/circle";
import { memory, snapshot } from "../domain/snapshot";
import { authenticate, id, session } from "../lib/auth";
import {
  db,
  transaction,
  create,
  read,
  contention,
  lastCatch,
  journey,
} from "../lib/db";
import { upload, validMedia, signed } from "../lib/media";
import { publish } from "../lib/events";
export type Input = Pick<APIGatewayProxyEventV2, "rawPath" | "body"> & {
  requestContext: { http: { method: string } };
  headers?: Record<string, string | undefined>;
  isBase64Encoded?: boolean;
};
const allowed = [
  "join",
  "begin",
  "throw",
  "catch",
  "recall",
  "uploads",
  "ornaments",
  "light",
  "render",
];
function parse<K extends Operation>(key: K, e: Input): RequestBody<K> {
  if ((e.body?.length ?? 0) > 8192) throw new Problem(413, "body_too_large");
  let value: unknown;
  try {
    value = JSON.parse(
      e.body
        ? e.isBase64Encoded
          ? Buffer.from(e.body, "base64").toString()
          : e.body
        : "{}",
    );
  } catch {
    throw new Problem(400, "invalid_json");
  }
  const parsed = routes[key][0].safeParse(value);
  if (!parsed.success) throw new Problem(400, "invalid_" + key);
  return parsed.data as RequestBody<K>;
}
async function emit(code: string, events: Envelope[]) {
  try {
    await publish("/circle/" + code, ...events.map((e) => Envelope.parse(e)));
  } catch {
    console.warn({ circle: code, outcome: "publish_failed" });
  }
}
function error(status: number, code: string, state?: object) {
  return {
    status,
    body: { error: { code, message: code.replaceAll("_", " ") }, state },
  };
}
export async function circleRoute(e: Input, arn?: string) {
  const start = Date.now();
  let code = "",
    route = "",
    me = "",
    status = 500,
    conflict = false;
  let room: Room | undefined;
  const finish = (result: { status: number; body: object }) => {
    status = result.status;
    return result;
  };
  const ok = (body: object, created = false) =>
    finish({ status: created ? 201 : 200, body });
  try {
    const method = e.requestContext.http.method;
    if (method === "POST" && e.rawPath === "/demo") {
      route = "demo";
      const data = parse("demo", e);
      const host = session(),
        bots = [session(), session(), session()];
      me = host.participantId;
      for (let i = 0; i < 3; i++) {
        code = id();
        try {
          await create(guidedCircle(code, host, bots, data, Date.now()));
          return ok(
            {
              code,
              participantId: me,
              token: host.token,
              botTokens: bots.map(({ participantId, token }) => ({
                participantId,
                token,
              })),
            },
            true,
          );
        } catch (err) {
          if (!contention(err)) throw err;
        }
      }
      throw new Problem(503, "retry_creation");
    }
    if (method === "POST" && e.rawPath === "/circles") {
      route = "create";
      const data = parse("create", e);
      const identity = session();
      me = identity.participantId;
      for (let i = 0; i < 3; i++) {
        code = id();
        try {
          await create(initial(code, identity, data, Date.now()));
          return ok({ code, participantId: me, token: identity.token }, true);
        } catch (err) {
          if (!contention(err)) throw err;
        }
      }
      throw new Problem(503, "retry_creation");
    }
    const match = /^\/circles\/([^/]+)\/([a-z]+)$/.exec(e.rawPath);
    if (
      !match ||
      !Id.safeParse(match[1]).success ||
      !(method === "GET"
        ? match[2] === "state" || match[2] === "journey" || match[2] === "film"
        : method === "POST" && allowed.includes(match[2]!))
    )
      throw new Problem(404, "unknown_route");
    code = match[1]!;
    route = match[2]!;
    const identity = route === "join" ? session() : undefined;
    const action = route as Move["action"];
    const move =
      route === "film" ||
      route === "render" ||
      route === "state" ||
      route === "journey" ||
      route === "uploads"
        ? undefined
        : ({ action, body: parse(action, e) } as Move);
    const tid = crypto.randomUUID();
    for (let attempt = 0; attempt < 5; attempt++) {
      room = await read(code);
      if (!identity) {
        const pid = authenticate(
          e.headers?.authorization ?? e.headers?.Authorization,
          (p) => room?.people.find((x) => pidOf(x) === p)?.tokenHash,
        );
        if (!pid) throw new Problem(401, "invalid_session");
        me = pid;
      }
      if (route === "render" || route === "film") {
        if (route === "render") parse("render", e);
        return ok(await film(room, me, route === "render"));
      }
      if (route === "journey") return ok({ hops: await journey(room) });
      if (route === "state") return ok(await snapshot(room));
      if (route === "uploads") {
        if (room.meta.status === "lit")
          throw new Problem(409, "circle_already_lit");
        return ok(await upload(code, me, parse("uploads", e)));
      }
      if (!move) throw new Problem(404, "unknown_route");
      if (
        move.action === "catch" &&
        room.star.state === "held" &&
        room.star.ownerId === me &&
        room.star.lastTransferId === move.body.transferId
      ) {
        const previous = await lastCatch(room);
        return ok({
          version: room.star.version,
          alreadyCaught: true,
          voiceUrl: await signed(previous.voiceKey),
        });
      }
      const change = transition(room, move, me, Date.now(), tid, identity);
      if (move.action === "begin" && room.meta.startedAt !== undefined)
        return ok(change.result);
      if (
        attempt === 0 &&
        move.action === "light" &&
        move.body.at !== undefined
      ) {
        await scheduleReminder(code, move.body.at, tid, arn);
      }
      if (
        attempt === 0 &&
        (move.action === "throw" || move.action === "ornaments")
      ) {
        const { voiceKey } = move.body;
        if (voiceKey && !(await validMedia(code, me, voiceKey, "voice")))
          throw new Problem(400, "invalid_voice");
        if (
          move.action === "ornaments" &&
          move.body.photoKey &&
          !(await validMedia(code, me, move.body.photoKey, "photo"))
        )
          throw new Problem(400, "invalid_photo");
      }
      try {
        await db.send(transaction(room, move, me, change));
      } catch (err) {
        if (!contention(err)) throw err;
        conflict = true;
        await delay(Math.floor(Math.random() * 20) + 15 * (attempt + 1));
        continue;
      }
      if (move.action === "begin") {
        // A participant can join while AppSync is still registering its subscription.
        // Repeat the same committed timestamp independently, never the transaction.
        await Promise.all([
          emit(code, change.events),
          delay(180).then(() => emit(code, change.events)),
        ]);
      } else if (
        move.action === "light" &&
        change.meta.lightAt &&
        process.env.FILM_MACHINE
      ) {
        await Promise.all([
          emit(code, change.events),
          launch(change.meta).catch(() =>
            console.warn("Film dispatch pending"),
          ),
        ]);
      } else await emit(code, change.events);
      if (identity) {
        me = identity.participantId;
        return ok({ participantId: me, token: identity.token }, true);
      }
      if (move.action === "ornaments")
        return ok({ ornament: await memory(change.ornament!) });
      if (change.voiceKey)
        return ok({
          ...change.result,
          voiceUrl: await signed(change.voiceKey),
        });
      return ok(change.result);
    }
    room = await read(code);
    throw new Problem(409, "concurrent_change");
  } catch (err) {
    if (err instanceof Problem) {
      const state =
        err.status === 409 && me && room ? await snapshot(room) : undefined;
      return finish(error(err.status, err.code, state));
    }
    console.error({
      route,
      circle: code,
      reason: err instanceof Error ? err.name : "unknown",
    });
    return finish(error(500, "request_failed"));
  } finally {
    console.info({
      route,
      circle: code,
      participantId: me,
      outcome: status,
      conditionFailed: conflict || status === 409,
      durationMs: Date.now() - start,
    });
  }
}
