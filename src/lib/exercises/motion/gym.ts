/** The gym around the body: bars, dumbbells, benches, cables and machines, built from simple shapes. */
import { BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Material, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, RepeatWrapping, Shape, TorusGeometry, Vector2, Vector3 } from "three";
import type { Joints, V3 } from "./rig";

/** A point to follow: a hand, the middle of both hands, or a point of the resting body. */
export type Spot = "gL" | "gR" | "mid" | [bone: string, point: V3];
export type Discs = [material: "red" | "blue" | "rubber", radius: number, width: number][];

const vec = (a: V3) => new Vector3(a[0], a[1], a[2]), rad = (d: number) => (d * Math.PI) / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
export const spot = (J: Joints, s: Spot) => s === "mid" ? J.gL.clone().lerp(J.gR, .5) : typeof s === "string" ? J[s].clone() : J.move(s[0], s[1]);

// ---------- materials, shared by every exercise ----------
function picture(size: number, draw: (g: CanvasRenderingContext2D) => void, x: number, y: number) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = size; draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas); texture.wrapS = texture.wrapT = RepeatWrapping; texture.repeat.set(x, y); texture.anisotropy = 8; return texture;
}
export function gymMaterials() {
  const knurl = picture(128, (g) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 128); g.lineWidth = 3;
    for (let i = -128; i < 128; i += 16) for (const [color, a, b] of [["#fff", 0, 128], ["#111", 128, 0]] as const) { g.strokeStyle = color; g.beginPath(); g.moveTo(i + a, 0); g.lineTo(i + b, 128); g.stroke(); }
  }, 4, 26);
  const grain = picture(256, (g) => { const d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 118 + Math.random() * 30; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, 3, 3);
  const flat = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(o), coat = (o: ConstructorParameters<typeof MeshPhysicalMaterial>[0]) => new MeshPhysicalMaterial(o);
  const list = {
    steel: flat({ color: 0xc9ccd4, metalness: 1, roughness: .24 }), knurl: flat({ color: 0xa9adb8, metalness: 1, roughness: .42, bumpMap: knurl, bumpScale: .6 }), brass: flat({ color: 0xc8a24c, metalness: 1, roughness: .35 }),
    frame: coat({ color: 0x24262f, metalness: .35, roughness: .42, clearcoat: .5, clearcoatRoughness: .3 }), rubber: flat({ color: 0x17181d, roughness: .78, bumpMap: grain, bumpScale: .4 }),
    pad: coat({ color: 0x1b1c23, roughness: .55, bumpMap: grain, bumpScale: .5, clearcoat: .15, clearcoatRoughness: .6 }), seam: flat({ color: 0x818cf8, roughness: .6 }), mat: flat({ color: 0x262a45, roughness: .92, bumpMap: grain, bumpScale: .4 }),
    red: flat({ color: 0xb3202c, roughness: .62, bumpMap: grain, bumpScale: .3 }), blue: flat({ color: 0x2549a8, roughness: .62, bumpMap: grain, bumpScale: .3 }), cable: flat({ color: 0x9aa0b4, metalness: .6, roughness: .4 }),
  };
  return { list, dispose() { knurl.dispose(); grain.dispose(); for (const m of Object.values(list)) m.dispose(); } };
}
export type GymMaterials = ReturnType<typeof gymMaterials>["list"];
type Name = keyof GymMaterials;

