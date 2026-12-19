// The tree is drawn in a 600 × 700 portrait. Needles and snow are cached
// on one canvas, so the countdown only needs to reveal the light layer.
export const spots = Array.from({ length: 5 }, (_, r) =>
  Array.from(
    { length: r + 2 },
    (_, i) => [50 + (i - (r + 1) / 2) * 16, 30 + r * 13] as const,
  ),
).flat();
export function paintFir(
  base: HTMLCanvasElement,
  lights: HTMLCanvasElement,
  ratio = Math.min(2, window.devicePixelRatio),
) {
  let seed = 59812;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function setup(canvas: HTMLCanvasElement) {
    canvas.width = 600 * ratio;
    canvas.height = 700 * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    return ctx;
  }
  const c = setup(base),
    glow = setup(lights);
  function line(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    x2: number,
    y2: number,
    w: number,
    color: string,
  ) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function halo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
  ) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function dot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
  ) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  halo(c, 300, 370, 300, "#5abece62");
  c.fillStyle = "#453a36";
  c.fillRect(282, 496, 36, 160);
  c.save();
  c.translate(300, 656);
  c.scale(1, 0.095);
  halo(c, 0, 0, 290, "#c1e3ffb0");
  halo(glow, 300, 530, 148, "#ffbd495c");
  c.restore();
  // Overlapping boughs project toward the viewer. Each carries shorter
  // branchlets with alternating needles and broken banks of snow.
  for (let tier = 14; tier >= 0; tier--) {
    const height = 77 + tier * 34,
      width = 20 + tier * 15;
    for (let j = 0; j < 15; j++) {
      const side = j % 2 === 0 ? 1 : -1;
      const span = side * width * (1 - j / 16) * (0.94 + rand() * 0.21);
      const drop = width * (0.37 + j * 0.013) + 32 + rand() * 18;
      const shade = j < 5 ? "#0a2932" : j < 10 ? "#123e41" : "#1c5350";
      const snowy = rand() > 0.47;
      for (let i = 0; i < 27; i++) {
        const u = i / 26;
        const x = 300 + span * u,
          y = height + drop * (1 - (1 - u) ** 1.5) - u ** 7 * 12;
        const amplitude = (1 - u * 0.72) * (22 + width * 0.135);
        const len = amplitude * (0.7 + rand() * 0.55);
        const dx = side * len * (0.75 + rand() * 0.42),
          dy = len * (rand() - 0.53);
        line(c, x, y, x + dx, y + dy, Math.max(2, len * 0.31), shade);
        for (let n = 0; n < 11; n++) {
          const f = n / 11,
            px = x + dx * f,
            py = y + dy * f;
          const lift = (n % 2 ? 1 : -1) * len * (0.16 + rand() * 0.42);
          line(
            c,
            px,
            py,
            px + dx * 0.37,
            py + lift,
            1.2 + rand() * 1.6,
            n % 2 ? "#092733" : rand() > 0.5 ? "#28635d" : "#34766b",
          );
        }
        if (snowy && rand() > 0.35) {
          const yy = y - 5 - len * 0.19;
          line(
            c,
            x,
            yy,
            x + dx * 0.86,
            yy + dy * 0.54,
            2 + len * 0.113,
            "#97bfd1b0",
          );
          line(
            c,
            x,
            yy - 2,
            x + dx * 0.6,
            yy - 2 + dy * 0.54,
            1 + rand() * 2,
            "#e6f7ffbd",
          );
        }
      }
    }
  }
  glow.globalCompositeOperation = "lighter";
  halo(glow, 300, 75, 138, "#ffcd5ba0");
  for (let row = 0; row < 7; row++) {
    const width = 37 + row * 31,
      y = 135 + row * 70;
    const count = 9 + row * 6;
    let px = 300 - width,
      py = y;
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        x = 300 + width * (2 * u - 1),
        yy =
          y +
          Math.sin(u * Math.PI) * (20 + row * 6) +
          Math.sin(u * 8 + row) * 8;
      if (i) line(c, px, py, x, yy, 1.25, "#bc9a5780");
      px = x;
      py = yy;
      dot(c, x, yy, 2.15, "#af9373");
      halo(glow, x, yy, 17 + rand() * 18, "#ff991978");
      halo(glow, x, yy, 8, "#ffcd72ef");
      dot(glow, x, yy, 2.5, "#fffad2");
      if (rand() > 0.79) {
        line(glow, x - 8, yy, x + 8, yy, 1, "#fff0b7c0");
        line(glow, x, yy - 10, x, yy + 10, 1, "#fff0b7c0");
      }
    }
  }
  for (let i = 0; i < 190; i++) {
    const y = 102 + rand() * 505,
      x = 300 + (rand() - 0.5) * (y - 30) * 0.79;
    dot(c, x, y, 0.6 + rand() * 1.3, "#e8fbffad");
    halo(glow, x, y, 12, "#f9bb5140");
    dot(glow, x, y, 1.6, "#ffde87");
  }
}
