/**
 * The stage of the 3D demonstrations (three.js): light, camera, the body and its equipment, the
 * views and the loop. Loaded only when a demonstration is shown.
 */
import {
  ACESFilmicToneMapping, CanvasTexture, CatmullRomCurve3, CircleGeometry, DirectionalLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator,
  Quaternion, Scene, TubeGeometry, Vector3, WebGLRenderer, type BufferGeometry,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createBody, loadBody } from "./body";
import { demonstrationFor, type MuscleId } from "./catalog";
import { createGym, gymMaterials, spot, type Gym } from "./gym";
import { MOVES, type Move, type ViewName } from "./moves";
import { createRig, type Joints, type V3 } from "./rig";

export { loadBody };
export type { ViewName };
export const VIEWS: ViewName[] = ["trois", "face", "profil", "dos", "dessus"];
const DIRECTIONS: Record<ViewName, V3> = { trois: [.82, .26, .72], face: [0, .1, 1], profil: [1, .07, .02], dos: [-.35, .2, -1], dessus: [.12, 1, .45] };

/** Where a muscle's name hangs: bone, point of the resting body, which way it faces. */
const ANCHORS: Record<MuscleId, [bone: string, point: V3, facing: V3]> = {
  pecs: ["chest", [.1, 1.31, .1], [.1, 0, 1]], lats: ["chest", [.13, 1.18, -.09], [.6, 0, -1]], traps: ["chest", [.05, 1.36, -.12], [.1, .2, -1]],
  delts: ["scap", [.205, 1.37, -.02], [1, .3, 0]], deltFront: ["scap", [.165, 1.375, .015], [.3, .3, 1]], deltRear: ["scap", [.17, 1.365, -.065], [.4, .2, -1]],
  biceps: ["uarm", [.19, 1.22, .01], [.35, 0, 1]], triceps: ["uarm", [.215, 1.22, -.07], [.45, 0, -1]], forearms: ["f1", [.27, 1.02, 0], [1, 0, .4]],
  abs: ["sp2", [.04, 1.08, .1], [.1, 0, 1]], obliques: ["sp2", [.13, 1.05, .03], [1, 0, .4]], lowerBack: ["sp1", [.035, 1.02, -.1], [.1, 0, -1]],
  glutes: ["pelvis", [.09, .86, -.115], [.45, 0, -1]], quads: ["thigh", [.115, .66, .055], [.4, 0, 1]], hamstrings: ["thigh", [.09, .6, -.07], [.2, 0, -1]],
  adductors: ["thigh", [.04, .72, .03], [-.5, 0, 1]], calves: ["shin", [.09, .32, -.07], [.2, 0, -1]],
};
export type Anchor = { x: number; y: number; side: 1 | -1 };

