import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { RequestBody } from "@ptl/shared";
const client = new S3Client({});
const bucket = () => process.env.MEDIA_BUCKET!;
const limit = (kind: string) => (kind === "voice" ? 2_000_000 : 1_500_000);
export async function upload(
  code: string,
  pid: string,
  { kind, contentType }: RequestBody<"uploads">,
) {
  const ext =
    kind === "photo" ? "jpg" : contentType === "audio/mp4" ? "mp4" : "webm";
  const key = "c/" + code + "/" + pid + "/" + crypto.randomUUID() + "." + ext;
  const form = await createPresignedPost(client, {
    Bucket: bucket(),
    Key: key,
    Fields: { "Content-Type": contentType },
    Conditions: [
      ["content-length-range", 1, limit(kind)],
      ["eq", "$Content-Type", contentType],
    ],
    Expires: 300,
  });
  return { ...form, key };
}
export async function validMedia(
  code: string,
  pid: string,
  key: string,
  kind: "photo" | "voice",
) {
  const prefix = "c/" + code + "/" + pid + "/";
  if (
    !key.startsWith(prefix) ||
    !/^[a-f0-9-]{36}\.(jpg|mp4|webm)$/.test(key.slice(prefix.length)) ||
    key.endsWith(".jpg") !== (kind === "photo")
  )
    return false;
  try {
    const info = await client.send(
      new HeadObjectCommand({ Bucket: bucket(), Key: key }),
    );
    const expected =
      kind === "photo"
        ? ["image/jpeg"]
        : key.endsWith(".mp4")
          ? ["audio/mp4"]
          : ["audio/webm", "audio/webm;codecs=opus"];
    return (
      expected.includes(info.ContentType ?? "") &&
      !!info.ContentLength &&
      info.ContentLength <= limit(kind)
    );
  } catch (e) {
    if (e instanceof Error && ["NotFound", "NoSuchKey"].includes(e.name))
      return false;
    throw e;
  }
}
export async function signed(key?: string) {
  if (!key) return undefined;
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: 3600 },
  );
}

export function filmLink(Key: string, download: boolean) {
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket(),
      Key,
      ResponseContentType: "video/mp4",
      ResponseContentDisposition:
        (download ? "attachment" : "inline") +
        '; filename="Pass-the-Light.mp4"',
    }),
    { expiresIn: 900 },
  );
}
