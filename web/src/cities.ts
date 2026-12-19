import type { City } from "@ptl/shared";
type Place = City & { population: number };
export function unpack(bytes: Uint8Array) {
  const decoder = new TextDecoder(),
    end = bytes.indexOf(10);
  const [length, groups]: [number, [string, string, number][]] = JSON.parse(
    decoder.decode(bytes.subarray(0, end)),
  );
  const names = decoder
    .decode(bytes.subarray(end + 1, end + 1 + length))
    .split("\n");
  const data = bytes.subarray(end + 1 + length),
    n = names.length;
  if (data.length !== 10 * n) throw Error("Invalid place data");
  const rows: Place[] = [];
  function numberAt(start: number, size = 3) {
    let value = 0;
    for (let b = size - 1; b >= 0; b--)
      value = value * 256 + data[(start + b) * n + rows.length]!;
    return value;
  }
  for (const [country, region, count] of groups) {
    for (let i = 0; i < count; i++)
      rows.push({
        name: names[rows.length]!,
        country,
        region,
        lat: (numberAt(0) - 900000) / 10000,
        lon: (numberAt(3) - 1800000) / 10000,
        population: numberAt(6, 4),
      });
  }
  if (rows.length !== n) throw Error("Invalid place count");
  return rows;
}
export function nearby(name: string, city: City): City {
  return { ...city, name: name.trim(), nearest: city.name, approximate: true };
}
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s,]+/g, " ")
    .trim();
export function catalog(rows: Place[]) {
  const sorted = rows.slice().sort((a, b) => b.population - a.population);
  const names = sorted.map((r) => fold(r.name));
  const labels = sorted.map(
    (r, i) => names[i] + " " + fold((r.region || "") + " " + r.country),
  );
  // Each posting list is in population order and includes each place once.
  const postings = new Map<string, number[]>(),
    prefixes = new Map<string, number[]>();
  function add(map: Map<string, number[]>, key: string, i: number) {
    const ids = map.get(key);
    if (!ids) map.set(key, [i]);
    else if (ids.at(-1) !== i) ids.push(i);
  }
  labels.forEach((label, i) => {
    const name = names[i]!;
    for (let n = 1; n <= Math.min(3, name.length); n++)
      add(prefixes, name.slice(0, n), i);
    for (let j = 0; j < label.length; j++) {
      if (label[j] === " ") continue;
      add(postings, label[j]!, i);
      if (j + 1 < label.length && label[j + 1] !== " ")
        add(postings, label.slice(j, j + 2), i);
    }
  });
  const city = (i: number): City => {
    const { name, region, country, lat, lon } = sorted[i]!;
    return { name, region, country, lat, lon };
  };
  const popular = sorted.slice(0, 8).map((_, i) => city(i));
  return (query: string) => {
    const q = fold(query).replace(/^bangalore\b/, "bengaluru");
    if (!q) return popular;
    const words = q.split(" "),
      first = words[0]!;
    const exact: number[] = [],
      prefix: number[] = [],
      word: number[] = [],
      partial: number[] = [];
    const matches = (label: string) => words.every((w) => label.includes(w));
    // A query may continue into the region or skip directly to the country.
    const starts = (i: number) => {
      const name = names[i]!;
      return (
        name.startsWith(q) ||
        q.startsWith(name + " ") ||
        (name.startsWith(first) &&
          words.length > 1 &&
          words
            .slice(1)
            .every((w) => labels[i]!.slice(name.length).includes(" " + w)))
      );
    };
    for (const i of prefixes.get(first.slice(0, 3)) ?? []) {
      const name = names[i]!;
      if (!starts(i) || !matches(labels[i]!)) continue;
      if (name === q) exact.push(i);
      else if (prefix.length < 8) prefix.push(i);
      if (exact.length >= 8) break;
    }
    if (exact.length + prefix.length < 8) {
      // Use the rarest pair across all query terms, including region and country.
      let ids: number[] | undefined;
      for (const w of words) {
        for (let j = 0; j < Math.max(1, w.length - 1); j++) {
          const group = postings.get(w.slice(j, j + 2)) ?? [];
          if (!ids || group.length < ids.length) ids = group;
        }
      }
      for (const i of ids ?? []) {
        const label = labels[i]!;
        if (starts(i) || !matches(label)) continue;
        if (nameStartsAtWord(label, words)) word.push(i);
        else if (partial.length < 8) partial.push(i);
        if (exact.length + prefix.length + word.length >= 8) break;
      }
    }
    return exact.concat(prefix, word, partial).slice(0, 8).map(city);
  };
}

function nameStartsAtWord(label: string, words: string[]) {
  return words.every(
    (word) => label.startsWith(word) || label.includes(" " + word),
  );
}