function lightStage(renderer: WebGLRenderer, small: boolean) {
  const scene = new Scene(), generator = new PMREMGenerator(renderer), room = new RoomEnvironment();
  const environment = generator.fromScene(room, .03).texture; room.dispose(); generator.dispose();
  scene.environment = environment; scene.environmentIntensity = .42;
  const light = (color: number, power: number, x: number, y: number, z: number) => { const l = new DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l, l.target); return l; };
  const key = light(0xfff0e0, 3.1, 2.2, 4.2, 2.6), size = small ? 1024 : 2048;
  key.castShadow = true; key.shadow.mapSize.set(size, size); Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 2.2, bottom: -1.6, near: .5, far: 10 }); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 5;
  light(0xaab4ff, 2.6, -2.6, 2.4, -3); light(0xffc6a0, 1.6, 3, 1.4, -2.4); light(0xcfd6ff, .55, -2.4, 1.6, 2.6);
  // A pool of light on the floor, fading into the page.
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!, pool = g.createRadialGradient(256, 256, 20, 256, 256, 256);
  pool.addColorStop(0, "rgba(20,20,31,.95)"); pool.addColorStop(.45, "rgba(15,15,24,.7)"); pool.addColorStop(1, "rgba(16,16,24,0)"); g.fillStyle = pool; g.fillRect(0, 0, 512, 512);
  const map = new CanvasTexture(canvas), floor = new Mesh(new CircleGeometry(2.8, 64), new MeshStandardMaterial({ map, transparent: true, roughness: 1, metalness: 0, envMapIntensity: .35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  return { scene, key, floor, dispose() { environment.dispose(); map.dispose(); floor.geometry.dispose(); (floor.material as MeshStandardMaterial).dispose(); key.dispose(); } };
}

export type ExerciseScene = ReturnType<typeof createExerciseScene>;
export type SceneOptions = {
  reduced?: boolean;
  /** Called at each image, with the seconds gone by: moves the repetition on. */
  onFrame?: (seconds: number) => void;
  /** After each drawing: the names follow their muscle. */
  onDraw?: () => void;
  onTurn?: () => void;
  onLost?: () => void;
  /** Room kept at the bottom of the picture for the view buttons, pixels. */
  bottom?: number;
};

export function createExerciseScene(canvas: HTMLCanvasElement, shape: BufferGeometry, { reduced = false, onFrame, onDraw, onTurn, onLost, bottom = 64 }: SceneOptions = {}) {
  const small = Math.min(screen.width, screen.height) < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;
  const { scene, key, floor, dispose: disposeStage } = lightStage(renderer, small), rig = createRig(), body = createBody(shape, rig), materials = gymMaterials();
  scene.add(body.mesh);
  const camera = new PerspectiveCamera(30, 1, .05, 40), controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: .08, enablePan: false, minDistance: 1.1, maxDistance: 8, maxPolarAngle: 1.56, rotateSpeed: .7 });
  canvas.style.touchAction = "pan-y"; // a finger moving up or down still scrolls the page
  const path = new Mesh<BufferGeometry, MeshBasicMaterial>(undefined, new MeshBasicMaterial({ color: 0x9aa5ff, transparent: true, opacity: .85, toneMapped: false })); path.visible = false; scene.add(path);

  let move: Move | null = null, gym: Gym | null = null, work: Partial<Record<MuscleId, number>> = {}, pose: Joints | null = null;
  let outline: Vector3[] = [], current: ViewName = "trois", near = false, place = 0, effort = 0;
  let glide: { from: Vector3; to: Vector3; aim: Vector3; aimFrom: Vector3; t: number } | null = null;
  let dirty = true, frame = 0, last = 0, seen = true, disposed = false, slow = 0, density = 2;

  function draw(p: number, amount: number) {
    place = p; effort = amount;
    if (!move || !gym) return;
    pose = rig.solve(move.pose(p)); gym.update(pose, p); body.effort(work, amount); dirty = true;
  }
  function show(name: string) {
    const next = MOVES[name]; if (!next) return;
    if (gym) { scene.remove(gym.group); gym.dispose(); }
    move = next; work = demonstrationFor(name)?.work ?? {}; gym = createGym(materials.list); next.gear(gym); scene.add(gym.group);
    // The room the whole movement takes, and the line the load follows.
    const points: Vector3[] = []; outline = [];
    for (let i = 0; i <= 14; i++) {
      const J = rig.solve(next.pose(i / 14)); gym.update(J, i / 14);
      for (const k of ["P", "top", "eL", "eR", "wL", "wR", "gL", "gR", "kL", "kR", "aL", "aR", "bL", "bR", "sL", "sR"] as const) outline.push(J[k].clone());
      outline.push(...gym.corners(J));
      if (next.path) points.push(spot(J, next.path));
    }
    const middle = outline.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(outline.length);
    path.geometry.dispose(); path.userData.empty = points.length < 2 || points[0].distanceTo(points[7]) < .02;
    if (!path.userData.empty) path.geometry = new TubeGeometry(new CatmullRomCurve3(points), 40, .0045, 8);
    key.position.set(2.2, 4.2, middle.z + 2.6); key.target.position.set(0, .5, middle.z); floor.position.z = middle.z;
    draw(place, effort); look(current, true);
  }
  /** Aim and distance so that the whole movement fits between the title and the view buttons. */
  function fit(direction: Vector3) {
    const back = direction.clone(), right = new Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right), aim = new Vector3(), h = canvas.clientHeight || 600;
    const ty = Math.tan((camera.fov * Math.PI) / 360) * Math.max(.5, (h - bottom * 2) / h) * .93, tx = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * .95; let distance = 0;
    for (let round = 0; round < 5; round++) {
      const seen = outline.map((p) => { const d = p.clone().sub(aim); return [d.dot(right), d.dot(up), d.dot(back)]; });
      distance = Math.max(1.4, ...seen.map(([x, y, z]) => z + Math.max((Math.abs(x) + .06) / tx, (Math.abs(y) + .07) / ty)));
      const side = seen.map(([x, , z]) => x / (distance - z)), tall = seen.map(([, y, z]) => y / (distance - z));
      aim.addScaledVector(right, ((Math.min(...side) + Math.max(...side)) / 2) * distance).addScaledVector(up, ((Math.min(...tall) + Math.max(...tall)) / 2) * distance);
    }
    return { aim, distance };
  }
  /** The main muscle, halfway through the repetition. */
  function mainMuscle() {
    const main = (Object.entries(work) as [MuscleId, number][]).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!main || !move) return new Vector3(0, .9, 0);
    const keep = [place, effort], J = rig.solve(move.pose(.5)), at = anchorPoint(J, main, 1).at; draw(keep[0], keep[1]); return at;
  }
  function look(name: ViewName, now = false) {
    current = name; if (!move) return;
    const direction = new Vector3(...(move.views?.[name] ?? DIRECTIONS[name])).normalize(), whole = fit(direction), aim = near ? mainMuscle() : whole.aim;
    const to = aim.clone().addScaledVector(direction, near ? Math.max(1.5, whole.distance * .5) : whole.distance);
    if (now || reduced) { camera.position.copy(to); controls.target.copy(aim); controls.update(); glide = null; } else glide = { from: camera.position.clone(), to, aim, aimFrom: controls.target.clone(), t: 0 };
    dirty = true; wake();
  }
  function fly(seconds: number, g: NonNullable<typeof glide>) {
    g.t = Math.min(1, g.t + seconds / .8); const e = 1 - (1 - g.t) ** 3, a = g.from.clone().sub(g.aimFrom), b = g.to.clone().sub(g.aim), ra = a.length(), rb = b.length();
    const arc = new Quaternion().slerp(new Quaternion().setFromUnitVectors(a.normalize(), b.normalize()), e);
    controls.target.lerpVectors(g.aimFrom, g.aim, e); camera.position.copy(controls.target).add(a.applyQuaternion(arc).multiplyScalar(ra + (rb - ra) * e)); if (g.t >= 1) glide = null; dirty = true;
  }
  function anchorPoint(J: Joints, name: MuscleId, side: 1 | -1) {
    const [bone, p, n] = ANCHORS[name], middle = /^(chest|pelvis|sp\d)$/.test(bone), b = middle ? bone : bone + (side > 0 ? "L" : "R"), at = J.move(b, [p[0] * side, p[1], p[2]]);
    return { at, out: J.move(b, [(p[0] + n[0]) * side, p[1] + n[1], p[2] + n[2]]).sub(at).normalize() };
  }
  /** Where the name of a muscle hangs on the picture; nothing when the muscle is turned away. */
  function anchor(name: MuscleId): Anchor | null {
    if (!pose) return null;
    const w = canvas.clientWidth, h = canvas.clientHeight, sides = ([1, -1] as const).map((side) => { const { at, out } = anchorPoint(pose!, name, side), s = at.clone().project(camera); return { facing: out.dot(camera.position.clone().sub(at).normalize()), far: at.distanceTo(camera.position), x: ((s.x + 1) / 2) * w, y: ((1 - s.y) / 2) * h }; });
    const best = sides.filter((a) => a.facing > .12 && a.x > 0 && a.x < w && a.y > 0 && a.y < h).sort((a, b) => a.far - b.far)[0];
    return best ? { x: best.x, y: best.y, side: best.x < w / 2 ? -1 : 1 } : null;
  }
  function render() { gym?.clear(camera.position.clone().sub(controls.target).normalize()); path.visible = path.userData.shown === true && !path.userData.empty; renderer.render(scene, camera); }
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setPixelRatio(Math.min(density, window.devicePixelRatio || 1)); renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.setViewOffset(r.width, r.height, 0, bottom * .4, r.width, r.height); camera.updateProjectionMatrix(); dirty = true;
  }
  function tick(now: number) {
    frame = 0; const gap = Math.max(0, now - last) / 1000, seconds = Math.min(.05, gap); last = now;
    // A phone that cannot keep up gets a slightly softer picture instead of a jerky one.
    if (gap > .034 && gap < .5) { if (++slow > 40 && density > 1) { density = density > 1.5 ? 1.5 : 1; slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
    onFrame?.(seconds); if (glide) fly(seconds, glide); controls.update(seconds);
    if (dirty) { render(); onDraw?.(); dirty = false; }
    wake();
  }
  function wake() { if (!frame && seen && !disposed && !document.hidden) frame = requestAnimationFrame(tick); }
  const resume = () => { last = performance.now(); wake(); };
  const onWheel = (event: WheelEvent) => { if (!event.ctrlKey) event.stopImmediatePropagation(); }; // the wheel scrolls the page; pinch or Ctrl zooms
  const lost = (event: Event) => { event.preventDefault(); onLost?.(); };
  canvas.addEventListener("wheel", onWheel, { capture: true }); canvas.addEventListener("webglcontextlost", lost);
  controls.addEventListener("start", () => { glide = null; onTurn?.(); }); controls.addEventListener("change", () => { dirty = true; });
  const sizes = new ResizeObserver(() => { resize(); if (move) look(current, true); }); sizes.observe(canvas);
  const screenWatch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; resume(); }); screenWatch.observe(canvas);
  document.addEventListener("visibilitychange", resume);
  resize(); resume();

  return {
    show, draw, look, anchor, render, camera, controls,
    pose: () => pose,
    hasPath: () => !path.userData.empty,
    spin(on: boolean) { controls.autoRotate = on; controls.autoRotateSpeed = 1.6; resume(); },
    near(on: boolean) { near = on; look(current); },
    path(on: boolean) { path.userData.shown = on; dirty = true; },
    focus(name: MuscleId | null) { body.focus(name); dirty = true; },
    dispose() {
      disposed = true; cancelAnimationFrame(frame); sizes.disconnect(); screenWatch.disconnect(); document.removeEventListener("visibilitychange", resume); canvas.removeEventListener("wheel", onWheel, { capture: true }); canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose(); gym?.dispose(); path.geometry.dispose(); path.material.dispose(); body.dispose(); materials.dispose(); disposeStage(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
