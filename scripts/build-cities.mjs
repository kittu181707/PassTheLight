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
for (const file of ["cities5000.zip", "cities15000.zip"]) {
  const values = (await rows(file))
    .map((r) => [
      r[1] === "Thenali" && r[8] === "IN" ? "Tenali" : r[1],
      countries.get(r[8]) || r[8],
      regions.get(r[8] + "." + r[10]) || "",
      +Number(r[4]).toFixed(4),
      +Number(r[5]).toFixed(4),
      +r[14],
    ])
    .sort((a, b) => b[5] - a[5]);
  const blob = gzipSync(JSON.stringify(values), { level: 9 });
  console.log(file, values.length, blob.length);
  if (blob.length <= 1200000 || file === "cities15000.zip") {
    await writeFile("web/src/cities.bin", blob);
    break;
  }
}
