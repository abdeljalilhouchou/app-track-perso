/**
 * The 3D exercise scene (three.js): the figure, the muscles at work, the equipment, the views.
 * Loaded on demand by the exercise sheet and the thumbnails; the poses come from solve.ts.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { bounds, phase, solve, type Frame, type Gear, type JointName, type Joints, type Motion, type MuscleId, type V3 } from "./solve";

export type ViewName = "face" | "trois" | "profil" | "dos" | "dessus";
export const VIEWS: ViewName[] = ["face", "trois", "profil", "dos", "dessus"];
const VIEW_DIRS: Record<ViewName, V3> = { face: [0, .12, 1], trois: [.78, .22, .62], profil: [1, .1, 0], dos: [0, .12, -1], dessus: [0, 1, .28] };

const v = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const Y = new THREE.Vector3(0, 1, 0);

// ---------- materials ----------
function materials() {
  const mat = (color: number, roughness = .6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const fabric = (color: number) => new THREE.MeshPhysicalMaterial({ color, roughness: .9, sheen: .6, sheenRoughness: .8, sheenColor: new THREE.Color(0x8f9be0) });
  return {
    skin: new THREE.MeshPhysicalMaterial({ color: 0xc98a64, roughness: .5, sheen: .35, sheenRoughness: .6, sheenColor: new THREE.Color(0xffc9a8), clearcoat: .08, clearcoatRoughness: .7 }),
    shirt: fabric(0x3a4268), collar: fabric(0x2b3150), shorts: fabric(0x1f2338),
    shoe: mat(0xeef0f7, .38), sole: mat(0x5d6280, .7), lace: mat(0x9aa0bb, .6), hair: mat(0x2a1c14, .9), beard: mat(0x3a2619, .95),
    brow: mat(0x24170f, .9), eye: mat(0x16110d, .25), lip: mat(0xb06a55, .5),
    steel: mat(0xb9bfd3, .22, .9), plate: mat(0x343a56, .45, .35), frame: mat(0x2a2d40, .7, .2), pad: mat(0x1b1d2b, .8),
  };
}
type Materials = ReturnType<typeof materials>;

function limbGeo(r0: number, r1: number, bulge: number, at: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector2(r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / .22) ** 2)), t - .5)); }
  return new THREE.LatheGeometry(pts, 24);
}
/** The torso from hips (0) to neck base (1), half-widths along its height, smoothly joined. */
function torsoGeo(from: number, to: number, profile: [number, number][]) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const y = from + ((to - from) * i) / 40;
    let r = profile[0][1];
    for (let k = 1; k < profile.length; k++) {
      if (y <= profile[k][0]) { const [y0, r0] = profile[k - 1], [y1, r1] = profile[k], u = (y - y0) / (y1 - y0); r = r0 + (r1 - r0) * (u * u * (3 - 2 * u)); break; }
      r = profile[k][1];
    }
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 40);
}
const TORSO: [number, number][] = [[-.02, .06], [0, .13], [.08, .168], [.2, .162], [.36, .142], [.52, .152], [.68, .172], [.82, .19], [.9, .186], [.96, .15], [1.0, .085], [1.03, .05]];

const MUSCLE_COLOR = 0xfb923c;

