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
