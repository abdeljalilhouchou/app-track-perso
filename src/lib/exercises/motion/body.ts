/**
 * The anatomical body drawn by the graphics card: loads the file made by
 * scripts/build-exercise-body.mjs, mirrors its left half, bends it with the rig, and colours and
 * swells the muscles at work.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, RGBADepthPacking, type WebGLProgramParametersWithUniforms } from "three";
import { BODY_FILE, BONES, GROUPS } from "./skeleton";
import type { Rig } from "./rig";

export type MuscleGroup = Exclude<keyof typeof GROUPS, "none" | "bone" | "tissue" | "head">;
const GROUP_COUNT = Object.keys(GROUPS).length;

// ---------- the file ----------
async function unzip(bytes: Uint8Array<ArrayBuffer>) {
  if (typeof DecompressionStream === "function") return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  return (await import("three/addons/libs/fflate.module.js")).gunzipSync(bytes); // older phones
}

function decode(raw: Uint8Array): BufferGeometry {
  if (raw.length !== BODY_FILE.rawBytes) throw new Error("exercise body: unexpected file");
  const view = new DataView(raw.buffer, raw.byteOffset), [indexCount, count, middleIndex, middleCount] = [0, 4, 8, 12].map((o) => view.getUint32(o, true));
  let offset = 16;
  const bytes = (n: number) => { const part = raw.subarray(offset, offset + n); offset += n; return part; };
  const words = (n: number) => { const low = bytes(n), high = bytes(n), out = new Uint16Array(n); for (let i = 0; i < n; i++) out[i] = low[i] | (high[i] << 8); return out; };
  // Every column holds the difference with the vertex before.
  const total = count * 2 - middleCount;
  const column = <T extends Float32Array | Int8Array | Uint8Array>(out: T, width: number, source: ArrayLike<number>, mask: number, convert: (x: number, k: number) => number = (x) => x) => {
    for (let k = 0; k < width; k++) { let last = 0; for (let i = 0; i < count; i++) { last = (last + source[k * count + i]) & mask; out[i * width + k] = convert(last, k); } }
    return out;
  };
  const steps = words(indexCount), index = new Uint32Array(indexCount * 2 - middleIndex);
  for (let i = 0, newest = 0; i < indexCount; i++) index[i] = steps[i] ? newest - steps[i] : newest++;
  const position = column(new Float32Array(total * 3), 3, words(count * 3), 65535, (x) => (x / 65535) * 2.5 - .5);
  const normal = column(new Int8Array(total * 3), 3, bytes(count * 3), 255);
  const bone = column(new Uint8Array(total * 4), 4, bytes(count * 4), 255), share = column(new Uint8Array(total * 4), 4, bytes(count * 4), 255);
  const group = new Uint8Array(total); group.set(bytes(count));
  const angle = bytes(count), fibre = new Int8Array(total * 2);
  for (let i = 0; i < count; i++) { const a = (angle[i] / 127.5 - 1) * Math.PI; fibre[i * 2] = Math.cos(a) * 127; fibre[i * 2 + 1] = Math.sin(a) * 127; }
  const belly = column(new Uint8Array(total), 1, bytes(count), 255);
  // The right side: the left one mirrored, on the right bones.
  const other = BONES.map((b) => BONES.indexOf(b.endsWith("L") ? b.slice(0, -1) + "R" : b));
  for (let i = middleCount, j = count; i < count; i++, j++) {
    for (let k = 0; k < 3; k++) { position[j * 3 + k] = position[i * 3 + k] * (k ? 1 : -1); normal[j * 3 + k] = normal[i * 3 + k] * (k ? 1 : -1); }
    for (let k = 0; k < 4; k++) { bone[j * 4 + k] = other[bone[i * 4 + k]]; share[j * 4 + k] = share[i * 4 + k]; }
    fibre[j * 2] = -fibre[i * 2]; fibre[j * 2 + 1] = fibre[i * 2 + 1]; group[j] = group[i]; belly[j] = belly[i];
  }
  const twin = count - middleCount;
  for (let i = middleIndex, j = indexCount; i < indexCount; i += 3, j += 3) { index[j] = index[i] + twin; index[j + 1] = index[i + 2] + twin; index[j + 2] = index[i + 1] + twin; }
  const geometry = new BufferGeometry(), put = (name: string, array: Float32Array | Int8Array | Uint8Array, width: number, unit = false) => geometry.setAttribute(name, new BufferAttribute(array, width, unit));
  put("position", position, 3); put("normal", normal, 3, true); put("aBone", bone, 4); put("aShare", share, 4, true); put("aGroup", group, 1); put("aFibre", fibre, 2, true); put("aBelly", belly, 1, true);
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

let loading: Promise<BufferGeometry> | null = null;
/** The body's shape, downloaded once per visit (0.7 MB). */
export function loadBody(onProgress?: (share: number) => void): Promise<BufferGeometry> {
  loading ??= (async () => {
    const response = await fetch(BODY_FILE.url, { cache: "force-cache" });
    if (!response.ok || !response.body) throw new Error("exercise body: not found");
    const file = new Uint8Array(BODY_FILE.bytes), reader = response.body.getReader(); let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; file.set(value, got); got += value.length; onProgress?.(got / BODY_FILE.bytes); }
    return decode(await unzip(file));
  })();
  loading.catch(() => { loading = null; }); // a cut connection may be tried again
  return loading;
}