// ---------- shapes ----------
const barrel = (r: number, length: number, sides = 32) => new CylinderGeometry(r, r, length, sides).rotateZ(Math.PI / 2);
/** A box with rounded edges; its depth runs along z. */
function block([w, h, d]: V3, round = .012): BufferGeometry {
  const r = Math.min(round, w / 2.2, h / 2.2, d / 2.2), a = w / 2 - r, b = h / 2 - r, q = Math.PI / 2, s = new Shape();
  if (r < .003) return new BoxGeometry(w, h, d);
  s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -q, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, q); s.lineTo(-a, b + r); s.absarc(-a, b, r, q, 2 * q); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, 2 * q, 3 * q);
  return new ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r * .6, bevelThickness: r, bevelSegments: 3, curveSegments: 5 }).translate(0, 0, -d / 2 + r);
}
const disc = (r: number, w: number) => {
  const h = w / 2, half: [number, number][] = [[.026, 1], [.05, 1], [.056, .75], [r * .5, .55], [r * .74, .55], [r * .8, 1], [r * .97, 1], [r, .7]];
  return new LatheGeometry([...half.map(([x, y]) => new Vector2(x, -h * y)), ...half.slice().reverse().map(([x, y]) => new Vector2(x, h * y))], 72).rotateZ(Math.PI / 2);
};

