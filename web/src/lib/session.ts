import { Id } from "@ptl/shared";
import { z } from "zod";
const Session = z
  .object({ code: Id, participantId: Id, token: z.string() })
  .refine(
    (s) =>
      s.token.startsWith(s.participantId + ".") &&
      /^[A-Z2-9]{8}\.[\w-]{43}$/.test(s.token),
  );
export type Session = z.infer<typeof Session>;
const key = (code: string) => "ptl:circle:" + code;
const memory = new Map<string, Session>();
export function save(value: Session) {
  const session = Session.parse(value);
  memory.set(session.code, session);
  try {
    localStorage.setItem(key(session.code), JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}
export function restore(code: string) {
  if (memory.has(code)) return memory.get(code);
  try {
    const s = Session.parse(
      JSON.parse(localStorage.getItem(key(code)) ?? "null"),
    );
    if (s.code === code) return s;
  } catch {
    return undefined;
  }
}
export function forget(code: string) {
  memory.delete(code);
  try {
    localStorage.removeItem(key(code));
  } catch {
    /* session storage is disabled */
  }
}
