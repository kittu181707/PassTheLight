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
export async function film(room: Room, me: string, start: boolean) {
  const { meta } = room;
  if (start && me !== meta.hostId) throw new Problem(403, "host_only");
  if (meta.status !== "lit" || !meta.lightAt || meta.lightAt > Date.now())
    throw new Problem(409, "wait_for_lighting");
  const machine = process.env.FILM_MACHINE;
  if (!machine) throw new Problem(503, "film_unavailable");
  const id = filmId(room);
  for (let i = 1; i <= attempts; i++) {
    const name = "film-" + id + "-" + i;
    const executionArn =
      machine.replace(":stateMachine:", ":execution:") + ":" + name;
    try {
      const result = await client.send(
        new DescribeExecutionCommand({ executionArn }),
      );
      if (result.status === "SUCCEEDED") {
        const key = "reels/" + id + ".mp4";
        const [url, download] = await Promise.all([
          filmLink(key, false),
          filmLink(key, true),
        ]);
        return { status: "ready", url, download };
      }
      if (result.status === "RUNNING") return { status: "rendering" };
    } catch (error) {
      if (!(error instanceof Error && error.name === "ExecutionDoesNotExist"))
        throw error;
      if (!start) return { status: i === 1 ? "idle" : "failed" };
      try {
        await client.send(
          new StartExecutionCommand({
            stateMachineArn: machine,
            name,
            input: JSON.stringify({
              code: meta.pk.slice(2),
              createdAt: meta.createdAt,
            }),
          }),
        );
      } catch (e) {
        if (!(e instanceof Error && e.name === "ExecutionAlreadyExists"))
          throw e;
      }
      return { status: "rendering" };
    }
  }
  return { status: "exhausted" };
}
