import * as THREE from 'three';
import type { Appearance } from '../types';
import { DESK, PAPER, SEAT_OFFSET } from './layout';
import type { Pose } from './poses';

/** All students share these geometries and one material per color. */
const G = {
  head: new THREE.SphereGeometry(0.158, 20, 16),
  ball: new THREE.SphereGeometry(1, 12, 10),
  torso: new THREE.CapsuleGeometry(0.155, 0.22, 6, 14),
  limb: new THREE.CylinderGeometry(0.046, 0.04, 1, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  paper: new THREE.PlaneGeometry(PAPER.width, PAPER.height),
  page: new THREE.PlaneGeometry(1, 1),
};
const cache = new Map<string, THREE.MeshStandardMaterial>();
export const mat = (color: string) => {
  if (!cache.has(color)) cache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  return cache.get(color)!;
};

const UPPER = 0.25;
const FORE = 0.26;
const UP = new THREE.Vector3(0, 1, 0);
/** The desk top in the student's own space, with a little margin. Forearms over it must stay above it. */
const DESK_TOP = { y: DESK.height + 0.05, minX: -DESK.width / 2 - 0.08, maxX: DESK.width / 2 + 0.08, minZ: -SEAT_OFFSET - DESK.depth / 2, maxZ: -SEAT_OFFSET + DESK.depth / 2 + 0.12 };
const overDesk = (p: THREE.Vector3) => p.x > DESK_TOP.minX && p.x < DESK_TOP.maxX && p.z > DESK_TOP.minZ && p.z < DESK_TOP.maxZ;

export interface PageTextures { front: THREE.Texture; back: THREE.Texture; homework?: THREE.Texture }

export interface Rig {
  group: THREE.Group;
  /** The front of the page, for drawing on. */
  front: THREE.Mesh;
  setFront(t: THREE.Texture): void;
  setPages(p: PageTextures): void;
  apply(p: Pose, blink: number): void;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], shadow = false) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(...pos);
  m.scale.set(...scale);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

function addHair(neck: THREE.Object3D, a: Appearance) {
  const c = a.hairColor;
  const ball = (p: [number, number, number], s: [number, number, number]) => mesh(neck, G.ball, c, p, s);
  ball([0, 0.215, 0.035], [0.17, 0.145, 0.165]);
  if (a.hairShape === 'short') ball([0, 0.3, -0.04], [0.12, 0.05, 0.11]);
  if (a.hairShape === 'bob') { ball([-0.135, 0.13, 0.03], [0.06, 0.13, 0.11]); ball([0.135, 0.13, 0.03], [0.06, 0.13, 0.11]); ball([0, 0.13, 0.1], [0.14, 0.14, 0.09]); }
  if (a.hairShape === 'curly') for (let i = 0; i < 9; i++) { const t = (i / 9) * Math.PI * 2; ball([Math.cos(t) * 0.12, 0.27 + (i % 2) * 0.035, 0.03 + Math.sin(t) * 0.11], [0.075, 0.075, 0.075]); }
  if (a.hairShape === 'long') { ball([0, 0.02, 0.12], [0.15, 0.25, 0.075]); ball([-0.13, 0.1, 0.06], [0.05, 0.17, 0.08]); ball([0.13, 0.1, 0.06], [0.05, 0.17, 0.08]); }
  if (a.hairShape === 'bun') ball([0, 0.37, 0.06], [0.08, 0.075, 0.08]);
  if (a.hairShape === 'locs') for (let i = 0; i < 9; i++) { const t = -0.35 + (i / 8) * (Math.PI + 0.7); ball([Math.cos(t) * 0.15, 0.1, 0.03 + Math.sin(t) * 0.13], [0.035, 0.17, 0.035]); }
}

