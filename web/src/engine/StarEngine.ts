import * as T from "three";
import { sound } from "./audio";
import { jewel, sprite, spriteMap } from "./jewel";
import { particles } from "./particles";
import {
  edgePoint,
  flick,
  levels,
  stepQuality,
  type Edge,
  type Quality,
} from "./motion";
type EventName = "grabbed" | "thrown" | "arrived" | "caught";
export type Stats = { fps: number; quality: Quality; dpr: number };
type Point = { x: number; y: number };
type Flight = { from: Point; to: Point; age: number; out: boolean };
export class StarEngine {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(0, 1, 1, 0, 0.1, 4000);
  private renderer?: T.WebGLRenderer;
  private gold = new T.Color("#ffb43f");
  private star = jewel(this.gold);
  private field = particles();
  private mist = spriteMap();
  private cross = spriteMap(true);
  private glow = sprite(this.mist, this.gold, 0.58);
  private shaft = sprite(this.mist, this.gold, 0.36);
  private flares = Array.from({ length: 5 }, () =>
    sprite(this.cross, new T.Color("#fff8dd"), 1),
  );
  private motion = matchMedia("(prefers-reduced-motion: reduce)");
  private w = 1;
  private h = 1;
  private radius = 1;
  private center = { x: 0, y: 0 };
  private pos = this.center;
  private target = this.center;
  private pointer = { x: 0, y: 0 };
  private lean = { x: 0, y: 0 };
  private flight?: Flight;
  private state: "idle" | "held" | "waiting" | "away" = "idle";
  private spin = 0;
  private arrivalEdge: Edge = "left";
  private pulse = 0;
  private burst = false;
  private quality: Quality = 2;
  private elapsed = 0;
  private frames = 0;
  private stable = 0;
  private last = 0;
  private time = 0;
  private listeners = new Set<(event: EventName) => void>();
  onStats?: (stats: Stats) => void;
  onEvent(cb: (event: EventName) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
  private emit(event: EventName) {
    this.listeners.forEach((cb) => cb(event));
  }
  mount(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    this.camera.position.z = 2000;
    this.scene.add(this.field.cloud, this.glow, this.shaft, this.star.root);
    this.flares.forEach((flare, i) => {
      const a = Math.PI * 0.5 + i * Math.PI * 0.4;
      flare.position.set(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.09);
      this.star.root.add(flare);
    });
    this.setTier(1);
    this.resize();
    window.addEventListener("pointermove", this.parallax);
    document.addEventListener("visibilitychange", this.visibility);
    this.visibility();
  }
  private visibility = () => {
    this.last = 0;
    if (document.hidden) sound.stopHold();
    this.renderer?.setAnimationLoop(
      document.hidden || !this.renderer.domElement.clientWidth
        ? null
        : this.draw,
    );
  };
  private parallax = (e: PointerEvent) => {
    this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  };
  private onStage = false;
  private anchor?: HTMLElement;
  resize(anchor?: HTMLElement) {
    this.anchor = anchor;
    this.onStage = !!anchor?.classList.contains("starAnchor");
    if (!this.renderer) return;
    const box = this.renderer.domElement.getBoundingClientRect(),
      spot = anchor?.getBoundingClientRect();
    this.w = Math.max(1, box.width);
    this.h = Math.max(1, box.height);
    this.center = spot
      ? {
          x: spot.left - box.left + spot.width / 2,
          y: spot.top - box.top + spot.height / 2,
        }
      : { x: this.w / 2, y: this.h * 0.44 };
    this.radius = spot
      ? spot.height * 0.51
      : Math.min(166, this.w * 0.22, this.h * 0.18);
    if (this.state === "idle" && !this.flight)
      this.pos = this.target = this.center;
    if (this.state === "waiting" && !this.flight)
      this.target = this.onStage
        ? this.center
        : this.point(this.arrivalEdge, this.radius * 1.22);
    if (this.flight && !this.flight.out)
      this.flight.to = this.onStage
        ? this.center
        : this.point(this.arrivalEdge, this.radius * 1.22);
    this.camera.right = this.w;
    this.camera.top = this.h;
    this.camera.updateProjectionMatrix();
    this.setQuality(this.quality);
    this.visibility();
  }
  setQuality(level: Quality) {
    this.quality = level;
    this.stable = 0;
    const ratio = Math.min(devicePixelRatio, levels[level].ratio);
    this.field.uniforms.ratio.value = ratio;
    this.renderer?.setPixelRatio(ratio);
    this.renderer?.setSize(this.w, this.h, false);
    this.report();
  }
  private report(fps = 0) {
    this.onStats?.({
      fps,
      quality: this.quality,
      dpr: this.field.uniforms.ratio.value,
    });
  }
  setColor(hex: string) {
    this.gold.set(hex);
    this.glow.material.color.copy(this.gold);
    this.shaft.material.color.copy(this.gold);
  }
  setTier(n: number) {
    this.star.setTier(Math.floor(n));
  }
  illuminate() {
    this.pulse = 1;
    this.burst = true;
  }
  holdId = 0;
  hold(x: number, y: number) {
    this.holdId++;
    const caught = this.state === "waiting" || this.flight?.out === false;
    if (this.state === "away" && !this.flight) this.pos = { x, y };
    this.flight = undefined;
    this.state = "held";
    this.target = { x, y };
    this.illuminate();
    sound.play(caught ? "catch" : "touch");
    sound.startHold();
    this.emit(caught ? "caught" : "grabbed");
  }
  moveHold(x: number, y: number) {
    if (this.state === "held") this.target = { x, y };
  }
  get position() {
    return { ...this.pos, radius: this.radius };
  }
  get departing() {
    return !!this.flight?.out;
  }
  hide() {
    this.flight = undefined;
    this.state = "away";
    this.pos = this.target = this.center;
    sound.stopHold();
  }
  catchStar() {
    this.reset();
    this.illuminate();
    sound.play("catch");
    this.emit("caught");
  }
  reset() {
    this.flight = undefined;
    this.state = "idle";
    this.target = this.center;
    sound.stopHold();
  }
  release(vx: number, vy: number) {
    const result = flick(vx, vy);
    this.flyOut(result.edge, result.spin);
    return result;
  }
  private point(edge: Edge, inset: number) {
    return edgePoint(edge, this.w, this.h, inset, this.pos.x, this.pos.y);
  }
  flyOut(edge: Edge, spin = edge === "left" ? 2 : -2) {
    sound.stopHold();
    sound.play("throw", edge === "left" ? -1 : edge === "right" ? 1 : 0);
    this.spin = spin;
    this.flight = {
      from: this.pos,
      to: this.point(edge, -this.radius * 1.8),
      age: 0,
      out: true,
    };
    this.emit("thrown");
  }
  flyIn(edge: Edge, spin?: number) {
    this.arrivalEdge = edge;
    sound.stopHold();
    this.state = "away";
    this.spin = Math.max(-4, Math.min(4, spin ?? (edge === "left" ? -1 : 1)));
    this.pos = this.point(edge, -this.radius * 1.8);
    this.field.rebase(this.pos.x, this.pos.y);
    this.flight = {
      from: this.pos,
      to: this.onStage ? this.center : this.point(edge, this.radius * 1.22),
      age: 0,
      out: false,
    };
  }
  hover(edge: Edge) {
    this.arrivalEdge = edge;
    sound.stopHold();
    this.state = "waiting";
    this.flight = undefined;
    this.target = this.point(edge, this.radius * 1.22);
  }
  private draw = (now: number) => {
    if (
      this.onStage &&
      this.anchor
        ?.closest(".ritual")
        ?.querySelector(".mapDialog[open],.cinema[open]")
    )
      return;

    if (
      this.onStage &&
      this.anchor &&
      !this.flight &&
      (this.state === "idle" || this.state === "waiting")
    ) {
      const spot = this.anchor.getBoundingClientRect();
      this.target = { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2 };
      this.radius = spot.height * 0.51;
    }
    const ms = this.last ? now - this.last : 16.67;
    this.last = now;
    this.elapsed += ms;
    this.frames++;
    if (this.elapsed >= 1000) {
      const avg = this.elapsed / this.frames,
        next = stepQuality(this.quality, avg);
      if (next === this.quality) this.stable = 0;
      else if (++this.stable >= (next < this.quality ? 2 : 10))
        this.setQuality(next);
      this.report(Math.round(1000 / avg));
      this.elapsed = this.frames = 0;
    }
    const reduced = this.motion.matches,
      dt = Math.min(0.05, ms / 1000);
    if (!reduced) this.time += dt;
    const t = this.time,
      flight = this.flight;
    let rotation = 0,
      scale = 1;
    if (flight) {
      flight.age += dt;
      const u = reduced
        ? 1
        : Math.min(1, flight.age / (flight.out ? 0.59 : 0.84));
      const k = flight.out ? u * u : 1 - (1 - u) ** 3;
      this.pos = {
        x: T.MathUtils.lerp(flight.from.x, flight.to.x, k),
        y:
          T.MathUtils.lerp(flight.from.y, flight.to.y, k) -
          Math.sin(k * Math.PI) * this.radius * 0.63,
      };
      rotation = this.spin * Math.PI * 2 * (flight.out ? k : k - 1);
      scale = flight.out ? 1 - 0.7 * k : 0.3 + 0.7 * k;
      if (u === 1) {
        this.flight = undefined;
        this.target = this.pos;
        this.state = flight.out ? "away" : "waiting";
        if (!flight.out) {
          this.illuminate();
          sound.play("memory");
          this.emit("arrived");
        }
      }
    } else {
      const follow = reduced ? 1 : 1 - Math.exp(-dt * 18);
      this.pos = {
        x: T.MathUtils.lerp(this.pos.x, this.target.x, follow),
        y: T.MathUtils.lerp(this.pos.y, this.target.y, follow),
      };
    }
    const moving = !!flight || this.state === "held";
    const visible = !!this.flight || this.state !== "away";
    const { root, uniforms } = this.star;
    root.visible = this.glow.visible = this.shaft.visible = visible;
    this.pulse = Math.max(0, this.pulse - dt * 1.26);
    const pulse = reduced ? 0 : this.pulse ** 2;
    this.lean.x = T.MathUtils.damp(
      this.lean.x,
      reduced ? 0 : this.pointer.x,
      4,
      dt,
    );
    this.lean.y = T.MathUtils.damp(
      this.lean.y,
      reduced ? 0 : this.pointer.y,
      4,
      dt,
    );
    const x = this.pos.x,
      y = this.pos.y + (moving ? 0 : Math.sin(t * 1.41) * this.radius * 0.047);
    const r = this.radius * scale * (1 + 0.092 * pulse);
    root.position.set(x, this.h - y, 0);
    root.scale.setScalar(r);
    root.rotation.set(
      0.12 + 0.17 * Math.sin(t * 0.84) + this.lean.y * 0.32,
      0.22 * Math.cos(t * 0.93) + this.lean.x * 0.46 + rotation,
      0.058 * Math.sin(t * 0.65) + rotation * 0.25,
    );
    uniforms.time.value = t;
    uniforms.pulse.value = pulse;
    this.glow.position.set(x, this.h - y, -r * 1.2);
    this.glow.scale.setScalar(r * 7.6);
    this.glow.material.opacity = 0.56 + 0.065 * Math.cos(t * 2) + 0.28 * pulse;
    this.shaft.position.copy(this.glow.position);
    this.shaft.scale.set(r * 9, r * 0.13, 1);
    this.shaft.material.opacity = 0.22 + 0.12 * Math.sin(t) + 0.34 * pulse;
    this.flares.forEach((flare, i) => {
      const a = reduced
        ? 0.24
        : Math.max(0, Math.cos(t * 1.59 + i * 8.67)) ** 12;
      flare.scale.setScalar(0.29 + 0.94 * a);
      flare.material.opacity = 0.28 + 0.72 * a;
    });
    this.field.update(
      t,
      dt,
      x,
      y,
      visible ? r : 0,
      this.w,
      this.h,
      this.lean.x,
      this.lean.y,
      this.quality,
      reduced,
      moving,
      this.burst,
    );
    this.burst = false;
    this.renderer?.render(this.scene, this.camera);
  };
  dispose() {
    window.removeEventListener("pointermove", this.parallax);
    document.removeEventListener("visibilitychange", this.visibility);
    this.renderer?.setAnimationLoop(null);
    sound.stopHold();
    this.listeners.clear();
    this.scene.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (
        obj instanceof T.Mesh ||
        obj instanceof T.Line ||
        obj instanceof T.Points
      )
        obj.geometry.dispose();
      if ("material" in obj && obj.material instanceof T.Material)
        obj.material.dispose();
    });
    this.mist.dispose();
    this.cross.dispose();
    this.renderer?.dispose();
  }
}