// ---------- the figure ----------
function buildFigure(root: THREE.Group, M: Materials) {
  const sphere = new THREE.SphereGeometry(1, 24, 18);
  const add = (geo: THREE.BufferGeometry, material: THREE.Material) => { const mesh = new THREE.Mesh(geo, material); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh; };
  const G = { upper: limbGeo(.05, .04, .01, .45), fore: limbGeo(.041, .029, .007, .25), thigh: limbGeo(.082, .056, .01, .3), shin: limbGeo(.054, .034, .013, .28), neck: limbGeo(.052, .05, 0, .5), sleeve: limbGeo(.064, .058, 0, .5), leg: limbGeo(.094, .08, 0, .5) };
  const parts: Record<string, THREE.Mesh> = {};
  for (const s of ["L", "R"]) {
    parts["upper" + s] = add(G.upper, M.skin); parts["fore" + s] = add(G.fore, M.skin); parts["thigh" + s] = add(G.thigh, M.skin); parts["shin" + s] = add(G.shin, M.skin);
    parts["sleeve" + s] = add(G.sleeve, M.shirt); parts["shortLeg" + s] = add(G.leg, M.shorts);
    parts["delt" + s] = add(sphere, M.shirt); parts["elbowJ" + s] = add(sphere, M.skin); parts["kneeJ" + s] = add(sphere, M.skin); parts["wristJ" + s] = add(sphere, M.skin);
    parts["hand" + s] = add(new THREE.CapsuleGeometry(.032, .045, 6, 12), M.skin); parts["thumb" + s] = add(new THREE.CapsuleGeometry(.012, .03, 4, 8), M.skin);
    parts["shoe" + s] = add(new THREE.CapsuleGeometry(.045, .13, 6, 12), M.shoe); parts["sole" + s] = add(new THREE.CapsuleGeometry(.047, .14, 4, 12), M.sole);
    parts["lace" + s] = add(new THREE.BoxGeometry(.05, .008, .07), M.lace);
    parts["trap" + s] = add(sphere, M.shirt); parts["pec" + s] = add(sphere, M.shirt); parts["glute" + s] = add(sphere, M.shorts);
    parts["ear" + s] = add(sphere, M.skin); parts["eye" + s] = add(sphere, M.eye); parts["brow" + s] = add(sphere, M.brow);
  }
  parts.shirt = add(torsoGeo(.22, 1.03, TORSO), M.shirt);
  parts.shorts = add(torsoGeo(-.02, .3, TORSO.map(([y, r]) => [y, r + .006] as [number, number])), M.shorts);
  parts.collar = add(new THREE.TorusGeometry(1, .18, 10, 32), M.collar);
  parts.neck = add(G.neck, M.skin); parts.head = add(sphere, M.skin); parts.jaw = add(sphere, M.skin); parts.beard = add(sphere, M.beard);
  parts.hair = add(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * .42), M.hair); parts.hairTop = add(sphere, M.hair);
  parts.nose = add(sphere, M.skin); parts.lip = add(sphere, M.lip);

  // Muscles at work: glowing translucent shapes laid on the body.
  const muscles: Partial<Record<MuscleId, THREE.Mesh[]>> = {};
  // Unlit, so the orange stays vivid whatever the light.
  const glow = new THREE.MeshBasicMaterial({ color: MUSCLE_COLOR, transparent: true, opacity: .5, depthWrite: false, toneMapped: false });
  const muscle = (id: MuscleId, count = 2) => { muscles[id] = Array.from({ length: count }, () => { const mesh = new THREE.Mesh(sphere, glow); mesh.renderOrder = 2; root.add(mesh); return mesh; }); };
  (["pecs", "lats", "traps", "delts", "biceps", "triceps", "forearms", "obliques", "lowerBack", "glutes", "quads", "hamstrings", "calves"] as MuscleId[]).forEach((id) => muscle(id));
  muscle("abs", 1);

  const tmpM = new THREE.Matrix4();
  type B = { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 };
  const basis = (up: THREE.Vector3, right: THREE.Vector3): B => { const y = up.clone().normalize(), z = right.clone().cross(y).normalize(), x = y.clone().cross(z).normalize(); return { x, y, z }; };
  const segment = (mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, from = 0, to = 1) => {
    const s = a.clone().lerp(b, from), e = a.clone().lerp(b, to), dir = e.clone().sub(s), l = dir.length();
    mesh.position.copy(s).add(e).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(Y, dir.normalize()); mesh.scale.set(1, l, 1);
  };
  const blob = (mesh: THREE.Mesh, at: THREE.Vector3, b: B, rx: number, ry: number, rz: number) => { mesh.position.copy(at); mesh.quaternion.setFromRotationMatrix(tmpM.makeBasis(b.x, b.y, b.z)); mesh.scale.set(rx, ry, rz); };
  const along = (mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, t: number, offset: THREE.Vector3, r: number, l: number) => { mesh.position.copy(a).lerp(b, t).add(offset); mesh.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize()); mesh.scale.set(r, l, r * .8); };
  const side = (a: THREE.Vector3, b: THREE.Vector3, dir: THREE.Vector3, amount: number) => { const u = b.clone().sub(a).normalize(); return dir.clone().sub(u.multiplyScalar(dir.dot(u))).normalize().multiplyScalar(amount); };

  function place(Jv: Record<JointName, THREE.Vector3>, effort: number, active: MuscleId[]) {
    const T = basis(Jv.C.clone().sub(Jv.P), Jv.sL.clone().sub(Jv.sR));
    const at = (base: THREE.Vector3, x: number, y: number, z: number) => base.clone().add(T.x.clone().multiplyScalar(x)).add(T.y.clone().multiplyScalar(y)).add(T.z.clone().multiplyScalar(z));
    const spine = Jv.C.distanceTo(Jv.P), base = at(Jv.P, 0, -.13, -.01), span = spine + .21;
    for (const mesh of [parts.shirt, parts.shorts]) { mesh.position.copy(base); mesh.quaternion.setFromRotationMatrix(tmpM.makeBasis(T.x, T.y, T.z)); mesh.scale.set(1, span, .66); }
    blob(parts.collar, at(Jv.C, 0, .075, .006), { x: T.x, y: T.z.clone().negate(), z: T.y }, .052, .046, .05);
    segment(parts.neck, Jv.C.clone().lerp(Jv.N, .2), Jv.N.clone().lerp(Jv.H, .45));
    const Hf = basis(Jv.H.clone().sub(Jv.N), T.x);
    const hat = (x: number, y: number, z: number) => Jv.H.clone().add(Hf.x.clone().multiplyScalar(x)).add(Hf.y.clone().multiplyScalar(y)).add(Hf.z.clone().multiplyScalar(z));
    blob(parts.head, Jv.H, Hf, .092, .115, .105);
    blob(parts.hair, hat(0, .022, -.03), Hf, .099, .112, .11); blob(parts.hairTop, hat(0, .068, -.005), Hf, .088, .05, .094);
    blob(parts.jaw, hat(0, -.058, .022), Hf, .074, .062, .08); blob(parts.beard, hat(0, -.066, .026), Hf, .077, .058, .081);
    blob(parts.nose, hat(0, -.005, .105), Hf, .016, .024, .022); blob(parts.lip, hat(0, -.052, .098), Hf, .022, .006, .008);
    for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
      const sh = Jv[`s${s}`], el = Jv[`e${s}`], wr = Jv[`w${s}`], hp = Jv[`h${s}`], kn = Jv[`k${s}`], an = Jv[`a${s}`], to = Jv[`t${s}`];
      blob(parts["ear" + s], hat(.092 * sx, 0, -.005), Hf, .014, .026, .02);
      blob(parts["eye" + s], hat(.035 * sx, .02, .095), Hf, .009, .009, .006); blob(parts["brow" + s], hat(.036 * sx, .045, .094), Hf, .022, .006, .009);
      blob(parts["pec" + s], at(Jv.C, .07 * sx, -.055, .058), T, .092, .046, .03); blob(parts["trap" + s], at(Jv.C, .08 * sx, .055, -.02), T, .085, .045, .06);
      blob(parts["glute" + s], at(Jv.P, .068 * sx, -.07, -.05), T, .072, .072, .055);
      segment(parts["upper" + s], sh, el); segment(parts["fore" + s], el, wr); segment(parts["sleeve" + s], sh, el, -.02, .4);
      segment(parts["thigh" + s], hp, kn); segment(parts["shin" + s], kn, an); segment(parts["shortLeg" + s], hp, kn, -.06, .5);
      blob(parts["delt" + s], sh, T, .068, .066, .07);
      blob(parts["elbowJ" + s], el, T, .041, .041, .041); blob(parts["kneeJ" + s], kn, T, .056, .056, .056); blob(parts["wristJ" + s], wr, T, .03, .03, .03);
      const fu = wr.clone().sub(el).normalize(), across = T.x.clone().sub(fu.clone().multiplyScalar(T.x.dot(fu))).normalize();
      parts["hand" + s].position.copy(wr).add(fu.clone().multiplyScalar(.06)); parts["hand" + s].quaternion.setFromUnitVectors(Y, across); parts["hand" + s].scale.set(1, 1, .82);
      parts["thumb" + s].position.copy(wr).add(fu.clone().multiplyScalar(.045)).add(T.z.clone().multiplyScalar(.03)).add(across.clone().multiplyScalar(-.02 * sx)); parts["thumb" + s].quaternion.setFromUnitVectors(Y, fu);
      const footDir = to.clone().sub(an).normalize(), mid = an.clone().lerp(to, .55), down = side(an, to, new THREE.Vector3(0, -1, 0), 1);
      parts["shoe" + s].position.copy(mid); parts["shoe" + s].quaternion.setFromUnitVectors(Y, footDir);
      parts["sole" + s].position.copy(mid).add(down.clone().multiplyScalar(.012)); parts["sole" + s].quaternion.copy(parts["shoe" + s].quaternion); parts["sole" + s].scale.set(1, 1, .7);
      parts["lace" + s].position.copy(an.clone().lerp(to, .55)).add(down.clone().multiplyScalar(-.042)); parts["lace" + s].quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), footDir);
      const i = s === "L" ? 0 : 1, M2 = (id: MuscleId) => muscles[id]![i];
      blob(M2("lats"), at(Jv.C, .115 * sx, -.15, -.075), T, .06, .13, .045);
      blob(M2("pecs"), at(Jv.C, .075 * sx, -.06, .07), T, .088, .058, .035);
      blob(M2("traps"), at(Jv.C, .075 * sx, .05, -.035), T, .085, .05, .055);
      blob(M2("glutes"), at(Jv.P, .07 * sx, -.07, -.07), T, .075, .08, .06);
      blob(M2("lowerBack"), at(Jv.P, .04 * sx, .16, -.09), T, .035, .12, .03);
      blob(M2("obliques"), at(Jv.P, .12 * sx, .18, .02), T, .035, .1, .06);
      blob(M2("delts"), sh, T, .072, .07, .074);
      along(M2("biceps"), sh, el, .52, side(sh, el, T.z, .028), .036, .1);
      along(M2("triceps"), sh, el, .5, side(sh, el, T.z.clone().negate(), .03), .036, .11);
      along(M2("forearms"), el, wr, .3, side(el, wr, T.z, .012), .036, .09);
      along(M2("quads"), hp, kn, .45, side(hp, kn, T.z, .045), .062, .2);
      along(M2("hamstrings"), hp, kn, .5, side(hp, kn, T.z.clone().negate(), .045), .058, .19);
      along(M2("calves"), kn, an, .3, side(kn, an, T.z.clone().negate(), .03), .045, .12);
    }
    blob(muscles.abs![0], Jv.P.clone().lerp(Jv.C, .45).add(T.z.clone().multiplyScalar(.09)), T, .08, .13, .03);
    for (const [id, list] of Object.entries(muscles) as [MuscleId, THREE.Mesh[]][]) for (const mesh of list) mesh.visible = active.includes(id);
    glow.opacity = .12 + .66 * effort;
  }
  return { place };
}

