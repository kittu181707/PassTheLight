import type { Snapshot } from "@ptl/shared";
import { localState } from "./lib/realtime/reconcile";
export function deriveView(
  s: Snapshot,
  me: string,
  now: number,
  panel?: "route" | "film",
) {
  if (s.circle.status === "lit")
    return now < (s.circle.lightAt ?? 0) ? "countdown" : (panel ?? "lit");
  if (s.circle.startedAt === undefined) return "lobby";
  const mode = localState(s.star, me);
  return mode === "holding" || mode === "incoming" ? mode : "stage";
}
