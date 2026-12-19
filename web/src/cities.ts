import type { City } from "@ptl/shared";
type Row = [string, string, string, number, number, number];
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function catalog(rows: Row[]) {
  const names = rows.map((r) => fold(r[0]));
  return (query: string) => {
    const q = fold(query).replace("bangalore", "bengaluru");
    const prefix: City[] = [],
      partial: City[] = [];
    for (let i = 0; i < names.length && prefix.length < 8; i++) {
      const index = names[i]!.indexOf(q);
      if (index < 0 || (index > 0 && partial.length >= 8)) continue;
      const [name, country, region, lat, lon] = rows[i]!;
      (index === 0 ? prefix : partial).push({
        name,
        country,
        region,
        lat,
        lon,
      });
    }
    return prefix.concat(partial).slice(0, 8);
  };
}
let pending: Promise<ReturnType<typeof catalog>> | undefined;
export function loadCities() {
  return (pending ??= fetch(new URL("./cities.bin", import.meta.url))
    .then(async (res) => {
      if (!res.ok || !res.body) throw Error("Cities unavailable");
      return catalog(
        await new Response(
          res.body.pipeThrough(new DecompressionStream("gzip")),
        ).json(),
      );
    })
    .catch((err) => {
      pending = undefined;
      throw err;
    }));
}
