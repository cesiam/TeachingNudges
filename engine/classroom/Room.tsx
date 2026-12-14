import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Scenario } from '../scenario';
import { DESK, ROOM, SEATS, TEACHER_DESK } from './layout';
import { canvasTexture, ceilingTexture, floorTexture, plasterTexture, skyTexture, woodTexture, wrapText } from './textures';

const { minX, maxX, minZ, maxZ, height: H } = ROOM;
const W = maxX - minX;
const D = maxZ - minZ;
const midZ = (minZ + maxZ) / 2;

function Box({ p, s, c, shadow, map, rough = 0.9, metal = 0 }: { p: [number, number, number]; s: [number, number, number]; c: string; shadow?: boolean; map?: THREE.Texture; rough?: number; metal?: number }) {
  return <mesh position={p} scale={s} castShadow={shadow} receiveShadow><boxGeometry /><meshStandardMaterial color={c} map={map} roughness={rough} metalness={metal} /></mesh>;
}

/** Every surface texture the room uses, made once and freed with the room. */
function useSurfaces() {
  const t = useMemo(() => ({
    floor: floorTexture(W / 0.6, D / 0.6),
    wall: plasterTexture('#ebdfc4', 10, 3),
    lowerWall: plasterTexture('#bfa47a', 10, 1, 9),
    frontWall: plasterTexture('#e6d9bc', 10, 3, 4),
    ceiling: ceilingTexture(W / 1.2, D / 1.2),
    desk: woodTexture('#cfa771', 7),
    darkWood: woodTexture('#9a6b3f', 13),
    sky: skyTexture(),
  }), []);
  useEffect(() => () => Object.values(t).forEach((x) => x.dispose()), [t]);
  return t;
}

function Whiteboard({ scenario }: { scenario: Scenario }) {
  const bw = 5;
  const bh = 2.1;
  const texture = useMemo(() => canvasTexture(2048, Math.round((2048 * bh) / bw), (ctx, w, h) => {
    const { problem } = scenario;
    ctx.fillStyle = '#fbfcfb';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1b2a49';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '104px "Patrick Hand"';
    ctx.fillText(problem.title, 60, 125);
    ctx.font = '76px "Patrick Hand"';
    const colW = w * 0.46;
    const y = wrapText(ctx, problem.before, 60, 240, colW, 84);
    if (problem.after) wrapText(ctx, problem.after, 60, y + 36, colW, 84);
    const fw = w * 0.45;
    const fh = fw / scenario.figureAspect;
    ctx.translate(w * 0.53, (h - fh) / 2);
    scenario.drawFigure(ctx, fw, fh);
  }), [scenario]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={[0.1, 1.88, minZ + 0.04]}>
      <Box p={[0, 0, -0.01]} s={[bw + 0.12, bh + 0.12, 0.04]} c="#b8bcc0" rough={0.3} metal={0.8} />
      <mesh position={[0, 0, 0.02]}><planeGeometry args={[bw, bh]} /><meshStandardMaterial map={texture} roughness={0.25} /></mesh>
      <Box p={[0, -bh / 2 - 0.08, 0.07]} s={[bw * 0.6, 0.03, 0.12]} c="#8795a1" />
      {['#d1453b', '#2b5f94', '#1d1d1d'].map((c, i) => <Box key={c} p={[-0.3 + i * 0.22, -bh / 2 - 0.05, 0.07]} s={[0.13, 0.025, 0.025]} c={c} />)}
    </group>
  );
}

function Clock({ elapsed }: { elapsed: () => number }) {
  const minute = useRef<THREE.Group>(null);
  const hour = useRef<THREE.Group>(null);
  const second = useRef<THREE.Group>(null);
  const face = useMemo(() => canvasTexture(512, 512, (ctx) => {
    ctx.translate(256, 256);
    ctx.fillStyle = '#1b2a49';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 58px Andika';
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.fillText(String(i), Math.sin(a) * 190, -Math.cos(a) * 190 + 4); }
  }), []);
  useEffect(() => () => face.dispose(), [face]);
  useFrame(() => {
    const t = elapsed() + 10 * 3600 + 22 * 60;
    second.current!.rotation.z = -((Math.floor(t) % 60) / 60) * Math.PI * 2;
    minute.current!.rotation.z = -((t / 3600) % 1) * Math.PI * 2;
    hour.current!.rotation.z = -((t / 43200) % 1) * Math.PI * 2;
  });
  const hand = (ref: React.RefObject<THREE.Group | null>, len: number, w: number, c: string, z: number) => (
    <group ref={ref} position-z={z}><mesh position-y={len / 2}><planeGeometry args={[w, len]} /><meshBasicMaterial color={c} /></mesh></group>
  );
  return (
    <group position={[3.85, 2.5, minZ + 0.05]}>
      <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.31, 0.31, 0.06, 32]} /><meshStandardMaterial color="#1b2a49" /></mesh>
      <mesh position-z={0.035}><circleGeometry args={[0.28, 32]} /><meshStandardMaterial map={face} /></mesh>
      {hand(hour, 0.14, 0.022, '#1b2a49', 0.045)}
      {hand(minute, 0.21, 0.015, '#1b2a49', 0.05)}
      {hand(second, 0.22, 0.006, '#c43f4c', 0.055)}
    </group>
  );
}

