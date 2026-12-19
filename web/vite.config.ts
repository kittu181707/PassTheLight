import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import ssl from "@vitejs/plugin-basic-ssl";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

// The Lambda site fallback returns base64 bodies. Split the large runtime
// into cacheable parts which also work behind that response size limit.
function visionAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const files = new Map<string, Buffer>();
  function add(data: Buffer, ext: string) {
    const path =
      "/assets/hand-" +
      createHash("sha256").update(data).digest("hex").slice(0, 16) +
      ext;
    files.set(path, data);
    return path;
  }
  const source = (ext: string) =>
    readFileSync(
      require.resolve("@mediapipe/tasks-vision/vision_wasm_internal." + ext),
    );
  const loader = add(source("js"), ".js");
  const binary = source("wasm"),
    parts: string[] = [];
  for (let i = 0; i < binary.length; i += 3600000)
    parts.push(add(binary.subarray(i, i + 3600000), ".bin"));
  return {
    name: "vision-assets",
    config: () => ({
      define: { __HAND_RUNTIME__: JSON.stringify({ loader, parts }) },
    }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url ?? "",
          data = files.get(path);
        if (!data) return next();
        res.setHeader(
          "Content-Type",
          path.endsWith(".js") ? "text/javascript" : "application/octet-stream",
        );
        res.end(data);
      });
    },
    generateBundle() {
      for (const [url, source] of files)
        this.emitFile({ type: "asset", fileName: url.slice(1), source });
    },
  };
}
export default defineConfig(({ mode }) => ({
  plugins: [visionAssets(), react(), tailwind(), mode === "https" && ssl()],
}));
