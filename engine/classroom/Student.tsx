import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import behaviors from '../config/behaviors.json';
import type { Appearance } from '../types';
import type { FocalState } from './director';
import { SEATS, SEAT_OFFSET, neighborSide } from './layout';
import { POSES, blend, restPose, type PoseName } from './poses';
import { createRig, type PageTextures, type Rig } from './rig';

const BLEND_SECONDS = 0.6;

export interface SeatedStudent { seat: number; name: string; appearance: Appearance; focal: FocalState | null }

function poseName(s: FocalState | null, listening: number, looked: boolean, facing: boolean): PoseName {
  if (looked) return 'showWork';
  if (facing) return 'faceTeacher';
  // Asking for the teacher: hand up until they come over.
  if (s?.calling) return 'handUp';
  // A focal student being talked to by their neighbor turns to listen.
  if (s) return s.mask ?? (listening ? 'listen' : s.late ? 'late' : s.behavior);
  return listening ? 'listen' : 'work';
}

function debugText(s: FocalState) {
  const info = behaviors[s.student.type].find((b) => b.id === s.behavior)!;
  return `${s.student.name}: ${s.student.type}${s.student.method ? ` (${s.student.method})` : ''}\n${s.behavior} ${info.name}${s.late ? ' (late: head down)' : ''}${s.mask ? `\nmasked: ${s.mask}` : ''}${s.drifted ? '\ndrifted' : ''}`;
}

/** A name tag drawn once into a sprite. Every student's looks the same. */
function nameTag(name: string) {
  const px = 52;
  const font = `600 ${px}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const padX = px * 0.55;
  const w = Math.ceil(measure.measureText(name).width + padX * 2) + 8;
  const h = Math.ceil(px * 1.45) + 8;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, (h - 8) / 2);
  ctx.fillStyle = 'rgba(246,241,231,0.92)';
  ctx.fill();
  ctx.font = font;
  ctx.fillStyle = '#1c1a17';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, w / 2, h / 2 + px * 0.04);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
  const height = 0.15;
  return { material, scale: [height * (w / h), height, 1] as [number, number, number] };
}

export function Student({ who, pages, isLooked, listening, talkingTo, debug, rigs }: {
  who: SeatedStudent;
  pages: PageTextures;
  isLooked: (seat: number) => boolean;
  listening: (seat: number) => number;
  /** Where the teacher stands, while the teacher is talking to this student. */
  talkingTo: (seat: number) => { x: number; z: number } | null;
  debug: boolean;
  rigs: Map<number, Rig>;
}) {
  const rig = useMemo(() => {
    const r = createRig(who.appearance, !!pages.homework);
    r.setPages(pages);
    return r;
  }, [who, pages]);
  useEffect(() => { rigs.set(who.seat, rig); return () => { rigs.delete(who.seat); }; }, [rigs, rig, who.seat]);
  const tag = useMemo(() => nameTag(who.name), [who]);
  useEffect(() => () => { tag.material.map?.dispose(); tag.material.dispose(); }, [tag]);
  const tagRef = useRef<THREE.Sprite>(null);
  const label = useRef<HTMLDivElement>(null);
  const anim = useRef({ name: 'work' as PoseName, since: 0, mix: 1, t: who.seat * 7.3, from: restPose(), now: restPose() });
  const pos = SEATS[who.seat];

  useFrame((state, rawDt) => {
    const a = anim.current;
    // A name is for finding someone across the room. Up close, or while talking with them, it would cover their face.
    if (tagRef.current) {
      const cam = state.camera.position;
      const dist = Math.hypot(cam.x - pos.x, cam.z - (pos.z + SEAT_OFFSET));
      const near = dist < 1.4;
      // Grows a little with distance, so names at the back stay readable.
      const grow = Math.max(1, dist / 3.5);
      tagRef.current.scale.set(tag.scale[0] * grow, tag.scale[1] * grow, 1);
      tagRef.current.visible = !near && !isLooked(who.seat) && !talkingTo(who.seat);
    }
    const dt = Math.min(rawDt, 0.1);
    a.t += dt;
    a.since += dt;
    const side = listening(who.seat) || (who.focal ? neighborSide(who.seat) : 1);
    const looked = isLooked(who.seat);
    const teacher = talkingTo(who.seat);
    const name = poseName(who.focal, listening(who.seat), looked, !!teacher);
    if (name !== a.name) {
      Object.assign(a.from, a.now);
      a.name = name;
      a.since = 0;
      a.mix = 0;
    }
    a.mix = Math.min(1, a.mix + dt / BLEND_SECONDS);
    // Focal behaviors start from their beginning; background work is offset so the room isn't in sync.
    const toTeacher = teacher ? Math.atan2(-(teacher.x - pos.x), -(teacher.z - (pos.z + SEAT_OFFSET))) : 0;
    const target = POSES[name](name === 'work' ? a.t : a.since, teacher ? toTeacher : side);
    blend(a.now, a.from, target, a.mix);
    const blinkAt = (a.t * 0.9 + who.seat) % 3.7;
    rig.apply(a.now, blinkAt < 0.13 ? 1 : 0);
    if (debug && label.current && who.focal) label.current.textContent = debugText(who.focal);
  });

  return (
    <group position={[pos.x, 0, pos.z + SEAT_OFFSET]} userData={{ seat: who.seat }}>
      <primitive object={rig.group} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}><circleGeometry args={[0.36, 20]} /><meshBasicMaterial color="#2a3a3a" transparent opacity={0.13} depthWrite={false} /></mesh>
      {/* Everyone wears a name. */}
      {!debug && <sprite ref={tagRef} position={[0, 1.45, 0]} material={tag.material} renderOrder={2} />}
      {debug && who.focal && <Html center position={[0, 1.6, 0]} zIndexRange={[5, 0]}><div ref={label} className="debug-label" /></Html>}
    </group>
  );
}
