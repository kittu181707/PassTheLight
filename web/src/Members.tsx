import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { Snapshot } from "@ptl/shared";
export function Members({ data }: { data: Snapshot }) {
  const panel = useRef<HTMLDivElement>(null),
    marker = useRef<HTMLDivElement>(null);
  const { participants: people, star, circle } = data;
  const count = people.filter((p) => p.contributed).length;
  const flying = star.state === "in_flight";
  const lit = circle.status === "lit";
  const name = (id: string) =>
    people.find((p) => p.id === id)?.name ?? "Anyone";
  const label = lit
    ? "Together across cities"
    : flying
      ? name(star.fromId) +
        " → " +
        (star.toId === "ANY" ? "In the air" : name(star.toId))
      : name(star.ownerId) + " holds the light";
  const last = useRef(-1);
  useLayoutEffect(() => {
    const box = panel.current!,
      dot = marker.current!;
    if (star.version < last.current) return;
    const pos = (id: string) => {
      const row = box.querySelector<HTMLElement>('[data-member="' + id + '"]')!;
      return {
        x: row.offsetLeft + row.offsetWidth - 10,
        y: row.offsetTop + row.offsetHeight / 2,
      };
    };
    const draw = (first = false) => {
      const from = pos(star.ownerId);
      let at = from;
      if (flying) {
        if (star.toId === "ANY" || !people.some((p) => p.id === star.toId))
          at = { x: from.x, y: from.y };
        else {
          const to = pos(star.toId);
          at = {
            x: from.x + 0.83 * (to.x - from.x),
            y: from.y + 0.83 * (to.y - from.y),
          };
        }
      }
      const place = (p: typeof at) => "translate(" + p.x + "px," + p.y + "px)";
      if (first && last.current < 0) {
        dot.style.transition = "none";
        dot.style.transform = place(from);
        void dot.offsetWidth;
        dot.style.transition = "";
      }
      dot.style.transform = place(at);
      for (const trail of box.querySelectorAll<HTMLElement>(".trail"))
        trail.style.transform = place(at);
    };
    draw(true);
    last.current = star.version;
    const resize = new ResizeObserver(() => draw());
    resize.observe(box);
    return () => resize.disconnect();
  }, [star, people]);
  return (
    <section data-hud="members" className="members" aria-label="Circle members">
      <div className="progressLine" aria-live="polite">
        <strong data-ellipsis>{label}</strong>
        <span>
          {count} of {people.length} have held the star
        </span>
      </div>
      <div
        className="roster"
        ref={panel}
        data-dense={people.length > 8}
        style={
          {
            "--cols": Math.min(
              10,
              Math.max(
                Math.min(people.length, 4),
                Math.ceil(people.length / 2),
              ),
            ),
          } as CSSProperties
        }
      >
        {people.map((p) => (
          <div
            key={p.id}
            data-member={p.id}
            data-holder={star.ownerId === p.id}
            title={p.name + " · " + p.city.name}
            aria-label={[
              p.name,
              p.city.name,
              p.isHost ? "Host" : "",
              p.contributed ? "Has held the star" : "",
            ].join(" ")}
          >
            <i style={{ background: p.color }} />
            <span>
              <span data-ellipsis className="fullName">
                {p.name}
              </span>
              <span data-ellipsis className="firstName">
                {p.name.split(" ")[0]}
              </span>
              <small>
                {p.city.name}
                {p.city.approximate &&
                  p.city.nearest &&
                  " · near " + p.city.nearest}
              </small>
            </span>
            {p.isHost && <b>Host</b>}
            {p.contributed && <em>✓</em>}
          </div>
        ))}
        <div
          ref={marker}
          className={"marker" + (flying ? " flying" : "")}
          aria-hidden
        >
          <span>★</span>
        </div>
        {[1, 2, 3].map((i) => (
          <i
            aria-hidden
            className="trail"
            key={i}
            style={{ transitionDelay: i * 55 + "ms" }}
          >
            ✦
          </i>
        ))}
      </div>
    </section>
  );
}
