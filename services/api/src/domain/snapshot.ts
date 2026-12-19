import { Snapshot, Ornament, type Items } from "@ptl/shared";
import { publicMemory, visible, type Room } from "./circle";
import { signed } from "../lib/media";
export async function memory(o: Items["ornament"]) {
  return Ornament.parse({
    ...publicMemory(o),
    voiceUrl: await signed(o.voiceKey),
    photoUrl: await signed(o.photoKey),
  });
}
export async function snapshot(room: Room) {
  const { meta, star: s, people, ornaments } = room;
  const { name, status, readyAt, lightAt, scheduledFor, isDemo } = meta;
  const { ownerId, version, hop } = s;
  const star = {
    ownerId,
    version,
    hop,
    state: s.state,
    ...(s.state === "held"
      ? { lastTransferId: s.lastTransferId }
      : {
          transferId: s.transferId,
          fromId: s.fromId,
          toId: s.toId,
          spin: s.spin,
          thrownAt: s.thrownAt,
          edge: s.edge,
          hasVoice: s.hasVoice,
        }),
  };
  return Snapshot.parse({
    circle: {
      code: meta.pk.slice(2),
      name,
      status,
      filmStatus: meta.filmStatus,
      startedAt: meta.startedAt,
      readyAt,
      lightAt,
      scheduledFor,
      isDemo,
    },
    star,
    participants: people.sort((a, b) => a.joinedAt - b.joinedAt).map(visible),
    ornaments: await Promise.all(ornaments.map(memory)),
    serverNow: Date.now(),
  });
}
