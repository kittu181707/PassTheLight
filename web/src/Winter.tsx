import { memo, useEffect, useRef } from "react";
// An illustrated valley drawn once at the viewport's resolution.
function paint(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(2, window.devicePixelRatio);
  canvas.width = w * d;
  canvas.height = h * d;
  const c = canvas.getContext("2d")!;
  c.scale(d, d);
  let seed = 764;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  type Ink = string | CanvasGradient;
  function gradient(y: number, end: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, end);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function dot(x: number, y: number, r: number, fill: Ink) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    dot(x, y, r, g);
  }
  function shape(fill: Ink, ...p: number[]) {
    c.beginPath();
    c.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  c.fillStyle = gradient(
    0,
    h * 0.95,
    "#040b1c",
    "#081938",
    "#102e56",
    "#325684",
    "#d3afac",
  );
  c.fillRect(0, 0, w, h);
  glow(w * 0.48, h * 0.34, w * 0.44, "#28458155");
  // Translucent aurora curtains recede into the valley.
  c.save();
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 480; i++) {
    const u = i / 479,
      x = u * w,
      base =
        h *
        (0.31 +
          0.085 * Math.sin(u * 6.1 - 1.7) +
          0.054 * Math.sin(u * 10 + 0.8));
    const height =
      h * (0.2 + 0.07 * Math.cos(u * 19) + 0.012 * Math.sin(i * 0.63));
    c.globalAlpha =
      (0.3 + 0.7 * Math.abs(u * 2 - 1)) *
      (0.55 + 0.35 * Math.cos(i * 0.21) ** 2);
    const curtain = gradient(
      base - height,
      base,
      "#4d5fb500",
      "#6261cb0a",
      "#41c7ce14",
      "#78fce808",
      "#62e5dc00",
    );
    shape(
      curtain,
      x,
      base,
      x + w / 260,
      base,
      x + w * 0.091 + w / 260,
      base - height,
      x + w * 0.091,
      base - height,
    );
  }
  c.restore();
  for (let i = 0; i < (w * h) / 2100; i++) {
    const x = random() * w,
      y = random() * h * 0.82,
      r = 0.28 + random() ** 4 * 1.3;
    dot(x, y, r, "rgba(226,240,255," + (0.17 + random() * 0.7) + ")");
    if (r > 1.35) {
      glow(x, y, 8, "#a8d9ff55");
      shape(
        "#fff9",
        x - 4,
        y,
        x - 0.7,
        y - 0.6,
        x,
        y - 5,
        x + 0.6,
        y - 0.5,
        x + 4,
        y,
        x + 0.6,
        y + 0.5,
        x,
        y + 5,
        x - 0.6,
        y + 0.6,
      );
    }
  }
  const unit = Math.min(w / 1400, h / 870),
    u = Math.max(unit, Math.min(0.56, w / 750));
  function pine(
    x: number,
    y: number,
    size: number,
    tone: string,
    snow: string,
    lit = false,
  ) {
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    c.fillStyle = tone;
    c.fillRect(-1.4, -98, 2.8, 99);
    for (let j = 0; j < 11; j++) {
      const yy = -100 + j * 7.55,
        dx = 2 + j * 1.59;
      for (const sign of [-1, 1]) {
        const b = dx * sign * (0.86 + random() * 0.29),
          a = 9 + dx * 0.46;
        shape(
          tone,
          0,
          yy - 3,
          b * 0.51,
          yy + a * 0.52,
          b * 0.4,
          yy + a * 0.38,
          b,
          yy + a,
          b * 0.68,
          yy + a - 1,
          b * 0.77,
          yy + a + 1,
          0,
          yy + a + 1,
        );
        shape(
          snow,
          0,
          yy - 1,
          b * 0.39,
          yy + a * 0.45,
          b * 0.52,
          yy + a * 0.46,
          b * 0.94,
          yy + a * 0.9,
          b * 0.58,
          yy + a * 0.77,
          b * 0.66,
          yy + a * 0.9,
          0,
          yy + a * 0.56,
        );
        if (lit && random() > 0.26) {
          const lx = random() * b * 0.86,
            ly = yy + a * 0.82;
          glow(lx, ly, 2.1, "#ffb545cc");
          dot(lx, ly, 0.39, "#ffe299");
        }
      }
    }
    c.restore();
  }
  const ridge = (x: number) => Math.abs(x / w - 0.5) * 2;
  for (let j = 0; j < 5; j++) {
    const base = (x: number) =>
      h * (0.84 + j * 0.026 - (0.195 - j * 0.022) * ridge(x) ** 1.55) +
      u * (Math.sin(x * 0.017 + j) * 13 + Math.cos(x * 0.031 + j) * 6);
    const tone = ["#355078", "#273f66", "#1a3256", "#102647", "#0a1c34"][j]!;
    const step = Math.max(2, 5 * u);
    for (let x = -step; x < w + step; x += step) {
      const y = base(x);
      c.fillStyle = tone;
      c.fillRect(x, y, step + 1, h - y);
      pine(x, y + 2, (9 + j * 11 + random() * 26) * u, tone, "#c3dafa22");
    }
  }
  function drift(
    y: number,
    tilt: number,
    depth: number,
    top: string,
    low: string,
  ) {
    const height = (x: number) =>
      h * y +
      tilt * (x - w * 0.5) -
      depth * (x / w - 0.5) ** 2 +
      Math.sin((x / w) * 9 + y * 25) * h * 0.012;
    const pts = [0, h];
    for (let x = 0; x < w + 6; x += 5) pts.push(x, height(x));
    shape(gradient(y * h - depth * 0.18, h, top, low), ...pts, w, h);
    return height;
  }
  const bank = drift(0.883, 0.015, h * 0.43, "#aec7ea", "#334e7d");
  function house(x: number, y: number, scale: number, church = false) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    const wood = gradient(0, -45, "#342738", "#794845");
    c.fillStyle = wood;
    c.fillRect(-34, -31, 66, 31);
    shape("#392936", -34, -30, -10, -55, 13, -30, 13, 0, -34, 0);
    shape("#1c263d", -41, -28, -10, -62, 16, -28, 40, -28, 13, -62, -10, -62);
    shape("#acc7eb", -10, -63, 16, -32, 40, -32, 14, -63);
    shape("#eff4ff", -42, -30, -10, -65, 15, -65, 16, -61, -10, -60, -39, -26);
    c.fillStyle = "#e3ebff";
    c.fillRect(15, -34, 26, 4);
    if (church) {
      c.fillStyle = "#633f3e";
      c.fillRect(-20, -76, 19, 45);
      shape("#132341", -24, -75, -10, -124, 3, -75);
      shape("#b8d5f4", -24, -75, -10, -124, -15, -81);
      dot(-10, -67, 5, "#ffd697");
      glow(-10, -67, 15, "#ffa21c88");
      c.fillStyle = "#ffe2a0";
      c.fillRect(-11, -133, 1.6, 13);
      c.fillRect(-15, -130, 10, 1.5);
    } else {
      c.fillStyle = "#513341";
      c.fillRect(12, -67, 6, 15);
      c.fillStyle = "#fff";
      c.fillRect(11, -68, 8, 3);
    }
    for (const wx of [-25, -11, 3, 23]) {
      const wy = wx === -11 ? -32 : -16;
      glow(wx, wy, 17, "#ff9021bb");
      c.fillStyle = "#ffdc84";
      c.fillRect(wx - 3.8, wy - 5, 7.6, 10);
      c.fillStyle = "#a6572a";
      c.fillRect(wx - 0.6, wy - 5, 1, 10);
      c.fillRect(wx - 4, wy, 8, 1);
    }
    for (let i = 0; i < 9; i++) dot(14 + i * 3, -28, 1, "#ffc35f");
    glow(-12, 0, 32, "#ffbb5059");
    c.restore();
  }
  for (let i = 0; i < 54; i++) {
    const x = random() * w;
    if (ridge(x) > 0.32)
      house(x, bank(x) - random() * u * 15, (0.12 + random() * 0.24) * u);
  }
  for (const [fraction, size] of [
    [0.13, 1.33],
    [0.24, 0.79],
    [0.31, 0.52],
    [0.69, 0.53],
    [0.77, 0.93],
    [0.84, 1.22],
    [0.915, 1.55],
  ] as const) {
    const x = w * fraction;
    pine(x - 38 * u, bank(x), size * 86 * u, "#102441", "#6386ae");
    house(x, bank(x) + 5 * u, size * u, fraction === 0.77);
    glow(x, bank(x), 44 * u, "#ffbc6644");
  }
  const near = drift(0.921, -0.015, h * 0.22, "#c8defa", "#617fa9");
  for (let i = 0; i < 72; i++) {
    const x = random() * w;
    if (ridge(x) > 0.5)
      pine(x, near(x) + 5 * u, (18 + random() * 65) * u, "#102642", "#6080a5");
  }
  drift(0.973, 0.035, h * 0.35, "#d5e5fd", "#738fbc");
  for (const [x, size, lit] of [
    [0.083, 287, 1],
    [0.033, 443, 0],
    [0.147, 147, 0],
    [0.955, 348, 1],
    [0.99, 472, 0],
    [0.894, 194, 0],
  ] as const) {
    pine(x * w, h * 0.968, size * u, "#061529", "#345377", !!lit);
  }
  for (let i = 0; i < 300; i++) {
    const x = random() * w,
      y = h * (0.78 + random() * 0.22);
    dot(x, y, random() * 1.3, "#f7fbff80");
  }
}
export const Winter = memo(function Winter() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => paint(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="winter" aria-hidden>
      <canvas ref={ref} />
      <div className="snow" />
      <div className="snow near" />
    </div>
  );
});
