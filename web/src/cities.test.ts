import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { catalog } from "./cities";
import { City } from "@ptl/shared";
it("searches the generated cities by population and normalized name", () => {
  const rows = JSON.parse(
    gunzipSync(readFileSync("web/src/cities.bin")).toString(),
  );
  const find = catalog(rows);
  for (const city of [
    "Guntur",
    "Vijayawada",
    "Tenali",
    "Narasaraopet",
    "Visakhapatnam",
    "Hyderabad",
    "Bengaluru",
    "Kuala Lumpur",
    "Zurich",
    "Sao Paulo",
    "Nuuk",
  ]) {
    const results = find(city);
    expect(results.length, city).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(8);
    results.forEach((c) => City.parse(c));
  }
  expect(find("zurich")[0]?.name).toBe("Zürich");
  expect(find("sao paulo")[0]?.name).toBe("São Paulo");
});
