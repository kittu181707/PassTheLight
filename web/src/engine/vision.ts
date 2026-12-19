import { HandLandmarker } from "@mediapipe/tasks-vision";
declare const __HAND_RUNTIME__: { loader: string; parts: string[] };
const model =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
export async function tracker(signal: AbortSignal) {
  const bytes = async (url: string) => {
    const res = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!res.ok) throw Error("Missing hand tracking assets");
    return res.arrayBuffer();
  };
  const [data, ...parts] = await Promise.all([
    bytes(model),
    ...__HAND_RUNTIME__.parts.map(bytes),
  ]);
  const wasm = URL.createObjectURL(
    new Blob(parts, { type: "application/wasm" }),
  );
  try {
    return await HandLandmarker.createFromOptions(
      { wasmLoaderPath: __HAND_RUNTIME__.loader, wasmBinaryPath: wasm },
      {
        baseOptions: { modelAssetBuffer: new Uint8Array(data!) },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.65,
        minTrackingConfidence: 0.6,
      },
    );
  } finally {
    URL.revokeObjectURL(wasm);
  }
}
