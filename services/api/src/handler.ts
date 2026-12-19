import { remind } from "./lib/lighting";
import { serveSite } from "./site";
import { Health } from "@ptl/shared";
import type { Input } from "./routes/circles";
import { publish } from "./lib/events";
import { circleRoute } from "./routes/circles";
export async function handler(
  e: Input,
  context?: { invokedFunctionArn: string },
) {
  if (!e.requestContext) {
    await remind(e);
    return { statusCode: 204, body: "" };
  }
  const path = e.rawPath,
    method = e.requestContext.http.method;
  const reply = (statusCode: number, body: object) => ({
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
    body: JSON.stringify({ ...body, serverNow: Date.now() }),
  });
  if (
    (method === "POST" && path === "/demo") ||
    path === "/circles" ||
    path.startsWith("/circles/")
  ) {
    const { status, body } = await circleRoute(e, context?.invokedFunctionArn);
    return reply(status, body);
  }
  if (method === "GET" && path === "/health")
    return reply(200, Health.parse({ ok: true }));
  if (method === "GET" && path === "/time") return reply(200, {});
  if (
    method === "POST" &&
    path === "/debug/publish" &&
    process.env.STAGE === "dev"
  ) {
    const id = crypto.randomUUID();
    try {
      await publish("/circle/DEBUGROOM", {
        type: "debug.ping",
        id,
        at: Date.now(),
      });
      return reply(200, { id });
    } catch (error) {
      console.error({
        route: path,
        reason: error instanceof Error ? error.message : "publish failed",
      });
      return reply(502, {
        error: { code: "publish_failed", message: "Unable to send event" },
      });
    }
  }
  if (
    method === "GET" &&
    process.env.SITE_BUCKET &&
    /^\/(?:$|assets\/|config\.json$|create$|join(?:\/|$)|c\/|demo$)/.test(path)
  )
    return serveSite(path);
  return reply(404, { error: { code: "not_found", message: "Unknown route" } });
}
