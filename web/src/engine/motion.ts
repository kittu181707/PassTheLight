export type Edge = "top" | "bottom" | "left" | "right";
export type Quality = 0 | 1 | 2;
export const levels = [
  { ratio: 1, snow: 130, dust: 68, trail: 64 },
  { ratio: 1.45, snow: 270, dust: 130, trail: 144 },
  { ratio: 2, snow: 520, dust: 220, trail: 260 },
] as const;
export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export function flick(vx: number, vy: number) {
  const horizontal = Math.abs(vx) >= Math.abs(vy);
  const edge: Edge = horizontal
    ? vx < 0
      ? "left"
      : "right"
    : vy < 0
      ? "top"
      : "bottom";
  const spin =
    Math.sign(horizontal ? -vx : vy) * clamp(Math.hypot(vx, vy) / 520, 0, 4);
  return { edge, spin };
}
export function stepQuality(level: Quality, frameMs: number): Quality {
  if (frameMs > 20 && level > 0) return (level - 1) as Quality;
  if (frameMs < 17.4 && level < 2) return (level + 1) as Quality;
  return level;
}
export function edgePoint(
  edge: Edge,
  width: number,
  height: number,
  inset: number,
  x: number,
  y: number,
) {
  const horizontal = edge === "left" || edge === "right";
  return {
    x: horizontal
      ? edge === "left"
        ? inset
        : width - inset
      : clamp(x, width * 0.19, width * 0.81),
    y: horizontal
      ? clamp(y, height * 0.19, height * 0.81)
      : edge === "top"
        ? inset
        : height - inset,
  };
}
