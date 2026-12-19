import { it, vi, expect, afterEach } from "vitest";
import { S3Client } from "@aws-sdk/client-s3";
import { serveSite } from "./site";
afterEach(() => vi.restoreAllMocks());
it("serves SPA deep links only from the index document", async () => {
  const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({
    ContentType: "text/html",
    Body: { transformToByteArray: async () => Buffer.from("hello") },
  } as never);
  const page = await serveSite("/join/ABCDEFGH");
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      input: expect.objectContaining({ Key: "index.html" }),
    }),
  );
  expect(page.headers?.["cache-control"]).toBe("no-store");
  expect(Buffer.from(page.body, "base64").toString()).toBe("hello");
});
it("rejects paths outside the assets directory", async () => {
  const send = vi.spyOn(S3Client.prototype, "send");
  expect((await serveSite("/assets/../config.json")).statusCode).toBe(404);
  expect(send).not.toHaveBeenCalled();
});
