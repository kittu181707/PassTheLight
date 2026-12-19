import * as T from "three";
import { levels, type Quality } from "./motion";
const max = levels[2],
  capacity = max.snow + max.dust + max.trail;
const seeds = Array.from(
  { length: capacity },
  () => [Math.random(), Math.random(), Math.random(), Math.random()] as const,
);
export function particles() {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  const style = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("style", style);
  const uniforms = { ratio: { value: 1 } };
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms,
    vertexShader: `
attribute vec3 style;
uniform float ratio;
varying vec2 look;
void main(){
 look=style.yz;
 gl_PointSize=style.x*ratio;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: `
varying vec2 look;
void main(){
 vec2 q=abs(gl_PointCoord*2.-1.);
 float r=length(q);
 float a=1.-smoothstep(.04,1.,r);
 if(look.y>.5) a=a*a+exp(-min(q.x,q.y)*18.)*max(0.,1.-r);
 gl_FragColor=vec4(mix(vec3(.76,.87,1.),vec3(1.,.75,.34),look.y),a*look.x);
}`,
  });
  const cloud = new T.Points(geometry, material);
  cloud.frustumCulled = false;
  let prevX = 0,
    prevY = 0,
    cursor = 0;
  const sparks = Array.from({ length: max.trail }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
  }));
  function update(
    t: number,
    dt: number,
    x: number,
    y: number,
    r: number,
    w: number,
    h: number,
    dx: number,
    dy: number,
    quality: Quality,
    reduced: boolean,
    moving: boolean,
    burst: boolean,
  ) {
    let n = 0;
    const level = levels[quality];
    const count = (num: number) => (reduced ? Math.ceil(num * 0.16) : num);
    for (let i = 0; i < count(level.snow); i++) {
      const [a, b, c, d] = seeds[i]!,
        depth = c * c;
      const px =
        (a * w + Math.sin(t * 0.42 + b * 34) * 17 + dx * depth * 28 + w) % w;
      const py = (b * h + t * (9 + depth * 43) + dy * depth * 28 + h) % h;
      positions.setXYZ(n, px, h - py, depth * 580 - 420);
      style.setXYZ(n++, 1.6 + depth * (d > 0.94 ? 13 : 5), 0.23 + 0.45 * c, 0);
    }
    for (let i = 0; i < count(level.dust) && r > 0; i++) {
      const [a, b, c, d] = seeds[max.snow + i]!;
      const angle = a * 6.28 + t * (0.27 + 0.23 * b),
        radius = r * (0.74 + b * b * 1.32);
      const u = Math.cos(angle) * radius,
        v = Math.sin(angle) * radius;
      positions.setXYZ(
        n,
        x + u,
        h - y + v * 0.43 + u * 0.22 + (c - 0.5) * r * 0.68,
        v,
      );
      style.setXYZ(
        n++,
        2 + d ** 6 * 10,
        (0.47 + 0.44 * Math.sin(a * 232 + t * 2.8)) * (1 - b * 0.63),
        1,
      );
    }
    if (!reduced) {
      const emit = burst
        ? 56
        : moving
          ? Math.min(24, Math.ceil(Math.hypot(x - prevX, y - prevY) / 3))
          : 0;
      for (let i = 0; i < emit; i++) {
        const s = sparks[cursor++ % level.trail]!,
          angle = Math.random() * 6.28,
          speed = (burst ? 220 : 66) * Math.random(),
          f = burst ? 0 : i / emit;
        s.x = x + (prevX - x) * f;
        s.y = y + (prevY - y) * f;
        s.vx = Math.cos(angle) * speed;
        s.vy = Math.sin(angle) * speed;
        s.life = 0.5 + Math.random() * 0.5;
      }
      for (let i = 0; i < level.trail; i++) {
        const s = sparks[i]!;
        if (s.life <= 0) continue;
        s.life -= dt * 1.28;
        s.x += dt * s.vx;
        s.y += s.vy * dt;
        s.vy += 125 * dt;
        positions.setXYZ(n, s.x, h - s.y, 0);
        style.setXYZ(n++, 3 + s.life * 8, Math.max(0, s.life), 1);
      }
    }
    prevX = x;
    prevY = y;
    geometry.setDrawRange(0, n);
    positions.needsUpdate = style.needsUpdate = true;
  }
  return {
    cloud,
    update,
    uniforms,
    rebase(x: number, y: number) {
      prevX = x;
      prevY = y;
    },
  };
}
