import { memo, useEffect, useRef } from "react";
import winterUrl from "./assets/winter-3d.jpg";

// Live depth-layered falling snow + soft foreground bokeh over the photorealistic plate
function mountSnow(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  type Flake = {
    x: number;
    y: number;
    r: number;
    vy: number;
    vx: number;
    a: number;
    phase: number;
    warm: boolean;
  };

  let w = 1,
    h = 1,
    dpr = 1;
  let flakes: Flake[] = [];

  const seed = () => {
    const count = Math.min(180, Math.max(70, Math.round((w * h) / 7800)));
    flakes = Array.from({ length: count }, (_, i) => {
      const near = i % 9 === 0;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: near ? 4 + Math.random() * 5.5 : 0.8 + Math.random() * 2.1,
        vy: near ? 26 + Math.random() * 22 : 12 + Math.random() * 24,
        vx: (Math.random() - 0.5) * 10,
        a: near ? 0.16 + Math.random() * 0.2 : 0.28 + Math.random() * 0.56,
        phase: Math.random() * Math.PI * 2,
        warm: near && Math.random() > 0.45,
      };
    });
  };

  const resize = () => {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  };
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();

  let running = true;
  let frame = 0;
  let last = performance.now();
  let t = 0;

  const draw = (now: number) => {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const still = reduced.matches;
    if (!still) t += dt;

    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      if (!still) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(t * 0.6 + f.phase) * 12) * dt;
        if (f.y > h + 14) {
          f.y = -12;
          f.x = Math.random() * w;
        }
        if (f.x < -14) f.x = w + 12;
        if (f.x > w + 14) f.x = -12;
      }
      if (f.r > 3.2) {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(
          0,
          f.warm
            ? `rgba(255,232,174,${f.a})`
            : `rgba(228,242,255,${f.a})`,
        );
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(238,246,255,${f.a})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!still) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  return () => {
    running = false;
    cancelAnimationFrame(frame);
    obs.disconnect();
  };
}

export const Winter = memo(function Winter() {
  const snowRef = useRef<HTMLCanvasElement>(null);
  const bgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = snowRef.current;
    if (!el) return;
    return mountSnow(el);
  }, []);

  useEffect(() => {
    const img = bgRef.current;
    if (!img) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let tx = 0,
      ty = 0,
      cx = 0,
      cy = 0,
      raf = 0;
    const onMove = (e: PointerEvent) => {
      tx = ((e.clientX / Math.max(1, innerWidth)) * 2 - 1) * -10;
      ty = ((e.clientY / Math.max(1, innerHeight)) * 2 - 1) * -6;
    };
    const tick = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      img.style.transform = `scale(1.04) translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="winter" aria-hidden>
      <img ref={bgRef} className="winterPlate" src={winterUrl} alt="" />
      <canvas ref={snowRef} className="winterSnow" />
    </div>
  );
});
