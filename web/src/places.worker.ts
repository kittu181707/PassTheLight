import { catalog, unpack } from "./cities";
let find: ReturnType<typeof catalog>;
self.onmessage = async ({ data }) => {
  if (data instanceof ArrayBuffer) {
    try {
      const stream = new Response(data).body!.pipeThrough(
        new DecompressionStream("gzip"),
      );
      find = catalog(
        unpack(new Uint8Array(await new Response(stream).arrayBuffer())),
      );
      self.postMessage({ ready: true });
    } catch {
      self.postMessage({ failed: true });
    }
  } else {
    const start = performance.now();
    const rows = find(data.query);
    self.postMessage({ id: data.id, rows, elapsed: performance.now() - start });
  }
};