function Windows({ sky }: { sky: THREE.Texture }) {
  const FRAME = '#efe9dc';
  return (
    <>
      {[-3.6, -0.6, 2.4].map((z) => (
        <group key={z} position={[maxX - 0.02, 1.75, z]} rotation-y={-Math.PI / 2}>
          <Box p={[0, 0, 0]} s={[2.3, 1.75, 0.06]} c={FRAME} rough={0.6} />
          {/* The view glows: daylight is brighter than anything indoors. */}
          <mesh position-z={0.035}><planeGeometry args={[2.1, 1.55]} /><meshBasicMaterial map={sky} color="#ffffff" toneMapped={false} /></mesh>
          {[-0.35, 0.35].map((x) => <Box key={x} p={[x, 0, 0.05]} s={[0.04, 1.55, 0.04]} c={FRAME} rough={0.6} />)}
          {[-0.26, 0.26].map((y) => <Box key={y} p={[0, y, 0.05]} s={[2.1, 0.035, 0.04]} c={FRAME} rough={0.6} />)}
          <Box p={[0, -0.9, 0.11]} s={[2.4, 0.05, 0.22]} c={FRAME} rough={0.5} />
          {/* Radiator under each window */}
          <group position={[0, -1.32, 0.1]}>
            {Array.from({ length: 14 }, (_, k) => <Box key={k} p={[-0.65 + k * 0.1, 0, 0]} s={[0.05, 0.5, 0.08]} c="#d9d4c8" rough={0.4} metal={0.3} />)}
          </group>
        </group>
      ))}
    </>
  );
}