// ---------- equipment ----------
function buildGear(gear: Gear[], M: Materials) {
  const group = new THREE.Group();
  const updates: ((J: Record<JointName, THREE.Vector3>) => void)[] = [];
  const mesh = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = group) => { const m = new THREE.Mesh(geo, material); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const point = (J: Record<JointName, THREE.Vector3>, at: JointName | "mid") => at === "mid" ? J.wL.clone().lerp(J.wR, .5) : J[at].clone();
  const z = new THREE.Vector3(0, 0, 1);
  for (const g of gear) {
    if (g.type === "box") {
      const m = mesh(new THREE.BoxGeometry(...g.size), g.material === "pad" ? M.pad : g.material === "steel" ? M.steel : M.frame);
      m.position.copy(v(g.c)); if (g.along) m.quaternion.setFromUnitVectors(z, v(g.along).normalize());
    } else if (g.type === "rod") {
      const a = v(g.from), b = v(g.to), m = mesh(new THREE.CylinderGeometry(g.r, g.r, a.distanceTo(b), 18), g.material === "steel" ? M.steel : M.frame);
      m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
    } else if (g.type === "bar") {
      const holder = new THREE.Group(); group.add(holder);
      mesh(new THREE.CylinderGeometry(.015, .015, g.length, 18), M.steel, holder);
      if (g.plates) for (const s of [-1, 1]) for (const [off, r] of [[.46, g.plates], [.5, g.plates * .9]] as const) { const p = mesh(new THREE.CylinderGeometry(r, r, .045, 40), M.plate, holder); p.position.y = s * g.length * off * (g.length > 1.5 ? 1 : .85); }
      updates.push((J) => { const a = J[g.between[0]], b = J[g.between[1]]; holder.position.copy(a).lerp(b, .5); holder.quaternion.setFromUnitVectors(Y, a.clone().sub(b).normalize()); });
    } else if (g.type === "dumbbell") {
      const d = new THREE.Group(); group.add(d); const k = g.size ?? 1;
      mesh(new THREE.CylinderGeometry(.014, .014, .16 * k, 14), M.steel, d);
      for (const y of [-.1 * k, .1 * k]) { const h = mesh(new THREE.CylinderGeometry(.055 * k, .055 * k, .07 * k, 6), M.plate, d); h.position.y = y; }
      updates.push((J) => {
        const c = point(J, g.at);
        if (g.at !== "mid") { const s = g.at.slice(1), fu = J[g.at].clone().sub(J[("e" + s) as JointName]).normalize(); c.add(fu.multiplyScalar(.06)); }
        d.position.copy(c);
        const right = J.sL.clone().sub(J.sR).normalize();
        let axis = g.axis === "x" ? right : g.axis === "y" ? Y.clone() : g.axis === "z" ? right.clone().cross(Y).normalize().negate() : new THREE.Vector3();
        if (g.axis === "grip") { const s = g.at === "mid" ? "L" : g.at.slice(1); axis = J[("w" + s) as JointName].clone().sub(J[("e" + s) as JointName]).normalize().cross(right).normalize(); }
        d.quaternion.setFromUnitVectors(Y, axis);
      });
    } else if (g.type === "cable") {
      const line = mesh(new THREE.CylinderGeometry(.005, .005, 1, 6), M.steel), pulley = mesh(new THREE.CylinderGeometry(.045, .045, .03, 20), M.frame);
      pulley.position.copy(v(g.from)); pulley.rotation.z = Math.PI / 2;
      updates.push((J) => { const a = v(g.from), b = point(J, g.to), dir = b.clone().sub(a); line.position.copy(a).add(b).multiplyScalar(.5); line.scale.set(1, dir.length(), 1); line.quaternion.setFromUnitVectors(Y, dir.normalize()); });
    } else if (g.type === "rope") {
      const ropes = [mesh(new THREE.CylinderGeometry(.012, .012, 1, 8), M.frame), mesh(new THREE.CylinderGeometry(.012, .012, 1, 8), M.frame)];
      updates.push((J) => { const c = point(J, "mid"); for (const [i, s] of (["L", "R"] as const).entries()) { const b = J[`w${s}`], dir = b.clone().sub(c); ropes[i].position.copy(c).add(b).multiplyScalar(.5); ropes[i].scale.set(1, Math.max(.02, dir.length()), 1); ropes[i].quaternion.setFromUnitVectors(Y, dir.normalize()); } });
    } else if (g.type === "wheel") {
      const w = new THREE.Group(); group.add(w);
      const tyre = mesh(new THREE.TorusGeometry(.085, .028, 12, 32), M.pad, w); tyre.rotation.y = Math.PI / 2;
      const axle = mesh(new THREE.CylinderGeometry(.012, .012, .36, 10), M.steel, w); axle.rotation.z = Math.PI / 2;
      updates.push((J) => { w.position.copy(point(J, "mid")); w.position.y = .11; });
    } else if (g.type === "pad") {
      const p = mesh(new THREE.CylinderGeometry(g.r, g.r, g.length, 20), M.pad);
      updates.push((J) => {
        const a = J[g.seg[0]], b = J[g.seg[1]], at = a.clone().lerp(b, g.t), axis = J.sL.clone().sub(J.sR).normalize();
        const n = b.clone().sub(a).normalize().cross(axis).normalize();
        const sign = g.seg[0].endsWith("L") ? 1 : -1;
        p.position.copy(at).add(n.multiplyScalar(g.offset ?? 0)).add(axis.clone().multiplyScalar(sign * (g.out ?? 0))); p.quaternion.setFromUnitVectors(Y, axis);
        // A long pad spans both legs or arms: centred on the body.
        if (g.length >= .4) p.position.x = 0;
      });
    } else if (g.type === "plate") {
      const p = mesh(new THREE.BoxGeometry(g.size[0], .04, g.size[1]), M.frame), normal = v(g.normal).normalize();
      updates.push((J) => { p.position.copy(J[g.between[0]].clone().lerp(J[g.between[1]], .5)).add(normal.clone().multiplyScalar(-.03)); p.quaternion.setFromUnitVectors(Y, normal); });
    } else if (g.type === "torsoPad") {
      const p = mesh(new THREE.BoxGeometry(...g.size), M.pad);
      updates.push((J) => { const up = J.C.clone().sub(J.P).normalize(), right = J.sL.clone().sub(J.sR).normalize(), back = right.clone().cross(up).normalize().negate(); p.position.copy(J.P.clone().lerp(J.C, .55)).add(back.multiplyScalar(.15)); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, right.clone().cross(up))); });
    }
  }
  return { group, update: (J: Record<JointName, THREE.Vector3>) => updates.forEach((u) => u(J)) };
}

