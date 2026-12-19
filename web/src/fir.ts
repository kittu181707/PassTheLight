import firUrl from "./fir-3d.webp";
import realBulbs from "./fir-bulbs.json";

// Coordinates are shared by branches, garlands, lights and ornament slots.
const tiers = [65, 99, 133, 164, 197, 226, 253].map((radius, i) => ({
  radius,
  top: 38 + i * 69,
  bottom: 156 + i * 76,
  count: i + 1,
}));
export const spots = tiers.flatMap(({ radius, bottom, count }) =>
  Array.from({ length: count }, (_, i) => {
    const t = ((i - (count - 1) / 2) * 1.42) / count;
    return [(300 + radius * t) / 6, (bottom - 23 - 20 * t * t) / 7] as const;
  }),
);

let cachedImg: HTMLImageElement | null = null;
let loading: Promise<HTMLImageElement> | null = null;
function loadFir(): Promise<HTMLImageElement> {
  if (cachedImg?.complete && cachedImg.naturalWidth > 0)
    return Promise.resolve(cachedImg);
  if (!loading) {
    loading = new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        cachedImg = img;
        res(img);
      };
      img.onerror = rej;
      img.src = firUrl;
    });
  }
  return loading;
}

function drawBulbs(
  lights: HTMLCanvasElement,
  ratio: number,
) {
  const W = Math.round(600 * ratio);
  const H = Math.round(700 * ratio);
  lights.width = W;
  lights.height = H;
  const g = lights.getContext("2d")!;
  g.clearRect(0, 0, W, H);
  g.save();
  g.scale(ratio, ratio);

  // Soft warm golden incandescent fairy-light glow strung along the tree tiers
  for (const { radius: r, bottom: b } of tiers) {
    const yBase = Math.min(b, 572) - 34;
    const n = Math.max(4, Math.floor(r / 18));
    for (let i = -n; i <= n; i++) {
      const t = i / n;
      const x = 300 + t * r * 0.78;
      const y = yBase - 26 * t * t + 6 * Math.sin(t * 4.5);
      if (x < 34 || x > 566 || y < 34 || y > 666) continue;
      const rad = 18 + (i % 3) * 4;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, "rgba(255,253,234,1)");
      grad.addColorStop(0.14, "rgba(255,228,142,0.92)");
      grad.addColorStop(0.36, "rgba(255,166,64,0.52)");
      grad.addColorStop(0.7, "rgba(242,124,34,0.14)");
      grad.addColorStop(1, "rgba(240,110,20,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Extra blooms anchored directly on detected warm micro-bulbs from the real photo
  for (const [x, y] of realBulbs as [number, number][]) {
    if (x < 30 || x > 570 || y < 30 || y > 670) continue;
    const grad = g.createRadialGradient(x, y, 0, x, y, 24);
    grad.addColorStop(0, "rgba(255,254,240,1)");
    grad.addColorStop(0.16, "rgba(255,232,148,0.95)");
    grad.addColorStop(0.45, "rgba(255,172,72,0.48)");
    grad.addColorStop(1, "rgba(240,110,20,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, 24, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // Strict 8px transparent edge guard around all 4 sides
  const pad = Math.ceil(8 * ratio);
  g.clearRect(0, 0, W, pad);
  g.clearRect(0, H - pad, W, pad);
  g.clearRect(0, 0, pad, H);
  g.clearRect(W - pad, 0, pad, H);
}

function drawTreePlate(
  base: HTMLCanvasElement,
  img: HTMLImageElement,
  ratio: number,
) {
  const W = Math.round(600 * ratio);
  const H = Math.round(700 * ratio);
  base.width = W;
  base.height = H;
  const ctx = base.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  // Strict 8px transparent edge guard around all 4 sides
  const pad = Math.ceil(8 * ratio);
  ctx.clearRect(0, 0, W, pad);
  ctx.clearRect(0, H - pad, W, pad);
  ctx.clearRect(0, 0, pad, H);
  ctx.clearRect(W - pad, 0, pad, H);
}

export function paintFir(
  base: HTMLCanvasElement,
  lights: HTMLCanvasElement,
  ratio = Math.min(2, Math.max(1, devicePixelRatio)),
) {
  base.width = lights.width = Math.round(600 * ratio);
  base.height = lights.height = Math.round(700 * ratio);
  drawBulbs(lights, ratio);
  if (cachedImg?.complete && cachedImg.naturalWidth > 0) {
    drawTreePlate(base, cachedImg, ratio);
    return;
  }
  void loadFir().then((img) => {
    if (base.isConnected) drawTreePlate(base, img, ratio);
  });
}
