import { spawn, spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  chmodSync,
  copyFileSync,
  createReadStream,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { GlobalFonts, loadImage } from "@napi-rs/canvas";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { Id } from "@ptl/shared";
import { read, journey } from "../lib/db";
import { visible } from "../domain/circle";
import { score } from "./score";
import { fps, rate, storyboard, type Holder } from "./timeline";
import { director } from "./scenes";
import { W, H } from "./art";
const client = new S3Client({});
const Bucket = process.env.MEDIA_BUCKET!;
const fonts: Record<string, string> = {
  "cormorant-garamond600": "Title",
  "cormorant-garamond500": "Verse",
  inter500: "InterFilm",
};
for (const script of ["telugu", "devanagari", "bengali", "tamil"])
  fonts[script] = script;
for (const [file, name] of Object.entries(fonts)) {
  if (!GlobalFonts.registerFromPath("/opt/fonts/" + file + ".ttf", name))
    throw Error("Film typeface unavailable");
}
function encoder() {
  const source = "/opt/bin/ffmpeg";
  try {
    accessSync(source, constants.X_OK);
    return source;
  } catch {
    // Windows-created archives may not carry the executable flag.
    const path = join(tmpdir(), "film-ffmpeg");
    copyFileSync(source, path);
    chmodSync(path, 0o700);
    return path;
  }
}
async function media(key: string, prefix: string, limit: number) {
  if (!key.startsWith(prefix)) throw Error("Invalid media scope");
  const result = await client.send(
    new GetObjectCommand({ Bucket, Key: key, Range: "bytes=0-" + limit }),
  );
  const bytes = await result.Body!.transformToByteArray();
  if (!bytes.length || bytes.length > limit) throw Error("Invalid media size");
  return Buffer.from(bytes);
}
function decode(exe: string, input: Buffer, format: string, output: string[]) {
  const child = spawnSync(
    exe,
    [
      "-v",
      "error",
      "-nostdin",
      "-threads",
      "1",
      "-protocol_whitelist",
      "pipe",
      "-f",
      format,
      "-i",
      "pipe:0",
      ...output,
      "pipe:1",
    ],
    { input, maxBuffer: 12000000, timeout: 12000, env: {} },
  );
  if (child.status !== 0 || !child.stdout.length)
    throw Error("Media decoding failed");
  return child.stdout;
}
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db } from "../lib/db";
import { publish } from "../lib/events";
type Job = { code: string; createdAt: number; attempt: number };
async function finish(job: Job, ok: boolean) {
  const status = ok ? "ready" : job.attempt >= 3 ? "exhausted" : "failed";
  await db.send(
    new UpdateCommand({
      TableName: process.env.TABLE_NAME,
      Key: { pk: "C#" + job.code, sk: "META" },
      UpdateExpression: "SET filmStatus=:status, revision=revision+:one",
      ConditionExpression:
        "createdAt=:date AND filmAttempt=:attempt AND filmStatus=:running",
      ExpressionAttributeValues: {
        ":status": status,
        ":running": "rendering",
        ":date": job.createdAt,
        ":attempt": job.attempt,
        ":one": 1,
      },
    }),
  );
  await publish("/circle/" + job.code, {
    circle: job.code,
    type: ok ? "film.ready" : "film.failed",
    at: Date.now(),
    data: {},
  }).catch(() => {});
}
export async function handler(event: Job) {
  try {
    await render(event);
  } catch {
    await finish(event, false).catch(() => {});
    throw Error("Film failed");
  }
  await finish(event, true).catch(() =>
    console.warn("Refresh film status from workflow"),
  );
  return { complete: true };
}
async function render(event: Job) {
  const code = Id.parse(event.code);
  const room = await read(code);
  const { meta } = room;
  if (
    meta.createdAt !== event.createdAt ||
    meta.filmAttempt !== event.attempt ||
    meta.filmStatus !== "rendering" ||
    meta.status !== "lit" ||
    !meta.lightAt ||
    meta.lightAt > Date.now()
  )
    throw Error("Circle not ready");
  const hops = await journey(room);
  const work = mkdtempSync(join(tmpdir(), "cinema-"));
  try {
    const exe = encoder(),
      people: Holder[] = [];
    for (const p of room.people.sort((a, b) => a.joinedAt - b.joinedAt)) {
      const holder: Holder = visible(p);
      const item = room.ornaments.find((o) => o.pid === holder.id)!;
      const prefix = "c/" + code + "/" + holder.id + "/";
      if (!item) {
        people.push(holder);
        continue;
      }
      holder.color = item.color;
      holder.wish = item.text;
      if (item.photoKey) {
        const bytes = await media(item.photoKey, prefix, 1500000);
        const png = decode(exe, bytes, "mjpeg", [
          "-frames:v",
          "1",
          "-vf",
          "scale=1280:1280:force_original_aspect_ratio=decrease",
          "-c:v",
          "png",
          "-f",
          "image2pipe",
        ]);
        holder.photo = await loadImage(png);
      }
      if (item.voiceKey) {
        const bytes = await media(item.voiceKey, prefix, 2000000);
        const pcm = decode(
          exe,
          bytes,
          item.voiceKey.endsWith(".mp4") ? "mov" : "matroska",
          ["-vn", "-ac", "1", "-ar", String(rate), "-t", "30", "-f", "s16le"],
        );
        holder.voice = new Int16Array(
          pcm.buffer,
          pcm.byteOffset,
          pcm.length / 2,
        );
      }
      people.push(holder);
    }
    const shots = storyboard(people, hops),
      frame = director(
        people,
        hops,
        meta.name,
        new Date(meta.lightAt).getUTCFullYear(),
      );
    const audio = join(work, "score.pcm"),
      output = join(work, "keepsake.mp4");
    writeFileSync(audio, score(shots));
    const ff = spawn(
      exe,
      [
        "-v",
        "error",
        "-nostdin",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        W + "x" + H,
        "-r",
        String(fps),
        "-i",
        "pipe:0",
        "-f",
        "s16le",
        "-ar",
        String(rate),
        "-ac",
        "2",
        "-i",
        audio,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-threads",
        "3",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-movflags",
        "+faststart",
        "-shortest",
        output,
      ],
      { stdio: ["pipe", "ignore", "ignore"], env: {} },
    );
    let failed = false;
    ff.stdin.on("error", () => {
      failed = true;
    });
    const done = once(ff, "close").then(
      ([status]) => status === 0,
      () => false,
    );
    try {
      for (const shot of shots)
        for (let n = 0; n < shot.frames; n++) {
          if (failed || ff.stdin.destroyed) throw Error("Encoder unavailable");
          const pixels = frame(shot, n);
          if (!ff.stdin.write(pixels)) await once(ff.stdin, "drain");
        }
      ff.stdin.end();
      if (!(await done)) throw Error("Encoding failed");
    } finally {
      if (ff.exitCode === null) ff.kill("SIGKILL");
    }
    await client.send(
      new PutObjectCommand({
        Bucket,
        Key: "reels/" + code + "-" + meta.createdAt + ".mp4",
        Body: createReadStream(output),
        ContentType: "video/mp4",
        CacheControl: "private, no-store",
      }),
    );
    return { complete: true };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