const toVectors = (J: Joints) => Object.fromEntries(Object.entries(J).map(([k, a]) => [k, v(a)])) as Record<JointName, THREE.Vector3>;

// ---------- the stage ----------
function buildStage(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .45;
  scene.add(new THREE.HemisphereLight(0xc7d2fe, 0x15152a, .7));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
  key.position.set(2.5, 5, 3.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1.5, near: .5, far: 15 }); key.shadow.radius = 4; key.shadow.bias = -.0008;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x818cf8, 1.6); rim.position.set(-3, 3, -4); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, .5); fill.position.set(-2, 1.5, 3); scene.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshStandardMaterial({ color: 0x15151f, roughness: .95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.17, 96), new THREE.MeshBasicMaterial({ color: 0x2c2c48 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .002; scene.add(ring);
  return scene;
}

function createRenderer(canvas: HTMLCanvasElement, preserve = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: preserve });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/** Camera target and distance that frame the whole movement. */
function framing(motion: Motion) {
  const b = bounds(motion);
  return { target: v(b.center), distance: Math.max(2.6, b.size * 1.75 + .9) };
}

export type ExerciseScene = {
  setMotion: (motion: Motion) => void;
  setView: (view: ViewName, instant?: boolean) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setSpin: (spin: boolean) => void;
  resize: () => void;
  dispose: () => void;
};

/** The interactive viewer: turns with the finger, views on demand, the movement in a loop. */
export function createExerciseScene(canvas: HTMLCanvasElement, motion: Motion, options: { reducedMotion: boolean; onUserTurn?: () => void }): ExerciseScene {
  const renderer = createRenderer(canvas);
  const scene = buildStage(renderer), M = materials();
  const figureRoot = new THREE.Group(); scene.add(figureRoot);
  const figure = buildFigure(figureRoot, M);
  const camera = new THREE.PerspectiveCamera(34, 1, .05, 50);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 1.6; controls.maxDistance = 9; controls.maxPolarAngle = 1.53;
  let current = motion, gear = buildGear(motion.gear, M), frameOf = framing(motion);
  scene.add(gear.group);
  let view: ViewName = "trois", tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number } | null = null;
  let playing = !options.reducedMotion, speed = 1, t = options.reducedMotion ? (motion.cycle ?? 2.6) / 2 : 0, last = performance.now(), raf = 0, visible = true;
  controls.addEventListener("start", () => { tween = null; options.onUserTurn?.(); });

  function setView(name: ViewName, instant = false) {
    view = name;
    const to = frameOf.target.clone().add(v(VIEW_DIRS[name]).normalize().multiplyScalar(frameOf.distance));
    if (instant) { camera.position.copy(to); controls.target.copy(frameOf.target); controls.update(); return; }
    tween = { from: camera.position.clone(), to, tFrom: controls.target.clone(), tTo: frameOf.target.clone(), start: performance.now() };
  }
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (playing) t += dt * speed;
    const p = phase(t, current.cycle ?? 2.6), solved = solve(current, p), J = toVectors(solved.J);
    figure.place(J, p, current.muscles); gear.update(J);
    if (tween) {
      const k = Math.min(1, (now - tween.start) / 650), e = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(tween.from, tween.to, e); controls.target.lerpVectors(tween.tFrom, tween.tTo, e);
      if (k >= 1) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const resume = () => { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume(); });
  seen.observe(canvas);
  const sizeObserver = new ResizeObserver(resize); sizeObserver.observe(canvas);
  document.addEventListener("visibilitychange", resume);
  resize(); setView("trois", true); resume();

  return {
    setMotion(next) {
      scene.remove(gear.group); current = next; gear = buildGear(next.gear, M); scene.add(gear.group);
      frameOf = framing(next); t = options.reducedMotion ? (next.cycle ?? 2.6) / 2 : 0; setView(view);
    },
    setView,
    setPlaying(value) { playing = value; resume(); },
    setSpeed(value) { speed = value; },
    setSpin(value) { controls.autoRotate = value; controls.autoRotateSpeed = 1.6; },
    resize,
    dispose() { cancelAnimationFrame(raf); seen.disconnect(); sizeObserver.disconnect(); document.removeEventListener("visibilitychange", resume); controls.dispose(); renderer.dispose(); },
  };
}

