import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import {
  CircleItem,
  StarItem,
  ParticipantItem,
  OrnamentItem,
  HistoryItem,
  type Items,
} from "@ptl/shared";
import { Problem, type Room, type Change, type Move } from "../domain/circle";
export const db = DynamoDBDocumentClient.from(
  new DynamoDBClient({ maxAttempts: 2 }),
  { marshallOptions: { removeUndefinedValues: true } },
);
const table = () => process.env.TABLE_NAME!;
type Write = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];
const fresh = (Item: Items[keyof Items]): Write => ({
  Put: {
    TableName: table(),
    Item,
    ConditionExpression: "attribute_not_exists(pk)",
  },
});
export async function create(room: Room) {
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        room.meta,
        room.star,
        ...room.people,
        ...room.ornaments,
      ].map(fresh),
    }),
  );
}
export async function read(code: string): Promise<Room> {
  const pk = "C#" + code;
  // META sorts first. A second read of its revision guards against a mixed query during a transaction.
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows =
      (
        await db.send(
          new QueryCommand({
            TableName: table(),
            KeyConditionExpression: "pk = :pk AND sk >= :meta",
            ExpressionAttributeValues: { ":pk": pk, ":meta": "META" },
            ConsistentRead: true,
          }),
        )
      ).Items ?? [];
    if (rows[0]?.sk !== "META" || rows[0].ttl <= Date.now() / 1000)
      throw new Problem(404, "circle_unavailable");
    const meta = CircleItem.parse(rows[0]);
    const check = await db.send(
      new GetCommand({
        TableName: table(),
        Key: { pk, sk: "META" },
        ProjectionExpression: "#rev",
        ExpressionAttributeNames: { "#rev": "revision" },
        ConsistentRead: true,
      }),
    );
    if (check.Item?.revision !== meta.revision) continue;
    const star = StarItem.parse(rows.find((r) => r.sk === "STAR"));
    // A pre-v1.2 circle already passing the star must not fall back to its lobby.
    if (meta.isDemo || star.version > 1) meta.startedAt ??= meta.createdAt;
    return {
      meta,
      star,
      people: rows
        .filter((r) => r.sk.startsWith("P#"))
        .map((r) => ParticipantItem.parse(r)),
      ornaments: rows
        .filter((r) => r.sk.startsWith("O#"))
        .map((r) => OrnamentItem.parse(r)),
    };
  }
  throw new Problem(503, "circle_busy");
}
export async function lastCatch(room: Room) {
  const { pk, version } = room.star;
  const result = await db.send(
    new GetCommand({
      TableName: table(),
      Key: { pk, sk: "H#" + String(version).padStart(6, "0") },
      ConsistentRead: true,
    }),
  );
  return HistoryItem.parse(result.Item);
}
export function transaction(
  before: Room,
  move: Move,
  me: string,
  next: Change,
) {
  const TableName = table();
  const { meta, star, person, ornament, history } = next;
  const light = move.action === "light";
  const items: Write[] = [
    {
      Put: {
        TableName,
        Item: meta,
        ConditionExpression:
          "#rev = :r AND #status = :g AND #ttl > :now" +
          (light
            ? " AND hostId = :me" +
              (move.body.force ? "" : " AND attribute_exists(readyAt)")
            : ""),
        ExpressionAttributeNames: {
          "#rev": "revision",
          "#status": "status",
          "#ttl": "ttl",
        },
        ExpressionAttributeValues: {
          ":r": before.meta.revision,
          ":g": "gathering",
          ":now": Math.floor(Date.now() / 1000),
          ...(light ? { ":me": me } : {}),
        },
      },
    },
  ];
  if (star || move.action === "ornaments") {
    const flying = move.action === "catch" || move.action === "recall";
    const expr = {
      TableName,
      ConditionExpression:
        "#ver = :v AND #state = :state AND " +
        (!flying
          ? "ownerId = :me"
          : move.action === "catch"
            ? "transferId = :tid AND (toId = :me OR toId = :any) AND fromId <> :me"
            : "transferId = :tid AND fromId = :sender"),
      ExpressionAttributeNames: { "#ver": "version", "#state": "state" },
      ExpressionAttributeValues: {
        ":v": before.star.version,
        ":state": flying ? "in_flight" : "held",
        ...(flying ? { ":tid": move.body.transferId } : {}),
        ...(move.action === "recall"
          ? { ":sender": before.star.ownerId }
          : { ":me": me }),
        ...(move.action === "catch" ? { ":any": "ANY" } : {}),
      },
    };
    items.push(
      star
        ? { Put: { ...expr, Item: star } }
        : { ConditionCheck: { ...expr, Key: { pk: meta.pk, sk: "STAR" } } },
    );
  }
  if (history) items.push(fresh(history));
  if (person)
    items.push(
      move.action === "join"
        ? fresh(person)
        : {
            Put: {
              TableName,
              Item: person,
              ConditionExpression: "contributed = :no",
              ExpressionAttributeValues: { ":no": false },
            },
          },
    );
  if (ornament)
    items.push(
      history
        ? fresh(ornament)
        : {
            Put: {
              TableName,
              Item: ornament,
              ConditionExpression: "pid = :me",
              ExpressionAttributeValues: { ":me": me },
            },
          },
    );
  return new TransactWriteCommand({ TransactItems: items });
}
export function contention(error: unknown) {
  if (!(error instanceof Error)) return false;
  if (
    [
      "ConditionalCheckFailedException",
      "TransactionConflictException",
    ].includes(error.name)
  )
    return true;
  if (error.name !== "TransactionCanceledException") return false;
  const reasons = (
    error as { CancellationReasons?: { Code?: string }[] }
  ).CancellationReasons?.map((r) => r.Code).filter((c) => c !== "None");
  return (
    !!reasons?.length &&
    reasons.every(
      (c) => c === "ConditionalCheckFailed" || c === "TransactionConflict",
    )
  );
}

export async function journey(room: Room) {
  const hops = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new QueryCommand({
        TableName: table(),
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :history)",
        ExpressionAttributeValues: { ":pk": room.meta.pk, ":history": "H#" },
        ConsistentRead: true,
        ExclusiveStartKey: cursor,
      }),
    );
    for (const row of page.Items ?? []) {
      const { fromId, toId, at } = HistoryItem.parse(row);
      hops.push({ fromId, toId, at });
    }
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return hops;
}