export function createRig(a: Appearance, hasHomework: boolean): Rig {
  const group = new THREE.Group();

  // Everything that tips with the chair pivots on the back legs.
  const tip = new THREE.Group();
  tip.position.set(0, 0, 0.2);
  group.add(tip);
  const seat = new THREE.Group();
  seat.position.set(0, 0, -0.2);
  tip.add(seat);
  const CHAIR = '#3f78a8';
  mesh(seat, G.box, CHAIR, [0, 0.43, 0], [0.4, 0.035, 0.4], true);
  mesh(seat, G.box, CHAIR, [0, 0.72, 0.21], [0.38, 0.24, 0.03], true);
  for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.19]) mesh(seat, G.box, '#8a939b', [x, z > 0 ? 0.4 : 0.21, z], [0.025, z > 0 ? 0.8 : 0.42, 0.025]);
  const PANTS = '#34435c';
  for (const x of [-0.09, 0.09]) {
    const thigh = mesh(seat, G.limb, PANTS, [x, 0.5, -0.17], [1.7, 0.4, 1.7]);
    thigh.rotation.x = Math.PI / 2;
    mesh(seat, G.limb, PANTS, [x, 0.27, -0.36], [1.4, 0.45, 1.4]);
    mesh(seat, G.ball, '#e9e5dc', [x, 0.05, -0.4], [0.055, 0.05, 0.1]);
  }

  const spine = new THREE.Group();
  spine.position.set(0, 0.48, 0);
  seat.add(spine);
  mesh(spine, G.torso, a.shirt, [0, 0.2, 0], [1.05, 1, 0.8], true);
  const neck = new THREE.Group();
  neck.rotation.order = 'YXZ';
  spine.add(neck);
  mesh(neck, G.limb, a.skin, [0, 0.01, 0], [1.1, 0.12, 1.1]);
  mesh(neck, G.head, a.skin, [0, 0.18, 0], [1, 1.04, 0.98], true);
  mesh(neck, G.ball, a.skin, [0, 0.165, -0.158], [0.02, 0.022, 0.02]);
  for (const x of [-0.155, 0.155]) mesh(neck, G.ball, a.skin, [x, 0.17, 0], [0.022, 0.036, 0.028]);
  addHair(neck, a);
  const INK = '#221a17';
  const eyes = [-0.057, 0.057].map((x) => mesh(neck, G.ball, INK, [x, 0.2, -0.143], [0.019, 0.026, 0.012]));
  const brows = [-0.057, 0.057].map((x) => mesh(neck, G.box, a.hairColor, [x, 0.25, -0.144], [0.05, 0.011, 0.014]));
  const mouth = mesh(neck, G.ball, '#8c3d3a', [0, 0.11, -0.137], [0.04, 0.008, 0.012]);
  const smileEnds = [-0.04, 0.04].map((x) => mesh(neck, G.ball, '#8c3d3a', [x, 0.112, -0.134], [0.011, 0.011, 0.01]));

  const arms = ([1, -1] as const).map((side) => ({
    side,
    shoulder: new THREE.Vector3(side * 0.18, 0.36, 0),
    sleeve: mesh(spine, G.ball, a.shirt, [side * 0.18, 0.35, 0], [0.072, 0.072, 0.072]),
    upper: mesh(spine, G.limb, a.shirt, [0, 0, 0], [1.25, UPPER, 1.25]),
    elbow: mesh(spine, G.ball, a.shirt, [0, 0, 0], [0.052, 0.052, 0.052]),
    fore: mesh(spine, G.limb, a.skin, [0, 0, 0], [0.95, FORE, 0.95]),
    hand: mesh(spine, G.ball, a.skin, [0, 0, 0], [0.055, 0.045, 0.058]),
  }));

  const pencil = new THREE.Group();
  mesh(pencil, G.limb, '#f2b21b', [0, 0.08, 0], [0.26, 0.24, 0.26]);
  const eraser = mesh(pencil, G.box, '#ef7f93', [0, 0, 0], [0.085, 0.05, 0.055]);
  group.add(pencil);

  // Work on the desk. These belong to the desk, not the body.
  const paper = new THREE.Group();
  paper.name = 'work';
  paper.rotation.order = 'YXZ';
  const frontMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  const front = new THREE.Mesh(G.paper, frontMat);
  front.rotation.x = -Math.PI / 2;
  front.receiveShadow = true;
  const backMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  const back = new THREE.Mesh(G.paper, backMat);
  back.rotation.set(Math.PI / 2, 0, Math.PI);
  paper.add(front, back);
  group.add(paper);

  const book = new THREE.Group();
  book.name = 'work';
  const bookMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  if (hasHomework) {
    mesh(book, G.box, '#c43f4c', [0, 0, 0], [0.4, 0.012, 0.3]);
    const pages = new THREE.Mesh(G.page, bookMat);
    pages.rotation.x = -Math.PI / 2;
    pages.position.y = 0.0075;
    pages.scale.set(0.375, 0.275, 1);
    book.add(pages);
    group.add(book);
  }

  const v = { g: new THREE.Vector3(), t: new THREE.Vector3(), dir: new THREE.Vector3(), pole: new THREE.Vector3(), elbow: new THREE.Vector3(), hand: new THREE.Vector3(), grip: new THREE.Vector3(), body: new THREE.Vector3() };
  const span = (m: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
    m.position.addVectors(from, to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, v.dir.subVectors(from, to).normalize());
  };

  return {
    group,
    front,
    setFront(t) { frontMat.map = t; frontMat.needsUpdate = true; },
    setPages(p) {
      frontMat.map = p.front; frontMat.needsUpdate = true;
      backMat.map = p.back; backMat.needsUpdate = true;
      if (p.homework) { bookMat.map = p.homework; bookMat.needsUpdate = true; }
    },
    apply(p, blink) {
      tip.rotation.x = p.tilt;
      spine.rotation.set(-p.lean, p.twist, p.roll, 'YXZ');
      neck.position.set(0, 0.42 + p.shrug * 0.4, 0);
      neck.rotation.set(-p.headPitch, p.headYaw, p.headRoll);
      const open = Math.max(0.1, 1 - Math.max(p.lids * 0.75, blink));
      eyes.forEach((e) => (e.scale.y = 0.026 * open));
      brows.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * p.brow * 0.35; b.position.y = 0.25 + (p.brow < 0 ? -0.012 : 0); });
      mouth.scale.y = 0.008 + p.mouth * 0.03;
      mouth.scale.x = 0.036 + p.smile * 0.012;
      mouth.position.y = 0.11 - p.smile * 0.006;
      smileEnds.forEach((m, i) => m.position.set((i ? 1 : -1) * (0.034 + p.smile * 0.012), 0.11 + p.smile * 0.012, -0.135));

      group.updateWorldMatrix(true, false);
      spine.updateWorldMatrix(true, false);
      for (const arm of arms) {
        const right = arm.side === 1;
        const w = right ? p.rBody : p.lBody;
        v.t.set(right ? p.rx : p.lx, right ? p.ry : p.ly, right ? p.rz : p.lz);
        v.body.copy(v.t);
        group.localToWorld(v.t);
        spine.worldToLocal(v.t);
        v.t.lerp(v.body, w);
        arm.shoulder.y = 0.36 + p.shrug;
        arm.sleeve.position.y = 0.35 + p.shrug;
        v.dir.subVectors(v.t, arm.shoulder);
        const d = Math.min(Math.max(v.dir.length(), 0.08), UPPER + FORE - 0.002);
        v.dir.normalize();
        v.hand.copy(arm.shoulder).addScaledVector(v.dir, d);
        v.pole.set(arm.side * (0.55 + p.elbows), -0.9 + p.elbows * 0.9, 0.25);
        v.pole.addScaledVector(v.dir, -v.pole.dot(v.dir)).normalize();
        const cosA = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d);
        const c = Math.min(1, Math.max(-1, cosA));
        v.elbow.copy(arm.shoulder).addScaledVector(v.dir, c * UPPER).addScaledVector(v.pole, Math.sqrt(1 - c * c) * UPPER);
        // A hand on the desk means the forearm rests on it: an elbow below the desk top would hide part of the arm inside the desk.
        v.g.copy(v.hand);
        spine.localToWorld(v.g);
        group.worldToLocal(v.g);
        if (overDesk(v.g) && v.g.y < DESK_TOP.y + 0.08) {
          v.g.copy(v.elbow);
          spine.localToWorld(v.g);
          group.worldToLocal(v.g);
          if (v.g.y < DESK_TOP.y && v.g.z < DESK_TOP.maxZ + 0.1) {
            v.g.y = DESK_TOP.y;
            group.localToWorld(v.g);
            spine.worldToLocal(v.elbow.copy(v.g));
          }
        }
        span(arm.upper, arm.shoulder, v.elbow);
        span(arm.fore, v.elbow, v.hand);
        arm.elbow.position.copy(v.elbow);
        arm.hand.position.copy(v.hand);
        if (right) {
          v.grip.copy(v.hand);
          spine.localToWorld(v.grip);
          group.worldToLocal(v.grip);
        }
      }
      if (p.pencil > 0.5) {
        pencil.position.copy(v.grip).add(v.dir.set(-0.03, -0.035, -0.035));
        pencil.rotation.set(0.35, 0, -0.45);
      } else {
        pencil.position.set(0.3, DESK.height + 0.02, -0.62);
        pencil.rotation.set(0, 0.4, Math.PI / 2);
      }
      eraser.visible = p.eraser > 0.5;

      const lift = 0.004 + p.paperY;
      paper.position.set(p.paperX, DESK.height + lift + Math.sin(p.paperFlip * Math.PI) * 0.16 + (p.book < 0.5 ? 0.014 : 0), PAPER.z + p.paperZ);
      paper.rotation.set(p.paperPitch, p.paperRot, p.paperFlip * Math.PI);
      if (hasHomework) {
        const over = Math.min(1, p.book);
        const raise = Math.max(0, p.book - 1);
        book.position.set(-0.14 + over * 0.03, DESK.height + 0.008 + over * 0.016 + raise * 0.1, PAPER.z + 0.01);
        book.rotation.x = raise * 0.75;
      }
    },
  };
}
