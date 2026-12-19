import { Palm, HandButton } from "./Palm";
import { Fir, useLighting } from "./Tree";
import { useEffect, useRef, useState } from "react";
import { StarCanvas, useSceneStats } from "./StarCanvas";
import type { StarEngine } from "./engine/StarEngine";
import type { Edge, Quality } from "./engine/motion";
import { sound } from "./engine/audio";
import "./lab.css";
export function Lab({ tree = false }: { tree?: boolean }) {
  const [camera, enable] = useState(false);
  const [at, setAt] = useState<number>();
  const { seconds } = useLighting(at);
  const engine = useRef<StarEngine | null>(null);
  const last = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 });
  const [edge, setEdge] = useState<Edge>("right");
  const [status, setStatus] = useState("Drag and flick the star");
  const { quality, fps, dpr } = useSceneStats();
  useEffect(() => {
    if (!fps) return;
    return engine.current?.onEvent(setStatus);
  }, [fps]);
  const center = () => engine.current?.hold(innerWidth / 2, innerHeight * 0.44);
  if (tree)
    return (
      <main className="previewTree">
        <button
          className="primary"
          onClick={() => setAt(at ? undefined : Date.now() + 8000)}
        >
          {!at
            ? "Preview tree lighting"
            : seconds > 0
              ? "Countdown · " + seconds
              : "Reset tree"}
        </button>
        <Fir lit={!!at && seconds === 0} />
      </main>
    );
  return (
    <main className="lab">
      {camera ? (
        <Palm
          engine={engine}
          incoming={false}
          stop={() => enable(false)}
          onCatch={() => engine.current?.catchStar()}
          onThrow={(vx, vy) => {
            const result = engine.current?.release(vx, vy);
            if (result) setEdge(result.edge);
          }}
        />
      ) : (
        <HandButton
          start={() => {
            engine.current?.reset();
            enable(true);
          }}
        />
      )}
      <StarCanvas controller={engine} />
      <div
        className="stage"
        onPointerDown={(e) => {
          enable(false);
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = {
            x: e.clientX,
            y: e.clientY,
            t: e.timeStamp,
            vx: 0,
            vy: 0,
          };
          engine.current?.hold(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const p = last.current,
            dt = Math.max(1, e.timeStamp - p.t);
          last.current = {
            x: e.clientX,
            y: e.clientY,
            t: e.timeStamp,
            vx: ((e.clientX - p.x) * 1000) / dt,
            vy: ((e.clientY - p.y) * 1000) / dt,
          };
          engine.current?.moveHold(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          const { vx, vy, t } = last.current;
          if (e.timeStamp - t < 100 && Math.hypot(vx, vy) > 240) {
            const result = engine.current?.release(vx, vy);
            if (result) setEdge(result.edge);
          } else engine.current?.reset();
        }}
        onPointerCancel={() => engine.current?.reset()}
      />
      <section>
        <output>
          {fps} fps · {dpr.toFixed(2)}× · {status}
        </output>
        <strong className="fallback">3D scene unavailable</strong>
        <div>
          <select
            aria-label="Edge"
            value={edge}
            onChange={(e) => setEdge(e.target.value as Edge)}
          >
            {["left", "right", "top", "bottom"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Quality"
            value={quality}
            onChange={(e) =>
              engine.current?.setQuality(Number(e.target.value) as Quality)
            }
          >
            {["Low", "Medium", "High"].map((v, i) => (
              <option value={i} key={v}>
                {v}
              </option>
            ))}
          </select>
          <label>
            Tier{" "}
            <input
              type="range"
              min="0"
              max="6"
              defaultValue="1"
              onChange={(e) => engine.current?.setTier(+e.target.value)}
            />
          </label>
          <input
            aria-label="Star color"
            type="color"
            defaultValue="#ffb43f"
            onChange={(e) => engine.current?.setColor(e.target.value)}
          />
        </div>
        <div>
          <button onClick={center}>Hold / catch</button>
          <button
            onClick={() =>
              engine.current?.moveHold(innerWidth * 0.33, innerHeight * 0.32)
            }
          >
            Move
          </button>
          <button onClick={() => engine.current?.release(1350, -460)}>
            Flick
          </button>
          <button onClick={() => engine.current?.flyOut(edge)}>Fly out</button>
          <button onClick={() => engine.current?.flyIn(edge)}>Fly in</button>
          <button onClick={() => engine.current?.hover(edge)}>Hover</button>
          <button onClick={() => engine.current?.reset()}>Reset</button>
        </div>
        <div>
          Sound
          {(["touch", "throw", "catch", "memory", "finale"] as const).map(
            (cue) => (
              <button
                key={cue}
                onClick={() => sound.play(cue, edge === "left" ? -1 : 1)}
              >
                {cue}
              </button>
            ),
          )}
          <button
            onClick={() => {
              sound.startHold();
              window.setTimeout(() => sound.stopHold(), 1300);
            }}
          >
            shimmer
          </button>
        </div>
      </section>
    </main>
  );
}
