import { useEffect, useRef, type RefObject } from "react";
import { create } from "zustand";
import type { StarEngine, Stats } from "./engine/StarEngine";
export const useSceneStats = create<Stats & { changes: string[] }>()(() => ({
  fps: 0,
  quality: 2,
  dpr: 1,
  changes: [],
}));
export function StarCanvas({
  anchor,
  onReady,
  controller,
}: {
  onReady?: (value: StarEngine) => void;
  anchor?: RefObject<HTMLElement | null>;
  controller: RefObject<StarEngine | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    let active = true;
    const resize = () =>
      controller.current?.resize(anchor?.current ?? undefined);
    const observer = new ResizeObserver(resize);
    const lost = (event: Event) => {
      event.preventDefault();
      delete el.dataset.ready;
    };
    const restored = () => {
      resize();
      el.dataset.ready = "true";
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    void import("./engine/StarEngine")
      .then(({ StarEngine }) => {
        if (!active) return;
        const engine = new StarEngine();
        controller.current = engine;
        engine.onStats = (stats) =>
          useSceneStats.setState((old) => ({
            ...stats,
            changes:
              stats.quality === old.quality
                ? old.changes
                : [
                    "Quality " + old.quality + " → " + stats.quality,
                    ...old.changes,
                  ].slice(0, 4),
          }));
        engine.mount(el);
        onReady?.(engine);
        resize();
        observer.observe(el);
        if (anchor?.current) observer.observe(anchor.current);
        void document.fonts.ready.then(() => {
          if (active) resize();
        });
        el.dataset.ready = "true";
      })
      .catch(() => {
        if (active) {
          controller.current?.dispose();
          controller.current = null;
          el.dataset.failed = "true";
        }
      });
    return () => {
      active = false;
      observer.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      controller.current?.dispose();
      controller.current = null;
      useSceneStats.setState({ fps: 0 });
    };
  }, [anchor, controller, onReady]);
  return <canvas aria-hidden="true" className="sceneCanvas" ref={canvas} />;
}
