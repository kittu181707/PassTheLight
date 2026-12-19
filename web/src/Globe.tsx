import { useMemo, useEffect, useRef, useState } from "react";
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoCentroid,
  geoPath,
} from "d3-geo";
import land from "./land.json";
import type { Participant, ResponseBody } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import { ChevronLeft, ChevronRight } from "lucide-react";
const dots = land.map(([x, y]): [number, number, number] => {
  const a = (x! * Math.PI) / 180,
    b = (y! * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
});
const grid = geoGraticule10();
type Pair = [number, number];
const point = (p: Participant): Pair => [p.city.lon, p.city.lat];
type Hop = ResponseBody<"journey">["hops"][number];
type Props = {
  participants: Participant[];
  session: Session;
  config: Config;
  count: number;
  close: () => void;
  film: () => void;
};
export default function Globe({
  participants,
  session,
  config,
  count,
  close,
  film,
}: Props) {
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
    let frame = 0,
      previous = performance.now();
    const mid = geoCentroid({
      type: "MultiPoint",
      coordinates: places.map(point),
    });
    const center: Pair = Number.isFinite(mid[0]) ? mid : point(places[0]!);
    const duration = Math.min(2150, 28800 / Math.max(legs.length, 1));
    const views = legs.map((l) => ({
      point: l.track(0.5),
      zoom:
        0.74 /
        Math.max(0.00005, Math.sin(geoDistance(point(l.a), point(l.b)) / 2)),
    }));
    const wide = { point: center, zoom: 1 };
    const projection = geoOrthographic().clipAngle(90);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tau = Math.PI * 2;
    const surfaceLayer = document.createElement("canvas");
    const layer = surfaceLayer.getContext("2d")!;
    let lastView = "";
    function draw(now: number) {
      const dpr = Math.min(devicePixelRatio, 2),
        w = c.clientWidth,
        h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (playing && legs.length)
        cursor.current += Math.min(80, now - previous) / duration;
      previous = now;
      const n = Math.min(legs.length, Math.floor(cursor.current)),
        leg = legs[n];
      if (index !== n) select(n);
      const u = leg
        ? cursor.current - n
        : ((cursor.current - n) * duration) / 1500;
      const f = Math.min(1, u / (leg ? 0.42 : 0.75)),
        t = f * f * (3 - 2 * f);
      const before = views[n - 1] ?? wide,
        after = views[n] ?? wide;
      const at = geoInterpolate(before.point, after.point)(t);
      const focus: Pair = [
        at[0] + offset.current[0],
        Math.max(-89, Math.min(89, at[1] + offset.current[1])),
      ];
      const zoom = Math.exp(
        Math.log(before.zoom) * (1 - t) + Math.log(after.zoom) * t,
      );
      const short = h < 510,
        portrait = w < 600;
      const safeTop = short ? 50 : portrait ? 86 : 78,
        safeBottom = short ? 102 : portrait ? 183 : 170;
      const cx = w / 2,
        cy = (h + safeTop - safeBottom) / 2;
      const radius = Math.min(w * 0.45, (h - safeTop - safeBottom) * 0.46),
        r = radius * zoom;
      c.dataset.scale = r.toFixed(2);
      projection.translate([cx, cy]).rotate([-focus[0], -focus[1]]).scale(r);
      const front = (p: Pair) => geoDistance(p, focus) < Math.PI * 0.5;
      function disk(
        x: number,
        y: number,
        size: number,
        color: string | CanvasGradient,
      ) {
        ctx.beginPath();
        ctx.arc(x, y, size, 0, tau);
        ctx.fillStyle = color;
        ctx.fill();
      }
      function glow(x: number, y: number, size: number, color: string) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, size);
        gr.addColorStop(0, color);
        gr.addColorStop(1, "#ffa84300");
        disk(x, y, size, gr);
      }
      const signature = [w, h, dpr, r, focus[0], focus[1]].join("/");
      if (lastView !== signature) {
        lastView = signature;
        if (
          surfaceLayer.width !== c.width ||
          surfaceLayer.height !== c.height
        ) {
          surfaceLayer.width = c.width;
          surfaceLayer.height = c.height;
        }
        layer.setTransform(dpr, 0, 0, dpr, 0, 0);
        layer.clearRect(0, 0, w, h);
        function seaDisk(
          x: number,
          y: number,
          size: number,
          color: CanvasGradient,
        ) {
          layer.beginPath();
          layer.arc(x, y, size, 0, tau);
          layer.fillStyle = color;
          layer.fill();
        }
        const surface = Math.min(r, Math.max(w, h) * 1.6);
        if (r < Math.max(w, h) * 1.5) {
          const rim = layer.createRadialGradient(
            cx,
            cy,
            r * 0.96,
            cx,
            cy,
            r * 1.19,
          );
          rim.addColorStop(0, "#92e6ffbe");
          rim.addColorStop(0.2, "#68ccff6b");
          rim.addColorStop(1, "#529dff00");
          seaDisk(cx, cy, r * 1.19, rim);
        }
        const sea = layer.createRadialGradient(
          cx - surface * 0.42,
          cy - surface * 0.56,
          0,
          cx,
          cy,
          surface,
        );
        sea.addColorStop(0, "#215372");
        sea.addColorStop(0.62, "#0b2a4a");
        sea.addColorStop(0.96, "#06142d");
        sea.addColorStop(1, "#143957");
        seaDisk(cx, cy, surface, sea);
        layer.save();
        layer.clip();
        const alpha = Math.max(0, Math.min(1, (9 - zoom) / 5));
        layer.lineWidth = 0.5;
        layer.strokeStyle = "#abebff26";
        layer.beginPath();
        if (zoom < 8) {
          geoPath(projection, layer)(grid);
        } else {
          const spacing = radius * 0.28;
          for (let i = -10; i <= 10; i++) {
            layer.moveTo(cx + i * spacing, 0);
            layer.lineTo(cx + i * spacing, h);
            layer.moveTo(0, cy + i * spacing);
            layer.lineTo(w, cy + i * spacing);
          }
        }
        layer.stroke();
        if (alpha > 0) {
          layer.globalAlpha = alpha;
          layer.fillStyle = "#73c4c5";
          const size = Math.min(2.7, Math.max(1, r * 0.0065));
          layer.beginPath();
          const lat = (focus[1] * Math.PI) / 180,
            lon = (focus[0] * Math.PI) / 180,
            sl = Math.sin(lat),
            cl = Math.cos(lat),
            so = Math.sin(lon),
            co = Math.cos(lon);
          for (const [a, b, z] of dots) {
            const depth = a * co + b * so;
            if (depth * cl + z * sl <= 0) continue;
            const x = cx + r * (b * co - a * so),
              y = cy - r * (z * cl - depth * sl);
            if (x < 0 || x > w || y < 0 || y > h) continue;
            layer.moveTo(x + size, y);
            layer.arc(x, y, size, 0, tau);
          }
          layer.fill();
        }
        layer.restore();
        if (zoom < 5) {
          const line = layer.createLinearGradient(
            cx - r,
            cy - r,
            cx + r,
            cy + r,
          );
          line.addColorStop(0, "#9ceaff");
          line.addColorStop(0.6, "#57bcee88");
          line.addColorStop(1, "#ffe7a0");
          layer.strokeStyle = line;
          layer.lineWidth = 1.4;
          layer.beginPath();
          layer.arc(cx, cy, r, 0, tau);
          layer.stroke();
        }
      }
      ctx.drawImage(surfaceLayer, 0, 0, w, h);
      const progress = Math.min(1, Math.max(0, (u - 0.32) / 0.58)),
        seen = new Set<string>();
      for (let i = 0; i <= n && i < legs.length; i++) {
        const l = legs[i]!,
          active = i === n;
        seen.add(String(point(l.a)));
        if (!active || progress === 1) seen.add(String(point(l.b)));
        const curve = (v: number): Pair | null => {
          const p = l.track(v);
          if (!front(p)) return null;
          const [x, y] = projection(p)!;
          const lift = Math.sin(v * Math.PI);
          return [
            x + (x - cx) * lift * 0.09,
            y + (y - cy) * lift * 0.09 - lift * radius * 0.14,
          ];
        };
        const end = active ? progress : 1;
        ctx.beginPath();
        let pen = false;
        for (let j = 0; j <= 72; j++) {
          const p = curve((end * j) / 72);
          if (!p) {
            pen = false;
            continue;
          }
          if (pen) ctx.lineTo(...p);
          else ctx.moveTo(...p);
          pen = true;
        }
        ctx.globalAlpha = active ? 1 : 0.55;
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#ffb23833";
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#ffdf90";
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (active && end > 0 && end < 1) {
          for (let k = 10; k >= 0; k--) {
            const p = curve(Math.max(0, end - k * 0.009));
            if (p) disk(...p, 3 - k * 0.23, "#fff3c8aa");
          }
          const head = curve(end);
          if (head) {
            glow(...head, 17, "#ffc45c");
            disk(...head, 3.3, "white");
          }
        }
      }
      const boxes: number[][] = [];
      ctx.font = "500 12px Inter,sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const p of new Set([...(leg ? [leg.b, leg.a] : []), ...places])) {
        if (!front(point(p))) continue;
        const [x, y] = projection(point(p))!;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        const reached = !leg || seen.has(String(point(p)));
        if (reached) {
          glow(x, y, 24, "#ffc360bd");
          for (let k = 0; k < 2; k++) {
            const v = still ? 0.4 : (now / 2300 + k * 0.5) % 1;
            ctx.strokeStyle = "rgba(255,213,117," + (1 - v) * 0.7 + ")";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, 6 + v * 17, 0, tau);
            ctx.stroke();
          }
        }
        disk(x, y, reached ? 5 : 3, reached ? "#ffe192" : "#a5b7c7");
        const width = Math.min(
          w * 0.58,
          ctx.measureText(p.city.name).width + 18,
        );
        for (const [dx, dy] of [
          [0, -27],
          [0, 27],
          [width / 2 + 15, 0],
          [-width / 2 - 15, 0],
          [0, -55],
          [0, 55],
        ] as Pair[]) {
          const left = Math.max(6, Math.min(w - width - 6, x + dx - width / 2)),
            top = y + dy - 12;
          if (
            top < safeTop - 10 ||
            top + 24 > h - safeBottom + 9 ||
            boxes.some(
              ([a, b, d]) =>
                left < a! + d! + 3 &&
                left + width + 3 > a! &&
                Math.abs(top - b!) < 26,
            )
          )
            continue;
          boxes.push([left, top, width]);
          ctx.beginPath();
          ctx.roundRect(left, top, width, 24, 12);
          ctx.fillStyle = "#05132ded";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#bed7ef4d";
          ctx.stroke();
          ctx.fillStyle = reached ? "#ffe4a5" : "#b9cfe1";
          ctx.fillText(p.city.name, left + width / 2, top + 12, width - 12);
          break;
        }
      }
      if (playing && n === legs.length && legs.length && u >= 0.75) play(false);
      if (!still || playing) frame = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    observer.observe(c);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [route, playing, index, drag]);
  const overview = index >= legs.length && !playing;
  function seek(i: number, run = false) {
    cursor.current =
      i >= legs.length ? Infinity : Math.max(0, i) + (run ? 0 : 0.96);
    select(i);
    offset.current = [0, 0];
    play(run);
    redraw((d) => d + 1);
  }
  return (
    <section className="world">
      <canvas
        ref={canvas}
        aria-label="Rotate the globe"
        onPointerDown={(e) => {
          dragging.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
          play(false);
        }}
        onLostPointerCapture={() => (dragging.current = null)}
        onPointerMove={(e) => {
          if (!dragging.current) return;
          const k = 62 / Number(canvas.current?.dataset.scale || 200);
          offset.current[0] += (dragging.current[0] - e.clientX) * k;
          offset.current[1] += (e.clientY - dragging.current[1]) * k;
          dragging.current = [e.clientX, e.clientY];
          redraw((d) => d + 1);
        }}
      />
      <div className="atlasHead" data-hud="route title">
        <h2>Our light’s journey</h2>
        <span>
          {hops.length} {hops.length === 1 ? "hop" : "hops"} ·{" "}
          {route.km.toLocaleString()} km · {places.length}{" "}
          {places.length === 1 ? "city" : "cities"}
        </span>
      </div>
      <div data-hud="timeline" className="routeInfo">
        {failed ? (
          <button onClick={() => bump(retry + 1)}>Reload journey</button>
        ) : !hops.length && count ? (
          <p>Finding the route…</p>
        ) : (
          <>
            <p data-ellipsis>
              {current
                ? current.a.city.name + " → " + current.b.city.name
                : "Different places. Same Christmas."}
            </p>
            <div className="timeline">
              {legs.map((l, i) => (
                <span key={i} data-ellipsis data-past={i <= index}>
                  {l.b.city.name}
                </span>
              ))}
            </div>
            <div className="mapControls">
              <button
                aria-label="Previous pass"
                disabled={index === 0}
                onClick={() => seek(Math.min(legs.length, index) - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                onClick={() => {
                  if (playing) play(false);
                  else if (index >= legs.length) seek(0, true);
                  else {
                    offset.current = [0, 0];
                    play(true);
                  }
                }}
              >
                {playing ? "Pause" : overview ? "Replay" : "Resume"}
              </button>
              <button
                aria-label="Next pass"
                disabled={index >= legs.length}
                onClick={() => seek(index + 1)}
              >
                <ChevronRight />
              </button>
              <button onClick={() => seek(legs.length)}>Overview</button>
            </div>
            {overview && (
              <div className="routeEnd">
                <button onClick={film}>Watch our film</button>
                <button onClick={close}>Back to the tree</button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
