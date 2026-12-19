import { useMemo, useEffect, useRef, useState } from "react";
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoAzimuthalEquidistant,
  geoCentroid,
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
    [failed, fail] = useState(false),
    [retry, bump] = useState(0);
  const [playing, play] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [index, select] = useState(playing ? 0 : Infinity);
  const dragging = useRef<Pair | null>(null);
  const cursor = useRef(playing ? 0 : Infinity),
    offset = useRef<Pair>([0, 0]);
  const [drag, redraw] = useState(0);
  const route = useMemo(() => {
    const person = (id: string) => participants.find((p) => p.id === id);
    const pairs = new Set<string>(),
      legs: {
        a: Participant;
        b: Participant;
        track: ReturnType<typeof geoInterpolate>;
      }[] = [];
    const places = new Map<string, Participant>();
    let km = 0;
    for (const h of hops) {
      const a = person(h.fromId),
        b = person(h.toId);
      if (!a || !b) continue;
      const key = [String(point(a)), String(point(b))].sort().join(":");
      places.set(String(point(a)), a);
      places.set(String(point(b)), b);
      km += geoDistance(point(a), point(b)) * 6371;
      if (hops.length > 12 && pairs.has(key)) continue;
      pairs.add(key);
      legs.push({ a, b, track: geoInterpolate(point(a), point(b)) });
    }
    if (!legs.length)
      places.set(String(point(participants[0]!)), participants[0]!);
    return { legs, km: Math.round(km), places: [...places.values()] };
  }, [hops, participants]);
  const { legs, places } = route;
  const current = legs[index];
  useEffect(() => {
    if (!count) return;
    const ctrl = new AbortController();
    fail(false);
    void request(config, "journey", {}, { session, signal: ctrl.signal })
      .then((result) => {
        if (!ctrl.signal.aborted) {
          setHops(result.hops);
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
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const center = geoCentroid({
      type: "MultiPoint",
      coordinates: places.map(point),
    });
    const focus: Pair = Number.isFinite(center[0]) ? center : point(places[0]!);
    const wide = {
      focus,
      scale:
        290 /
        Math.max(1.05, ...places.map((p) => geoDistance(focus, point(p)))),
    };
    const views = legs.map((l) => ({
      focus: l.track(0.5),
      scale: 300 / Math.max(0.0006, geoDistance(point(l.a), point(l.b)) / 2),
    }));
    const duration = Math.min(2150, 29000 / Math.max(1, legs.length));
    const sea = ctx.createRadialGradient(300, 220, 0, 420, 420, 400);
    sea.addColorStop(0, "#245480");
    sea.addColorStop(1, "#061932");
    let frame = 0,
      previous = performance.now();
    function draw(t: number) {
      if (playing && legs.length) cursor.current += (t - previous) / duration;
      previous = t;
      const n = Math.min(legs.length, Math.floor(cursor.current)),
        leg = legs[n];
      if (index !== n) select(n);
      const u = Math.min(1, cursor.current - n);
      const fraction = still ? 1 : Math.min(1, u / (leg ? 0.34 : 0.43));
      const ease = fraction * fraction * (3 - 2 * fraction);
      const before = views[n - 1] ?? wide,
        after = views[n] ?? wide;
      const middle = geoInterpolate(before.focus, after.focus)(ease);
      const scale = Math.exp(
        Math.log(before.scale) * (1 - ease) + Math.log(after.scale) * ease,
      );
      const projection = geoAzimuthalEquidistant()
        .translate([420, 420])
        .scale(scale)
        .rotate([
          -middle[0] - offset.current[0],
          -Math.max(-90, Math.min(90, middle[1] + offset.current[1])),
        ])
        .clipExtent([
          [0, 0],
          [840, 840],
        ])
        .precision(1.4);
      c.dataset.scale = scale.toFixed(2);
      ctx.clearRect(0, 0, 840, 840);
      ctx.save();
      ctx.beginPath();
      ctx.arc(420, 420, 396, 0, Math.PI * 2);
      ctx.fillStyle = sea;
      ctx.fill();
      ctx.strokeStyle = "#9ceeff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.clip();
      const path = geoPath(projection, ctx);
      ctx.beginPath();
      path(continents);
      ctx.fillStyle = "#28647a";
      ctx.fill();
      ctx.strokeStyle = "#86cbd5";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      path(grid);
      ctx.strokeStyle = "#c2eaff20";
      ctx.stroke();
      const progress = still ? 1 : Math.min(1, Math.max(0, (u - 0.32) / 0.56));
      const marked = new Map<string, Participant>();
      function dot([x, y]: Pair, r: number, color: string) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
      for (let i = 0; i <= n && i < legs.length; i++) {
        const l = legs[i]!,
          active = i === n;
        marked.set(String(point(l.a)), l.a);
        if (!active || progress === 1) marked.set(String(point(l.b)), l.b);
        const end = l.track(active ? progress : 1);
        ctx.beginPath();
        path({ type: "LineString", coordinates: [point(l.a), end] });
        ctx.strokeStyle = active ? "#ffdf91" : "#faca87aa";
        ctx.lineWidth = active ? 5 : 3;
        ctx.shadowBlur = active ? 18 : 0;
        ctx.shadowColor = "#ffaf43";
        ctx.stroke();
        if (active) dot(projection(end)!, 11, "#fffad2");
        ctx.shadowBlur = 0;
      }
      if (!legs.length) marked.set("host", places[0]!);
      ctx.restore();
      const labels: Pair[] = [];
      ctx.font = "600 24px sans-serif";
      ctx.textAlign = "center";
      for (const p of marked.values()) {
        const [x, y] = projection(point(p))!;
        if (Math.hypot(x - 420, y - 420) > 397) continue;
        dot([x, y], 8, "#ffdc89");
        ctx.beginPath();
        ctx.arc(x, y, still ? 14 : 16 + 6 * Math.sin(t / 185), 0, 2 * Math.PI);
        ctx.strokeStyle = "#ffda9188";
        ctx.lineWidth = 3;
        ctx.stroke();
        const left = Math.max(122, Math.min(718, x));
        for (let i = 0; i < 48; i++) {
          const top = y - 28 + Math.ceil(i / 2) * (i % 2 ? 38 : -38);
          if (
            top < 28 ||
            top > 826 ||
            labels.some(
              ([a, b]) => Math.abs(left - a) < 238 && Math.abs(top - b) < 35,
            )
          )
            continue;
          labels.push([left, top]);
          ctx.lineWidth = 7;
          ctx.strokeStyle = "#06172a";
          ctx.strokeText(p.city.name, left, top, 225);
          ctx.fillStyle = "#fff3ce";
          ctx.fillText(p.city.name, left, top, 225);
          break;
        }
      }
      if (playing && legs.length && cursor.current < legs.length + 0.46)
        frame = requestAnimationFrame(draw);
      else if (playing && legs.length) play(false);
    }
    draw(previous);
    return () => cancelAnimationFrame(frame);
  }, [legs, places, playing, drag, index]);
  function turn(dx: number, dy: number) {
    play(false);
    const k = 370 / Number(canvas.current?.dataset.scale || 370);
    offset.current = [offset.current[0] + dx * k, offset.current[1] + dy * k];
    redraw((n) => n + 1);
  }
  function choose(i: number, run = false) {
    offset.current = [0, 0];
    cursor.current = i + (run ? 0 : 0.95);
    select(i);
    play(run);
    redraw((n) => n + 1);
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
      <div className="routeInfo">
        {failed ? (
          <button onClick={() => bump((n) => n + 1)}>Reload journey</button>
        ) : count && !hops.length ? (
          <p>Finding the route…</p>
        ) : (
          <>
            <h2>
              {current
                ? current.a.city.name + " → " + current.b.city.name
                : "Our journey"}
            </h2>
            <p>
              {hops.length} hops · {route.km.toLocaleString()} km ·{" "}
              {places.length} {places.length === 1 ? "city" : "cities"}
            </p>
            {legs.length > 0 && (
              <div className="mapControls">
                <button onClick={() => choose(0, true)}>Replay</button>
                <button
                  aria-label="Previous pass"
                  disabled={index === 0}
                  onClick={() => choose(Math.min(index, legs.length) - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  onClick={() => {
                    if (playing) play(false);
                    else if (!current) choose(0, true);
                    else {
                      offset.current = [0, 0];
                      play(true);
                    }
                  }}
                >
                  {playing ? "Pause" : "Resume"}
                </button>
                <button
                  aria-label="Next pass"
                  disabled={!current}
                  onClick={() => choose(index + 1)}
                >
                  <ChevronRight />
                </button>
                <button onClick={() => choose(legs.length)}>Overview</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
