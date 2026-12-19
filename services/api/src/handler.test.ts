import { expect, it, vi, afterEach } from "vitest";
import { handler } from "./handler";
const call = (rawPath: string, method = "GET") =>
  handler({
    rawPath,
    requestContext: { http: { method } } as Parameters<
      typeof handler
    >[0]["requestContext"],
  });
afterEach(() => vi.unstubAllEnvs());
it("reports health", async () =>
  expect(JSON.parse((await call("/health")).body)).toMatchObject({ ok: true }));
it("returns server time", async () =>
  expect(JSON.parse((await call("/time")).body).serverNow).toBeGreaterThan(0));
it("disables debug outside dev", async () => {
  vi.stubEnv("STAGE", "prod");
  expect((await call("/debug/publish", "POST")).statusCode).toBe(404);
});
it("rejects incorrect methods", async () =>
  expect((await call("/time", "POST")).statusCode).toBe(404));