export function createGym(M: GymMaterials) {
  const group = new Group(), moving: ((J: Joints, p: number) => void)[] = [], glass: { side: number; materials: Material[] }[] = [], corners: ((J: Joints) => Vector3[])[] = [];
  const put = (geometry: BufferGeometry, material: Name | Material, at: V3 = [0, 0, 0], parent: Object3D = group) => {
    const mesh = new Mesh(geometry, typeof material === "string" ? M[material] : material); mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  /** A box; `lean` tilts it forward around x, degrees. */
  const box = (at: V3, size: V3, material: Name | Material = "frame", lean = 0, round?: number, parent?: Object3D) => { const m = put(block(size, round), material, at, parent); m.rotation.x = rad(lean); return m; };
  const span = (mesh: Object3D, a: Vector3, b: Vector3) => { const d = b.clone().sub(a), l = d.length(); mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.scale.set(1, l, 1); mesh.quaternion.setFromUnitVectors(Y, d.divideScalar(l || 1)); };
  const tube = (a: V3, b: V3, r = .018, material: Name = "steel", parent?: Object3D) => { const m = put(new CylinderGeometry(r, r, 1, 20), material, undefined, parent); span(m, vec(a), vec(b)); return m; };
  /** A square beam between two points. */
  const beam = (a: V3, b: V3, w = .06, material: Name | Material = "frame", parent?: Object3D) => { const A = vec(a), B = vec(b), d = B.clone().sub(A), m = put(block([w, w, d.length()]), material, undefined, parent); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), d.normalize()); return m; };
  /** A rod whose two ends are set again at every image, with `span`. */
  const link = (r: number, material: Name = "frame") => put(new CylinderGeometry(r, r, 1, 20), material);
  /** An empty group, to move several pieces together. */
  const assembly = () => { const a = new Group(); group.add(a); return a; };
  const each = (place: (J: Joints, p: number) => void) => { moving.push(place); };
  const grip = (at: V3, length = .14, parent?: Object3D) => put(new CylinderGeometry(.0165, .0165, length, 20).rotateX(Math.PI / 2), "rubber", at, parent);
  const pair = (draw: (side: 1 | -1) => void) => { draw(1); draw(-1); };
  const follow = (object: Object3D, place: (J: Joints, p: number) => void) => { group.add(object); moving.push(place); return object; };

  /** Something fixed to a bone (a roller on the shins, a pad on the hips); `turned` also turns it with the bone. */
  const on = (bone: string, point: V3, object: Object3D, turned = true) => follow(object, (J) => { object.position.copy(J.move(bone, point)); if (turned) object.quaternion.copy(J.turnOf(bone)); });
  /** Seen from the side, what hides the body turns to glass. */
  const own = (list: Material[], name: Name) => { const m = M[name].clone(); m.transparent = true; list.push(m); return m; };

  const sides = new Map<string, Material>();
  /** The frame's material for a post standing on one side of the body: clear when the eye is on that side. */
  const post = (side: number, name: Name = "frame") => {
    const key = `${Math.sign(side)}${name}`; let m = sides.get(key);
    if (!m) { const list: Material[] = []; m = own(list, name); sides.set(key, m); glass.push({ side: Math.sign(side), materials: list }); }
    return m;
  };

  // ---------- what the hands hold ----------
  /** Turns an object held in both hands: x along the bar, z where the palms face. */
  const held = (object: Object3D, J: Joints, from: Spot = "gL", to: Spot = "gR") => {
    const x = spot(J, from).sub(spot(J, to)).normalize(), palm = new Vector3(0, 0, 1).applyQuaternion(J.hand.L).add(new Vector3(0, 0, 1).applyQuaternion(J.hand.R));
    palm.addScaledVector(x, -palm.dot(x)).normalize(); object.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, palm.clone().cross(x), palm)); object.position.copy(spot(J, "mid"));
  };
  function loaded(parent: Object3D, start: number, discs: Discs, sleeve: number) {
    pair((s) => {
      const materials: Material[] = []; let x = start;
      put(barrel(.036, .03), "steel", [s * (x - .016), 0, 0], parent);
      for (const [name, r, w] of discs) { put(disc(r, w), own(materials, name), [s * (x + w / 2), 0, 0], parent); put(barrel(.05, w * 1.03), own(materials, "steel"), [s * (x + w / 2), 0, 0], parent); x += w + .002; }
      if (discs.length) put(barrel(.034, .03), own(materials, "brass"), [s * (x + .02), 0, 0], parent);
      put(barrel(.025, sleeve), own(materials, "steel"), [s * (start - .018 + sleeve / 2), 0, 0], parent);
      if (discs.length) glass.push({ side: s, materials });
    });
  }
  /** Olympic bar (2.2 m); `short` for a 1.2 m bar. */
  function barbell(discs: Discs = [["red", .225, .034], ["rubber", .2, .03]], { short = false, at }: { short?: boolean; at?: Spot } = {}) {
    const bar = new Group(), half = short ? .36 : .655;
    put(barrel(.014, half * 2), "steel", undefined, bar); pair((s) => put(barrel(.0144, short ? .3 : .42), "knurl", [s * (short ? .2 : .4), 0, 0], bar));
    loaded(bar, half + .021, discs, short ? .2 : .425);
    // the discs must fit in the picture too
    const wide = short ? .42 : .74, high = discs.length ? discs[0][1] * .85 : .02;
    corners.push((J) => { const m = spot(J, at ?? "mid"); return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => new Vector3(m.x + x * wide, m.y + y * high, m.z)); });
    return follow(bar, (J) => { if (at) { bar.position.copy(spot(J, at)); return; } held(bar, J); });
  }
  /** The bent curl bar. */
  function ezBar(discs: Discs = [["rubber", .14, .03]]) {
    const bar = new Group(), points: V3[] = [[0, 0, 0], [.06, 0, 0], [.13, .035, 0], [.235, -.02, 0], [.3, .008, 0], [.36, .008, 0]];
    pair((s) => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]].map(([x, y, z]) => [x * s, y, z] as V3); tube(a, b, .0135, i === 3 ? "knurl" : "steel", bar); put(new CylinderGeometry(.0135, .0135, .001), "steel", b, bar); } });
    loaded(bar, .38, discs, .19);
    return follow(bar, (J) => held(bar, J));
  }
  function dumbbellShape(k = 1) {
    const d = new Group(); put(barrel(.0145, .13 * k), "knurl", undefined, d);
    pair((s) => { put(new CylinderGeometry(.056 * k, .056 * k, .072 * k, 6).rotateZ(Math.PI / 2), "rubber", [s * .1 * k, 0, 0], d); put(new CylinderGeometry(.045 * k, .055 * k, .012 * k, 6).rotateZ((-s * Math.PI) / 2), "rubber", [s * .142 * k, 0, 0], d); put(barrel(.024 * k, .006), "steel", [s * .063 * k, 0, 0], d); put(barrel(.026 * k, .004), "frame", [s * .1485 * k, 0, 0], d); });
    return d;
  }
  /** One in each hand (or only in one). */
  const dumbbells = (hands: ("L" | "R")[] = ["L", "R"]) => { for (const s of hands) { const d = dumbbellShape(); corners.push((J) => [-.13, .13].map((y) => J[`g${s}`].clone().add(new Vector3(0, y, 0)))); follow(d, (J) => { d.position.copy(J[`g${s}`]); d.quaternion.copy(J.hand[s]).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rad(s === "L" ? -8 : 8))); }); } };
  /** One dumbbell held by both hands under its top plate; `hang` is its direction. */
  const singleDumbbell = (hang: (J: Joints) => Vector3, size = 1.35, offset = .06) => { const d = dumbbellShape(size); corners.push((J) => [-1, 1].map((k) => spot(J, "mid").addScaledVector(hang(J).normalize(), offset + k * .2))); return follow(d, (J) => { const h = hang(J).normalize(); d.quaternion.setFromUnitVectors(X, h); d.position.copy(spot(J, "mid")).addScaledVector(h, offset); }); };
  /** A straight cable bar, or the wide lat bar whose ends drop. */
  function cableBar(length: number, drop = 0) {
    const bar = new Group(), flat = length / 2 - (drop ? .16 : 0); put(barrel(.013, flat * 2), "steel", undefined, bar);
    pair((s) => { if (drop) tube([s * flat, 0, 0], [s * (length / 2), -drop, 0], .013, "steel", bar); put(barrel(.0155, .15), "rubber", [s * (flat - .1), 0, 0], bar); });
    put(new TorusGeometry(.016, .005, 8, 20), "steel", [0, .018, 0], bar);
    return follow(bar, (J) => { bar.position.copy(spot(J, "mid")); bar.quaternion.setFromUnitVectors(X, J.gL.clone().sub(J.gR).normalize()); });
  }
  /** The two strands of the triceps rope, from the hook to each hand. */
  function rope(hook: (J: Joints) => Vector3) {
    for (const s of ["L", "R"] as const) {
      const strand = put(new CylinderGeometry(.012, .012, 1, 12), "seam"), knob = put(new CylinderGeometry(.02, .024, .035, 16), "rubber");
      moving.push((J) => { const a = hook(J), hand = J[`g${s}`], d = hand.clone().sub(a).normalize(); span(strand, a, hand.clone().addScaledVector(d, .06)); knob.position.copy(hand).addScaledVector(d, .07); knob.quaternion.setFromUnitVectors(Y, d); });
    }
    const ring = put(new TorusGeometry(.016, .005, 8, 20), "steel"); moving.push((J) => { ring.position.copy(hook(J)); });
  }
  /** Small handles closed in the fist. */
  const handles = (sides: ("L" | "R")[] = ["L", "R"], length = .13) => { for (const s of sides) { const h = put(barrel(.0155, length), "rubber"); follow(h, (J) => { h.position.copy(J[`g${s}`]); h.quaternion.copy(J.hand[s]).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rad(s === "L" ? -8 : 8))); }); } };

  // ---------- cables ----------
  /** A cable column: posts, weight stack and a pulley at `pulley`; returns what a cable starts from. */
  function tower({ x = 0, z, pulley, toward = [0, 0, -1], height = 2.15 }: { x?: number; z: number; pulley: number; toward?: V3; height?: number }) {
    const column = new Group(), reach = .16, part = (name: Name) => x ? post(x, name) : M[name], frame = part("frame"), rubber = part("rubber"), steel = part("steel"); column.position.set(x, 0, z); column.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), vec(toward).setY(0).normalize()); group.add(column);
    pair((s) => { box([s * .14, height / 2, 0], [.05, height, .07], frame, 0, undefined, column); put(new CylinderGeometry(.009, .009, height - .1, 12), steel, [s * .07, height / 2, .02], column); });
    box([0, height, 0], [.33, .06, .09], frame, 0, undefined, column); box([0, .03, 0], [.44, .06, .42], frame, 0, undefined, column);
    for (let i = 0; i < 9; i++) box([0, .1 + i * .052, .02], [.2, .046, .1], rubber, 0, .004, column);
    const stack = new Group(); column.add(stack); for (let i = 9; i < 13; i++) box([0, .1 + i * .052, .02], [.2, .046, .1], i === 9 ? part("red") : rubber, 0, .004, stack); const wire = put(new CylinderGeometry(.003, .003, 1, 8), "cable", [0, 0, .02], column), lift = (y: number) => { const rise = Math.min(y, height - .9); stack.position.y = rise; wire.scale.y = height - .74 - rise; wire.position.y = (height + .74 + rise) / 2; }; lift(0);
    box([0, pulley, -reach / 2], [.05, .07, reach], frame, 0, undefined, column); put(barrel(.045, .018), steel, [0, pulley, -reach], column);
    column.updateMatrixWorld(true);
    return { from: column.localToWorld(new Vector3(0, pulley, -reach)), lift };
  }
  function cable(source: { from: Vector3; lift: (y: number) => void }, target: Spot | ((J: Joints) => Vector3)) {
    const line = put(new CylinderGeometry(.0035, .0035, 1, 8), "cable"), end = (J: Joints) => typeof target === "function" ? target(J) : spot(J, target); let shortest = Infinity;
    // the plates rise as the cable comes out
    moving.push((J) => { const b = end(J), l = b.distanceTo(source.from); shortest = Math.min(shortest, l); source.lift(l - shortest); span(line, source.from, b); });
  }

  // ---------- benches and frames ----------
  /** A padded board behind the back (`off` metres from the spine line), for a trunk leaning `lean`. */
  function backPad(at: V3, lean: number, { length = .74, width = .3, off = .115, up = .33 } = {}) {
    const u = new Vector3(0, Math.cos(rad(lean)), Math.sin(rad(lean))), back = new Vector3(0, u.z, -u.y), c = vec(at).addScaledVector(u, up).addScaledVector(back, off + .035);
    const board = new Group(); board.position.copy(c); board.rotation.x = rad(lean); group.add(board);
    box([0, 0, 0], [width, length, .07], "pad", 0, .022, board); box([0, 0, -.024], [width + .003, length + .003, .006], "seam", 0, .002, board); box([0, 0, -.055], [.07, length * .9, .045], "frame", 0, undefined, board);
    return { centre: c, back, u };
  }
  /** A seat whose top is just under the hips. */
  function seat(at: V3, { depth = .4, width = .34, ahead = .1, under = .095, leg = true } = {}) { const y = at[1] - under; box([0, y - .035, at[2] + ahead], [width, .07, depth], "pad", 0, .022); box([0, y - .058, at[2] + ahead], [width + .003, .006, depth + .003], "seam", 0, .002); if (leg) box([0, (y - .07) / 2, at[2] + ahead], [.07, y - .07, .07]); return y; }
  /** The bench-press bench with its uprights. */
  function pressBench(top: number, posts = true) {
    box([0, top - .0375, -.1], [.3, .075, 1.12], "pad", 0, .022); box([0, top - .062, -.1], [.303, .006, 1.123], "seam", 0, .002); box([0, top - .105, -.1], [.07, .05, 1]);
    for (const z of [-.46, .3]) { box([0, (top - .12) / 2, z], [.07, top - .12, .07]); box([0, .025, z], [z < 0 && posts ? 1.04 : .5, .05, .07]); }
    if (posts) uprights(-.46, .5, .98);
  }
  /** Posts with bar hooks at height `hook`. */
  function uprights(z: number, x: number, hook: number, toward: 1 | -1 = 1) {
    pair((s) => {
      const frame = post(s), steel = post(s, "steel");
      box([s * x, (hook + .06) / 2, z], [.06, hook + .06, .07], frame); box([s * x, hook - .03, z + toward * .065], [.05, .05, .13], frame); box([s * x, hook + .005, z + toward * .12], [.05, .09, .025], frame); box([s * x, hook + .003, z + toward * .075], [.056, .03, .06], steel);
      for (let i = 0; i < 6; i++) put(barrel(.008, .064, 14), steel, [s * x, hook * .45 + i * .07, z]);
    });
  }
  function squatRack(z = -.72) {
    pair((s) => {
      const frame = post(s), steel = post(s, "steel"); box([s * .62, .71, z], [.07, 1.42, .07], frame); for (let i = 0; i < 9; i++) put(barrel(.009, .074, 14), steel, [s * .62, .35 + i * .11, z]);
      box([s * .62, .03, z], [.07, .06, .62]); box([s * .62, 1.28, z + .1], [.06, .05, .16], frame); box([s * .62, 1.32, z + .175], [.06, .08, .025], steel);
    });
    box([0, .03, z - .24], [1.24, .06, .07]);
  }
  /** An adjustable bench: seat and back following the body. */
  function adjustableBench(at: V3, lean: number) {
    const top = seat(at, { depth: .36, width: .3, ahead: .1, leg: false }), { centre, back } = backPad(at, lean, { length: .78, up: .4 });
    box([0, .025, at[2] + .3], [.46, .05, .07]); box([0, .025, centre.z - .12], [.46, .05, .07]); beam([0, .05, at[2] + .3], [0, .05, centre.z - .12], .06); beam([0, .05, at[2] + .27], [0, top - .07, at[2] + .12], .06);
    const j = centre.clone().addScaledVector(back, .06); beam([0, .05, centre.z - .1], [j.x, j.y - .1, j.z], .05); beam([0, top - .09, at[2] + .2], [0, top - .09, at[2] - .05], .05);
  }
  const floorMat = (z = 0, length = 1.9) => box([0, .008, z], [.72, .016, length], "mat", 0, .006);
  /** A round pad on both shins or thighs, on its own arm turning around `pivot`. */
  function roller(bone: string, point: V3, pivot: V3 | null, { length = .42, r = .048, x = .26 } = {}) {
    const pad = put(barrel(r, length), "pad"); pair((s) => put(barrel(r + .002, .008), "seam", [s * (length / 2 - .03), 0, 0], pad));
    const arms = pivot ? ([1, -1] as const).map((s) => ({ s, arm: put(block([.035, 1, .05], .008), "frame") })) : [];
    if (pivot) pair((s) => put(barrel(.04, .05), "steel", [s * x, pivot[1], pivot[2]]));
    moving.push((J) => { const p = J.move(bone, point); p.x = 0; pad.position.copy(p); for (const { s, arm } of arms) span(arm, new Vector3(s * x, pivot![1], pivot![2]), new Vector3(s * x, p.y, p.z)); });
    if (pivot) { const axle = put(barrel(.014, x * 2), "steel"); moving.push((J) => { const p = J.move(bone, point); axle.position.set(0, p.y, p.z); }); }
    return pad;
  }

  return {
    group, put, box, tube, beam, post, link, assembly, each, grip, pair, on, follow, span, barrel, disc,
    barbell, ezBar, dumbbells, singleDumbbell, cableBar, rope, handles, tower, cable,
    backPad, seat, pressBench, uprights, squatRack, adjustableBench, floorMat, roller,
    update(J: Joints, p: number) { for (const place of moving) place(J, p); },
    /** Discs between the eye and the body turn to glass. */
    clear(eye: Vector3) { for (const { side, materials } of glass) { const k = Math.min(1, Math.max(0, (eye.x * side - .8) / .16)), opacity = 1 - .88 * k * k * (3 - 2 * k); for (const m of materials) { m.opacity = opacity; m.depthWrite = opacity > .6; } } },
    /** Points of the equipment that must stay in the picture. */
    keep(points: (J: Joints) => Vector3[]) { corners.push(points); },
    corners: (J: Joints) => corners.flatMap((c) => c(J)),
    dispose() { group.traverse((o) => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose(); }); for (const { materials } of glass) for (const m of materials) m.dispose(); },
  };
}
export type Gym = ReturnType<typeof createGym>;
