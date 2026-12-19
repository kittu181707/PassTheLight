import { setTimeout as pause } from "node:timers/promises";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Amplify } from "aws-amplify";
import { events } from "aws-amplify/api";
import {
  cities,
  MAX_PARTICIPANTS,
  Envelope,
  routes,
  Snapshot,
  type ResponseBody,
} from "@ptl/shared";
import { DynamoDBClient, QueryCommand } from "@aws-sdk/client-dynamodb";
import { channelPath } from "../web/src/lib/realtime/channelPath";
const { apiUrl, eventsHttpUrl, eventsApiKey, region } = JSON.parse(
  readFileSync("web/public/config.json", "utf8"),
);
const checks: { check: string; result: string }[] = [];
function check(name: string, ok: boolean) {
  checks.push({ check: name, result: ok ? "PASS" : "FAIL" });
  if (!ok) throw Error(name);
}
async function post(path: string, data: object, token?: string) {
  const res = await fetch(apiUrl + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, body: await res.json() };
}
async function run() {
  const created = await post("/circles", {
    name: "Race host",
    city: cities[0],
  });
  check("Host created (HTTP " + created.status + ")", created.status === 201);
  const host = routes.create[1].parse(created.body);
  const prefix = "/circles/" + host.code;
  const players: ResponseBody<"join">[] = [];
  for (let i = 1; i <= 4; i++) {
    const joined = await post(prefix + "/join", {
      name: "Catcher " + i,
      city: cities[i],
    });
    assert.equal(joined.status, 201);
    players.push(routes.join[1].parse(joined.body));
  }
  assert.equal((await post(prefix + "/begin", {}, host.token)).status, 200);
  Amplify.configure({
    API: {
      Events: {
        endpoint: eventsHttpUrl,
        apiKey: eventsApiKey,
        defaultAuthMode: "apiKey",
      },
    },
  });
  const live = await events.connect(channelPath(host.code));
  try {
    const seen: Envelope[] = [];
    const subscription = live.subscribe({
      next: (m) => seen.push(Envelope.parse(m.event)),
      error: () => console.error("subscription failed"),
    });
    await subscription.ready;
    const thrown = await post(
      prefix + "/throw",
      { to: "ANY", edge: "right" },
      host.token,
    );
    check("Owner threw (HTTP " + thrown.status + ")", thrown.status === 200);
    const { transferId, version } = routes.throw[1].parse(thrown.body);
    const attempt = (p: ResponseBody<"join">) =>
      post(prefix + "/catch", { transferId }, p.token);
    const initialStatuses: number[] = [];
    let retries = 0;
    const results = await Promise.all(
      Array.from({ length: 25 }, async (_, i) => {
        const p = players[i % 4]!;
        let result = await attempt(p);
        initialStatuses.push(result.status);
        // Retry only transient throttling and unavailable responses with the same transfer and bearer.
        for (let n = 0; n < 5 && [429, 503].includes(result.status); n++) {
          retries++;
          await pause(150 * 2 ** n + Math.random() * 450);
          result = await attempt(p);
        }
        const { status, body } = result;
        return {
          pid: p.participantId,
          status,
          retry:
            status === 200 &&
            routes.catch[1].parse(body).alreadyCaught === true,
        };
      }),
    );
    console.log(
      "Initial HTTP responses",
      initialStatuses.sort().join(" "),
      "transient retries",
      retries,
    );
    console.log(
      "Final HTTP responses",
      results
        .map((x) => x.status)
        .sort()
        .join(" "),
    );
    const won = results.filter((x) => x.status === 200 && !x.retry);
    const winners = new Set(
      results.filter((x) => x.status === 200).map((x) => x.pid),
    );
    const losers = results.filter((x) => x.status === 409);
    console.log(
      "25 calls:",
      won.length,
      "new catches,",
      results.filter((x) => x.retry).length,
      "idempotent retries,",
      losers.length,
      "conflicts",
    );
    check(
      "One original catch and one unique winner",
      won.length === 1 && winners.size === 1,
    );
    const winner = players.find((p) => p.participantId === won[0]!.pid)!;
    check(
      "Every other participant received 409",
      results.every(
        (x) => x.status === (x.pid === winner.participantId ? 200 : 409),
      ),
    );
    const retry = await attempt(winner);
    check(
      "Winning retry is idempotent",
      retry.status === 200 &&
        routes.catch[1].parse(retry.body).alreadyCaught === true,
    );
    const state = Snapshot.parse(
      await (
        await fetch(apiUrl + prefix + "/state", {
          headers: { authorization: "Bearer " + host.token },
        })
      ).json(),
    );
    check(
      "Owner, version and hop advanced once",
      state.star.ownerId === winner.participantId &&
        state.star.version === version + 1 &&
        state.star.hop === 1 &&
        state.ornaments.length === 2,
    );
    const ddb = new DynamoDBClient({ region });
    const history = await ddb.send(
      new QueryCommand({
        TableName: "ptl-main",
        ConsistentRead: true,
        KeyConditionExpression: "pk = :pk AND begins_with(sk,:h)",
        ExpressionAttributeValues: {
          ":pk": { S: "C#" + host.code },
          ":h": { S: "H#" },
        },
        ProjectionExpression: "transferId,toId,sk",
      }),
    );
    check(
      "Exactly one matching history row",
      history.Count === 1 &&
        history.Items?.[0]?.transferId?.S === transferId &&
        history.Items?.[0]?.toId?.S === winner.participantId,
    );
    for (let i = 0; i < 50 && !seen.some((e) => e.type === "star.caught"); i++)
      await pause(100);
    console.log(
      "Received events",
      seen.map((e) => e.type + ("version" in e ? " v" + e.version : "")),
    );
    const star = seen.filter(
      (e) => e.type === "star.thrown" || e.type === "star.caught",
    );
    check(
      "AppSync throw then catch with versions 2 and 3",
      star.length === 2 &&
        star[0]?.type === "star.thrown" &&
        star[0].version === 2 &&
        star[1]?.type === "star.caught" &&
        star[1].version === 3,
    );
    for (let n = players.length + 1; n < MAX_PARTICIPANTS; n++) {
      for (let attempt = 0; ; attempt++) {
        const join = await post(prefix + "/join", {
          name: "Join " + n,
          city: cities[0],
        });
        if (join.status === 201) break;
        if (attempt >= 5 || ![409, 429, 503].includes(join.status))
          throw Error("Join failed " + join.status);
        await pause(150 * 2 ** attempt);
      }
    }
    const final = await fetch(apiUrl + prefix + "/state", {
      headers: { authorization: "Bearer " + host.token },
    });
    check(
      "Full circle joined",
      Snapshot.parse(await final.json()).participants.length ===
        MAX_PARTICIPANTS,
    );
  } finally {
    live.close();
  }
}
const timer = setTimeout(() => {
  console.error("Race timed out");
  process.exit(1);
}, 120000);
run()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : "Race failed");
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(timer);
    console.table(checks);
    process.exit(process.exitCode ?? 0);
  });
