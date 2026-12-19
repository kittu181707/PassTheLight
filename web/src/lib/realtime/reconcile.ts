import type { Envelope, Snapshot, Star } from "@ptl/shared";
export function localState(star: Star, pid: string) {
  if (star.state === "held")
    return star.ownerId === pid ? "holding" : "watching";
  if (star.fromId === pid) return "outgoing";
  return star.toId === pid || star.toId === "ANY" ? "incoming" : "watching";
}
export function reconcile(
  s: Snapshot,
  e: Envelope,
): { state: Snapshot; refresh: boolean } {
  const ignore = { state: s, refresh: false },
    reload = { state: s, refresh: true };
  if (e.circle !== s.circle.code) return ignore;
  if ("version" in e) {
    if (e.version <= s.star.version) return ignore;
    if (e.version !== s.star.version + 1) return reload;
  }
  switch (e.type) {
    case "circle.begun":
      if (s.circle.startedAt !== undefined || s.circle.status === "lit")
        return ignore;
      return {
        state: { ...s, circle: { ...s.circle, startedAt: e.data.startedAt } },
        refresh: false,
      };
    case "participant.joined":
      if (s.participants.some((p) => p.id === e.data.id)) return ignore;
      return {
        state: {
          ...s,
          participants: [...s.participants, e.data],
          circle: { ...s.circle, readyAt: undefined },
        },
        refresh: true,
      };
    case "ornament.added":
      return {
        state: {
          ...s,
          ornaments: [
            ...s.ornaments.filter((o) => o.pid !== e.data.pid),
            e.data,
          ],
        },
        refresh: true,
      };
    case "star.thrown":
      return {
        state: {
          ...s,
          star: {
            state: "in_flight",
            ...e.data,
            thrownAt: e.at,
            ownerId: e.data.fromId,
            version: e.version,
            hop: s.star.hop,
          },
        },
        refresh: false,
      };
    case "star.caught":
      return {
        state: {
          ...s,
          participants: s.participants.map((p) =>
            p.id === e.data.toId ? { ...p, contributed: true } : p,
          ),
          star: {
            state: "held",
            ownerId: e.data.toId,
            version: e.version,
            hop: e.data.hop,
            lastTransferId: e.data.transferId,
          },
        },
        refresh: true,
      };
    case "star.recalled":
      return {
        state: {
          ...s,
          star: {
            state: "held",
            ownerId: e.data.ownerId,
            version: e.version,
            hop: s.star.hop,
          },
        },
        refresh: false,
      };
    case "film.started":
    case "film.ready":
    case "film.failed":
      return reload;
    case "tree.scheduled":
      return {
        state: {
          ...s,
          circle: {
            ...s.circle,
            status: "lit",
            scheduledFor: e.data.scheduledFor,
          },
        },
        refresh: false,
      };
    case "tree.countdown":
      return {
        state: {
          ...s,
          circle: { ...s.circle, status: "lit", lightAt: e.data.lightAt },
        },
        refresh: false,
      };
    default:
      return reload;
  }
}
