import { it, expect, afterEach, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import {
  SFNClient,
  StartExecutionCommand,
  DescribeExecutionCommand,
} from "@aws-sdk/client-sfn";
import { cities, routes } from "@ptl/shared";
import { initial } from "../domain/circle";
import { film, launch } from "./film";
vi.mock("./events", () => ({ publish: vi.fn(async () => {}) }));
const client = mockClient(SFNClient);
const id = "ABCDEFGH";
function frozen() {
  const room = initial(
    "JKLMNPQR",
    { participantId: id, tokenHash: "not-stored" },
    { name: "Host", city: cities[0]! },
    1,
  );
  room.meta.status = "lit";
  room.meta.lightAt = 2;
  return room;
}
afterEach(() => {
  client.reset();
  vi.unstubAllEnvs();
});
it("requires host identity and elapsed lighting time", async () => {
  expect(routes.render[0].safeParse({}).success).toBe(true);
  expect(routes.render[0].safeParse({ confirmed: false }).success).toBe(false);
  await expect(film(frozen(), "other", true)).rejects.toMatchObject({
    status: 403,
  });
  const room = frozen();
  room.meta.lightAt = Date.now() + 60000;
  await expect(film(room, id, true)).rejects.toMatchObject({ status: 409 });
  expect(client.calls()).toHaveLength(0);
});
it("uses the same workflow name on repeated clicks and sends no media credentials", async () => {
  vi.stubEnv(
    "FILM_MACHINE",
    "arn:aws:states:ap-south-1:000000000000:stateMachine:Film",
  );
  client
    .on(DescribeExecutionCommand)
    .rejects({ name: "ExecutionDoesNotExist", message: "No execution" });
  client.on(StartExecutionCommand).resolves({});
  await launch({ ...frozen().meta, filmAttempt: 1, filmStatus: "rendering" });
  await launch({ ...frozen().meta, filmAttempt: 1, filmStatus: "rendering" });
  const calls = client.commandCalls(StartExecutionCommand);
  expect(calls).toHaveLength(2);
  expect(calls[0]!.args[0].input.name).toEqual(calls[1]!.args[0].input.name);
  expect(JSON.parse(calls[0]!.args[0].input.input!)).toEqual({
    code: "JKLMNPQR",
    createdAt: 1,
    attempt: 1,
  });
});
