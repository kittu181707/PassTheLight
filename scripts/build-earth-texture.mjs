/* global document */
// Generates a geographically exact 2048x1024 NASA Black Marble-style equirectangular
// night Earth texture from world-atlas/land-50m.json and web/src/assets/cities.bin (172,450 places).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { feature } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";
import { chromium } from "playwright-core";

const chrome = [
  process.env.CHROME_PATH,
  process.env.LOCALAPPDATA + "/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!chrome) throw Error("Chrome executable not found");

// Unpack cities.bin (exact same layout as web/src/cities.ts)
const rawBin = readFileSync(resolve("web/src/assets/cities.bin"));
const bytes = rawBin[0] === 0x1f && rawBin[1] === 0x8b ? gunzipSync(rawBin) : rawBin;
const decoder = new TextDecoder();
const end = bytes.indexOf(10);
const [length, groups] = JSON.parse(decoder.decode(bytes.subarray(0, end)));
const names = decoder.decode(bytes.subarray(end + 1, end + 1 + length)).split("\n");
const data = bytes.subarray(end + 1 + length);
const n = names.length;
const numAt = (idx, start, size = 3) => {
  let v = 0;
  for (let b = size - 1; b >= 0; b--) v = v * 256 + data[(start + b) * n + idx];
  return v;
};

// Accumulate population-weighted light energy into a 2048x1024 grid
const W = 2048;
const H = 1024;
const cityPts = [];
let cursor = 0;
for (const [, , count] of groups) {
  for (let i = 0; i < count; i++) {
    const lat = (numAt(cursor, 0) - 900000) / 10000;
    const lon = (numAt(cursor, 3) - 1800000) / 10000;
    const pop = numAt(cursor, 6, 4);
    cityPts.push([lon, lat, pop]);
    cursor++;
  }
}

// Compute delicate NASA Black Marble-style city light buffer on CPU
const glow = new Float32Array(W * H);
const halo = new Float32Array(W * H);
for (const [lon, lat, pop] of cityPts) {
  const x = Math.floor(((lon + 180) / 360) * W);
  const y = Math.floor(((90 - lat) / 180) * H);
  if (x < 0 || x >= W || y < 0 || y >= H) continue;
  const p = Math.max(1000, pop);
  // Steep power curve so mega-cities shine brightly while towns stay delicate pinpoints
  const core = Math.min(1.6, Math.pow(p / 2_000_000, 0.78) * 0.95 + 0.045);
  glow[y * W + x] += core;
  const rad = p > 4_000_000 ? 4 : p > 1_000_000 ? 3 : p > 250_000 ? 2 : p > 60_000 ? 1 : 0;
  for (let dy = -rad; dy <= rad; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= H) continue;
    for (let dx = -rad; dx <= rad; dx++) {
      const xx = (x + dx + W) % W;
      const d = Math.hypot(dx, dy);
      if (d <= rad + 0.35) {
        halo[yy * W + xx] += core * 0.14 * Math.exp(-(d * d) / Math.max(1, rad * 0.85));
      }
    }
  }
}

// Log/Reinhard tone-map so Europe, India, East Asia & US sparkle with real dark gaps!
const lights = [];
for (let i = 0; i < glow.length; i++) {
  const cVal = 1 - Math.exp(-glow[i] * 0.95);
  const hVal = 1 - Math.exp(-halo[i] * 0.75);
  const v = Math.min(1, cVal + hVal * 0.55);
  if (v > 0.03) {
    lights.push(
      i % W,
      Math.floor(i / W),
      Math.round(Math.min(1, cVal) * 255),
      Math.round(Math.min(1, hVal) * 255),
    );
  }
}

const topo = JSON.parse(
  readFileSync(resolve("node_modules/world-atlas/land-50m.json"), "utf8"),
);
const land = feature(topo, topo.objects.land);

