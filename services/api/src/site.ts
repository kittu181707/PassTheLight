import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
const s3 = new S3Client({});
export async function serveSite(path: string) {
  const key =
    path === "/config.json"
      ? "config.json"
      : path.startsWith("/assets/")
        ? path.slice(1)
        : "index.html";
  if (!/^(assets\/)?[\w.-]+$/.test(key)) return { statusCode: 404, body: "" };
  try {
    const file = await s3.send(
      new GetObjectCommand({ Bucket: process.env.SITE_BUCKET, Key: key }),
    );
    const bytes = await file.Body!.transformToByteArray();
    return {
      statusCode: 200,
      isBase64Encoded: true,
      headers: {
        "content-type": file.ContentType || "application/octet-stream",
        "cache-control": key.startsWith("assets/")
          ? "public,max-age=31536000,immutable"
          : "no-store",
        "x-content-type-options": "nosniff",
      },
      body: Buffer.from(bytes).toString("base64"),
    };
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey")
      return { statusCode: 404, body: "" };
    throw error;
  }
}
