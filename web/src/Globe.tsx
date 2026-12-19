import { useEffect, useRef, useState } from "react";
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
} from "d3-geo";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
import type { Topology } from "topojson-specification";
import type { Participant, ResponseBody } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import { ChevronLeft, ChevronRight } from "lucide-react";
const topology = land as unknown as Topology;
const continents = feature(topology, topology.objects.land!);
const grid = geoGraticule10();
type Pair = [number, number];
const point = (p: Participant): Pair => [p.city.lon, p.city.lat];
type Hop = ResponseBody<"journey">["hops"][number];
type Props = {
  participants: Participant[];
  session: Session;
  config: Config;
  count: number;
};
export default function Globe({ participants, session, config, count }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hops, setHops] = useState<Hop[]>([]),
    [selected, select] = useState(-1),
    [failed, fail] = useState(false),
    [retry, bump] = useState(0);
  const [rotation, rotate] = useState<Pair>([0, 0]);
  const dragging = useRef<Pair | null>(null);
  const index = selected < 0 ? hops.length - 1 : selected;
  const hop = hops[index];
  const person = (id?: string) => participants.find((p) => p.id === id);
  const from = person(hop?.fromId),
    to = person(hop?.toId);
  useEffect(() => {
    if (!count) return;
    const ctrl = new AbortController();
    fail(false);
    void request(config, "journey", {}, { session, signal: ctrl.signal })
      .then((result) => {
        if (!ctrl.signal.aborted) {
          setHops(result.hops);
          select(-1);
          rotate([0, 0]);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [config, count, session.code, session.participantId, retry]);
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext("2d")!;
    const cache = document.createElement("canvas");
    cache.width = cache.height = 840;
    const b = cache.getContext("2d")!;
    const track = from && to ? geoInterpolate(point(from), point(to)) : null;
    const focus = track ? track(0.5) : point(participants[0]!);
    const center: Pair = [
      focus[0] + rotation[0],
      Math.max(-88, Math.min(88, focus[1] + rotation[1])),
    ];
    const projection = geoOrthographic()
      .scale(370)
      .translate([420, 420])
      .rotate([-center[0], -center[1]]);
    const path = geoPath(projection, b);
    const sea = b.createRadialGradient(315, 254, 10, 420, 420, 380);
    sea.addColorStop(0, "#245480");
    sea.addColorStop(0.8, "#0a2344");
    sea.addColorStop(1, "#07152e");
    b.beginPath();
    b.arc(420, 420, 370, 0, 2 * Math.PI);
    b.fillStyle = sea;
    b.shadowBlur = 36;
    b.shadowColor = "#70eaff99";
    b.fill();
    b.shadowBlur = 0;
    b.strokeStyle = "#a2e4ff";
    b.lineWidth = 2;
    b.stroke();
    b.beginPath();
    path(continents);
    b.fillStyle = "#326478";
    b.fill();
    b.strokeStyle = "#8cbccaa0";
    b.lineWidth = 1;
    b.stroke();
    b.beginPath();
    path(grid);
    b.strokeStyle = "#b8daff24";
    b.stroke();
    for (const [i, h] of hops.entries()) {
      const a = person(h.fromId),
        z = person(h.toId);
      if (!a || !z) continue;
      b.beginPath();
      path({ type: "LineString", coordinates: [point(a), point(z)] });
      b.strokeStyle = i === index ? "#ffdf97" : "#aad7ed8c";
      b.lineWidth = i === index ? 4 : 2;
      b.stroke();
    }
    function light(
      context: CanvasRenderingContext2D,
      p: Pair,
      color: string,
      r: number,
    ) {
      if (geoDistance(center, p) > Math.PI / 2) return;
      const [x, y] = projection(p)!;
      context.shadowColor = color;
      context.shadowBlur = r * 2;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      context.shadowBlur = 0;
    }
    participants.forEach((p) => light(b, point(p), p.color, 7));
    let frame = 0;
    const start = performance.now(),
      still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function draw(now: number) {
      ctx.clearRect(0, 0, 840, 840);
      ctx.drawImage(cache, 0, 0);
      if (!track) return;
      const u = still ? 1 : Math.min(1, (now - start) / 2150);
      light(ctx, track(u), "#ffcc64", 12);
      light(ctx, track(u), "#fffceb", 6);
      if (u < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [from, to, rotation, participants, hops, index]);
  function turn(dx: number, dy: number) {
    rotate(([x, y]) => [x + dx, y + dy]);
  }
  function choose(i: number) {
    select(i);
    rotate([0, 0]);
  }
  return (
    <div className="world">
      <h1>Where the light went</h1>
      <canvas
        ref={canvas}
        width="840"
        height="840"
        tabIndex={0}
        aria-label="Journey globe. Drag or use arrow keys to rotate."
        onKeyDown={(e) => {
          const dir: Record<string, Pair> = {
            ArrowLeft: [-15, 0],
            ArrowRight: [15, 0],
            ArrowUp: [0, 10],
            ArrowDown: [0, -10],
          };
          if (dir[e.key]) {
            e.preventDefault();
            turn(...dir[e.key]!);
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = [e.clientX, e.clientY];
        }}
        onLostPointerCapture={() => (dragging.current = null)}
        onPointerMove={(e) => {
          const prev = dragging.current;
          if (prev) {
            turn((prev[0] - e.clientX) * 0.42, (e.clientY - prev[1]) * 0.38);
            dragging.current = [e.clientX, e.clientY];
          }
        }}
      />
      {failed ? (
        <button onClick={() => bump((n) => n + 1)}>Reload journey</button>
      ) : hop && from && to ? (
        <>
          <div className="mapControls">
            <button
              aria-label="Previous pass"
              disabled={index === 0}
              onClick={() => choose(index - 1)}
            >
              <ChevronLeft />
            </button>
            <button onClick={() => choose(index)}>
              Pass {index + 1} of {hops.length} · Replay
            </button>
            <button
              aria-label="Next pass"
              disabled={index === hops.length - 1}
              onClick={() => choose(index + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <h2>
            {from.city.name} → {to.city.name}
          </h2>
          <p>
            {from.name} → {to.name} ·{" "}
            {Math.round(
              geoDistance(point(from), point(to)) * 6371,
            ).toLocaleString()}{" "}
            km
          </p>
          <small>{new Date(hop.at).toLocaleString()}</small>
        </>
      ) : (
        <p>
          {count ? "Finding the route…" : "The first catch will draw a path."}
        </p>
      )}
    </div>
  );
}