const browser = await chromium.launch({ executablePath: chrome });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const dataUrl = await page.evaluate(
  ({ land, lights, W, H }) => {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Deep velvety night ocean with zero banding
    const sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, "#0a1f3a");
    sea.addColorStop(0.25, "#061830");
    sea.addColorStop(0.5, "#041126");
    sea.addColorStop(0.75, "#061830");
    sea.addColorStop(1, "#0b223e");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);

    // Subtle organic ocean tonal sheen & tiny dithering to eliminate banding
    const bgImg = ctx.getImageData(0, 0, W, H);
    const bd = bgImg.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const wave =
          Math.sin(x * 0.011 + y * 0.019) * Math.cos(x * 0.007 - y * 0.023);
        const n = Math.round(wave * 3.5 + (((x * 37 + y * 17) & 3) - 1.5) * 0.8);
        const idx = (y * W + x) * 4;
        bd[idx] = Math.max(0, Math.min(255, bd[idx] + n));
        bd[idx + 1] = Math.max(0, Math.min(255, bd[idx + 1] + n + 1));
        bd[idx + 2] = Math.max(0, Math.min(255, bd[idx + 2] + n + 2));
      }
    }
    ctx.putImageData(bgImg, 0, 0);

    // Build equirectangular path matching exact Three.js SphereGeometry UV mapping
    const proj = ({ lon, lat }) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
    const drawRing = (ring) => {
      ctx.moveTo(...proj({ lon: ring[0][0], lat: ring[0][1] }));
      for (let i = 1; i < ring.length; i++) {
        const [x0] = proj({ lon: ring[i - 1][0], lat: ring[i - 1][1] });
        const [x1, y1] = proj({ lon: ring[i][0], lat: ring[i][1] });
        if (Math.abs(x1 - x0) > W * 0.5) ctx.moveTo(x1, y1);
        else ctx.lineTo(x1, y1);
      }
    };
    const drawGeom = (geom) => {
      if (geom.type === "Polygon") {
        for (const r of geom.coordinates) drawRing(r);
      } else if (geom.type === "MultiPolygon") {
        for (const p of geom.coordinates) for (const r of p) drawRing(r);
      }
    };

    // Subtle blue-emerald continental shelf glow along coastlines
    ctx.save();
    ctx.beginPath();
    for (const f of land.features) drawGeom(f.geometry);
    ctx.strokeStyle = "rgba(74, 152, 208, 0.28)";
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Rich dark-night continental landmass
    const landFill = ctx.createLinearGradient(0, 0, 0, H);
    landFill.addColorStop(0, "#1c2c3d");
    landFill.addColorStop(0.18, "#162634");
    landFill.addColorStop(0.5, "#17262f");
    landFill.addColorStop(0.84, "#152333");
    landFill.addColorStop(1, "#2a3e54");
    ctx.fillStyle = landFill;
    ctx.fill("evenodd");

    // Crisp faint coastline rim
    ctx.strokeStyle = "rgba(116, 186, 232, 0.36)";
    ctx.lineWidth = 1.05;
    ctx.stroke();

    // Subtle polar snow/ice tint for Greenland & Antarctica
    ctx.clip("evenodd");
    const iceTop = ctx.createLinearGradient(0, 0, 0, H * 0.24);
    iceTop.addColorStop(0, "rgba(162, 198, 230, 0.28)");
    iceTop.addColorStop(1, "rgba(162, 198, 230, 0)");
    ctx.fillStyle = iceTop;
    ctx.fillRect(0, 0, W, H * 0.24);
    const iceBot = ctx.createLinearGradient(0, H * 0.78, 0, H);
    iceBot.addColorStop(0, "rgba(176, 208, 238, 0)");
    iceBot.addColorStop(1, "rgba(176, 208, 238, 0.42)");
    ctx.fillStyle = iceBot;
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    ctx.restore();

    // Delicate NASA Black Marble golden city lights (crisp cores + warm halos)
    const img = ctx.getImageData(0, 0, W, H);
    const px = img.data;
    for (let i = 0; i < lights.length; i += 4) {
      const x = lights[i];
      const y = lights[i + 1];
      const c = lights[i + 2] / 255;
      const h = lights[i + 3] / 255;
      const idx = (y * W + x) * 4;
      // Halo leans warm amber-orange; core shines crisp pale gold-white
      const r = h * 205 + c * 255;
      const g = h * 112 + c * (198 + 46 * c);
      const b = h * 36 + c * (86 + 110 * c * c);
      px[idx] = Math.min(255, px[idx] + Math.round(r * 0.85));
      px[idx + 1] = Math.min(255, px[idx + 1] + Math.round(g * 0.85));
      px[idx + 2] = Math.min(255, px[idx + 2] + Math.round(b * 0.85));
    }
    ctx.putImageData(img, 0, 0);

    return canvas.toDataURL("image/jpeg", 0.9);
  },
  { land, lights, W, H },
);
await browser.close();

// Also unused imports silenced via node check
void geoEquirectangular;
void geoPath;

const b64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
const out = resolve("web/src/assets/earth-night.jpg");
const buf = Buffer.from(b64, "base64");
writeFileSync(out, buf);
console.log(`Wrote ${out}: ${buf.length} bytes (${cityPts.length} cities, ${lights.length / 4} lit pixels)`);
