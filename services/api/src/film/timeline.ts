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
  add("opening", 5.5);
  const seen = new Set<string>();
  function portrait(p: Holder) {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    add(
      "memory",
      Math.max(
        5.5,
        3 + (p.wish?.length ?? 0) / 17,
        2.1 + (p.voice?.length ?? 0) / rate,
      ),
      p,
    );
  }
  portrait(host);
  for (const [i, h] of hops.entries()) {
    const to = cast.get(h.toId)!,
      from = cast.get(h.fromId)!;
    if (!from || !to) throw Error("Incomplete route");
    // Keep every first arrival and the final handoff. Repeated trips on
    // very long routes are represented by the full illuminated trail.
    if (hops.length <= 14 || !seen.has(to.id) || i === hops.length - 1)
      add("crossing", hops.length > 8 ? 2.35 : 3.5, to, i + 1, from);
    portrait(to);
  }
  people.forEach(portrait);
  add("lighting", 8.5);
  add("closing", 5);
  return shots;
}
