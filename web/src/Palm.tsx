import { useEffect, useRef, useState, type RefObject } from "react";
import { Hand, CameraOff } from "lucide-react";
import { palm, Sweep } from "./engine/hand";
import type { StarEngine } from "./engine/StarEngine";
import type { tracker } from "./engine/vision";
type Props = {
  engine: RefObject<StarEngine | null>;
  incoming: boolean;
  onThrow: (x: number, y: number) => void;
  onCatch: () => void;
  stop: () => void;
};
export function Palm({ engine, incoming, onThrow, onCatch, stop }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [label, status] = useState("Preparing hand tracking…");
  const [failed, fail] = useState(false);
  const latest = useRef({ onThrow, onCatch, stop });
  useEffect(() => {
    latest.current = { onThrow, onCatch, stop };
  });
  useEffect(() => {
    const element = video.current!,
      abort = new AbortController();
    let stream: MediaStream | undefined,
      detector: Awaited<ReturnType<typeof tracker>> | undefined;
    let holdId: number | undefined;
    let frame = 0,
      last = -1,
      held = false,
      prior: { x: number; y: number } | undefined,
      lost = 0,
      lastVideo = -1;
    const gesture = new Sweep();
    function cleanup() {
      abort.abort();
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      element.srcObject = null;
      detector?.close();
      detector = undefined;
      if (
        held &&
        holdId === engine.current?.holdId &&
        !engine.current?.departing
      )
        engine.current?.reset();
      held = false;
    }
    function exit() {
      cleanup();
      latest.current.stop();
    }
    function visibility() {
      if (document.hidden) exit();
    }
    function error() {
      if (abort.signal.aborted) return;
      cleanup();
      fail(true);
      status("Camera unavailable. Touch and buttons still work.");
    }
    function tick(now: number) {
      if (abort.signal.aborted) return;
      if (document.querySelector("dialog[open]")) {
        exit();
        return;
      }
      frame = requestAnimationFrame(tick);
      if (
        !detector ||
        now - last < 55 ||
        element.readyState < 2 ||
        lastVideo === element.currentTime
      )
        return;
      lastVideo = element.currentTime;
      last = now;
      try {
        const results = detector.detectForVideo(element, now);
        const palms = results.landmarks
          .map((p) => palm(p, element.videoWidth / element.videoHeight))
          .filter((p) => p !== undefined);
        const distance = (p: { x: number; y: number }) =>
          prior ? Math.hypot(p.x - prior.x, p.y - prior.y) : 0;
        const p = palms.sort((a, b) => distance(a) - distance(b))[0];
        if (!p) {
          if (!lost) lost = now;
          if (now - lost > 250) {
            if (held) engine.current?.reset();
            held = false;
            prior = undefined;
            gesture.reset();
            status("Show an open palm");
          }
          return;
        }
        lost = 0;
        prior = p;
        const state = gesture.track(p, now);
        const scale = Math.min(
            element.clientWidth / element.videoWidth,
            element.clientHeight / element.videoHeight,
          ),
          w = element.videoWidth * scale,
          h = element.videoHeight * scale;
        const x = (element.clientWidth - w) / 2 + w * p.x,
          y = (element.clientHeight - h) / 2 + h * p.y;
        if (incoming) {
          status("Hold your palm still to catch");
          if (state.catchable) {
            exit();
            latest.current.onCatch();
          }
          return;
        }
        if (!state.grab) {
          status("Hold your palm open");
          return;
        }
        if (!held) {
          engine.current?.hold(x, y);
          holdId = engine.current?.holdId;
          held = true;
        }
        engine.current?.moveHold(x, y);
        status("Sweep quickly to pass");
        if (state.throwing) {
          held = false;
          exit();
          latest.current.onThrow(state.vx * w, state.vy * h);
        }
      } catch {
        error();
      }
    }
    async function start() {
      try {
        const module = await import("./engine/vision");
        if (abort.signal.aborted) return;
        const model = await module.tracker(abort.signal);
        if (abort.signal.aborted) {
          model.close();
          return;
        }
        detector = model;
        if (document.hidden || document.querySelector("dialog[open]")) {
          exit();
          return;
        }
        status("Allow the front camera");
        const source = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (abort.signal.aborted) {
          source.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = source;
        source
          .getVideoTracks()[0]
          ?.addEventListener("ended", error, { once: true });
        element.srcObject = stream;
        await element.play();
        if (abort.signal.aborted) return;
        status("Show an open palm");
        frame = requestAnimationFrame(tick);
      } catch {
        error();
      }
    }
    document.addEventListener("visibilitychange", visibility);
    void start();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      cleanup();
    };
  }, [engine, incoming]);
  return (
    <>
      <video className="palmFeed" ref={video} muted playsInline aria-hidden />
      <div className="handControls" onPointerDown={(e) => e.stopPropagation()}>
        <span role="status">{label}</span>
        <button onClick={stop}>
          <CameraOff />
          {failed ? "Close" : "Stop camera"}
        </button>
      </div>
    </>
  );
}
export function HandButton({ start }: { start: () => void }) {
  return (
    <button
      className="handStart"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={start}
      title="Live camera processing on this device. No video is saved."
    >
      <Hand />
      Use camera · On device
    </button>
  );
}
