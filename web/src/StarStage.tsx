import { useEffect, useRef, useState, type RefObject } from "react";
import type { Star } from "@ptl/shared";
import { StarCanvas } from "./StarCanvas";
import type { StarEngine } from "./engine/StarEngine";
import { opposite } from "./handoff";
import type { localState } from "./lib/realtime/reconcile";
type Props = {
  hidden: boolean;
  lit?: boolean;
  focus?: boolean;
  mode: ReturnType<typeof localState>;
  star: Star;
  controller: RefObject<StarEngine | null>;
  disabled: boolean;
  onThrow: (x: number, y: number) => void;
  onCatch: () => void;
};
function point(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top, t: e.timeStamp };
}
export function StarStage({
  hidden,
  lit,
  focus,
  mode,
  star,
  controller,
  disabled,
  onThrow,
  onCatch,
}: Props) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [engine, setEngine] = useState<StarEngine>();
  const pointer = useRef<{
    id: number;
    x: number;
    y: number;
    t: number;
    vx: number;
    vy: number;
  }>(undefined);
  const timer = useRef(0);
  const version = star.version;
  const edge = star.state === "in_flight" ? opposite[star.edge] : undefined;
  const spin = star.state === "in_flight" ? star.spin : undefined;
  const last = useRef<string>("");
  const active = mode === "holding" || mode === "incoming";
  useEffect(() => {
    if (!engine)
      return () => {
        clearTimeout(timer.current);
        pointer.current = undefined;
      };
    engine.resize(anchor.current!);
    if (focus) {
      if (last.current === "incoming") engine.catchStar();
      else engine.reset();
      last.current = mode;
      const burst = lit ? window.setTimeout(() => engine.illuminate(), 550) : 0;
      return () => clearTimeout(burst);
    }
    engine.setTier(Math.min(6, star.hop + 1));
    if (mode === "incoming" && edge) engine.flyIn(edge, spin);
    else if (mode === "holding") {
      if (last.current === "incoming") engine.catchStar();
      else engine.reset();
    } else if (mode !== "outgoing" || !engine.departing) engine.hide();
    last.current = mode;
    return () => {
      clearTimeout(timer.current);
      pointer.current = undefined;
    };
  }, [engine, focus, lit, version, mode, star.hop, edge, spin]);
  function cancel() {
    clearTimeout(timer.current);
    pointer.current = undefined;
    if (mode === "holding") engine?.reset();
  }
  function down(e: PointerEvent) {
    if ((e.target as Element).closest("button,input,select,dialog,[data-hud]"))
      return;
    if (hidden || !active || disabled || !e.isPrimary || e.button !== 0) return;
    const p = point(e),
      starPos = engine?.position;
    const near =
      !starPos ||
      Math.hypot(p.x - starPos.x, p.y - starPos.y) <
        Math.max(44, starPos.radius * 1.45 + 16);
    if (!near || focus) return;

    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointer.current = { id: e.pointerId, ...p, vx: 0, vy: 0 };
    if (mode === "holding") {
      engine?.hold(p.x, p.y);
      navigator.vibrate?.(12);
    } else if (near)
      timer.current = window.setTimeout(() => {
        pointer.current = undefined;
        onCatch();
      }, 260);
  }
  function move(e: PointerEvent) {
    const start = pointer.current;
    if (!start || start.id !== e.pointerId || disabled) return;
    const p = point(e),
      dx = p.x - start.x,
      dy = p.y - start.y;
    if (mode === "incoming") {
      const target = engine?.position;
      if (Math.hypot(dx, dy) > 24) clearTimeout(timer.current);
      if (
        Math.hypot(dx, dy) > 40 &&
        (!target ||
          Math.min(
            Math.hypot(target.x - p.x, target.y - p.y),
            Math.hypot(target.x - start.x, target.y - start.y),
          ) <
            target.radius * 1.6 + 24)
      ) {
        pointer.current = undefined;
        onCatch();
      }
    } else {
      const dt = Math.max(4, p.t - start.t);
      if (dx || dy)
        pointer.current = {
          id: start.id,
          ...p,
          vx: (dx * 1000) / dt,
          vy: (dy * 1000) / dt,
        };
      engine?.moveHold(p.x, p.y);
    }
  }
  function up(e: PointerEvent) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (
      !disabled &&
      mode === "holding" &&
      e.timeStamp - p.t < 110 &&
      Math.hypot(p.vx, p.vy) > 330
    ) {
      pointer.current = undefined;
      onThrow(p.vx, p.vy);
    } else cancel();
  }
  useEffect(() => {
    const scene = anchor.current!.closest<HTMLElement>(".ritual")!;
    const lost = () => {
      if (pointer.current) cancel();
    };
    scene.addEventListener("pointerdown", down);
    scene.addEventListener("pointermove", move);
    scene.addEventListener("pointerup", up);
    scene.addEventListener("pointercancel", lost);
    scene.addEventListener("lostpointercapture", lost);
    return () => {
      scene.removeEventListener("pointerdown", down);
      scene.removeEventListener("pointermove", move);
      scene.removeEventListener("pointerup", up);
      scene.removeEventListener("pointercancel", lost);
      scene.removeEventListener("lostpointercapture", lost);
    };
  });
  return (
    <div className={"starStage " + (active ? "active" : "")}>
      <span className="starAnchor" ref={anchor} aria-hidden="true" />
      <StarCanvas anchor={anchor} controller={controller} onReady={setEngine} />
      {(active || focus) && (
        <span className="flatStar" aria-hidden>
          ★
        </span>
      )}
    </div>
  );
}
