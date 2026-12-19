import {
  CreateScheduleCommand,
  SchedulerClient,
} from "@aws-sdk/client-scheduler";
import { Id } from "@ptl/shared";
import { read } from "./db";
import { publish } from "./events";
import { Problem } from "../domain/circle";
const scheduler = new SchedulerClient({ maxAttempts: 2 });
// EventBridge has minute precision. Wake connected clients ahead of time.
// The committed timestamp, never delivery time, drives the actual lighting.
export async function scheduleReminder(
  code: string,
  at: number,
  requestId: string,
  arn?: string,
) {
  const role = process.env.LIGHT_ROLE,
    group = process.env.LIGHT_GROUP;
  if (!arn || !role || !group) throw new Problem(503, "scheduler_unavailable");
  const when = new Date(at - 90000).toISOString().slice(0, 19);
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
  const code = Id.parse(input.code),
    lightAt = input.at;
  if (lightAt <= Date.now()) return;
  const { meta } = await read(code);
  if (
    meta.status !== "lit" ||
    meta.scheduledFor !== lightAt ||
    meta.lightAt !== lightAt
  )
    return;
  const now = Date.now();
  await publish("/circle/" + code, {
    circle: code,
    type: "tree.countdown",
    at: now,
    data: { serverNow: now, lightAt },
  });
}