// ---------- the shader ----------
// Dual quaternions: elbows, knees and hips keep their volume when they bend.
const vertexHead = (count: number) => `
attribute vec4 aBone; attribute vec4 aShare; attribute float aGroup; attribute float aBelly; attribute vec2 aFibre;
uniform vec4 uBones[${count * 2}]; uniform float uSwell[${GROUP_COUNT}];
varying float vGroup; varying float vBelly; varying vec2 vFibre;
vec4 qr, qd;
void addBone(int b, float w, vec4 first){ float s = dot(uBones[b*2], first) < 0. ? -w : w; qr += uBones[b*2]*s; qd += uBones[b*2+1]*s; }
void blendBones(){
  ivec4 b = ivec4(aBone + .5); vec4 first = uBones[b.x*2]; qr = vec4(0.); qd = vec4(0.);
  addBone(b.x, aShare.x, first); addBone(b.y, aShare.y, first); addBone(b.z, aShare.z, first); addBone(b.w, aShare.w, first);
  float l = length(qr); qr /= l; qd /= l;
}
vec3 turnBy(vec3 v){ return v + 2.*cross(qr.xyz, cross(qr.xyz, v) + qr.w*v); }
vec3 bendPoint(vec3 p){ return turnBy(p) + 2.*(qr.w*qd.xyz - qd.w*qr.xyz + cross(qr.xyz, qd.xyz)); }
`;
function bendVertices(shader: WebGLProgramParametersWithUniforms, count: number, lit: boolean) {
  shader.vertexShader = vertexHead(count) + shader.vertexShader
    .replace("#include <beginnormal_vertex>", lit ? "blendBones(); vec3 objectNormal = turnBy(normal);" : "vec3 objectNormal = normal;")
    .replace("#include <begin_vertex>", `${lit ? "" : "blendBones();"} vGroup = aGroup; vBelly = aBelly; vFibre = aFibre;
      int bodyGroup = int(aGroup + .5); vec3 transformed = bendPoint(position + normal * (aBelly * uSwell[bodyGroup]));`);
}
const g = GROUPS;
const FRAGMENT_HEAD = `
uniform float uWork[${GROUP_COUNT}]; uniform float uFocus; uniform vec3 uHot; uniform vec3 uWarm;
varying float vGroup; varying float vBelly; varying vec2 vFibre; float work; float strand;
float hash1(float n){ return fract(sin(n*12.9898)*43758.5453); }
float noise1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(hash1(i), hash1(i+1.), f); }
`;
const FRAGMENT_COLOR = `
int gi = int(vGroup + .5); bool muscle = gi < ${g.bone} || gi == ${g.deltRear}; work = uWork[gi];
bool wide = gi==${g.pecs}||gi==${g.lats}||gi==${g.traps}||gi==${g.obliques}||gi==${g.glutes};
float a = atan(vFibre.y, vFibre.x), k = gi==${g.abs} ? 700. : wide ? 130. : 26.;
float w = fwidth(a*k); // fibres fade out before they get finer than a pixel
strand = muscle ? .5 + (noise1(a*k)-.5)*.65*clamp(1.5-w*2.2,0.,1.) + (noise1(a*k*2.7+9.)-.5)*.5*clamp(1.5-w*6.,0.,1.) : .5;
vec3 base = vec3(.27,.088,.074);
float tendon = muscle ? 1. - smoothstep(.02,.30,vBelly) : 0.;
base = mix(base, vec3(.50,.36,.29), tendon*.6);
if (gi==${g.bone}) base = vec3(.66,.58,.45);
if (gi==${g.tissue}) base = vec3(.52,.42,.36);
if (gi==${g.head}) base = vec3(.30,.125,.105);
base *= mix(.55, 1.32, strand);
if (muscle) base = mix(base, vec3(dot(base,vec3(.35,.45,.2)))*vec3(1.02,.98,1.), .30*(1.-min(1.,work*1.5)));
vec3 hot = mix(uWarm, uHot, smoothstep(.35,.95,work)) * mix(.62,1.12,strand);
base = mix(base, hot, smoothstep(0.,.55,work)*(1.-tendon*.35));
if (uFocus >= 0. && abs(uFocus - vGroup) > .5) base = mix(base, vec3(.16,.15,.19), .72);
diffuseColor.rgb = base;`;
const FRAGMENT_NORMAL = `
if (muscle) {
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); float d1 = dFdx(strand), d2 = dFdy(strand);
  vec3 r1 = cross(dp2, normal), r2 = cross(normal, dp1); float det = dot(dp1, r1);
  vec3 gr = sign(det)*(d1*r1 + d2*r2); normal = normalize(abs(det)*normal - .0022*gr);
}`;
const FRAGMENT_GLOW = `
float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);
totalEmissiveRadiance += mix(uWarm, uHot, .5) * work * (.10 + .55*edge);`;

