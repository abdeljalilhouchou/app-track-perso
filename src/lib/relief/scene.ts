/**
 * The range of mountains of the Goals pages. One hidden renderer draws two views, the whole range and
 * one summit, into the 2D canvases of the pages, so that going from a list to a goal keeps the same
 * world. The relief is made beforehand by scripts/build-relief.mjs. Loaded only by these pages.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry,
  Data3DTexture, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Quaternion, RepeatWrapping, RGBAFormat, RGFormat, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TubeGeometry, Vector2, Vector3, WebGLRenderer,
  type IUniform, type Material, type MeshBasicMaterialParameters, type ShaderMaterialParameters,
} from "three";
import { unzip } from "@/lib/unzip";
import { RELIEF } from "./data";

const { W, H, SX, SZ, top, peaks } = RELIEF, CELL = SX / W, W2 = W / 2, H2 = H / 2;
const cl = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Lets the page breathe between two heavy steps. */
const rest = () => new Promise<void>((done) => { setTimeout(done, 0); });

/* ---------- the relief ---------- */

type Ground = { heights: Float32Array; light: Uint8Array };
async function loadGround(): Promise<Ground> {
  const response = await fetch(RELIEF.url, { cache: "force-cache" });
  if (!response.ok) throw new Error("relief: not found");
  const raw = await unzip(new Uint8Array(await response.arrayBuffer())), cells = W * H, half = W2 * H2;
  if (raw.length !== cells * 2 + half * 2) throw new Error("relief: unexpected file");
  const heights = new Float32Array(cells), light = new Uint8Array(half * 2);
  for (let i = 0, h = 0; i < cells; i++) { h = (h + raw[i] + (raw[cells + i] << 8)) & 65535; heights[i] = (h / 65535) * top; }
  for (const c of [0, 1]) for (let i = 0, v = 0; i < half; i++) { v = (v + raw[cells * 2 + c * half + i]) & 255; light[i * 2 + c] = v; }
  return { heights, light };
}

const cellOf = ({ heights }: Ground, i: number, j: number) => heights[cl(j, 0, H - 1) * W + cl(i, 0, W - 1)];
function heightAt(ground: Ground, x: number, z: number) {
  const u = (x + SX / 2) / CELL - .5, v = (z + SZ / 2) / CELL - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return mix(mix(cellOf(ground, i, j), cellOf(ground, i + 1, j), a), mix(cellOf(ground, i, j + 1), cellOf(ground, i + 1, j + 1), a), b);
}

