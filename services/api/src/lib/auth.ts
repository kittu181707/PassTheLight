import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { Id } from "@ptl/shared";
export function id() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(8), (n) => alphabet[n & 31]).join("");
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function session() {
  const participantId = id(),
    secret = randomBytes(32).toString("base64url");
  return {
    participantId,
    token: participantId + "." + secret,
    tokenHash: hash(secret),
  };
}
export function authenticate(
  header: string | undefined,
  lookup: (pid: string) => string | undefined,
) {
  const parts = /^Bearer ([A-Z2-9]{8})\.([\w-]{43})$/i.exec(header ?? "");
  if (!parts || !Id.safeParse(parts[1]).success) return;
  const pid = parts[1]!,
    stored = lookup(pid);
  if (
    stored &&
    timingSafeEqual(Buffer.from(stored), Buffer.from(hash(parts[2]!)))
  )
    return pid;
}
