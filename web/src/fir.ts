// Coordinates are shared by branches, garlands, lights and ornament slots.
export const tiers = [65, 99, 133, 164, 197, 226, 253].map((radius, i) => ({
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
export function paintFir(
  base: HTMLCanvasElement,
  lights: HTMLCanvasElement,
  ratio = Math.min(2, Math.max(1, devicePixelRatio)),
) {
  let seed = 59812;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function context(el: HTMLCanvasElement) {
    el.width = 600 * ratio;
    el.height = 700 * ratio;
    const c = el.getContext("2d")!;
    c.scale(ratio, ratio);
    c.lineCap = "round";
    return c;
  }
  const c = context(base),
    g = context(lights);
  function line(
    x: number,
    y: number,
    X: number,
    Y: number,
    width: number,
    color: string,
  ) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  const wood = c.createLinearGradient(279, 0, 321, 0);
  ["#301d25", "#99633e", "#5f382a", "#231929"].forEach((color, i) =>
    wood.addColorStop(i / 3, color),
  );
  c.fillStyle = wood;
  c.fillRect(279, 530, 42, 132);
  for (let i = 0; i < 13; i++) {
    const x = 281 + rand() * 37;
    line(x, 610, x + 1, 660, 1, "#28192388");
  }
  for (const { radius: r, top, bottom: b } of tiers.slice().reverse()) {
    const shade = c.createLinearGradient(0, top, 0, b);
    shade.addColorStop(0, "#387e79");
    shade.addColorStop(0.65, "#0b4c4c");
    shade.addColorStop(1, "#04222f");
    c.beginPath();
    c.moveTo(300, top);
    c.quadraticCurveTo(300 - r * 0.23, b - 52, 300 - r, b - 15);
    c.quadraticCurveTo(300, b + 40, 300 + r, b - 15);
    c.quadraticCurveTo(300 + r * 0.23, b - 52, 300, top);
    c.fillStyle = shade;
    c.fill();
    // Overlapping sprays with a shaded underside and a cold, snowy upper edge.
    for (let row = 0; row < 4; row++) {
      const amount = 1 - row * 0.19,
        half = Math.round((r / 13) * amount);
      for (let j = -half; j <= half; j++) {
        const t = j / half,
          x = 300 + t * r * amount,
          y = top + (b - top) * amount - 16 * t * t + rand() * 19;
        const a = 300 + (x - 300) * (top === 38 ? 0.2 : 0.46),
          h = top + (y - top) * 0.34;
        const branch = (u: number) =>
          [
            a + (x - a) * u + (rand() - 0.5) * 2,
            h + (y - h) * (u * 0.75 + 0.25 * u * u),
          ] as const;
        const baseColor = ["#062c35", "#0d4850", "#12545a", "#18625e"][row]!;
        line(a, h, x, y, 6, baseColor);
        const snow = rand() > 0.39;
        for (let k = 0; k < 44; k++) {
          const u = k / 44,
            [px, py] = branch(u),
            size = (1 - u * 0.78) * (9 + rand() * 16);
          const sign = k % 2 ? 1 : -1;
          const dx = size * (sign * 0.67 + t * 0.6);
          const dy = size * (0.52 + rand() * 0.62);
          line(px, py, px + dx, py + dy, 2 + rand() * 2, baseColor);
          line(
            px,
            py,
            px + dx * 0.94,
            py + dy * 0.82,
            1 + rand(),
            rand() > 0.45 ? "#388077" : "#235e63",
          );
          if (snow && u > 0.27 && u < 0.87 && sign * t >= 0) {
            line(px, py, px + dx * 0.9, py + dy * 0.52, 4.2, "#79aaba");
            line(px, py - 1, px + dx * 0.77, py + dy * 0.42, 2.7, "#c9e7e9");
          }
        }
      }
    }
  }
  for (let i = 0; i < 30; i++) {
    const y = 38 + i * 1.55,
      dx = (i % 2 ? 1 : -1) * (2 + i * 0.68);
    line(300, y, 300 + dx, y + 12, 3, "#307269");
    line(300, y, 300 + dx * 0.7, y + 9, 1.7, "#d7efef");
  }
  for (const { radius: r, bottom: b } of tiers) {
    const y = b - 34;
    c.beginPath();
    const n = Math.floor(r / 14);
    for (let i = -n; i <= n; i++) {
      const t = i / n,
        x = 300 + t * r * 0.86,
        h = y - 31 * t * t + 6 * Math.sin(t * 5);
      c.lineTo(x, h);
      const light = g.createRadialGradient(x, h, 0, x, h, 21);
      light.addColorStop(0, "#ffffeb");
      light.addColorStop(0.11, "#ffed97");
      light.addColorStop(0.24, "#ffac49a8");
      light.addColorStop(1, "#ff8b3200");
      g.fillStyle = light;
      g.fillRect(x - 21, h - 21, 42, 42);
      c.fillStyle = i % 3 ? "#f4cb81" : "#fff0be";
      c.fillRect(x - 1.6, h - 1.6, 3.2, 3.2);
    }
    c.strokeStyle = "#ddb67999";
    c.lineWidth = 1.35;
    c.stroke();
  }
}