/** Tiling noise in a small volume: one read instead of dozens of sums, so the scene starts and draws fast. */
function noiseVolume() {
  const n = 72, out = new Uint8Array(n * n * n * 2);
  const lattice = [1, 2, 3].map((o): [number, Float32Array] => { const p = 12 << (o - 1), a = new Float32Array(p * p * p); let s = 91 * o; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return [p, a]; });
  const smooth = (v: number) => v * v * (3 - 2 * v);
  const read = ([p, a]: [number, Float32Array], x: number, y: number, z: number) => {
    x *= p; y *= p; z *= p;
    const i = x | 0, j = y | 0, k = z | 0, u = smooth(x - i), v = smooth(y - j), w = smooth(z - k), i1 = (i + 1) % p, j1 = ((j + 1) % p) * p, k1 = ((k + 1) % p) * p * p, j0 = j * p, k0 = k * p * p;
    return mix(mix(mix(a[k0 + j0 + i], a[k0 + j0 + i1], u), mix(a[k0 + j1 + i], a[k0 + j1 + i1], u), v), mix(mix(a[k1 + j0 + i], a[k1 + j0 + i1], u), mix(a[k1 + j1 + i], a[k1 + j1 + i1], u), v), w);
  };
  for (let z = 0, q = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = read(lattice[0], x / n, y / n, z / n);
    out[q++] = (a * .54 + read(lattice[1], x / n, y / n, z / n) * .29 + read(lattice[2], x / n, y / n, z / n) * .17) * 255; out[q++] = a * 255;
  }
  const t = new Data3DTexture(out, n, n, n);
  t.format = RGFormat; t.minFilter = t.magFilter = LinearFilter; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

/* ---------- light and air ---------- */

export type Look = "dusk" | "day";
const TONES = ["sun", "amb", "top", "mid", "hor", "glow", "fog", "mist"] as const;
type Tone = (typeof TONES)[number];
const LOOK: Record<Look, Record<Tone, [number, number, number]> & { stars: number; exposure: number }> = {
  dusk: { sun: [3.7, 1.75, .86], amb: [.34, .36, .78], top: [.012, .009, .055], mid: [.17, .034, .135], hor: [.66, .20, .085], glow: [1.5, .5, .16], fog: [.17, .062, .17], mist: [.19, .085, .20], stars: 1, exposure: 1 },
  day: { sun: [4.4, 3.5, 2.6], amb: [.62, .86, 1.35], top: [.20, .50, 1.25], mid: [.62, .98, 1.75], hor: [2.0, 1.55, 1.30], glow: [1.4, .9, .5], fog: [.70, .86, 1.25], mist: [1.75, 1.60, 1.62], stars: 0, exposure: 1.08 },
};

const GLSL = `
uniform vec3 sun,amb,top,mid,hor,glow,fog,mist,S;uniform float time,dist,stars;
uniform highp sampler3D Z;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 p){return texture(Z,p/12.).g;}
float fb(vec3 p){return texture(Z,p/12.).r*.66+texture(Z,p.yzx*.231+.37).r*.34;}
vec3 skyc(vec3 d){float y=max(d.y+.015,0.);vec3 g=normalize(vec3(S.x,.03,-abs(S.z)*1.1));float w=max(dot(d,g),0.);
 vec3 c=mix(hor,mid,smoothstep(-.02,.105,y));c=mix(c,top,smoothstep(.055,.20,y));return c+glow*(pow(w,16.)*.30+pow(w,3.)*.09*smoothstep(.13,0.,y));}
vec3 air(vec3 c,vec3 p){
 vec3 d=p-cameraPosition;float l=length(d);d/=l;
 float w=pow(max(dot(d,normalize(vec3(S.x,.0,-abs(S.z)))),0.),3.);
 vec3 f=mix(fog,skyc(normalize(vec3(d.x,.01,d.z))),.45);
 c=mix(c,f,1.-exp(-pow(max(l-dist*.72,0.)*.078,1.25)));
 float n=fb(vec3(p.x*.75+time*.018,p.y*.8,p.z*.9-time*.01));
 float m=smoothstep(.98,.18,p.y+(n-.5)*1.25);
 c=mix(c,mix(mist,hor*.8,w*.45)*(.72+.55*n),m*.93);
 return mix(c,skyc(d),smoothstep(dist*1.05,dist*1.05+24.,l)*smoothstep(2.3,.2,p.y+(n-.5)*.8));}
`;
const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
type Uniforms = Record<string, IUniform>;
type Shade = (vertexShader: string, fragmentShader: string, uniforms?: Uniforms, more?: ShaderMaterialParameters) => ShaderMaterial;
/** Every material of the scene shares the sun, the sky and the clock. */
const shades = (shared: Uniforms): Shade => (vertexShader, fragmentShader, uniforms = {}, more = {}) => new ShaderMaterial({ vertexShader, fragmentShader: GLSL + fragmentShader, uniforms: { ...shared, ...uniforms }, ...more });

const GROUND_V = `varying vec3 vP,vL;varying vec2 vU;void main(){vU=uv;vL=position;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const GROUND_F = `uniform sampler2D N;uniform float turn,far;varying vec3 vP,vL;varying vec2 vU;
void main(){
 vec4 t=texture2D(N,vU);vec3 n=vec3(t.r*2.-1.,0.,t.g*2.-1.);n.y=sqrt(max(.03,1.-dot(n.xz,n.xz)));vec3 g0=normalize(n);
 vec3 q=vL*vec3(9.,13.,9.);float a=fb(q),e=.09,steep=1.-g0.y;
 vec3 b=vec3(fb(q+vec3(e,0,0))-a,fb(q+vec3(0,e,0))-a,fb(q+vec3(0,0,e))-a)/e;
 vec3 q2=vL*vec3(34.,46.,34.);float a2=vn(q2);
 vec3 b2=vec3(vn(q2+vec3(.2,0,0))-a2,vn(q2+vec3(0,.2,0))-a2,vn(q2+vec3(0,0,.2))-a2)/.2;
 float big=vn(vL*2.3+4.),line=1.62+(big-.5)*.8;
 float snow=smoothstep(.40,.60,g0.y+(a-.5)*.55+smoothstep(1.9,3.4,vL.y)*.13)*smoothstep(line-.32,line+.30,vL.y+(a-.5)*.9);
 snow=max(snow,smoothstep(.62,.9,g0.y+(a2-.5)*.4)*smoothstep(line-.9,line,vL.y)*.45);
 n=normalize(g0-(b*.26*(.35+steep*1.5)+b2*.075)*(1.-snow*.8)*(1.-far));
 float str=vn(vec3(vL.x*1.5,vL.y*17.+a*3.5,vL.z*1.5));
 vec3 rock=mix(vec3(.105,.090,.088),vec3(.30,.255,.225),smoothstep(.22,.78,a*.55+str*.5));rock*=.78+.45*big;
 vec3 scree=vec3(.25,.215,.19)*(.7+.6*a2),grass=mix(vec3(.045,.062,.026),vec3(.12,.12,.045),a);
 vec3 c=mix(rock,scree,smoothstep(.62,.8,g0.y)*.7);
 c=mix(c,grass,smoothstep(1.62,1.02,vL.y+(a-.5)*.7)*smoothstep(.34,.56,g0.y+(a2-.5)*.25));
 c=mix(c,vec3(.80,.83,.90),snow);
 vec3 N1=vec3(n.x*turn,n.y,n.z*turn);float nl=dot(N1,S);
 float sh=mix(t.b,smoothstep(-.1,.5,dot(vec3(g0.x*turn,g0.y,g0.z*turn),S)),far),ao=mix(t.a,.8,far);
 float df=max(nl,0.)*(1.-snow)+snow*max((nl+.18)/1.18,0.);
 ao*=mix(.72+.5*a,1.,snow);
 vec3 li=sun*df*sh+amb*(.45+.55*N1.y)*ao+mix(fog,hor,.4)*.55*ao*max(.0,-N1.y*.4+.45);
 vec3 v=normalize(cameraPosition-vP);float sp=pow(max(dot(N1,normalize(S+v)),0.),38.)*snow*sh;
 c=c*li+sun*sp*.16;gl_FragColor=vec4(air(c,vP),1.);${END}}`;

function terrain(ground: Ground, shade: Shade) {
  const px = new Uint8Array(W * H * 4), lit = (x: number, y: number, c: number) => ground.light[(y * W2 + x) * 2 + c], cell = (i: number, j: number) => cellOf(ground, i, j);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = (cell(i - 1, j) - cell(i + 1, j)) / (2 * CELL), dz = (cell(i, j - 1) - cell(i, j + 1)) / (2 * CELL), l = Math.hypot(dx, 1, dz), k = (j * W + i) * 4;
    const u = cl(i / 2 - .25, 0, W2 - 1.01), v = cl(j / 2 - .25, 0, H2 - 1.01), a = u | 0, b = v | 0;
    px[k] = ((dx / l) * .5 + .5) * 255; px[k + 1] = ((dz / l) * .5 + .5) * 255;
    for (const c of [0, 1]) px[k + 2 + c] = mix(mix(lit(a, b, c), lit(a + 1, b, c), u - a), mix(lit(a, b + 1, c), lit(a + 1, b + 1, c), u - a), v - b);
  }
  const tex = new DataTexture(px, W, H, RGBAFormat);
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const grid = (st: number) => {
    const n = Math.floor((W - 1) / st) + 1, m = Math.floor((H - 1) / st) + 1, pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), idx = new Uint32Array((n - 1) * (m - 1) * 6);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = i * st, y = j * st;
      pos.set([(x + .5) * CELL - SX / 2, cell(x, y), (y + .5) * CELL - SZ / 2], k * 3); uv.set([(x + .5) / W, (y + .5) / H], k * 2);
    }
    for (let j = 0, q = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++, q += 6) { const k = j * n + i; idx.set((i + j) & 1 ? [k, k + n, k + 1, k + 1, k + n, k + n + 1] : [k, k + n, k + n + 1, k, k + n + 1, k + 1], q); }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("uv", new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(idx, 1));
    return g;
  };
  const make = (geo: BufferGeometry, turn: number, far: number) => new Mesh(geo, shade(GROUND_V, GROUND_F, { N: { value: tex }, turn: { value: turn }, far: { value: far } }));
  const near = make(grid(2), 1, 0), coarse = grid(4), back = make(coarse, -1, 1), side = make(coarse, -1, 1);
  back.position.set(4, -.9, -17); back.rotation.y = Math.PI; back.scale.set(1.9, 1.15, 1.2);
  side.position.set(-22, -1, -24); side.rotation.y = Math.PI; side.scale.set(2, 1.6, 1.3);
  return [near, back, side];
}

const SKY_V = `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`;
const SKY_F = `varying vec3 vD;void main(){
 vec3 d=normalize(vD);float y=max(d.y+.015,0.);vec3 c=skyc(d);
 float cl=fb(vec3(d.x*3.4+time*.004,d.y*17.,d.z*3.4));float k=smoothstep(.52,.76,cl)*smoothstep(.02,.10,y)*smoothstep(.22,.07,y);
 c=mix(c,mix(hor*1.1,mid*1.6,smoothstep(.02,.14,y)),k*.55);
 vec3 s=d*150.,id=floor(s);float r=hash(id);float st=step(.9972,r)*smoothstep(.42,.06,length(fract(s)-.5));
 c+=stars*st*smoothstep(.07,.18,y)*(.55+.45*sin(time*1.3+r*900.))*vec3(.9,.92,1.);
 gl_FragColor=vec4(c,1.);${END}}`;
const FLOOR_V = `varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FLOOR_F = `varying vec3 vP;void main(){float l=length(vP-cameraPosition);gl_FragColor=vec4(mix(air(mist*.8,vP),skyc((vP-cameraPosition)/l),smoothstep(dist*1.05,dist*1.05+24.,l)),1.);${END}}`;

const OBJ_V = `varying vec3 vP,vN,vC;void main(){vC=vec3(1.);vec4 w=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
 w=instanceMatrix*w;n=mat3(instanceMatrix)*n;
#endif
#ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
#endif
 w=modelMatrix*w;vN=normalize(mat3(modelMatrix)*n);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const OBJ_F = `uniform vec3 color,emi;varying vec3 vP,vN,vC;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
 vec3 c=color*(sun*max(dot(n,S),0.)*vC.r+amb*(.5+.5*n.y)*vC.g)*vC.b+emi;gl_FragColor=vec4(air(c,vP),1.);${END}}`;
const solid = (shade: Shade, color: string | Color) => shade(OBJ_V, OBJ_F, { color: { value: new Color(color) }, emi: { value: new Color(0) } }, { side: DoubleSide });

function forest(ground: Ground, shade: Shade) {
  const parts = [[.30, .55, .12], [.235, .5, .42], [.16, .46, .70]].map(([r, h, y]) => new ConeGeometry(r, h, 6, 1, true).translate(0, y + h / 2 - .1, 0).toNonIndexed());
  const geo = new BufferGeometry();
  for (const name of ["position", "normal"] as const) {
    const arrays = parts.map((g) => g.attributes[name].array), all = new Float32Array(arrays.reduce((sum, a) => sum + a.length, 0));
    arrays.reduce((offset, a) => { all.set(a, offset); return offset + a.length; }, 0);
    geo.setAttribute(name, new BufferAttribute(all, 3));
  }
  let seed = 5, c = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = 9000, mesh = new InstancedMesh(geo, solid(shade, "#20331c"), N), height = (x: number, z: number) => heightAt(ground, x, z);
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), size = new Vector3(), col = new Color(), e = .06;
  for (let t = 0; t < 110000 && c < N; t++) {
    const x = (rnd() - .5) * (SX - 1.5), z = (rnd() - .5) * (SZ - 1.2), y = height(x, z), clump = Math.sin(x * 2.1 + z) * Math.cos(z * 2.7 - x) * .22;
    if (y < .3 || y > 1.36 + clump + rnd() * .2 || Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e) > 1.6) continue;
    const s = (.085 + rnd() * .075) * (1.15 - y * .3), i = cl((((x + SX / 2) / SX) * W2) | 0, 0, W2 - 1), j = cl((((z + SZ / 2) / SZ) * H2) | 0, 0, H2 - 1), k = (j * W2 + i) * 2;
    q.setFromAxisAngle(up, rnd() * 6.3); m.compose(at.set(x, y - .01, z), q, size.set(s, s * (1.1 + rnd() * .5), s));
    mesh.setMatrixAt(c, m); mesh.setColorAt(c, col.setRGB(ground.light[k] / 255, ground.light[k + 1] / 255, .65 + rnd() * .8)); c++;
  }
  mesh.count = c; mesh.frustumCulled = false;
  return mesh;
}

/** The path of a peak: switchbacks on its front face, always climbing, laid on the relief. */
function pathOf(ground: Ground, i: number) {
  const [px, py, pz] = peaks[i], pts: [number, number][] = [], base = 1.02, n = 260, height = (x: number, z: number) => heightAt(ground, x, z);
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = mix(base, py - .02, t ** .93), a = Math.sin((t * 3.6 + .30) * Math.PI) * mix(1.02, .55, t);
    let r = 0;
    while (r < 1.95 && height(px + Math.sin(a) * r, pz + Math.cos(a) * r) > y) r += .012;
    pts.push([r, a]);
  }
  const s = pts.map(([own, a], k) => {
    let R = 0, w = 0;
    for (let d = -14; d <= 14; d++) { const g = Math.exp((-d * d) / 60); R += pts[cl(k + d, 0, n)][0] * g; w += g; }
    const r = k > n - 4 ? own : R / w, x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r;
    return new Vector3(x, height(x, z) + .03, z);
  });
  const flat = s.map((_, k) => { let y = 0, w = 0; for (let d = -8; d <= 8; d++) { const g = Math.exp((-d * d) / 24); y += s[cl(k + d, 0, n)].y * g; w += g; } return y / w; });
  s.forEach((p, k) => { p.y = Math.max(p.y, flat[k]); });
  s[n].set(px, py + .02, pz);
  return new CatmullRomCurve3(s);
}

const PUFF_V = `varying vec2 vU;varying vec3 vP;void main(){vU=uv;vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*c;}`;
const PUFF_F = `uniform float fade,sd;varying vec2 vU;varying vec3 vP;void main(){vec2 p=vU-.5;float r=length(p*vec2(1.,1.5));float n=fb(vec3(vU*3.4+sd,time*.03+sd));
 float a=smoothstep(.5,.05,r+(.5-n)*.62)*fade;vec3 c=mix(mist*.8,mix(mist,sun*.3,.55),smoothstep(.15,.8,vU.y*.55+(1.-vU.x)*.45+(n-.5)*.7));gl_FragColor=vec4(c,a*.86);${END}}`;

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [.12, .75], [.35, .2], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}
function tentGeometry() {
  const a = .11, b = .085, h = .105, P = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-a * .8, h, 0], [a * .8, h, 0]];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute([0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4].flatMap((i) => P[i]), 3)); g.computeVertexNormals();
  return g;
}

/* ---------- the goals on it ---------- */

/** A goal as the mountains need it: its peak, its colour, how far it is, and its camps along the path. */
export type Climb = { id: string; peak: number; color: string; share: number; late: boolean; camps: number[] };
export type ViewKind = "range" | "summit";
/** Called after each picture with the size of the view, to place names on it. */
export type OnFrame = (width: number, height: number) => void;
export type Point = { x: number; y: number };

const WAVE = { width: .34, height: .2 }, STEPS = 420;
const TURN: Record<ViewKind, number> = { range: .38, summit: .95 };

type World = Awaited<ReturnType<typeof buildWorld>>;
export type { World as ReliefWorld };

async function buildWorld(onLost: () => void) {
  const loading = loadGround();
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const lost = (event: Event) => { event.preventDefault(); onLost(); };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  let disposed = false;
  const release = () => { disposed = true; renderer.domElement.removeEventListener("webglcontextlost", lost); renderer.dispose(); renderer.forceContextLoss(); };
  try {
    renderer.toneMapping = ACESFilmicToneMapping;
    const ground = await loading; await rest();
    const noise = noiseVolume(); await rest();
    const tones = Object.fromEntries(TONES.map((tone) => [tone, { value: new Vector3() }])) as Record<Tone, { value: Vector3 }>;
    const time = { value: 0 }, dist = { value: 10 }, stars = { value: 1 };
    const shade = shades({ ...tones, Z: { value: noise }, stars, S: { value: new Vector3(...RELIEF.sun) }, time, dist });
    const scene = new Scene(), glow = glowTexture(), tent = tentGeometry(), wave = new PlaneGeometry(WAVE.width, WAVE.height, 14, 5).translate(WAVE.width / 2, 0, 0);
    scene.add(...terrain(ground, shade)); await rest();
    scene.add(forest(ground, shade)); await rest();
    const sky = new Mesh(new SphereGeometry(90, 32, 20), shade(SKY_V, SKY_F, {}, { side: BackSide, depthWrite: false })); sky.frustumCulled = false; sky.renderOrder = -1;
    const floor = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), shade(FLOOR_V, FLOOR_F)); floor.position.y = .02;
    scene.add(sky, floor);

    const curves = new Map<number, CatmullRomCurve3>();
    const curveOf = (peak: number) => { let curve = curves.get(peak); if (!curve) { curve = pathOf(ground, peak); curves.set(peak, curve); } return curve; };
    const sprite = (color: string | Color, size: number, opacity = 1) => { const s = new Sprite(new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity })); s.scale.setScalar(size); return s; };

    function build(g: Climb) {
      const root = new Group(), curve = curveOf(g.peak), color = new Color(g.color), [px, py, pz] = peaks[g.peak], hot = color.clone().lerp(new Color("#fff"), .45);
      const tube = (radius: number, tint: Color, more: MeshBasicMaterialParameters = {}) => new Mesh(new TubeGeometry(curve, STEPS, radius, 6), new MeshBasicMaterial({ color: tint, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, ...more }));
      const near = tube(.017, hot), halo = tube(.05, color, { transparent: true, opacity: .32, blending: AdditiveBlending, depthWrite: false }), far = tube(.05, hot);
      const dots = new InstancedMesh(new SphereGeometry(.019, 8, 6), new MeshBasicMaterial({ color: "#fff", transparent: true, opacity: .95, toneMapped: false }), 90), m = new Matrix4();
      for (let i = 0; i < 90; i++) dots.setMatrixAt(i, m.setPosition(curve.getPointAt((i + .5) / 90)));
      dots.frustumCulled = false;
      const flag = new Group(), pole = new Mesh(new CylinderGeometry(.009, .011, .5, 6).translate(0, .25, 0), solid(shade, "#e9e4dc")), cloth = new Mesh(wave.clone(), solid(shade, color.clone().multiplyScalar(.42)));
      cloth.position.y = .39; (cloth.material.uniforms.emi.value as Color).copy(color).multiplyScalar(.22); flag.add(pole, cloth); flag.position.set(px, py - .03, pz);
      const me = new Group(), beacon = [sprite(color, .85, .75), sprite("#fff", .2, .95)]; beacon.forEach((s) => { s.material.depthTest = false; }); me.add(...beacon);
      const tents = g.camps.filter((share) => share < .985).map((share) => {
        const camp = new Group(), body = new Mesh(tent, solid(shade, color.clone().multiplyScalar(.45))), lamp = sprite("#ffa552", .42, .7);
        lamp.position.y = .06; camp.add(body, lamp); camp.position.copy(curve.getPointAt(share)); camp.position.y -= .02; camp.rotation.y = .5 + share * 5; camp.scale.setScalar(1.45);
        return { camp, body, lamp, share };
      });
      const clouds = [0, 1, 2, 3, 4].map((i) => {
        const a = -1.1 + i * .55, cloud = new Mesh(new PlaneGeometry(2.1, 1.05), shade(PUFF_V, PUFF_F, { fade: { value: 0 }, sd: { value: i * 7.3 + g.peak } }, { transparent: true, depthWrite: false }));
        cloud.position.set(px + Math.sin(a) * 1.15, py * (.60 + .09 * (i % 3)), pz + Math.cos(a) * .9); cloud.renderOrder = 5;
        return cloud;
      });
      root.add(near, halo, far, dots, flag, me, ...tents.map((t) => t.camp), ...clouds); scene.add(root);
      return { key: keyOf(g), root, curve, near, halo, far, dots, flag, cloth, me, beacon, tents, clouds, share: g.share, fade: g.late ? 1 : 0 };
    }
    type Node = ReturnType<typeof build>;
    const keyOf = (g: Climb) => `${g.peak}|${g.color}|${g.camps.map((share) => share.toFixed(3))}`;
    const drop = (node: Node) => {
      scene.remove(node.root);
      node.root.traverse((o) => { const { geometry, material } = o as Mesh; if (geometry && geometry !== tent && !(o instanceof Sprite)) geometry.dispose(); (material as Material | undefined)?.dispose(); });
      node.dots.dispose();
    };

    type View = { camera: PerspectiveCamera; canvas: HTMLCanvasElement | null; onFrame: OnFrame | null; yaw: number; yawTo: number; seen: boolean };
    const view = (fov: number): View => ({ camera: new PerspectiveCamera(fov, 1, .5, 140), canvas: null, onFrame: null, yaw: 0, yawTo: 0, seen: true });
    const views: Record<ViewKind, View> = { range: view(26), summit: view(30) }, focus = new Vector3(...peaks[1]), goTo = focus.clone(), spot = new Vector3(), size = new Vector2();
    const nodes = new Map<string, Node>();
    let climbs: Climb[] = [], chosen: string | null = null, arrived = false, hop = 0, last = 0, clock = 0, drawnAt = 0, request = 0, slow = 0, density = 2, still = false;

    function place(v: View, name: ViewKind, w: number, h: number) {
      const camera = v.camera; camera.aspect = w / h; v.yaw += (v.yawTo - v.yaw) * (still ? 1 : .12);
      const yaw = v.yaw + (still ? 0 : Math.sin(clock * .16) * .05), half = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
      if (name === "range") {
        // On a wide screen the range keeps its height rather than filling the width.
        const d = Math.max(13.6 / half, 15.5), e = .20;
        camera.position.set(Math.sin(yaw) * d * Math.cos(e), 1.2 + d * Math.sin(e), Math.cos(yaw) * d * Math.cos(e)); camera.lookAt(0, 1.55, -.2); camera.setViewOffset(w, h, 0, -h * .285, w, h); dist.value = d;
      } else {
        const tall = Math.max(1, focus.y / 3.7), d = Math.max((4.7 * tall) / half, 10.2 * tall) + hop * 5, e = .2 + hop * .1;
        camera.position.set(focus.x + Math.sin(yaw) * d * Math.cos(e), focus.y * .52 + d * Math.sin(e), focus.z + Math.cos(yaw) * d * Math.cos(e)); camera.lookAt(focus.x, focus.y * .56, focus.z); camera.setViewOffset(w, h, 0, -h * .115, w, h); dist.value = d;
      }
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    }

    /** What each goal shows in this view: a mark from afar, its whole path from near. */
    function dress(name: ViewKind) {
      const one = name === "summit";
      for (const g of climbs) {
        const n = nodes.get(g.id)!, mine = one && g.id === chosen, drawn = Math.round(STEPS * n.share) * 36;
        n.near.visible = n.halo.visible = n.dots.visible = mine; n.far.visible = !one; n.me.visible = (!one || mine) && n.share < .999;
        for (const line of [n.near, n.halo, n.far]) line.geometry.setDrawRange(0, drawn);
        n.flag.scale.setScalar(one ? 1.25 : 1.9); n.me.position.copy(n.curve.getPointAt(cl(n.share, 0, 1))); n.me.position.y += .03;
        const b = one ? 1.05 : 1.35; n.beacon[0].scale.setScalar(b * (.72 + .14 * Math.sin(clock * 2.6))); n.beacon[1].scale.setScalar(b * .3);
        for (const t of n.tents) { const lit = n.share >= t.share - .002; t.camp.visible = mine; t.lamp.visible = lit; (t.body.material.uniforms.emi.value as Color).set(lit ? "#ff9a3c" : "#000").multiplyScalar(.75); }
        n.clouds.forEach((cloud, k) => { const fade = n.fade * (one ? (mine ? .8 : 0) : .7); cloud.material.uniforms.fade.value = fade; cloud.visible = fade > .01; cloud.position.x += Math.sin(clock * .2 + k * 2) * .0006; });
        const a = n.cloth.geometry.attributes.position, o = wave.attributes.position;
        for (let k = 0; k < a.count; k++) { const x = o.getX(k), s = x / WAVE.width; a.setXYZ(k, x, o.getY(k) * (1 - s * .35) + Math.sin(x * 14 - clock * 4.2) * .012 * s, Math.sin(x * 17 - clock * 5) * .035 * s); }
        a.needsUpdate = true; n.cloth.geometry.computeVertexNormals();
      }
    }

    const open = () => (Object.entries(views) as [ViewKind, View][]).filter(([, v]) => v.canvas?.isConnected && v.seen);
    function draw(now: number) {
      if (disposed) return;
      const dt = cl((now - last) / 1000 || 0, 0, .05); last = now; if (!still) clock += dt; time.value = clock;
      const ease = (k: number) => (still ? 1 : 1 - Math.exp(-dt * k)), away = focus.distanceTo(goTo);
      focus.lerp(goTo, ease(3.4)); hop = still ? 0 : hop + ((away > .6 ? Math.min(1, away / 4) : 0) - hop) * .08;
      for (const g of climbs) { const n = nodes.get(g.id)!; n.share += (g.share - n.share) * ease(3); if (Math.abs(g.share - n.share) < .0008) n.share = g.share; n.fade += ((g.late ? 1 : 0) - n.fade) * ease(1.6); }
      for (const [name, v] of open()) {
        const canvas = v.canvas!, w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) continue;
        const ratio = Math.min(Math.max(devicePixelRatio || 1, 1.5), density), pw = Math.round(w * ratio), ph = Math.round(h * ratio);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        renderer.getSize(size); if (size.x < pw || size.y < ph) renderer.setSize(Math.max(size.x, pw), Math.max(size.y, ph), false);
        place(v, name, w, h); dress(name);
        renderer.setScissorTest(true); renderer.setViewport(0, 0, pw, ph); renderer.setScissor(0, 0, pw, ph); renderer.render(scene, v.camera);
        canvas.getContext("2d")!.drawImage(renderer.domElement, 0, renderer.domElement.height - ph, pw, ph, 0, 0, pw, ph); v.onFrame?.(w, h);
      }
    }
    /** About 30 pictures a second, fewer points on a slow phone, nothing at all while no view is on screen. */
    function loop(now: number) {
      request = 0;
      if (disposed || still) return;
      if (!document.hidden && now - drawnAt >= 30) {
        const gap = now - drawnAt; drawnAt = now;
        if (gap < 400) slow = gap > 55 ? slow + 1 : Math.max(0, slow - .5);
        if (slow > 24 && density > 1) { density = density > 1.5 ? 1.5 : 1; slow = 0; }
        draw(now);
      }
      if (open().length) request = requestAnimationFrame(loop);
    }
    const wake = () => { if (disposed) return; if (still) requestAnimationFrame(draw); else request ||= requestAnimationFrame(loop); };

    const world = {
      /** Shows a view in a canvas of the page until the function it returns is called. */
      attach(name: ViewKind, canvas: HTMLCanvasElement, onFrame: OnFrame) {
        Object.assign(views[name], { canvas, onFrame, seen: true }); wake();
        return () => { if (views[name].canvas === canvas) Object.assign(views[name], { canvas: null, onFrame: null }); };
      },
      /** No drawing while the view is scrolled away. */
      seen(name: ViewKind, seen: boolean) { views[name].seen = seen; if (seen) wake(); },
      /** Still pictures for people who asked their device for less motion. */
      still(on: boolean) { still = on; wake(); },
      look(name: Look) { for (const tone of TONES) tones[tone].value.set(...LOOK[name][tone]); stars.value = LOOK[name].stars; renderer.toneMappingExposure = LOOK[name].exposure; wake(); },
      show(list: Climb[], id: string | null) {
        for (const [key, node] of nodes) { const g = list.find((item) => item.id === key); if (!g || keyOf(g) !== node.key) { drop(node); nodes.delete(key); } }
        for (const g of list) if (!nodes.has(g.id)) nodes.set(g.id, build(g));
        climbs = list;
        if (id !== chosen) { views.summit.yawTo = 0; chosen = id; }
        const goal = list.find((item) => item.id === id);
        if (goal) { const [x, y, z] = peaks[goal.peak]; goTo.set(x, y, z); if (!arrived) focus.copy(goTo); arrived = true; }
        wake();
      },
      /** Where a point of a goal falls in a view: above the summit, where the person is, or a share of the path. */
      point(name: ViewKind, id: string, what: "top" | "me" | number, w: number, h: number): Point | null {
        const g = climbs.find((item) => item.id === id), n = nodes.get(id); if (!g || !n) return null;
        const [px, py, pz] = peaks[g.peak];
        if (what === "top") spot.set(px, py + (name === "range" ? .98 : .56), pz); else spot.copy(what === "me" ? n.me.position : n.curve.getPointAt(cl(what, 0, 1)));
        spot.project(views[name].camera);
        return { x: (spot.x * .5 + .5) * w, y: (.5 - spot.y * .5) * h };
      },
      /** Turns around the mountains with a finger; `by` in radians. */
      turn(name: ViewKind, by: number) { const v = views[name]; v.yawTo = cl(v.yawTo - by, -TURN[name], TURN[name]); wake(); },
      dispose() {
        if (disposed) return;
        cancelAnimationFrame(request); nodes.forEach(drop); nodes.clear();
        scene.traverse((o) => { const { geometry, material } = o as Mesh; geometry?.dispose(); if (material instanceof ShaderMaterial) { (material.uniforms.N?.value as DataTexture | undefined)?.dispose(); material.dispose(); } });
        noise.dispose(); glow.dispose(); tent.dispose(); wave.dispose(); release();
      },
    };
    // The programs are prepared without holding the page, where the browser knows how.
    place(views.range, "range", 390, 480);
    await renderer.compileAsync(scene, views.range.camera).catch(() => {});
    return world;
  } catch (error) { release(); throw error; }
}

/* ---------- one world for all the pages ---------- */

let current: Promise<World> | null = null, users = 0, leaving: ReturnType<typeof setTimeout> | undefined;
const lostListeners = new Set<() => void>();
const KEEP_MS = 20_000;

/** Borrows the world, made on the first call; `onLost` when the device took its 3D back. Give it back with releaseWorld. */
export function borrowWorld(onLost: () => void): Promise<World> {
  users += 1; clearTimeout(leaving); lostListeners.add(onLost);
  const mine = current ??= buildWorld(() => { if (current === mine) current = null; mine.then((world) => world.dispose(), () => {}); lostListeners.forEach((listener) => listener()); });
  mine.catch(() => { if (current === mine) current = null; }); // may be tried again
  return mine;
}
/** The world stays a moment for the next page, then gives its memory back. */
export function releaseWorld(onLost: () => void) {
  users -= 1; lostListeners.delete(onLost);
  if (users > 0) return;
  leaving = setTimeout(() => { const gone = current; current = null; gone?.then((world) => world.dispose(), () => {}); }, KEEP_MS);
}
