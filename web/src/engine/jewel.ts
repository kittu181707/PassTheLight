import * as T from "three";
const tau = Math.PI * 2;
function ring(
  outer: number,
  inner: number,
  tipDepth: number,
  valleyDepth: number,
) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * tau) / 10,
      r = i % 2 ? inner : outer;
    return new T.Vector3(
      r * Math.cos(a),
      r * Math.sin(a),
      i % 2 ? valleyDepth : tipDepth,
    );
  });
}
// Each side has a raised central crown, five ridges, a stepped gold bezel
// and a narrow girdle. Independent triangles keep the cut edges crisp.
function cut() {
  const vertices: number[] = [],
    bands: number[] = [];
  function face(
    a: T.Vector3,
    b: T.Vector3,
    c: T.Vector3,
    band: number,
    sign: number,
  ) {
    vertices.push(
      ...a.toArray(),
      ...(sign === 1 ? b : c).toArray(),
      ...(sign === 1 ? c : b).toArray(),
    );
    bands.push(band, band, band);
  }
  for (const side of [1, -1]) {
    const crown = new T.Vector3(0, 0, 0.371 * side);
    const rings = [
      ring(0.282, 0.227, 0.326 * side, 0.232 * side),
      ring(0.873, 0.389, 0.112 * side, 0.097 * side),
      ring(0.905, 0.408, 0.071 * side, 0.066 * side),
      ring(0.948, 0.435, 0.097 * side, 0.095 * side),
      ring(1, 0.466, 0.036 * side, 0.037 * side),
      ring(1, 0.466, 0, 0),
    ];
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      face(crown, rings[0]![i]!, rings[0]![j]!, 0, side);
      for (let k = 0; k < rings.length - 1; k++) {
        const a = rings[k]!,
          b = rings[k + 1]!;
        const band = [1, 2, 3, 4, 5][k]!;
        if (i % 2) {
          face(a[i]!, b[i]!, a[j]!, band, side);
          face(a[j]!, b[i]!, b[j]!, band, side);
        } else {
          face(a[i]!, b[i]!, b[j]!, band, side);
          face(a[i]!, b[j]!, a[j]!, band, side);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("band", new T.Float32BufferAttribute(bands, 1));
  geometry.computeVertexNormals();
  return geometry;
}
export function jewel(tint: T.Color) {
  const root = new T.Group();
  const uniforms = {
    gold: { value: tint },
    time: { value: 0 },
    pulse: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
attribute float band;
varying vec3 n;
varying vec3 p;
varying float b;
void main(){
 n=normalize(normalMatrix*normal);p=position;b=band;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: `
uniform vec3 gold;
uniform float time,pulse;
varying vec3 n,p;
varying float b;
float stripe(float v,float width){return exp(-v*v/width);}
void main(){
 vec3 N=normalize(n);
 vec3 V=normalize(vec3(-p.xy*.13,1.));
 vec3 R=reflect(-V,N);
 float f=pow(1.-abs(dot(N,V)),2.);
 float r=length(p.xy);
 float x=R.x+.48*R.y+.34*p.x+.17*sin(time*.88);
 float key=clamp(.5+.5*dot(N,normalize(vec3(-.8,1.,.3))),0.,1.);
 float sweep=stripe(x-.36,.021)+.6*stripe(x+.65,.045);
 float seam=stripe(x-.52,.0009)+stripe(x+.1,.002);
 float sparkle=pow(max(0.,dot(R,normalize(vec3(.45*sin(time),.55,.9)))),44.);
 vec3 ivory=mix(gold,vec3(1.,.98,.89),.76);
 vec3 col=gold*(.15+1.35*key*key+.21*R.y+.16*cos(13.*x));
 col+=ivory*(.72*sweep+seam*.41+sparkle*2.1+f*.56);
 col+=gold*exp(-r*3.)*(.76+.17*sin(time*2.));
 if(b<.5)col+=ivory*(.28+.55*key);
 if(b>1.5&&b<2.5)col*=.32;
 if(b>2.5&&b<3.5)col+=ivory*.57;
 if(b>3.5)col+=gold*(.24+.29*sin(x*12.));
 if(b>4.5)col*=.52;
 col+=pulse*ivory*.56;
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`,
  });
  root.add(new T.Mesh(cut(), material));
  const wire = new T.LineBasicMaterial({
    color: 0xffedba,
    transparent: true,
    opacity: 0.68,
  });
  const edges = ring(0.938, 0.43, 0.102, 0.102);
  for (const side of [1, -1]) {
    const points = edges.map((p) => new T.Vector3(p.x, p.y, p.z * side));
    root.add(
      new T.LineLoop(new T.BufferGeometry().setFromPoints(points), wire),
    );
  }
  const pearls = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.013, 1),
    new T.MeshBasicMaterial({ color: 0xfff6d4 }),
    120,
  );
  const transform = new T.Matrix4();
  let instance = 0;
  for (let k = 1; k <= 6; k++)
    for (const side of [1, -1])
      for (let i = 0; i < 10; i++) {
        const p = edges[i]!.clone().lerp(edges[(i + 1) % 10]!, k / 7);
        pearls.setMatrixAt(
          instance++,
          transform.makeTranslation(p.x, p.y, side * 0.115),
        );
      }
  pearls.frustumCulled = false;
  root.add(pearls);
  const inlay = new T.Group();
  const gemMaterial = new T.MeshBasicMaterial({ color: 0xfffadc });
  const gemShape = new T.OctahedronGeometry(0.032);
  for (let i = 0; i < 5; i++)
    for (const side of [1, -1]) {
      const a = Math.PI * 0.5 + (i * tau) / 5;
      const gem = new T.Mesh(gemShape, gemMaterial);
      gem.position.set(Math.cos(a) * 0.53, Math.sin(a) * 0.53, side * 0.255);
      gem.rotation.z = a;
      gem.scale.x = 2.4;
      inlay.add(gem);
    }
  root.add(inlay);
  return {
    root,
    uniforms,
    setTier(tier: number) {
      pearls.count = Math.min(6, Math.max(0, tier)) * 20;
      inlay.visible = tier >= 3;
    },
  };
}
// The halo and the star-shaped lens glints are generated at startup.
export function spriteMap(glint = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const g = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, alpha] of (glint
    ? [
        [0, 1],
        [0.04, 0.97],
        [0.12, 0.26],
        [0.4, 0.018],
        [1, 0],
      ]
    : [
        [0, 1],
        [0.11, 0.85],
        [0.23, 0.46],
        [0.4, 0.2],
        [0.7, 0.04],
        [1, 0],
      ]) as [number, number][])
    g.addColorStop(at, "rgba(255,255,255," + alpha + ")");
  context.fillStyle = g;
  context.fillRect(0, 0, 256, 256);
  if (glint) {
    context.translate(128, 128);
    for (let i = 0; i < 4; i++) {
      context.rotate(Math.PI / 2);
      const ray = context.createLinearGradient(0, 0, 128, 0);
      ray.addColorStop(0, "white");
      ray.addColorStop(1, "transparent");
      context.fillStyle = ray;
      context.beginPath();
      context.moveTo(0, -6);
      context.lineTo(128, 0);
      context.lineTo(0, 6);
      context.fill();
    }
  }
  return new T.CanvasTexture(canvas);
}
export function sprite(map: T.Texture, color: T.Color, opacity: number) {
  return new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
}
