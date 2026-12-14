import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import config from '../config/classroom.json';
import { PAPER, DESK, SEATS, SEAT_OFFSET, findPath, slide, type Point } from './layout';
import { START, STOPS, nearestStop, stopToward } from './stops';

export interface Teacher {
  pos: Point;
  yaw: number;
  pitch: number;
  path: Point[];
  /** Field of view. Scrolling zooms. */
  fov: number;
  /** Seat whose page is being read, or null. */
  looking: number | null;
  /** Seat the teacher chose and is walking to, or null. */
  chosen: number | null;
  /** Seat the teacher is standing with and facing, or null. */
  focused: number | null;
  /** True while the view is still turning toward the chosen student. */
  turning: boolean;
  /** Set to leave the page being read, or else the student. */
  stepBack: boolean;
  /** Set to open this seat's page (the focused student's or their neighbor's). */
  openPage: number | null;
  /** Set to put the notebook down, leave the student and walk around again. */
  leave: boolean;
  /** Set to leave whoever you're with and walk over to this seat. */
  walkTo: number | null;
}
export const newTeacher = (): Teacher => ({ pos: { x: START.x, z: START.z }, yaw: Math.PI, pitch: -0.12, path: [], fov: config.fov.wide, looking: null, chosen: null, focused: null, turning: false, stepBack: false, openPage: null, leave: false, walkTo: null });

const MAX_DOWN = (config.maxPitchDownDegrees * Math.PI) / 180;
const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const MAX_ARROWS = 5;

const chevron = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.1); s.lineTo(0.11, -0.02); s.lineTo(0.11, -0.075); s.lineTo(0, 0.035); s.lineTo(-0.11, -0.075); s.lineTo(-0.11, -0.02); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
})();
const pad = new THREE.CircleGeometry(0.125, 24).rotateX(-Math.PI / 2);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);

/** The seat a clicked object belongs to: the student, their chair, their papers or their desk. */
function seatOf(hit: THREE.Intersection): number | null {
  if (hit.object.name === 'desks') return hit.instanceId ?? null;
  for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (typeof o.userData.seat === 'number') return o.userData.seat;
  return null;
}

/** Paper, book or desk top, as opposed to the student. */
function isWork(hit: THREE.Intersection) {
  if (hit.object.name === 'desks') return true;
  for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.name === 'work') return true;
  return false;
}

const pathLength = (from: Point, path: Point[]) => path.reduce((sum, p, i) => sum + Math.hypot(p.x - (path[i - 1] ?? from).x, p.z - (path[i - 1] ?? from).z), 0);

/** The shorter way to stand beside a seat, from either aisle. */
function pathBeside(from: Point, seat: number): Point[] {
  const s = SEATS[seat];
  const besides = [-0.85, 0.85].map((dx) => nearestStop({ x: s.x + dx, z: s.z + 0.2 }));
  const paths = besides.map((p) => findPath(from, p));
  return pathLength(from, paths[0]) <= pathLength(from, paths[1]) ? paths[0] : paths[1];
}

