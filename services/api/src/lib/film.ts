import {
  DescribeExecutionCommand,
  SFNClient,
  StartExecutionCommand,
} from "@aws-sdk/client-sfn";
import { Problem, type Room } from "../domain/circle";
import { filmLink } from "./media";
const client = new SFNClient({ maxAttempts: 2 });
const attempts = 3;
export function filmId(room: Room) {
  return room.meta.pk.slice(2) + "-" + room.meta.createdAt;
}

import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db } from "./db";
import { publish } from "./events";
type Meta = Room["meta"];
const nameFor = (m: Meta) =>
  "film-" + m.pk.slice(2) + "-" + m.createdAt + "-" + (m.filmAttempt ?? 1);
export async function launch(meta: Meta) {
  if (!meta.filmAttempt || meta.filmStatus !== "rendering") return;
  const code = meta.pk.slice(2);
  try {
    await client.send(
      new StartExecutionCommand({
        stateMachineArn: process.env.FILM_MACHINE,
        name: nameFor(meta),
        input: JSON.stringify({
          code,
          createdAt: meta.createdAt,
          attempt: meta.filmAttempt,
        }),
      }),
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ExecutionAlreadyExists") return;
    throw e;
  }
  await publish("/circle/" + code, {
    type: "film.started",
    circle: code,
    at: Date.now(),
    data: {},
  }).catch(() => {});
}
export async function film(room: Room, me: string, retry: boolean) {
  const { meta } = room;
  if (retry && me !== meta.hostId) throw new Problem(403, "host_only");
  if (!meta.lightAt || meta.status !== "lit" || meta.lightAt > Date.now())
    throw new Problem(409, "wait_for_lighting");
  const machine = process.env.FILM_MACHINE;
  if (!machine) throw new Problem(503, "film_unavailable");
  let status = meta.filmStatus;
  if (status === "rendering" || !meta.filmAttempt) {
    // A missed dispatch can retry only the already reserved Standard execution name.
    const arn =
      machine.replace(":stateMachine:", ":execution:") + ":" + nameFor(meta);
    try {
      const result = await client.send(
        new DescribeExecutionCommand({ executionArn: arn }),
      );
      status =
        result.status === "SUCCEEDED"
          ? "ready"
          : result.status === "RUNNING"
            ? "rendering"
            : "failed";
    } catch (err) {
      if (!(err instanceof Error && err.name === "ExecutionDoesNotExist"))
        throw err;
      if (!meta.filmAttempt) return { status: "exhausted" };
      await launch(meta);
      return { status: "rendering" };
    }
  }
  if (status === "ready") {
    const key = "reels/" + filmId(room) + ".mp4";
    const [url, download] = await Promise.all([
      filmLink(key, false),
      filmLink(key, true),
    ]);
    return { status, url, download };
  }
  if (status !== "failed") return { status };
  const old = meta.filmAttempt ?? 1;
  if (old >= attempts) return { status: "exhausted" };
  if (!retry) return { status: "failed" };
  try {
    await db.send(
      new UpdateCommand({
        TableName: process.env.TABLE_NAME,
        Key: { pk: meta.pk, sk: "META" },
        UpdateExpression:
          "SET filmAttempt=:next, filmStatus=:running, revision=revision+:one",
        ConditionExpression:
          "filmAttempt=:old AND revision=:rev AND filmStatus<>:ready",
        ExpressionAttributeValues: {
          ":old": old,
          ":next": old + 1,
          ":rev": meta.revision,
          ":running": "rendering",
          ":ready": "ready",
          ":one": 1,
        },
      }),
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ConditionalCheckFailedException")
      throw new Problem(409, "film_changed");
    throw e;
  }
  await launch({ ...meta, filmAttempt: old + 1, filmStatus: "rendering" });
  return { status: "rendering" };
}
