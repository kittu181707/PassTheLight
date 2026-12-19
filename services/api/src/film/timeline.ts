import type { Image } from "@napi-rs/canvas";
import type { Participant, ResponseBody } from "@ptl/shared";
export const fps = 24,
  rate = 32000;
export type Holder = Participant & {
  photo?: Image;
  voice?: Int16Array;
  wish?: string;
};
export type Shot = {
  kind: "opening" | "crossing" | "memory" | "lighting" | "closing";
  who: Holder;
  from?: Holder;
  start: number;
  frames: number;
  pass: number;
};
export function storyboard(
  people: Holder[],
  hops: ResponseBody<"journey">["hops"],
) {
  const host = people.find((p) => p.isHost)!;
  const cast = new Map(people.map((p) => [p.id, p]));
  const shots: Shot[] = [];
  let start = 0;
  function add(
    kind: Shot["kind"],
    seconds: number,
    who = host,
    pass = 0,
    from?: Holder,
  ) {
    const frames = Math.ceil(seconds * fps);
    shots.push({ kind, who, from, pass, start, frames });
    start += frames;
  }

  add("opening", 3.5);
  const arrived = new Set([host.id]);
  const included = hops.map((h, i) => {
    const show =
      hops.length <= 12 || !arrived.has(h.toId) || i === hops.length - 1;
    arrived.add(h.toId);
    return show;
  });
  const crossings = included.filter(Boolean).length;
  const seconds = Math.max(1.2, Math.min(4, 14 / people.length));
  const seen = new Set<string>();
  function portrait(p: Holder) {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    add("memory", seconds, p);
  }
  portrait(host);
  for (const [i, h] of hops.entries()) {
    const from = cast.get(h.fromId),
      to = cast.get(h.toId);
    if (!from || !to) throw Error("Incomplete route");
    if (included[i]) add("crossing", 7 / crossings, to, i + 1, from);
    portrait(to);
  }
  people.forEach(portrait);
  add("lighting", Math.max(4, 27 - start / fps));
  add("closing", 3);
  return shots;
}