export function Player({ teacher, active, onFocus, onLook, onChoose }: {
  teacher: Teacher;
  active: boolean;
  onFocus: (seat: number | null) => void;
  onLook: (seat: number | null, seconds: number) => void;
  /** The teacher has decided to go over to this student. */
  onChoose?: (seat: number) => void;
}) {
  const { camera, gl, scene } = useThree();
  const keys = useRef(new Set<string>());
  const lean = useRef(false);
  const lookStart = useRef(0);
  const arrived = useRef<number | null>(null);
  const bob = useRef(0);
  const arrows = useRef<THREE.Group>(null);
  const hovered = useRef(-1);
  const still = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cam = useRef({ pos: new THREE.Vector3(teacher.pos.x, config.eyeHeight, teacher.pos.z), quat: new THREE.Quaternion(), fov: 65, ready: false });
  const callbacks = useRef({ onFocus, onLook, onChoose });
  callbacks.current = { onFocus, onLook, onChoose };

  useEffect(() => {
    if (!active) return;
    const el = gl.domElement;
    const pressed = keys.current;
    const go = (p: Point | null) => { if (p) { unfocus(); teacher.path = findPath(teacher.pos, p); } };
    const unfocus = () => {
      teacher.chosen = null;
      teacher.turning = false;
      if (teacher.focused === null) return;
      teacher.focused = null;
      arrived.current = null;
      teacher.fov = config.fov.wide;
      callbacks.current.onFocus(null);
    };
    /** Leave the page if reading one, otherwise leave the student. */
    const stand = () => {
      if (teacher.looking !== null) teacher.stepBack = true;
      else unfocus();
    };
    const choose = (seat: number) => {
      if (teacher.focused === seat) { teacher.turning = true; return; }
      unfocus();
      teacher.turning = true;
      teacher.chosen = seat;
      teacher.path = pathBeside(teacher.pos, seat);
      callbacks.current.onChoose?.(seat);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey) return;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      pressed.add(e.code);
      if (MOVE.includes(e.code)) { teacher.path = []; if (teacher.looking !== null) teacher.stepBack = true; unfocus(); }
      if ((e.code === 'ArrowUp' || e.code === 'ArrowDown') && !teacher.path.length) {
        if (teacher.looking !== null) teacher.stepBack = true;
        go(stopToward(teacher.pos, teacher.yaw + (e.code === 'ArrowDown' ? Math.PI : 0)));
      }
      if (e.code.startsWith('Shift')) lean.current = true;
      if (e.code === 'Escape') stand();
    };
    const up = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      if (e.code.startsWith('Shift')) lean.current = false;
    };
    const turn = (dx: number, dy: number) => {
      if (teacher.looking !== null) return;
      if (dx || dy) teacher.turning = false;
      // Zoomed in, the same movement turns less.
      const zoom = teacher.fov / config.fov.wide;
      dx *= zoom;
      dy *= zoom;
      teacher.yaw -= dx * 0.0023;
      teacher.pitch = Math.max(-MAX_DOWN, Math.min(0.9, teacher.pitch - dy * 0.0023));
    };
    let drag: { x: number; y: number; moved: number } | null = null;
    const locked = () => document.pointerLockElement === el;
    const pointerDown = (e: PointerEvent) => {
      // Student pages are for reading: nothing is written on them.
      if (e.button === 0 && teacher.looking !== null) return;
      if (e.button === 2) lean.current = true;
      if (e.button === 0) drag = { x: e.clientX, y: e.clientY, moved: 0 };
    };
    let lastHover = 0;
    const ray = new THREE.Raycaster();
    // Locked: the crosshair. Unlocked: the cursor.
    const aim = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(locked() ? new THREE.Vector2(0, 0) : new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    };
    /** The stop an on-screen arrow leads to, or -1. */
    const arrowAt = (e: MouseEvent) => {
      if (!arrows.current?.visible) return -1;
      aim(e);
      const hit = ray.intersectObjects(arrows.current.children.filter((c) => c.visible), true)[0];
      return hit ? (hit.object.parent!.userData.stop as number) : -1;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (teacher.looking === null) teacher.fov = Math.max(config.fov.zoomed, Math.min(config.fov.wide, teacher.fov + e.deltaY * 0.03));
    };
    const pointerMove = (e: PointerEvent) => {
      if (teacher.looking !== null) {
        if (e.target === el) el.style.cursor = 'default';
        return;
      }
      if (locked()) turn(e.movementX, e.movementY);
      else if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX;
        drag.y = e.clientY;
        // Dragging pulls the picture along with the cursor.
        turn(-dx * 1.1, -dy * 1.1);
      } else if (e.target === el) {
        if (e.timeStamp - lastHover < 60) return;
        lastHover = e.timeStamp;
        hovered.current = teacher.looking === null ? arrowAt(e) : -1;
        let point = hovered.current >= 0;
        if (!point && teacher.looking === null) {
          aim(e);
          const hit = ray.intersectObjects(scene.children.filter((c) => c !== arrows.current), true)[0];
          point = !!hit && seatOf(hit) !== null;
        }
        el.style.cursor = point ? 'pointer' : 'grab';
      }
    };
    const pointerUp = (e: PointerEvent) => {
      if (e.button === 2) lean.current = false;
      if (e.button !== 0 || !drag) return;
      const click = drag.moved < 6;
      drag = null;
      if (!click || e.target !== el) return;
      if (teacher.looking !== null) return;
      // An arrow takes one step. A student means: go and focus on them. The focused student's desk means: read their page. Anywhere else goes to the closest stop.
      const stop = arrowAt(e);
      if (stop >= 0) return go(STOPS[stop]);
      aim(e);
      const hit = ray.intersectObjects(scene.children.filter((c) => c !== arrows.current), true)[0];
      const seat = hit ? seatOf(hit) : null;
      if (hit && seat !== null && seat === teacher.focused && isWork(hit)) {
        teacher.looking = seat;
        lookStart.current = performance.now();
        callbacks.current.onLook(seat, 0);
      } else if (seat !== null) choose(seat);
      // While focused on someone, a near miss should not walk away from them.
      else if (hit && teacher.focused === null) go(nearestStop({ x: hit.point.x, z: hit.point.z }));
    };
    const clear = () => { pressed.clear(); lean.current = false; drag = null; };
    const noMenu = (e: Event) => e.preventDefault();
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', clear);
    el.addEventListener('pointerdown', pointerDown);
    addEventListener('pointermove', pointerMove);
    addEventListener('pointerup', pointerUp);
    el.addEventListener('contextmenu', noMenu);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clear();
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', clear);
      el.removeEventListener('pointerdown', pointerDown);
      removeEventListener('pointermove', pointerMove);
      removeEventListener('pointerup', pointerUp);
      el.removeEventListener('contextmenu', noMenu);
      el.removeEventListener('wheel', wheel);
    };
  }, [active, camera, gl, scene, teacher]);

  const tmp = useRef({ target: new THREE.Vector3(), quat: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), m: new THREE.Matrix4(), to: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const k = keys.current;
    const has = (...c: string[]) => c.some((x) => k.has(x));
    const { target, quat, e, m, to, up } = tmp.current;
    let moving = false;

    if (teacher.leave) {
      teacher.leave = false;
      teacher.stepBack = false;
      if (teacher.looking !== null) callbacks.current.onLook(null, (performance.now() - lookStart.current) / 1000);
      teacher.looking = null;
      teacher.chosen = null;
      teacher.turning = false;
      arrived.current = null;
      if (teacher.focused !== null) {
        teacher.focused = null;
        teacher.fov = config.fov.wide;
        callbacks.current.onFocus(null);
      }
    }

    if (teacher.walkTo !== null) {
      const seat = teacher.walkTo;
      teacher.walkTo = null;
      if (teacher.looking !== null) callbacks.current.onLook(null, (performance.now() - lookStart.current) / 1000);
      teacher.looking = null;
      teacher.stepBack = false;
      arrived.current = null;
      if (teacher.focused !== null) {
        teacher.focused = null;
        teacher.fov = config.fov.wide;
        callbacks.current.onFocus(null);
      }
      teacher.turning = true;
      teacher.chosen = seat;
      teacher.path = pathBeside(teacher.pos, seat);
      callbacks.current.onChoose?.(seat);
    }

    if (teacher.stepBack) {
      teacher.stepBack = false;
      if (teacher.looking !== null) {
        callbacks.current.onLook(null, (performance.now() - lookStart.current) / 1000);
        teacher.looking = null;
        teacher.turning = teacher.focused !== null;
      } else if (teacher.focused !== null) {
        teacher.focused = null;
        arrived.current = null;
        teacher.turning = false;
        teacher.fov = config.fov.wide;
        callbacks.current.onFocus(null);
      }
    }

    if (teacher.openPage !== null) {
      const seat = teacher.openPage;
      teacher.openPage = null;
      if (teacher.looking !== null) callbacks.current.onLook(null, (performance.now() - lookStart.current) / 1000);
      arrived.current = null;
      teacher.looking = seat;
      lookStart.current = performance.now();
      callbacks.current.onLook(seat, 0);
    }

    const facing = teacher.chosen ?? teacher.focused;
    if (teacher.turning && facing !== null) {
      // Turn toward the student, framing their face and their desk together.
      const s = SEATS[facing];
      const dx = s.x - teacher.pos.x;
      const dz = s.z + 0.3 - teacher.pos.z;
      const wantYaw = Math.atan2(-dx, -dz);
      const wantPitch = -Math.atan2(config.eyeHeight - 0.93, Math.hypot(dx, dz));
      const k2 = 1 - Math.exp(-dt * 5);
      const diff = Math.atan2(Math.sin(wantYaw - teacher.yaw), Math.cos(wantYaw - teacher.yaw));
      teacher.yaw += diff * k2;
      teacher.pitch += (wantPitch - teacher.pitch) * k2;
      if (teacher.focused !== null && Math.abs(diff) < 0.004 && Math.abs(wantPitch - teacher.pitch) < 0.004) teacher.turning = false;
    }

    if (active && teacher.looking === null) {
      teacher.yaw += ((has('ArrowLeft') ? 1 : 0) - (has('ArrowRight') ? 1 : 0)) * config.turnSpeed * dt;
      if (has('ArrowLeft', 'ArrowRight')) teacher.turning = false;
      const f = (has('KeyW') ? 1 : 0) - (has('KeyS') ? 1 : 0);
      const r = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0);
      if (f || r) {
        const len = Math.hypot(f, r);
        const s = (config.walkSpeed * dt) / len;
        const next = slide(teacher.pos, (-Math.sin(teacher.yaw) * f + Math.cos(teacher.yaw) * r) * s, (-Math.cos(teacher.yaw) * f - Math.sin(teacher.yaw) * r) * s);
        moving = next.x !== teacher.pos.x || next.z !== teacher.pos.z;
        teacher.pos = next;
      } else if (teacher.path.length) {
        const goal = teacher.path[0];
        const dx = goal.x - teacher.pos.x;
        const dz = goal.z - teacher.pos.z;
        const d = Math.hypot(dx, dz);
        const step = config.glideSpeed * dt;
        if (d <= step) { teacher.pos = goal; teacher.path.shift(); }
        else teacher.pos = { x: teacher.pos.x + (dx / d) * step, z: teacher.pos.z + (dz / d) * step };
        moving = true;
      }
      if (teacher.chosen !== null && !teacher.path.length) {
        teacher.focused = teacher.chosen;
        teacher.chosen = null;
        teacher.fov = config.fov.focus;
        callbacks.current.onFocus(teacher.focused);
        arrived.current = 0;
      } else if (teacher.focused !== null && arrived.current !== null) {
        // A moment with the student, then their work. Talking comes after looking.
        arrived.current += dt;
        if (arrived.current > config.approachPause) {
          arrived.current = null;
          teacher.looking = teacher.focused;
          lookStart.current = performance.now();
          callbacks.current.onLook(teacher.looking, 0);
        }
      }
    }

    let fov = teacher.fov;
    if (teacher.looking !== null) {
      const s = SEATS[teacher.looking];
      const ox = s.x;
      const oz = s.z + SEAT_OFFSET;
      const close = lean.current ? 1 : 0;
      target.set(ox + 0.1 - close * 0.06, 1.32 - close * 0.14, oz - 0.16 - close * 0.1);
      to.set(ox + 0.06, DESK.height, oz + PAPER.z);
      quat.setFromRotationMatrix(m.lookAt(target, to, up));
      fov = close ? 36 : 46;
    } else {
      bob.current = moving && !still.current ? bob.current + dt * 8.5 : 0;
      target.set(teacher.pos.x, config.eyeHeight + Math.sin(bob.current) * 0.012, teacher.pos.z);
      quat.setFromEuler(e.set(teacher.pitch, teacher.yaw, 0));
    }
    const c = cam.current;
    // Walking is exact; only the move into and out of a page is eased.
    const ease = teacher.looking !== null ? 1 - Math.exp(-dt * 7) : c.pos.distanceTo(target) > 0.06 ? 1 - Math.exp(-dt * 9) : 1;
    if (!c.ready) { c.pos.copy(target); c.quat.copy(quat); c.ready = true; }
    c.pos.lerp(target, ease);
    c.quat.slerp(quat, ease);
    camera.position.copy(c.pos);
    camera.quaternion.copy(c.quat);
    const pc = camera as THREE.PerspectiveCamera;
    if (Math.abs(pc.fov - fov) > 0.05) { pc.fov += (fov - pc.fov) * (1 - Math.exp(-dt * 8)); pc.updateProjectionMatrix(); }

    const ring = arrows.current!;
    ring.visible = active && teacher.looking === null && teacher.focused === null && !teacher.path.length && !moving;
    if (ring.visible) {
      // Floats in the lower part of the view, but always points along the real floor.
      const zoom = pc.fov / config.fov.wide;
      ring.position.set(0, -0.44 * zoom, -1.15).applyQuaternion(camera.quaternion).add(camera.position);
      ring.scale.setScalar(zoom);
      const next = nearestStop(teacher.pos).next.map((id) => STOPS[id]).filter((s) => Math.hypot(s.x - teacher.pos.x, s.z - teacher.pos.z) > 0.15);
      ring.children.forEach((c, i) => {
        c.visible = i < next.length;
        if (!c.visible) return;
        const dx = next[i].x - teacher.pos.x;
        const dz = next[i].z - teacher.pos.z;
        const d = Math.hypot(dx, dz);
        c.position.set((dx / d) * 0.25, 0, (dz / d) * 0.25);
        c.rotation.y = Math.atan2(-dx, -dz);
        c.userData.stop = next[i].id;
        c.scale.setScalar(hovered.current === next[i].id ? 1.2 : 1);
      });
    }
  }, -2);
  return (
    <group ref={arrows}>
      {Array.from({ length: MAX_ARROWS }, (_, i) => (
        <group key={i}>
          <mesh geometry={pad} renderOrder={10}><meshBasicMaterial color="#1b2a49" transparent opacity={0.6} depthTest={false} /></mesh>
          <mesh geometry={chevron} renderOrder={11} position-z={-0.01}><meshBasicMaterial color="#ffffff" transparent depthTest={false} /></mesh>
        </group>
      ))}
    </group>
  );
}
