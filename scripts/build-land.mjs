// Generate the lazy globe's 1.75 degree dot grid from Natural Earth land polygons.
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import atlas from "world-atlas/land-50m.json" with { type: "json" };
import { writeFileSync } from "node:fs";
const land = feature(atlas, atlas.objects.land);
const dots = [];
for (let y = -86; y <= 85; y += 1.75) {
  const step = 1.75 / Math.cos((y * Math.PI) / 180);
  for (let x = -180; x < 180; x += step) {
    if (geoContains(land, [x, y])) dots.push([+x.toFixed(3), y]);
  }
}
writeFileSync("web/src/land.json", JSON.stringify(dots) + "\n");
console.log(dots.length, "land dots");
