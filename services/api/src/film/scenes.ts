import { createCanvas, type SKRSContext2D as Context } from "@napi-rs/canvas";
import {
  geoOrthographic,
  geoPath,
  geoInterpolate,
  geoGraticule10,
  geoDistance,
} from "d3-geo";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
import type { Topology } from "topojson-specification";
import type { ResponseBody } from "@ptl/shared";
import { spots } from "@ptl/shared";
import { paintFir } from "./fir";
import {
  dot,
  ease,
  glass,
  gold,
  halo,
  H,
  jewel,
  label,
  line,
  random,
  sky,
  tau,
  text,
  W,
  white,
} from "./art";
import { fps, type Holder, type Shot } from "./timeline";
const atlas = land as unknown as Topology;
const earth = feature(atlas, atlas.objects.land!),
  grid = geoGraticule10();
type Point = [number, number];
const point = (p: Holder): Point => [p.city.lon, p.city.lat];
function route(c: Context, s: Shot, u: number, t: number, paths: Point[][]) {
  const a = point(s.from!),
    b = point(s.who),
    track = geoInterpolate(a, b);
  const q = ease((u - 0.09) / 0.78),
    focus = track(0.39 + 0.22 * q);
  const x = 365,
    y = 359,
    r = 267 + 16 * u;
  const proj = geoOrthographic()
    .translate([x, y])
    .scale(r)
    .rotate([-focus[0], -focus[1]]);
  const path = geoPath(proj, c as unknown as CanvasRenderingContext2D);
  halo(c, x, y, r * 1.36, "#60cce974");
  const g = c.createRadialGradient(x - 83, y - 120, 10, x, y, r);
  g.addColorStop(0, "#467499");
  g.addColorStop(0.74, "#153e61");
  g.addColorStop(1, "#071930");
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = "#afedff";
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  path(earth);
  c.fillStyle = "#3c7b7d";
  c.fill();
  c.strokeStyle = "#85c2bb";
  c.lineWidth = 1;
  c.stroke();
  c.beginPath();
  path(grid);
  c.strokeStyle = "#ebfbff22";
  c.stroke();
  c.beginPath();
  for (let i = 0; i < s.pass - 1; i++)
    path({ type: "LineString", coordinates: paths[i]! });
  c.strokeStyle = "#fed88491";
  c.lineWidth = 2;
  c.stroke();
  const near = geoDistance(a, b) < 0.14;
  const curve = (v: number) => {
    const [x, y] = proj(track(v))!;
    return near
      ? [x + 48 * Math.sin(tau * v), y - 85 * Math.sin(Math.PI * v)]
      : [x, y];
  };
  c.beginPath();
  for (let i = 0; i <= 50; i++) {
    const [px, py] = curve((q * i) / 50);
    c.lineTo(px!, py!);
  }
  c.strokeStyle = gold;
  c.lineWidth = 3.5;
  c.stroke();
  for (const city of [a, b]) {
    const [dx, dy] = proj(city)!;
    dot(c, dx, dy, 5, gold);
    halo(c, dx, dy, 21, "#ffb339c3");
  }
  const [px, py] = curve(q);
  jewel(c, px!, py!, 20, t);
  label(c, "Pass " + String(s.pass).padStart(2, "0"), 942, 232);
  text(c, s.from!.city.name, 942, 320, 55, 480);
  line(c, 942, 344, 942, 390, gold, 1.3);
  dot(c, 942, 391, 3, gold);
  text(c, s.who.city.name, 942, 465, 73, 480, gold);
  text(
    c,
    s.from!.name + "   /   " + s.who.name,
    942,
    525,
    24,
    480,
    white,
    "InterFilm",
  );
}
function portrait(c: Context, p: Holder, u: number, t: number, local: number) {
  const x = 344 + 12 * Math.sin(t * 0.7),
    y = 354 + 8 * Math.cos(t * 0.84);
  const photo = p.photo;
  if (photo) {
    const ratio =
      Math.min(470 / photo.width, 444 / photo.height) * (1 + 0.042 * u);
    const w = photo.width * ratio,
      h = photo.height * ratio;
    c.save();
    c.translate(x, y);
    c.rotate(-0.038 + 0.047 * u);
    c.shadowColor = "#020813bb";
    c.shadowBlur = 30;
    c.shadowOffsetY = 15;
    c.fillStyle = "#ffebcc";
    c.fillRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16);
    c.shadowBlur = 0;
    c.shadowColor = "transparent";
    c.drawImage(photo, -w / 2, -h / 2, w, h);
    c.restore();
    glass(c, p, x + w * 0.45, y + h * 0.43, 52, t);
  } else {
    line(c, x, 0, x, y - 205, gold, 1.2);
    glass(c, p, x, y, 187 + 6 * u, t);
  }
  const cx = 915;
  label(c, p.city.name + "  ·  " + p.city.country, cx, 180);
  text(c, p.name, cx, 278, 86, 545);
  line(c, cx - 85, 309, cx + 85, 309, "#e5bd7c91");
  jewel(c, cx, 309, 10, t);
  const lines: string[] = [];
  c.font = "37px Verse, InterFilm, devanagari, telugu, tamil, bengali";
  let row = "";
  for (const word of (p.wish
    ? "“" + p.wish + "”"
    : p.contributed
      ? "Held the light in " + p.city.name + "."
      : p.city.name
  ).split(/\s+/)) {
    if (row && c.measureText(row + " " + word).width > 520) {
      lines.push(row);
      row = "";
    }
    row += (row ? " " : "") + word;
  }
  if (row) lines.push(row);
  const leading = Math.min(45, 230 / lines.length);
  lines.forEach((s, i) =>
    text(
      c,
      s,
      cx,
      449 + (i - (lines.length - 1) / 2) * leading,
      leading * 0.86,
      530,
      "#ffe6b4",
      "Verse",
    ),
  );
  if (p.voice) {
    const pos = Math.floor((local - 0.16) * 32000);
    for (let i = -22; i <= 22; i++) {
      const at = pos + i * 130;
      let peak = 0;
      for (let j = 0; j < 125; j += 5)
        peak = Math.max(peak, Math.abs(p.voice[at + j] ?? 0));
      const h = 1.5 + Math.min(23, peak / 820);
      line(c, cx + i * 6, 598 - h, cx + i * 6, 598 + h, gold, 2);
    }
  }
}
export function director(
  people: Holder[],
  hops: ResponseBody<"journey">["hops"],
  name: string,
  year: number,
) {
  const screen = createCanvas(W, H),
    c = screen.getContext("2d");
  const prev = createCanvas(W, H),
    prevCtx = prev.getContext("2d");
  const landscape = sky(),
    fir = createCanvas(600, 700),
    bulbs = createCanvas(600, 700);
  paintFir(
    fir as unknown as HTMLCanvasElement,
    bulbs as unknown as HTMLCanvasElement,
    1,
  );
  const city = (id: string) => point(people.find((p) => p.id === id)!);
  const paths = hops.map((h) => [city(h.fromId), city(h.toId)]);
  const rand = random(2308);
  const snow = Array.from(
    { length: 172 },
    () => [rand() * W, rand() * H, rand(), rand() * tau] as const,
  );
  const cities = new Set(people.map((p) => p.city.name)).size;
  function frame(s: Shot, n: number) {
    const t = (s.start + n) / fps,
      u = n / s.frames,
      local = n / fps;
    if (n === 0 && s.start) prevCtx.drawImage(screen, 0, 0);
    const zoom = 1.04 + 0.026 * Math.sin(t * 0.18);
    c.drawImage(
      landscape,
      (W - W * zoom) / 2 + 14 * Math.sin(0.26 * t),
      H - H * zoom,
      W * zoom,
      H * zoom,
    );
    for (const [x, y, z, a] of snow) {
      const px = x + 17 * Math.sin(a + t * 0.42),
        py = (y + t * (13 + z * 45)) % (H + 10);
      dot(c, px, py, 0.46 + z * z * 1.8, "#daecff76");
      if (z > 0.95) halo(c, px, py, 8, "#fff8df4f");
    }
    if (s.kind === "opening") {
      const v = ease(local / 2.5);
      const x = 168 + 472 * v,
        y = 492 - 294 * v - 99 * Math.sin(v * Math.PI);
      jewel(c, x, y, 19 + 73 * v, t);
      c.save();
      c.globalAlpha = ease((local - 1.36) / 1.24);
      label(c, "Christmas  ·  " + year, 640, 335);
      text(c, name, 640, 442, 98, 1080);
      text(c, "A little light between us", 640, 513, 44, 830, gold, "Verse");
      c.restore();
    } else if (s.kind === "crossing") route(c, s, u, t, paths);
    else if (s.kind === "memory") portrait(c, s.who, u, t, local);
    else if (s.kind === "lighting") {
      const v = ease((local - 1.15) / 2.26);
      const k = 1.07 - 0.115 * ease(u);
      c.save();
      c.translate(893, 363);
      c.scale(k, k);
      c.translate(-300, -350);
      c.drawImage(fir, 0, 0);
      c.save();
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = v;
      c.drawImage(bulbs, 0, 0);
      c.restore();
      people.forEach((p, i) => {
        if (!p.contributed) return;
        const [x, y] = spots[i]!;
        glass(c, p, x * 6, y * 7, 27, t);
      });
      jewel(c, 300, 74, 34 + 18 * v, t);
      c.restore();
      label(c, "Together at last", 350, 224);
      text(c, "Merry", 350, 339, 99, 530);
      text(c, "Christmas", 350, 438, 104, 532, gold, "Verse");
      text(
        c,
        cities +
          " " +
          (cities === 1 ? "city" : "cities") +
          "   ·   " +
          hops.length +
          " " +
          (hops.length === 1 ? "pass" : "passes"),
        350,
        519,
        23,
        520,
        white,
        "InterFilm",
      );
      for (let i = 0; i < 80; i++) {
        const a = i * 2.4,
          r = (t * 88 + i * 139) % 390;
        halo(
          c,
          891 + Math.cos(a) * r,
          350 + Math.sin(a) * r,
          5 + 6 * v,
          "#ffcf7068",
        );
      }
    } else {
      jewel(c, 640, 235, 55, t);
      text(c, "Different places. Same Christmas.", 640, 376, 70, 1120);
      label(c, "Pass the Light", 640, 457);
    }
    const blend = Math.min(10, s.frames * 0.28);
    if (s.start && n < blend) {
      c.globalAlpha = 1 - ease(n / blend);
      c.drawImage(prev, 0, 0);
      c.globalAlpha = 1;
    }
    const fade =
      s.kind === "opening"
        ? 1 - ease(local / 0.75)
        : s.kind === "closing"
          ? ease((local - 2.15) / 0.85)
          : 0;
    if (fade) {
      c.globalAlpha = fade;
      c.fillStyle = "#030818";
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
    return screen.data();
  }
  return frame;
}
