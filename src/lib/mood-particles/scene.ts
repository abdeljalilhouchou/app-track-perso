import * as THREE from "three";
import { FACE_MOODS, FEATURE_N, featurePoints, HEAD_N, headPoints, MOOD_SYMBOL, SYMBOL_COUNT, SYMBOL_N, symbolPoints } from "./geometry";

/**
 * The mood page's particle scene (three.js): an aurora sky with stars, a face made of glowing
 * particles that scatter and rebuild into each mood's expression, and five floating mood
 * symbols, the chosen one lit in the mood's colour. Drawing stops off screen or in a hidden tab.
 */
export type MoodParticles = { setMood: (score: number, color: string) => void; dispose: () => void };

const MORPH = 1.1;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
// Where the symbols float, as fractions of the visible half width/height, and their depth.
const SPOTS: [number, number, number][] = [[-0.68, 0.74, -0.4], [0.68, 0.7, -0.5], [-0.72, -0.52, -0.4], [0.72, -0.56, -0.5], [0, 0.88, -0.2]];

const SKY_VERTEX = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const SKY_FRAGMENT = `
  varying vec2 vUv; uniform float uTime; uniform vec3 uTint; uniform vec2 uRes;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
  void main(){
    vec2 p = (vUv - .5) * vec2(uRes.x/uRes.y, 1.) * 2.2;
    float t = uTime * .035;
    vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
    float f = fbm(p + 2.2*q + vec2(t*1.6, -t));
    float band = smoothstep(.35, .95, f) * smoothstep(1.4, .1, abs(p.y + p.x*.6 - .2 + sin(p.x*1.2 + uTime*.05)*.4));
    vec3 teal = vec3(.06, .55, .5), violet = vec3(.36, .26, .7), deep = vec3(.01, .02, .04);
    vec3 col = deep + band * mix(teal, violet, smoothstep(.3, .8, q.x)) * .9 + uTint * band * .18;
    col += mix(teal, violet, q.y) * .12 * f;
    float star = step(.9965, hash(floor(vUv * uRes / 1.6))) * (.5 + .5*sin(uTime*2. + hash(floor(vUv*uRes))*40.));
    col += star * .9;
    gl_FragColor = vec4(col * (1. - .35*length(vUv-.5)), 1.);
  }`;

// Each particle travels from `position` to `aTarget`, after its own delay, then shimmers in place.
const POINT_VERTEX = `
  attribute vec3 aTarget; attribute float aSize; attribute float aSeed; attribute float aDelay; attribute float aKind;
  uniform float uTime; uniform float uSince; uniform float uPixel; uniform vec3 uBase; uniform vec3 uFeature;
  varying vec3 vColor; varying float vAlpha;
  float ease(float x){ return x < .5 ? 4.*x*x*x : 1. - pow(-2.*x + 2., 3.) / 2.; }
  void main(){
    float k = ease(clamp((uSince - aDelay) / ${MORPH.toFixed(2)}, 0., 1.));
    vec3 p = mix(position, aTarget, k) + .006 * vec3(sin(uTime*1.3 + aSeed*20.), cos(uTime*1.1 + aSeed*13.), sin(uTime*.9 + aSeed*7.));
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixel / -mv.z;
    vColor = mix(uBase, uFeature, aKind); vAlpha = .55 + .45 * sin(uTime*2.2 + aSeed*30.);
  }`;
const POINT_FRAGMENT = `
  varying vec3 vColor; varying float vAlpha;
  void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vColor, smoothstep(.5, .0, d) * vAlpha); }`;

function pointsMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSince: { value: 99 }, uPixel: { value: 1 }, uBase: { value: new THREE.Color() }, uFeature: { value: new THREE.Color() } },
    vertexShader: POINT_VERTEX, fragmentShader: POINT_FRAGMENT,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export function createMoodParticles(canvas: HTMLCanvasElement, { score, color, compact = false, reducedMotion = false }: { score: number; color: string; compact?: boolean; reducedMotion?: boolean }): MoodParticles {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.autoClear = false;

  const sky = new THREE.Scene(), skyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const skyMaterial = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(color) }, uRes: { value: new THREE.Vector2(1, 1) } }, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, depthWrite: false });
  const skyPlane = new THREE.PlaneGeometry(2, 2);
  sky.add(new THREE.Mesh(skyPlane, skyMaterial));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);

  // The head: head particles first, then the features, all in one cloud.
  const headN = compact ? 3200 : HEAD_N, featureN = compact ? 1600 : FEATURE_N, total = headN + featureN;
  const from = new Float32Array(total * 3), target = new Float32Array(total * 3);
  const size = new Float32Array(total), seed = new Float32Array(total), delay = new Float32Array(total), kind = new Float32Array(total);
  headPoints(headN).forEach((p, i) => {
    target.set(p, i * 3);
    from.set(reducedMotion ? p : [p[0] * 3, p[1] * 3, p[2] * 3 + (Math.random() - 0.5) * 4], i * 3);
    size[i] = 22 + Math.random() * 20; seed[i] = Math.random(); delay[i] = Math.random() * 0.35;
  });
  for (let i = headN; i < total; i++) { size[i] = 13 + Math.random() * 12; seed[i] = Math.random(); kind[i] = 1; }
  const geometry = new THREE.BufferGeometry();
  const fromAttr = new THREE.BufferAttribute(from, 3), targetAttr = new THREE.BufferAttribute(target, 3), delayAttr = new THREE.BufferAttribute(delay, 1);
  geometry.setAttribute("position", fromAttr); geometry.setAttribute("aTarget", targetAttr); geometry.setAttribute("aDelay", delayAttr);
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1)); geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1)); geometry.setAttribute("aKind", new THREE.BufferAttribute(kind, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
  const headMaterial = pointsMaterial();
  const head = new THREE.Group(); head.add(new THREE.Points(geometry, headMaterial)); head.scale.setScalar(0.78);
  scene.add(head);

  // The floating symbols (not in the small summary picture).
  const symbols = compact ? [] : Array.from({ length: SYMBOL_COUNT }, (_, s) => {
    const pos = new Float32Array(SYMBOL_N * 3), sizes = new Float32Array(SYMBOL_N), seeds = new Float32Array(SYMBOL_N), zeros = new Float32Array(SYMBOL_N);
    symbolPoints(s).forEach((p, i) => { pos.set(p, i * 3); sizes[i] = 16 + Math.random() * 14; seeds[i] = Math.random(); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aTarget", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aDelay", new THREE.BufferAttribute(zeros, 1)); geo.setAttribute("aKind", new THREE.BufferAttribute(zeros, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1)); geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    const material = pointsMaterial(), points = new THREE.Points(geo, material);
    scene.add(points);
    return { points, material, geo, glow: 0, home: new THREE.Vector3() };
  });

  // Mood: features rebuild from wherever each particle is now; the head ripples.
  let moodScore = score, morphStart = performance.now() / 1000;
  const current = new THREE.Color(color), goal = new THREE.Color(color), white = new THREE.Color("#e9fbff"), symbolRest = new THREE.Color(0.62, 0.9, 0.92);
  const setFeatures = (s: number, burst: boolean) => {
    const since = performance.now() / 1000 - morphStart;
    for (let i = 0; i < total; i++) {
      const k = ease(Math.min(1, Math.max(0, (since - delay[i]) / MORPH)));
      for (let a = 0; a < 3; a++) from[i * 3 + a] += (target[i * 3 + a] - from[i * 3 + a]) * k;
    }
    const pts = featurePoints(FACE_MOODS[s] ?? FACE_MOODS[0], featureN);
    for (let i = 0; i < featureN; i++) {
      const j = (headN + i) * 3;
      if (burst) { from[j] += (Math.random() - 0.5) * 1.4; from[j + 1] += (Math.random() - 0.5) * 1.4; from[j + 2] += Math.random() * 1.2; }
      target.set(pts[i], j); delay[headN + i] = reducedMotion ? 0 : Math.random() * 0.45;
    }
    if (burst) for (let i = 0; i < headN; i++) from[i * 3 + 2] += (Math.random() - 0.3) * 0.35;
    if (reducedMotion) from.set(target);
    fromAttr.needsUpdate = true; targetAttr.needsUpdate = true; delayAttr.needsUpdate = true;
    morphStart = performance.now() / 1000;
  };
  setFeatures(score, false);
  if (reducedMotion) morphStart = -99;

  // Turning the head with a finger (not on the small picture).
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null, userYaw = 0, userPitch = 0;
  const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, yaw: userYaw, pitch: userPitch }; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (!drag) return; userYaw = drag.yaw + (e.clientX - drag.x) * 0.008; userPitch = Math.max(-0.5, Math.min(0.5, drag.pitch + (e.clientY - drag.y) * 0.005)); };
  const up = () => { drag = null; };
  if (!compact) { canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); }

  const resize = () => {
    const r = canvas.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The head (and its symbols) fit both ways, whatever the stage's shape.
    const halfH = compact ? 1.12 : Math.max(1.9, 1.5 / camera.aspect);
    camera.position.set(0, compact ? 0.2 : 0.05, halfH / Math.tan(THREE.MathUtils.degToRad(18)));
    camera.updateProjectionMatrix();
    skyMaterial.uniforms.uRes.value.set(w, h);
    const pixel = h * renderer.getPixelRatio() * (compact ? 0.0024 : 0.00105);
    headMaterial.uniforms.uPixel.value = pixel;
    symbols.forEach((s, i) => {
      s.material.uniforms.uPixel.value = pixel;
      const [fx, fy, z] = SPOTS[i], depth = camera.position.z - z, hh = depth * Math.tan(THREE.MathUtils.degToRad(18));
      s.home.set(fx * hh * camera.aspect, camera.position.y + fy * hh, z);
    });
  };
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  resize();

  let raf = 0, visible = true;
  const frame = (ms: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    const t = ms / 1000, still = reducedMotion ? 0 : 1;
    current.lerp(goal, 0.05);
    skyMaterial.uniforms.uTime.value = t * still; skyMaterial.uniforms.uTint.value.copy(current);
    headMaterial.uniforms.uTime.value = t; headMaterial.uniforms.uSince.value = t - morphStart;
    headMaterial.uniforms.uBase.value.copy(current).lerp(white, 0.15).multiplyScalar(0.55);
    headMaterial.uniforms.uFeature.value.copy(white).lerp(current, 0.35).multiplyScalar(0.75);
    if (!drag) { userYaw *= 0.97; userPitch *= 0.97; }
    head.rotation.set((reducedMotion ? 0 : Math.sin(t * 0.27) * 0.06) + userPitch, (reducedMotion ? 0.3 : Math.sin(t * 0.35) * 0.45) + userYaw, 0);
    head.position.y = 0.25 + Math.sin(t * 0.9) * 0.03 * still;
    const lit = MOOD_SYMBOL[moodScore] ?? -1;
    symbols.forEach((s, i) => {
      s.material.uniforms.uTime.value = t;
      s.points.rotation.set(Math.sin(t * 0.3 + i) * 0.25 * still, reducedMotion ? 0.4 : t * (0.25 + i * 0.05), 0);
      s.points.position.copy(s.home); s.points.position.y += Math.sin(t * 0.6 + i * 1.7) * 0.08 * still;
      s.glow += ((lit === i ? 1 : 0) - s.glow) * 0.05;
      s.material.uniforms.uBase.value.copy(symbolRest).lerp(current, s.glow * 0.8);
      s.points.scale.setScalar(0.42 + s.glow * 0.15);
    });
    renderer.clear(); renderer.render(sky, skyCamera); renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const resume = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume(); });
  seen.observe(canvas);
  document.addEventListener("visibilitychange", resume);
  resume();

  return {
    setMood(next, nextColor) {
      if (next === moodScore) return;
      moodScore = next; goal.set(nextColor);
      setFeatures(next, !reducedMotion);
      if (reducedMotion) morphStart = -99;
    },
    dispose() {
      cancelAnimationFrame(raf); seen.disconnect(); sizeObserver.disconnect();
      document.removeEventListener("visibilitychange", resume);
      canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up);
      geometry.dispose(); headMaterial.dispose(); skyPlane.dispose(); skyMaterial.dispose();
      symbols.forEach((s) => { s.geo.dispose(); s.material.dispose(); });
      renderer.dispose();
    },
  };
}
