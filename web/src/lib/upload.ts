import type { RequestBody } from "@ptl/shared";
import type { Session } from "./session";
import { request, type Config } from "./api";
export async function sendMedia(
  config: Config,
  session: Session,
  description: RequestBody<"uploads">,
  file: Blob,
  controller: AbortController,
) {
  const { url, fields, key } = await request(config, "uploads", description, {
    session,
    signal: controller.signal,
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("file", file, key.split("/").pop());
  const timeout = window.setTimeout(() => controller.abort(), 25000);
  try {
    const result = await fetch(url, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    if (!result.ok) throw Error();
    return key;
  } finally {
    clearTimeout(timeout);
  }
}
export async function photograph(file: File) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) throw Error();
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.81, 0.72, 0.6, 0.46]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob?.size && blob.size <= 1500000) return blob;
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}
