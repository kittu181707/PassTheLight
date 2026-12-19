import { createCanvas, type SKRSContext2D as Context } from "@napi-rs/canvas";
import type { Holder } from "./timeline";
export const W = 1280,
  H = 720,
  gold = "#ffda8d",
  white = "#fff6e3",
  tau = 2 * Math.PI;
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function ease(n: number) {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
}
export function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
export function dot(
  c: Context,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}
export function halo(
  c: Context,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
export function line(
  c: Context,
  x: number,
  y: number,
  u: number,
  v: number,
  color: string,
  width = 1,
) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function triangle(
  c: Context,
  fill: string,
  x: number,
  y: number,
  a: number,
  b: number,
  m: number,
  n: number,
) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.lineTo(m, n);
  c.closePath();
  c.fill();
}
export function text(
  c: Context,
  s: string,
  x: number,
  y: number,
  size: number,
  width: number,
  color = white,
  font = "Title",
) {
  c.font =
    size + "px " + font + ", InterFilm, devanagari, telugu, tamil, bengali";
  c.fillStyle = color;
  c.textAlign = "center";
  c.fillText(s, x, y, width);
}
export function label(
  c: Context,
  s: string,
  x: number,
  y: number,
  width = 480,
) {
  c.save();
  c.letterSpacing = "3px";
  text(c, s.toUpperCase(), x, y, 17, width, gold, "InterFilm");
  c.restore();
}
export function sky() {
  const out = createCanvas(W, H),
    c = out.getContext("2d"),
    rand = random(509);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#020818");
  g.addColorStop(0.59, "#102f50");
  g.addColorStop(0.86, "#916778");
  g.addColorStop(1, "#e6b682");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  halo(c, 750, 280, 540, "#29679460");
  for (let i = 0; i < 1100; i++) {
    const x = rand() * W,
      y = rand() * 560,
      r = 0.18 + rand() ** 5 * 1.3;
    dot(c, x, y, r, "#e5f5ff95");
    if (r > 1.35) halo(c, x, y, 8, "#bddeff6d");
  }
  for (let i = 0; i < W; i += 2) {
    const y = 205 + 80 * Math.sin(i * 0.005) + 25 * Math.sin(i * 0.011);
    const band = c.createLinearGradient(i, y - 170, i, y + 90);
    band.addColorStop(0, "#4777bb00");
    band.addColorStop(0.58, "#4af2be08");
    band.addColorStop(0.9, "#5ee7ca11");
    band.addColorStop(1, "#5ee7ca00");
    c.fillStyle = band;
    c.fillRect(i, y - 170, 2, 260);
  }
  for (let layer = 0; layer < 4; layer++) {
    const tone = ["#283d5b", "#182f4c", "#102640", "#091d37"][layer]!;
    for (let x = 0; x < W; x += 2) {
      const y =
        547 +
        layer * 32 -
        82 * Math.abs(x / 640 - 1) +
        27 * Math.sin(x * 0.011 + layer) +
        7 * Math.sin(x * 0.06) +
        rand() * 4;
      c.fillStyle = tone;
      c.fillRect(x, y, 2, H - y);
      if (layer >= 2 && rand() < 0.29) {
        const h = rand() ** 2 * 50 + 10;
        triangle(c, tone, x - h * 0.21, y + 5, x, y - h, x + h * 0.21, y + 5);
      }
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = rand() * W,
      y = 605 + rand() * 66,
      r = 6 + rand() * 15;
    c.fillStyle = "#101a2e";
    c.fillRect(x - r, y - r, 2 * r, r);
    triangle(
      c,
      "#b1cde3",
      x - r * 1.34,
      y - r,
      x,
      y - r * 1.98,
      x + r * 1.34,
      y - r,
    );
    triangle(c, "#182842", x - r, y - r, x, y - r * 1.77, x + r, y - r);
    for (const dir of [-1, 1]) {
      const u = x + dir * r * 0.45;
      halo(c, u, y - r * 0.48, r * 1.1, "#ffa23975");
      c.fillStyle = "#ffdf92";
      c.fillRect(u - 1, y - r * 0.67, r * 0.2, r * 0.38);
    }
  }
  for (let x = 0; x < W; x++) {
    c.fillStyle = "#213954";
    c.fillRect(x, 670 + 16 * Math.sin(x * 0.011), 1, 75);
    c.fillStyle = "#07172a";
    c.fillRect(x, 694 + 12 * Math.cos(x * 0.01), 1, 45);
  }
  const vignette = c.createRadialGradient(640, 350, 180, 640, 350, 770);
  vignette.addColorStop(0, "#01112600");
  vignette.addColorStop(1, "#010715bb");
  c.fillStyle = vignette;
  c.fillRect(0, 0, W, H);
  return out;
}
// A raised crystal crown and folded gold valleys rotate independently of the sky.
export function jewel(c: Context, x: number, y: number, r: number, t: number) {
  c.save();
  c.translate(x, y);
  c.rotate(0.085 * Math.sin(t * 1.4));
  const yaw = 0.54 * Math.sin(t * 1.47),
    pitch = 0.18 * Math.cos(t * 1.11);
  halo(c, 0, 0, 3.1 * r, "#ffad3266");
  halo(c, 0, 0, r * 1.5, "#ffab3aaf");
  const project = (a: number, len: number, z: number) => {
    const dx = Math.sin(a) * len,
      dy = -Math.cos(a) * len;
    return {
      x: (dx * Math.cos(yaw) + z * Math.sin(yaw)) * r,
      y:
        (dy * Math.cos(pitch) +
          (dx * Math.sin(yaw) - z * Math.cos(yaw)) * Math.sin(pitch)) *
        r,
    };
  };
  const top = project(0, 0, 0.43);
  for (let i = 0; i < 10; i++) {
    const a = project((i * tau) / 10, i % 2 ? 0.44 : 1, 0.03),
      b = project(((i + 1) * tau) / 10, i % 2 ? 1 : 0.44, 0.03);
    const v = 0.5 + 0.5 * Math.sin(i * 2.51 + 1.8 * t);
    const g = c.createLinearGradient(top.x, top.y, a.x, a.y);
    g.addColorStop(0, "#fffbd2");
    g.addColorStop(0.27, i % 2 ? "#ffca61" : "#fff2ac");
    g.addColorStop(0.6, v > 0.74 ? "#fffce3" : i % 2 ? "#c76a16" : "#ffc135");
    g.addColorStop(1, "#ffedaf");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(top.x, top.y);
    c.lineTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.closePath();
    c.fill();
    line(c, a.x, a.y, b.x, b.y, "#fff2b0", Math.max(1, r * 0.025));
    line(
      c,
      a.x * 0.91,
      a.y * 0.91,
      b.x * 0.91,
      b.y * 0.91,
      "#ba651d",
      Math.max(0.5, r * 0.012),
    );
    if (i % 2 === 0 && v > 0.75) {
      halo(c, a.x, a.y, r * 0.42, "#fff8dddc");
      dot(c, a.x, a.y, 1.6, "#fffcee");
    }
  }
  c.restore();
}
export function glass(
  c: Context,
  p: Holder,
  x: number,
  y: number,
  r: number,
  t: number,
) {
  c.save();
  c.translate(x, y);
  halo(c, 0, 0, r * 1.42, p.color + "45");
  c.fillStyle = "#eeb966";
  c.fillRect(-r * 0.15, -r * 1.08, r * 0.3, r * 0.14);
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.clip();
  const g = c.createRadialGradient(-0.3 * r, -0.48 * r, 0, 0, 0, r);
  g.addColorStop(0, "#fff8da");
  g.addColorStop(0.4, p.color);
  g.addColorStop(0.88, "#101d39");
  g.addColorStop(1, p.color);
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  if (p.photo) {
    const im = p.photo,
      scale = (2 * r) / Math.min(im.width, im.height);
    c.drawImage(
      im,
      (-im.width * scale) / 2,
      (-im.height * scale) / 2,
      im.width * scale,
      im.height * scale,
    );
  } else if (r > 55) {
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48;
      line(
        c,
        Math.cos(a) * r * 0.71,
        Math.sin(a) * r * 0.71,
        Math.cos(a) * r * 0.78,
        Math.sin(a) * r * 0.78,
        "#fff2dba0",
        1.4,
      );
    }
    text(c, Array.from(p.name)[0]!, 0, r * 0.31, r, 1.3 * r);
  }
  const edge = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
  edge.addColorStop(0, "#10244700");
  edge.addColorStop(0.82, "#030e2880");
  edge.addColorStop(0.95, "#ffeaca85");
  edge.addColorStop(1, "#ffecc0");
  c.fillStyle = edge;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.rotate(-0.55 + 0.06 * Math.sin(t));
  c.beginPath();
  c.ellipse(0, -r * 0.74, 0.38 * r, 0.086 * r, 0, 0, tau);
  c.fillStyle = "#ffffff90";
  c.fill();
  c.restore();
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.strokeStyle = "#ffe9bf";
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
}
