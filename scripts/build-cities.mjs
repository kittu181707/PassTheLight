// GeoNames CC BY 4.0, downloaded 2026-12-19 from https://download.geonames.org/export/dump/
// Run node scripts/build-cities.mjs [optional directory of original archives].
import { unzipSync } from "fflate";
import { gzipSync } from "node:zlib";
import { readFile, writeFile } from "node:fs/promises";
async function rows(file) {
  const bytes = process.argv[2]
    ? await readFile(process.argv[2] + "/" + file)
    : await (async () => {
        const r = await fetch(
          "https://download.geonames.org/export/dump/" + file,
        );
        if (!r.ok) throw Error("GeoNames " + r.status);
        return new Uint8Array(await r.arrayBuffer());
      })();
  const data = file.endsWith(".zip")
    ? unzipSync(bytes)[file.replace(".zip", ".txt")]
    : bytes;
  return new TextDecoder()
    .decode(data)
    .trimEnd()
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((line) => line.split("\t"));
}
const countries = new Map(
  (await rows("countryInfo.txt")).map((r) => [r[0], r[4]]),
);
const regions = new Map(
  (await rows("admin1CodesASCII.txt")).map((r) => [r[0], r[1]]),
);
let selected = false;
for (const file of ["cities1000.zip", "cities5000.zip", "cities15000.zip"]) {
  const values = (await rows(file))
    .map((r) => [
      r[1] === "Thenali" && r[8] === "IN"
        ? "Tenali"
        : r[1].startsWith("United Townships of Dysart,")
          ? "Dysart et al"
          : r[1],
      countries.get(r[8]) || r[8],
      regions.get(r[8] + "." + r[10]) || "",
      +Number(r[4]).toFixed(4),
      +Number(r[5]).toFixed(4),
      +r[14],
    ])
    .sort(
      (a, b) =>
        compare(a[1], b[1]) || compare(a[2], b[2]) || compare(a[0], b[0]),
    );
  // Group consecutive rows by country and region. Store each byte plane
  // separately so gzip can compress the slowly changing high bytes.
  const groups = [];
  for (const [, country, region] of values) {
    const last = groups.at(-1);
    if (last && last[0] === country && last[1] === region) last[2]++;
    else groups.push([country, region, 1]);
  }
  const names = Buffer.from(values.map((r) => r[0]).join("\n"));
  const header = Buffer.from(JSON.stringify([names.length, groups]) + "\n");
  const planes = [];
  for (const [column, size, scale, offset] of [
    [3, 3, 10000, 900000],
    [4, 3, 10000, 1800000],
    [5, 4, 1, 0],
  ]) {
    for (let b = 0; b < size; b++)
      planes.push(
        Uint8Array.from(
          values,
          (r) => (Math.round(r[column] * scale) + offset) >>> (8 * b),
        ),
      );
  }
  const blob = gzipSync(Buffer.concat([header, names, ...planes]), {
    level: 9,
  });
  const limit = file === "cities1000.zip" ? 2500000 : 2000000;
  const ship =
    !selected && (blob.length <= limit || file === "cities15000.zip");
  console.log(file, values.length, blob.length, ship ? "selected" : "");
  if (ship) {
    await writeFile("web/src/assets/cities.bin", blob);
    selected = true;
  }
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