// ---------- still images (thumbnails) ----------
let still: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; figure: ReturnType<typeof buildFigure>; M: Materials; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement } | null = null;
const stillCache = new Map<string, string>();

/** A picture of the movement at its effort point, from the 3/4 view, as a data URL (cached). One shared renderer. */
export function renderStill(key: string, motion: Motion, width = 320, height = 240): string {
  const cached = stillCache.get(key);
  if (cached) return cached;
  if (!still) {
    const canvas = document.createElement("canvas");
    const renderer = createRenderer(canvas, true); renderer.setPixelRatio(1);
    const scene = buildStage(renderer), M = materials(), root = new THREE.Group(); scene.add(root);
    still = { renderer, scene, figure: buildFigure(root, M), M, camera: new THREE.PerspectiveCamera(34, width / height, .05, 50), canvas };
  }
  const { renderer, scene, figure, M, camera } = still;
  renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
  const gear = buildGear(motion.gear, M); scene.add(gear.group);
  const J = toVectors(solve(motion, .8).J);
  figure.place(J, .8, motion.muscles); gear.update(J);
  const { target, distance } = framing(motion);
  camera.position.copy(target).add(v(VIEW_DIRS.trois).normalize().multiplyScalar(distance * .92)); camera.lookAt(target);
  renderer.render(scene, camera);
  const url = still.canvas.toDataURL("image/webp", .82);
  scene.remove(gear.group);
  stillCache.set(key, url);
  return url;
}

export type { Frame };