function Desks({ wood }: { wood: THREE.Texture }) {
  const parts = useMemo(() => {
    const top: THREE.Matrix4[] = [];
    const legs: THREE.Matrix4[] = [];
    const m = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    for (const s of SEATS) {
      top.push(m(s.x, DESK.height - 0.016, s.z, DESK.width, 0.032, DESK.depth));
      for (const dx of [-0.34, 0.34]) for (const dz of [-0.23, 0.23]) legs.push(m(s.x + dx, DESK.height / 2 - 0.02, s.z + dz, 0.03, DESK.height - 0.04, 0.03));
    }
    return { top, legs };
  }, []);
  const fill = (ms: THREE.Matrix4[]) => (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    ms.forEach((mm, i) => mesh.setMatrixAt(i, mm));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  return (
    <>
      <instancedMesh name="desks" ref={fill(parts.top)} args={[undefined, undefined, parts.top.length]} castShadow receiveShadow><boxGeometry /><meshStandardMaterial map={wood} color="#ffffff" roughness={0.55} /></instancedMesh>
      <instancedMesh ref={fill(parts.legs)} args={[undefined, undefined, parts.legs.length]} castShadow><boxGeometry /><meshStandardMaterial color="#3a3d40" roughness={0.35} metalness={0.7} /></instancedMesh>
    </>
  );
}

export function Room({ scenario, elapsed }: { scenario: Scenario; elapsed: () => number }) {
  const t = useSurfaces();
  const RAIL = 1.0;
  const wall = (p: [number, number, number], sz: [number, number, number], upper: THREE.Texture) => (
    <>
      <Box p={[p[0], RAIL + (H - RAIL) / 2, p[2]]} s={[sz[0], H - RAIL, sz[2]]} c="#ffffff" map={upper} />
      <Box p={[p[0], RAIL / 2, p[2]]} s={[sz[0], RAIL, sz[2]]} c="#ffffff" map={t.lowerWall} />
    </>
  );
  return (
    <>
      <mesh name="floor" rotation-x={-Math.PI / 2} position={[0, 0, midZ]} receiveShadow><planeGeometry args={[W, D]} /><meshStandardMaterial map={t.floor} roughness={0.55} /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, H, midZ]}><planeGeometry args={[W, D]} /><meshStandardMaterial map={t.ceiling} roughness={1} /></mesh>
      {/* Ceiling light panels */}
      {[-3.4, -0.4, 2.6].flatMap((z) => [-2.2, 2.2].map((x) => (
        <group key={`${x}${z}`} position={[x, H - 0.01, z]} rotation-x={Math.PI / 2}>
          <mesh><planeGeometry args={[0.62, 1.22]} /><meshBasicMaterial color="#fffaf0" toneMapped={false} /></mesh>
          <mesh position-z={-0.004}><planeGeometry args={[0.68, 1.28]} /><meshStandardMaterial color="#c9c3b6" /></mesh>
        </group>
      )))}
      {wall([0, 0, minZ - 0.05], [W, H, 0.1], t.frontWall)}
      {wall([0, 0, maxZ + 0.05], [W, H, 0.1], t.wall)}
      {wall([minX - 0.05, 0, midZ], [0.1, H, D], t.wall)}
      {wall([maxX + 0.05, 0, midZ], [0.1, H, D], t.wall)}
      {/* Chair rail and skirting */}
      {[minX + 0.015, maxX - 0.015].map((x) => <Box key={`r${x}`} p={[x, RAIL, midZ]} s={[0.03, 0.05, D]} c="#8c6a45" map={t.darkWood} />)}
      <Box p={[0, RAIL, minZ + 0.015]} s={[W, 0.05, 0.03]} c="#8c6a45" map={t.darkWood} />
      {[minX + 0.012, maxX - 0.012].map((x) => <Box key={x} p={[x, 0.06, midZ]} s={[0.02, 0.12, D]} c="#5e4a36" />)}
      <Box p={[0, 0.06, minZ + 0.012]} s={[W, 0.12, 0.02]} c="#5e4a36" />
      <Whiteboard scenario={scenario} />
      <Clock elapsed={elapsed} />
      <Windows sky={t.sky} />
      <Desks wood={t.desk} />
      {/* Teacher's desk */}
      <Box p={[(TEACHER_DESK.minX + TEACHER_DESK.maxX) / 2, 0.38, (TEACHER_DESK.minZ + TEACHER_DESK.maxZ) / 2]} s={[1.6, 0.76, 0.8]} c="#ffffff" map={t.darkWood} rough={0.5} shadow />
      <Box p={[-4.1, 0.79, -4.7]} s={[0.3, 0.07, 0.22]} c="#2f6b57" />
      <mesh position={[-3.3, 0.83, -4.8]} castShadow><sphereGeometry args={[0.07, 16, 12]} /><meshStandardMaterial color="#cf3d35" /></mesh>
      {/* Bookshelf */}
      <Box p={[-4.82, 0.55, 3.4]} s={[0.34, 1.1, 2.3]} c="#ffffff" map={t.darkWood} rough={0.6} shadow />
      {Array.from({ length: 16 }, (_, i) => <Box key={i} p={[-4.68, 1.22 + (i % 3) * 0.015, 2.45 + i * 0.125]} s={[0.2, 0.24 + (i % 3) * 0.03, 0.09]} c={['#b8473f', '#2b5f94', '#e0a526', '#2f6b57', '#7a4d8c'][i % 5]} />)}
      {/* Door and posters */}
      <Box p={[minX + 0.02, 1.05, -2.9]} s={[0.05, 2.1, 0.95]} c="#ffffff" map={t.darkWood} rough={0.5} />
      <mesh position={[minX + 0.07, 1.02, -2.52]}><sphereGeometry args={[0.04, 12, 10]} /><meshStandardMaterial color="#d8c27a" /></mesh>
      {[[-0.9, '#f0b429'], [0.4, '#5fa3cf'], [1.7, '#e07a6b']].map(([z, c], i) => (
        <group key={i} position={[minX + 0.015, 1.8, z as number]} rotation-y={Math.PI / 2}>
          <mesh><planeGeometry args={[0.85, 1.1]} /><meshStandardMaterial color={c as string} /></mesh>
          <mesh position-z={0.004}><circleGeometry args={[0.26, [3, 6, 32][i]]} /><meshStandardMaterial color="#fff8e6" /></mesh>
        </group>
      ))}
    </>
  );
}
