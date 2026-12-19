import {
  CreateScheduleCommand,
  SchedulerClient,
} from "@aws-sdk/client-scheduler";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db } from "./db";
import { launch } from "./film";
import { Id } from "@ptl/shared";
import { read } from "./db";
import { publish } from "./events";
import { Problem } from "../domain/circle";
const scheduler = new SchedulerClient({ maxAttempts: 2 });
// Scheduler has minute precision. Assign a fresh shared deadline on delivery.
export async function scheduleReminder(
  code: string,
  at: number,
  requestId: string,
  arn?: string,
) {
  const role = process.env.LIGHT_ROLE,
    group = process.env.LIGHT_GROUP;
  if (!arn || !role || !group) throw new Problem(503, "scheduler_unavailable");
  const when = new Date(at - 4000).toISOString().slice(0, 19);
  try {
    await scheduler.send(
      new CreateScheduleCommand({
        GroupName: group,
        Name: "light-" + requestId,
        ClientToken: requestId,
        ScheduleExpression: "at(" + when + ")",
        ScheduleExpressionTimezone: "UTC",
        FlexibleTimeWindow: { Mode: "OFF" },
        ActionAfterCompletion: "DELETE",
        Target: {
          Arn: arn,
          RoleArn: role,
          Input: JSON.stringify({ kind: "lighting.reminder", code, at }),
          RetryPolicy: {
            MaximumEventAgeInSeconds: 120,
            MaximumRetryAttempts: 2,
          },
        },
      }),
      { abortSignal: AbortSignal.timeout(4500) },
    );
  } catch {
    throw new Problem(503, "scheduler_unavailable");
  }
}
export async function remind(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("kind" in input) ||
    input.kind !== "lighting.reminder" ||
    !("code" in input) ||
    !("at" in input) ||
    typeof input.at !== "number"
  )
    return;
  const code = Id.parse(input.code);
  const room = await read(code);
  const { meta } = room;
  if (meta.status !== "lit" || meta.scheduledFor !== input.at) return;
  const now = Date.now(),
    lightAt = meta.lightAt ?? now + 4000;
  if (!meta.lightAt) {
    await db.send(
      new UpdateCommand({
        TableName: process.env.TABLE_NAME,
        Key: { pk: meta.pk, sk: "META" },
        UpdateExpression:
          "SET lightAt=:at, revision=revision+:one, filmStatus=:rendering, filmAttempt=:one",
        ConditionExpression:
          "scheduledFor=:planned AND attribute_not_exists(lightAt) AND revision=:rev",
        ExpressionAttributeValues: {
          ":at": lightAt,
          ":planned": input.at,
          ":rev": meta.revision,
          ":one": 1,
          ":rendering": "rendering",
        },
      }),
    );
  }
  if (meta.filmAttempt === undefined && !meta.lightAt)
    Object.assign(meta, { filmAttempt: 1, lightAt, filmStatus: "rendering" });
  await Promise.all([
    meta.filmAttempt === 1 ? launch(meta) : undefined,
    publish("/circle/" + code, {
      circle: code,
      type: "tree.countdown",
      at: now,
      data: { serverNow: now, lightAt },
    }),
  ]);
}
