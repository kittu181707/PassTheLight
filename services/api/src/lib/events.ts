import { SignatureV4 } from "@smithy/signature-v4";
import { HttpRequest } from "@smithy/protocol-http";
import { Sha256 } from "@aws-crypto/sha256-js";
import { defaultProvider } from "@aws-sdk/credential-provider-node";
const credentials = defaultProvider();
export async function publish(channel: string, ...events: unknown[]) {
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
      body: JSON.stringify({
        channel,
        events: events.map((e) => JSON.stringify(e)),
      }),
    }),
  );
  const result = await fetch(url, {
    method: "POST",
    headers: req.headers,
    body: req.body,
    signal: AbortSignal.timeout(2500),
  });
  if (!result.ok) throw Error("AppSync HTTP " + result.status);
  const data = (await result.json()) as {
    failed?: unknown[];
    successful?: unknown[];
  };
  if (data.failed?.length || data.successful?.length !== events.length)
    throw Error("AppSync delivery failed");
}
