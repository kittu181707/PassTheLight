import { serveSite } from "./site";
import { Health } from "@ptl/shared";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { SignatureV4 } from "@smithy/signature-v4";
import { HttpRequest } from "@smithy/protocol-http";
import { Sha256 } from "@aws-crypto/sha256-js";
import { defaultProvider } from "@aws-sdk/credential-provider-node";
const credentials = defaultProvider();
export async function publish(channel: string, event: unknown) {
  const url = new URL(process.env.EVENTS_HTTP_ENDPOINT!);
  const signer = new SignatureV4({
    service: "appsync",
    region: process.env.AWS_REGION!,
    credentials,
    sha256: Sha256,
  });
  const req = await signer.sign(
    new HttpRequest({
      hostname: url.host,
      method: "POST",
      path: url.pathname,
      headers: { host: url.host, "content-type": "application/json" },
      body: JSON.stringify({ channel, events: [JSON.stringify(event)] }),
    }),
  );
  const result = await fetch(url, {
    method: "POST",
    headers: req.headers,
    body: req.body,
    signal: AbortSignal.timeout(4500),
  });
  if (!result.ok) throw Error("AppSync HTTP " + result.status);
  const data = (await result.json()) as {
    failed?: unknown[];
    successful?: unknown[];
  };
  if (data.failed?.length || data.successful?.length !== 1)
    throw Error("AppSync delivery failed");
}
export async function handler(
  e: Pick<APIGatewayProxyEventV2, "rawPath" | "requestContext">,
) {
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
    /^\/(?:$|assets\/|config\.json$|join\/|c\/|demo$)/.test(path)
  )
    return serveSite(path);
  return reply(404, { error: { code: "not_found", message: "Unknown route" } });
}
