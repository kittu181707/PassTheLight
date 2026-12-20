import { useMemo, useEffect, useRef, useState } from "react";
import { geoDistance, geoInterpolate, geoCentroid } from "d3-geo";
import * as T from "three";
import earthNightUrl from "./assets/earth-night.jpg";
import type { Participant, ResponseBody } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Pair = [number, number];
const point = (p: Participant): Pair => [p.city.lon, p.city.lat];
type Hop = ResponseBody<"journey">["hops"][number];
type Props = {
  participants: Participant[];
  session: Session;
  config: Config;
  count: number;
  close: () => void;
  film: () => void;
};

// Exact match to Three.js SphereGeometry default equirectangular UV mapping
function latLonToVec3(lon: number, lat: number, radius = 1): T.Vector3 {
  const phi = (lon * Math.PI) / 180;
  const theta = (lat * Math.PI) / 180;
  const cl = Math.cos(theta);
  return new T.Vector3(
    radius * cl * Math.cos(phi),
    radius * Math.sin(theta),
    -radius * cl * Math.sin(phi),
  );
}

function makeGlowSpriteTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,252,235,1)");
  g.addColorStop(0.18, "rgba(255,222,126,0.9)");
  g.addColorStop(0.45, "rgba(255,168,62,0.34)");
  g.addColorStop(1, "rgba(255,128,24,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

export default function Globe({
  participants,
  session,
  config,
  count,
  close,
  film,
}: Props) {
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const hudCanvas = useRef<HTMLCanvasElement>(null);
  const [hops, setHops] = useState<Hop[]>([]),
    [failed, fail] = useState(false),
    [retry, bump] = useState(0);
  const [playing, play] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [index, select] = useState(playing ? 0 : Infinity);
  const dragging = useRef<Pair | null>(null);
  const cursor = useRef(playing ? 0 : Infinity),
    offset = useRef<Pair>([0, 0]);
  const playingRef = useRef(playing);
  const indexRef = useRef(index);
  playingRef.current = playing;
  indexRef.current = index;

  const route = useMemo(() => {
    const person = (id: string) => participants.find((p) => p.id === id);
    const pairs = new Set<string>(),
      legs: {
        a: Participant;
        b: Participant;
        track: ReturnType<typeof geoInterpolate>;
        distRad: number;
      }[] = [];
    const places = new Map<string, Participant>();
    let km = 0;
    for (const h of hops) {
      const a = person(h.fromId),
        b = person(h.toId);
      if (!a || !b) continue;
      const key = [String(point(a)), String(point(b))].sort().join(":");
      places.set(String(point(a)), a);
      places.set(String(point(b)), b);
      const distRad = geoDistance(point(a), point(b));
      km += distRad * 6371;
      if (hops.length > 12 && pairs.has(key)) continue;
      pairs.add(key);
      legs.push({ a, b, track: geoInterpolate(point(a), point(b)), distRad });
    }
    if (!legs.length)
      places.set(String(point(participants[0]!)), participants[0]!);
    return { legs, km: Math.round(km), places: [...places.values()] };
  }, [hops, participants]);
  const { legs, places } = route;
  const current = legs[index];

  useEffect(() => {
    if (!count) return;
    const ctrl = new AbortController();
    fail(false);
    void request(config, "journey", {}, { session, signal: ctrl.signal })
      .then((result) => {
        if (!ctrl.signal.aborted) setHops(result.hops);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [config, count, session.code, session.participantId, retry]);

  useEffect(() => {
    const canvas = glCanvas.current!;
    const overlay = hudCanvas.current!;
    const ctx = overlay.getContext("2d")!;

    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(38, 16 / 9, 0.1, 100);
    const R = 1.0;

    const disposables: { dispose(): void }[] = [];
    const track = <X extends { dispose(): void }>(x: X) => {
      disposables.push(x);
      return x;
    };

    // Deep space twinkling starfield
    const starCount = 900;
    const sPos = new Float32Array(starCount * 3);
    const sSize = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const r = 14 + Math.random() * 18;
      const th = Math.acos(2 * Math.random() - 1);
      const ph = Math.random() * Math.PI * 2;
      sPos[i * 3] = r * Math.sin(th) * Math.cos(ph);
      sPos[i * 3 + 1] = r * Math.cos(th);
      sPos[i * 3 + 2] = r * Math.sin(th) * Math.sin(ph);
      sSize[i] = Math.pow(Math.random(), 2.8) * 3.0 + 0.7;
    }
    const sGeo = track(new T.BufferGeometry());
    sGeo.setAttribute("position", new T.BufferAttribute(sPos, 3));
    sGeo.setAttribute("aSize", new T.BufferAttribute(sSize, 1));
    const sMat = track(
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uRatio: { value: 1 } },
        vertexShader: `
          attribute float aSize;
          uniform float uRatio;
          void main() {
            gl_PointSize = aSize * uRatio;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.08, d) * 0.8;
            if (a < 0.01) discard;
            gl_FragColor = vec4(0.84, 0.91, 1.0, a);
          }
        `,
      }),
    );
    scene.add(new T.Points(sGeo, sMat));

    // Exact NASA Black Marble-style night Earth sphere
    const loader = new T.TextureLoader();
    const earthTex = track(loader.load(earthNightUrl));
    earthTex.colorSpace = T.SRGBColorSpace;
    earthTex.anisotropy = 4;

    const earthUniforms = {
      uMap: { value: earthTex },
      uTime: { value: 0 },
    };
    const earthGeo = track(new T.SphereGeometry(R, 72, 48));
    const earthMat = track(
      new T.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalWorld;
          varying vec3 vPosWorld;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vPosWorld = wp.xyz;
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          varying vec2 vUv;
          varying vec3 vNormalWorld;
          varying vec3 vPosWorld;
          void main() {
            vec3 N = normalize(vNormalWorld);
            vec3 V = normalize(cameraPosition - vPosWorld);
            vec3 moonDir = normalize(vec3(-0.62, 0.58, 0.55));
            float diff = 0.5 + 0.5 * max(0.0, dot(N, moonDir));
            float ndotv = max(0.0, dot(N, V));
            float fresnel = pow(1.0 - ndotv, 2.8);

            // Convert sRGB texture sample to rich bright night tones + warm amber glow
            vec3 tex = texture2D(uMap, vUv).rgb;
            vec3 srgb = pow(max(tex, vec3(0.0)), vec3(0.62));
            float lightMask = smoothstep(0.08, 0.42, srgb.r - srgb.b * 0.68);
            vec3 floorLift = vec3(0.032, 0.068, 0.13);
            vec3 base = max(floorLift, srgb * (1.28 + 0.68 * diff));
            // Crisp golden city-light bloom
            vec3 cityGlow = vec3(1.0, 0.82, 0.42) * lightMask * (0.9 + srgb.r * 1.6);
            // Subtle moonlit specular sheen on oceans
            vec3 H = normalize(moonDir + V);
            float spec = pow(max(0.0, dot(N, H)), 30.0) * (1.0 - lightMask) * 0.26;
            vec3 col = base + cityGlow + vec3(0.32, 0.62, 0.96) * spec;
            // Sapphire Rayleigh atmosphere scattering across limb
            col += vec3(0.24, 0.62, 1.0) * fresnel * 0.88;
            col += vec3(0.65, 0.88, 1.0) * pow(1.0 - ndotv, 5.5) * 0.52;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    scene.add(new T.Mesh(earthGeo, earthMat));

    // Whisper-thin animated procedural cloud veil
    const cloudGeo = track(new T.SphereGeometry(R * 1.012, 48, 36));
    const cloudMat = track(
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: earthUniforms.uTime },
        vertexShader: `
          varying vec3 vP;
          varying vec3 vN;
          varying vec3 vW;
          void main() {
            vP = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vP;
          varying vec3 vN;
          varying vec3 vW;
          float hash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          float noise(vec3 x) {
            vec3 i = floor(x);
            vec3 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                  mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                  mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }
          float fbm(vec3 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise(p);
              p = p * 2.15 + vec3(1.7, 9.2, 4.3);
              a *= 0.5;
            }
            return v;
          }
          void main() {
            vec3 p = normalize(vP) * 3.8 + vec3(uTime * 0.015, 0.0, uTime * 0.01);
            float c = smoothstep(0.50, 0.80, fbm(p));
            vec3 V = normalize(cameraPosition - vW);
            float rim = smoothstep(0.05, 0.72, max(0.0, dot(normalize(vN), V)));
            gl_FragColor = vec4(0.84, 0.91, 1.0, c * rim * 0.30);
          }
        `,
      }),
    );
    const cloudMesh = new T.Mesh(cloudGeo, cloudMat);
    scene.add(cloudMesh);

    // Outer sapphire atmospheric rim halo (smooth Gaussian limb falloff — zero hard edge!)
    const haloGeo = track(new T.SphereGeometry(R * 1.19, 64, 48));
    const haloMat = track(
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `
          varying vec3 vN;
          varying vec3 vW;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec3 vN;
          varying vec3 vW;
          void main() {
            vec3 V = normalize(cameraPosition - vW);
            float edge = max(0.0, dot(normalize(vN), -V));
            float intensity = pow(edge, 4.2) * 0.95;
            gl_FragColor = vec4(0.26, 0.66, 1.0, intensity);
          }
        `,
      }),
    );
    scene.add(new T.Mesh(haloGeo, haloMat));

    // Precompute 3D great-circle flight arcs + glowing tubes
    const glowTex = track(makeGlowSpriteTexture());
    const arcGroup = new T.Group();
    scene.add(arcGroup);
    const arcItems = legs.map((l) => {
      const segs = 72;
      const peak = Math.min(0.36, 0.05 + l.distRad * 0.22);
      const pts: T.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const [lon, lat] = l.track(u);
        const lift = Math.sin(u * Math.PI) * peak;
        pts.push(latLonToVec3(lon, lat, R + 0.008 + lift));
      }
      const curve = new T.CatmullRomCurve3(pts);
      const tubeGeo = track(new T.TubeGeometry(curve, segs, 0.0072, 8, false));
      const tubeMat = track(
        new T.MeshBasicMaterial({
          color: "#ffe39a",
          transparent: true,
          opacity: 0.9,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const mesh = new T.Mesh(tubeGeo, tubeMat);
      arcGroup.add(mesh);

      const haloTubeGeo = track(
        new T.TubeGeometry(curve, segs, 0.019, 6, false),
      );
      const haloTubeMat = track(
        new T.MeshBasicMaterial({
          color: "#ffac3c",
          transparent: true,
          opacity: 0.25,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const haloMesh = new T.Mesh(haloTubeGeo, haloTubeMat);
      arcGroup.add(haloMesh);

      return { mesh, haloMesh, tubeGeo, haloTubeGeo, tubeMat, haloTubeMat, curve, segs };
    });

    // Blazing comet head sprite for active hop
    const comet = new T.Sprite(
      track(
        new T.SpriteMaterial({
          map: glowTex,
          color: "#fff2be",
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    comet.visible = false;
    comet.scale.setScalar(0.16);
    scene.add(comet);

    // Subtle trail sparks behind comet
    const trail = Array.from({ length: 8 }, (_, k) => {
      const sp = new T.Sprite(
        track(
          new T.SpriteMaterial({
            map: glowTex,
            color: "#ffd072",
            opacity: 0.65 * (1 - k / 9),
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      sp.scale.setScalar(0.08 * (1 - k / 10));
      sp.visible = false;
      scene.add(sp);
      return sp;
    });

    // Beacon glow sprites at city coordinates
    const placeBeacons = new Map<string, { p: Participant; pos: T.Vector3; glow: T.Sprite; dot: T.Mesh }>();
    const dotGeo = track(new T.SphereGeometry(0.012, 12, 12));
    for (const p of places) {
      const key = String(point(p));
      const pos = latLonToVec3(p.city.lon, p.city.lat, R + 0.008);
      const glow = new T.Sprite(
        track(
          new T.SpriteMaterial({
            map: glowTex,
            color: "#ffc864",
            opacity: 0.8,
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      glow.position.copy(pos);
      glow.scale.setScalar(0.14);
      scene.add(glow);

      const dotMat = track(new T.MeshBasicMaterial({ color: "#ffe7a3" }));
      const dot = new T.Mesh(dotGeo, dotMat);
      dot.position.copy(pos);
      scene.add(dot);
      placeBeacons.set(key, { p, pos, glow, dot });
    }

    const mid = geoCentroid({
      type: "MultiPoint",
      coordinates: places.map(point),
    });
    const center: Pair = Number.isFinite(mid[0]) ? mid : point(places[0]!);
    const duration = Math.min(2150, 28800 / Math.max(legs.length, 1));
    const views = legs.map((l) => ({
      point: l.track(0.5),
      zoom: Math.min(2.6, Math.max(1.0, 0.92 / Math.max(0.28, Math.sin(l.distRad / 2)))),
    }));
    const wide = { point: center, zoom: 1.0 };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const totalIndices = arcItems[0]?.tubeGeo.index?.count ?? 0;

    let frame = 0;
    let running = true;
    let previous = performance.now();
    let elapsed = 0;
    const tmpVec = new T.Vector3();
    const camDir = new T.Vector3();

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      const dpr = Math.min(2, devicePixelRatio || 1);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      sMat.uniforms.uRatio!.value = dpr;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    function draw(now: number) {
      if (!running) return;
      const dt = Math.min(0.08, Math.max(0, (now - previous) / 1000));
      previous = now;
      if (!still) elapsed += dt;
      earthUniforms.uTime.value = elapsed;
      cloudMesh.rotation.y = elapsed * 0.012;

      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      const short = h < 510;
      const portrait = w < 600;
      const safeTop = short ? 50 : portrait ? 86 : 78;
      const safeBottom = short ? 102 : portrait ? 183 : 170;

      if (playingRef.current && legs.length) {
        cursor.current += (dt * 1000) / duration;
      }
      const n = Math.min(legs.length, Math.floor(cursor.current));
      const leg = legs[n];
      if (indexRef.current !== n) select(n);

      const u = leg
        ? cursor.current - n
        : ((cursor.current - n) * duration) / 1500;
      const f = Math.min(1, u / (leg ? 0.42 : 0.75));
      const t = f * f * (3 - 2 * f);
      const before = views[n - 1] ?? wide;
      const after = views[n] ?? wide;
      const at = geoInterpolate(before.point, after.point)(t);
      const focusLon = at[0] + offset.current[0];
      const focusLat = Math.max(-85, Math.min(85, at[1] + offset.current[1]));
      const zoom = Math.exp(
        Math.log(before.zoom) * (1 - t) + Math.log(after.zoom) * t,
      );

      // Keep globe framed nicely between top header and bottom route HUD
      const usableH = Math.max(0.42, (h - safeTop - safeBottom) / h);
      const baseDist = Math.max(
        w < h ? 4.4 / Math.max(0.55, w / h) : 3.7,
        3.55 / usableH,
      );
      const camDist = baseDist / zoom;
      const shiftY = (safeTop - safeBottom) / (2 * h);
      const camPos = latLonToVec3(focusLon, focusLat, camDist);
      camera.position.copy(camPos);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(w, h, 0, -shiftY * h * 0.65, w, h);
      canvas.dataset.scale = String(Math.round(Math.min(w, h) * 0.42 * zoom));

      const progress = Math.min(1, Math.max(0, (u - 0.32) / 0.58));
      const seen = new Set<string>();
      comet.visible = false;
      trail.forEach((sp) => (sp.visible = false));

      for (let i = 0; i < arcItems.length; i++) {
        const item = arcItems[i]!;
        const legItem = legs[i]!;
        if (i > n) {
          item.mesh.visible = false;
          item.haloMesh.visible = false;
          continue;
        }
        const active = i === n;
        const end = active ? progress : 1;
        seen.add(String(point(legItem.a)));
        if (!active || end >= 0.99) seen.add(String(point(legItem.b)));
        item.mesh.visible = end > 0.005;
        item.haloMesh.visible = end > 0.005;
        const drawCount = Math.floor(totalIndices * end);
        item.tubeGeo.setDrawRange(0, drawCount);
        item.haloTubeGeo.setDrawRange(0, drawCount);
        item.tubeMat.opacity = active ? 0.98 : 0.48;
        item.haloTubeMat.opacity = active ? 0.32 : 0.14;

        if (active && end > 0.01 && end < 0.99) {
          const headPos = item.curve.getPoint(end);
          comet.position.copy(headPos);
          comet.visible = true;
          comet.scale.setScalar(0.15 + 0.025 * Math.sin(elapsed * 8));
          trail.forEach((sp, k) => {
            const tu = Math.max(0, end - (k + 1) * 0.014);
            sp.position.copy(item.curve.getPoint(tu));
            sp.visible = tu > 0;
          });
        }
      }

      // Pulse beacon sprites
      for (const [key, b] of placeBeacons) {
        const reached = !leg || seen.has(key);
        b.glow.visible = reached;
        if (reached) {
          const pulse = 0.12 + 0.045 * Math.sin(elapsed * 3.2 + b.pos.x * 4);
          b.glow.scale.setScalar(pulse);
        }
        (b.dot.material as T.MeshBasicMaterial).color.set(
          reached ? "#ffe5a0" : "#9db6cc",
        );
      }

      renderer.render(scene, camera);

      // Draw crisp frosted-glass floating city pins & pulse rings on overlay 2D canvas
      ctx.clearRect(0, 0, w, h);
      camDir.copy(camera.position).normalize();
      const boxes: number[][] = [];
      ctx.font = "500 12px Inter,sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tau = Math.PI * 2;
      const ordered = new Set([...(leg ? [leg.b, leg.a] : []), ...places]);
      for (const p of ordered) {
        const key = String(point(p));
        const beacon = placeBeacons.get(key);
        if (!beacon) continue;
        // Front hemisphere cull
        if (beacon.pos.clone().normalize().dot(camDir) < 0.08) continue;
        tmpVec.copy(beacon.pos).project(camera);
        const x = (tmpVec.x * 0.5 + 0.5) * w;
        const y = (-tmpVec.y * 0.5 + 0.5) * h;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        const reached = !leg || seen.has(key);
        if (reached) {
          for (let k = 0; k < 2; k++) {
            const v = still ? 0.4 : (((elapsed * 0.45 + k * 0.5) % 1) + 1) % 1;
            ctx.strokeStyle = `rgba(255,216,122,${((1 - v) * 0.65).toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1, 5 + v * 19), 0, tau);
            ctx.stroke();
          }
        }
        const width = Math.min(w * 0.58, ctx.measureText(p.city.name).width + 20);
        for (const [dx, dy] of [
          [0, -28],
          [0, 28],
          [width / 2 + 16, 0],
          [-width / 2 - 16, 0],
          [0, -56],
          [0, 56],
        ] as Pair[]) {
          const left = Math.max(6, Math.min(w - width - 6, x + dx - width / 2));
          const top = y + dy - 12;
          if (
            top < safeTop - 10 ||
            top + 24 > h - safeBottom + 9 ||
            boxes.some(
              ([a, b, d]) =>
                left < a! + d! + 4 &&
                left + width + 4 > a! &&
                Math.abs(top - b!) < 26,
            )
          )
            continue;
          boxes.push([left, top, width]);
          ctx.beginPath();
          ctx.roundRect(left, top, width, 24, 12);
          ctx.fillStyle = "rgba(6,16,36,0.82)";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = reached
            ? "rgba(255,220,145,0.55)"
            : "rgba(186,214,242,0.34)";
          ctx.stroke();
          ctx.fillStyle = reached ? "#ffe8b2" : "#c6daec";
          ctx.fillText(p.city.name, left + width / 2, top + 12, width - 12);
          break;
        }
      }

      if (playingRef.current && n === legs.length && legs.length && u >= 0.75) {
        play(false);
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [route]);

  const overview = index >= legs.length && !playing;
  function seek(i: number, run = false) {
    cursor.current =
      i >= legs.length ? Infinity : Math.max(0, i) + (run ? 0 : 0.96);
    select(i);
    offset.current = [0, 0];
    play(run);
  }
  return (
    <section className="world">
      <canvas
        ref={glCanvas}
        aria-label="Rotate the globe"
        onPointerDown={(e) => {
          dragging.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
          play(false);
        }}
        onLostPointerCapture={() => (dragging.current = null)}
        onPointerMove={(e) => {
          if (!dragging.current) return;
          const k = 62 / Number(glCanvas.current?.dataset.scale || 200);
          offset.current[0] += (dragging.current[0] - e.clientX) * k;
          offset.current[1] += (e.clientY - dragging.current[1]) * k;
          dragging.current = [e.clientX, e.clientY];
        }}
      />
      <canvas ref={hudCanvas} className="globeHud" aria-hidden />
      <div className="atlasHead" data-hud="route title">
        <h2>Our light’s journey</h2>
        <span>
          {hops.length} {hops.length === 1 ? "hop" : "hops"} ·{" "}
          {route.km.toLocaleString()} km · {places.length}{" "}
          {places.length === 1 ? "city" : "cities"}
        </span>
      </div>
      <div data-hud="timeline" className="routeInfo">
        {failed ? (
          <button onClick={() => bump(retry + 1)}>Reload journey</button>
        ) : !hops.length && count ? (
          <p>Finding the route…</p>
        ) : (
          <>
            <p data-ellipsis>
              {current
                ? current.a.city.name + " → " + current.b.city.name
                : "Different places. Same Christmas."}
            </p>
            <div className="timeline">
              {legs.map((l, i) => (
                <span key={i} data-ellipsis data-past={i <= index}>
                  {l.b.city.name}
                </span>
              ))}
            </div>
            <div className="mapControls">
              <button
                aria-label="Previous pass"
                disabled={index === 0}
                onClick={() => seek(Math.min(legs.length, index) - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                onClick={() => {
                  if (playing) play(false);
                  else if (index >= legs.length) seek(0, true);
                  else {
                    offset.current = [0, 0];
                    play(true);
                  }
                }}
              >
                {playing ? "Pause" : overview ? "Replay" : "Resume"}
              </button>
              <button
                aria-label="Next pass"
                disabled={index >= legs.length}
                onClick={() => seek(index + 1)}
              >
                <ChevronRight />
              </button>
              <button onClick={() => seek(legs.length)}>Overview</button>
            </div>
            {overview && (
              <div className="routeEnd">
                <button onClick={film}>Watch our film</button>
                <button onClick={close}>Back to the tree</button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
