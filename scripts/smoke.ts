import { readFileSync } from "node:fs";
import { once } from "node:events";
import { WebSocket } from "ws";
import { Amplify } from "aws-amplify";
import { events } from "aws-amplify/api";
import { channelPath } from "../web/src/lib/realtime/channelPath";
const { apiUrl, eventsHttpUrl, eventsRealtimeUrl, eventsApiKey } = JSON.parse(
  readFileSync("web/public/config.json", "utf8"),
);
async function smoke() {
  const channel = channelPath("DEBUGROOM");
  const authorization = {
    host: new URL(eventsHttpUrl).host,
    "x-api-key": eventsApiKey,
  };
  const protocol =
    "header-" +
    Buffer.from(JSON.stringify(authorization)).toString("base64url");
  const socket = new WebSocket(eventsRealtimeUrl, [
    "aws-appsync-event-ws",
    protocol,
  ]);
  const deadline = setTimeout(() => {
    console.error("Timed out waiting for event");
    process.exit(1);
  }, 25000);
  const receive = async (type: string) => {
    for (;;) {
      const [bytes] = await Promise.race([
        once(socket, "message"),
        once(socket, "close").then(() => {
          throw Error("socket closed");
        }),
      ]);
      const msg = JSON.parse(bytes.toString());
      if (msg.type === type) return msg;
      if (msg.type.includes("error")) throw Error("AppSync rejected " + type);
    }
  };
  await once(socket, "open");
  socket.send(JSON.stringify({ type: "connection_init" }));
  await receive("connection_ack");
  const id = crypto.randomUUID();
  socket.send(
    JSON.stringify({ type: "subscribe", id, channel, authorization }),
  );
  await receive("subscribe_success");
  console.log("WebSocket subscription acknowledged");
  Amplify.configure({
    API: {
      Events: {
        endpoint: eventsHttpUrl,
        defaultAuthMode: "apiKey",
        apiKey: eventsApiKey,
      },
    },
  });
  const live = await events.connect(channel);
  try {
    let resolveEvent!: (data: unknown) => void;
    const arrived = new Promise((resolve) => {
      resolveEvent = resolve;
    });
    const sub = live.subscribe({
      next: (msg) => resolveEvent(msg.event),
      error: () => console.error("Amplify subscription failed"),
    });
    await sub.ready;
    console.log("Amplify subscription acknowledged", channel);
    if (process.argv.includes("--production")) {
      const blocked = await fetch(apiUrl + "/debug/publish", {
        method: "POST",
      });
      if (blocked.status !== 404) throw Error("Expected disabled debug route");
      console.log("Production debug route disabled");
    } else {
      const begin = performance.now();
      const raw = receive("data").then((m) => ({
        event: JSON.parse(m.event),
        elapsed: performance.now() - begin,
      }));
      const res = await fetch(apiUrl + "/debug/publish", { method: "POST" });
      if (!res.ok) throw Error("Debug endpoint returned " + res.status);
      const reply = (await res.json()) as { id: string };
      const [received, amplified] = await Promise.all([raw, arrived]);
      if (
        received.event.id !== reply.id ||
        received.event.type !== "debug.ping" ||
        (amplified as { id: string }).id !== reply.id
      )
        throw Error("Event mismatch");
      console.log(
        "Matched both events, end-to-end",
        Math.round(received.elapsed),
        "ms",
      );
      if (received.elapsed > 2000) throw Error("Exceeded 2 s latency budget");
    }
    const denied = await fetch(eventsHttpUrl, {
      method: "POST",
      headers: {
        "x-api-key": eventsApiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        channel,
        events: [JSON.stringify({ type: "debug.denied" })],
      }),
    });
    console.log("API key publish status", denied.status);
    if (![401, 403].includes(denied.status))
      throw Error("Expected publish denial");
  } finally {
    live.close();
    socket.close();
    clearTimeout(deadline);
  }
}
// Amplify retains its pooled socket after the last channel closes.
smoke()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Smoke test failed");
    process.exit(1);
  });
