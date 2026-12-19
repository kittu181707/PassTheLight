import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  copyFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { gunzipSync, unzipSync } from "fflate";
import woff from "wawoff2";
const root = fileURLToPath(new URL("../", import.meta.url));
const layer = resolve(root, "services/api/dist/film-layer");
const cache = resolve(root, "services/api/dist/cache");
const canvas = resolve(layer, "nodejs/node_modules/@napi-rs/canvas");
for (const path of [canvas, cache, layer + "/bin", layer + "/fonts"])
  mkdirSync(path, { recursive: true });
async function asset(name, url, algorithm, expected, encoding = "hex") {
  const path = resolve(cache, name);
  let bytes;
  if (existsSync(path)) bytes = readFileSync(path);
  else {
    const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok) throw Error("Film dependency unavailable: " + name);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (createHash(algorithm).update(bytes).digest(encoding) !== expected)
    throw Error("Invalid film dependency: " + name);
  if (!existsSync(path)) writeFileSync(path, bytes);
  return bytes;
}
const encoder = await asset(
  "encoder.whl",
  "https://files.pythonhosted.org/packages/5d/14/3b70aad546d18016d41ab45f41046ea0ab857a9b353fdf12f3f07a7a6f15/imageio_ffmpeg-0.8.2-py3-none-manylinux_2_28_x86_64.whl",
  "sha256",
  "4749aa8d7c46c0c194373e97d0dba0b8cee66cd1c4fcea84a91ac37d46f79dc1",
);
const file = "imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2";
const binary = unzipSync(encoder, { filter: (entry) => entry.name === file })[
  file
];
writeFileSync(layer + "/bin/ffmpeg", binary, { mode: 0o755 });
const archive = await asset(
  "skia-1.2.1.tgz",
  "https://registry.npmjs.org/@napi-rs/canvas-linux-x64-gnu/-/canvas-linux-x64-gnu-1.2.1.tgz",
  "sha512",
  "1/7y8Yx589PcQE8Xuvc0ZLRwEsjA1FonfV+ZWUS4s+pwI6Aa5i+VHUhAv+pR1692A+mIjuaH5FpH89+CFK0Nng==",
  "base64",
);
// Read the single pinned native binding without unpacking archive paths.
const tar = Buffer.from(gunzipSync(archive));
let native;
for (let i = 0; i + 512 <= tar.length;) {
  const size = parseInt(tar.toString("ascii", i + 124, i + 136), 8);
  if (!Number.isSafeInteger(size)) break;
  if (
    tar.toString("ascii", i, i + 100).split("\0")[0] ===
    "package/skia.linux-x64-gnu.node"
  ) {
    native = tar.subarray(i + 512, i + 512 + size);
    break;
  }
  i += 512 + Math.ceil(size / 512) * 512;
}
if (!native) throw Error("Missing Linux canvas binding");
writeFileSync(canvas + "/skia.linux-x64-gnu.node", native);
for (const filename of [
  "index.js",
  "geometry.js",
  "js-binding.js",
  "load-image.js",
  "package.json",
])
  copyFileSync(
    resolve(root, "node_modules/@napi-rs/canvas", filename),
    resolve(canvas, filename),
  );
for (const [family, weight, style] of [
  ["inter", 500, "normal"],
  ["cormorant-garamond", 600, "normal"],
  ["cormorant-garamond", 500, "italic"],
]) {
  const src = resolve(
    root,
    "node_modules/@fontsource",
    family,
    "files",
    family + "-latin-" + weight + "-" + style + ".woff2",
  );
  writeFileSync(
    layer + "/fonts/" + family + weight + ".ttf",
    await woff.decompress(readFileSync(src)),
  );
}
for (const script of ["telugu", "devanagari", "bengali", "tamil"]) {
  const family = "noto-sans-" + script;
  const path = resolve(
    root,
    "node_modules/@fontsource",
    family,
    "files",
    family + "-" + script + "-400-normal.woff2",
  );
  writeFileSync(
    layer + "/fonts/" + script + ".ttf",
    await woff.decompress(readFileSync(path)),
  );
}
console.log("Packaged the Linux encoder, canvas and film fonts.");