export function createBody(geometry: BufferGeometry, rig: Rig) {
  const work = new Float32Array(GROUP_COUNT), swell = new Float32Array(GROUP_COUNT);
  const uniforms = { uBones: { value: rig.bones }, uSwell: { value: swell }, uWork: { value: work }, uFocus: { value: -1 }, uHot: { value: new Color(0xff3b1f) }, uWarm: { value: new Color(0xff9a3c) } };
  const material = new MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, clearcoat: .35, clearcoatRoughness: .36, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms); bendVertices(shader, rig.count, true);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace("#include <color_fragment>", FRAGMENT_COLOR).replace("#include <normal_fragment_maps>", FRAGMENT_NORMAL).replace("#include <emissivemap_fragment>", FRAGMENT_GLOW);
  };
  const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  shadow.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, uniforms); bendVertices(shader, rig.count, false); };
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.customDepthMaterial = shadow;
  return {
    mesh,
    /** How hard each group works, 0 to 1. */
    effort(list: Partial<Record<MuscleGroup, number>>, amount: number) {
      work.fill(0); swell.fill(0);
      for (const [name, share] of Object.entries(list) as [MuscleGroup, number][]) { work[GROUPS[name]] = share * amount; swell[GROUPS[name]] = SWELL[name] * share * amount; }
    },
    focus(name: MuscleGroup | null) { uniforms.uFocus.value = name ? GROUPS[name] : -1; },
    dispose() { material.dispose(); shadow.dispose(); },
  };
}
/** How much a muscle thickens at full effort, metres. */
const SWELL: Record<MuscleGroup, number> = { pecs: .01, lats: .008, traps: .005, delts: .007, deltFront: .008, deltRear: .007, biceps: .011, triceps: .009, forearms: .005, abs: .006, obliques: .004, lowerBack: .005, glutes: .011, quads: .009, hamstrings: .008, calves: .009, adductors: .004 };
