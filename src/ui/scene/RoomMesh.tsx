import { useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { Opening, Room } from '../../domain/types';
import { wallLength, wallOpenings } from '../../domain/openings';
import { baseboardSpans, isNotch, wallOutline } from './wallShape';
import { useUiStore } from '../../store/uiStore';
import { hitFirst, isClick } from './clicks';

const WALL = 4;
const BASEBOARD = { height: 8, thickness: 1.5, color: '#f7f2ea' };
/** Grid lines are unlit: at night they would glow, so they get dark colours of their own. */
const GRID_DAY = ['#c7b79c', '#cfc1a8'] as const;
const GRID_NIGHT = ['#3b342c', '#332d27'] as const;

export interface WallBox {
  key: 'back' | 'left' | 'front' | 'right' | 'ceiling';
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}

/**
 * Walls in cm (origin = floor centre). The orbit view leaves the front and right open so the
 * camera can look in; while exploring the room is closed all round, with a ceiling.
 */
export function roomWalls(room: Room, closed: boolean): WallBox[] {
  const { widthCm: w, depthCm: d, heightCm: h } = room;
  const walls: WallBox[] = [
    { key: 'back', position: [0, h / 2, -d / 2 - WALL / 2], size: [w + WALL * 2, h, WALL], color: '#efe7da' },
    { key: 'left', position: [-w / 2 - WALL / 2, h / 2, 0], size: [WALL, h, d], color: '#e8dfd0' },
  ];
  if (!closed) return walls;
  return [
    ...walls,
    { key: 'front', position: [0, h / 2, d / 2 + WALL / 2], size: [w + WALL * 2, h, WALL], color: '#efe7da' },
    { key: 'right', position: [w / 2 + WALL / 2, h / 2, 0], size: [WALL, h, d], color: '#e8dfd0' },
    { key: 'ceiling', position: [0, h + WALL / 2, 0], size: [w + WALL * 2, WALL, d + WALL * 2], color: '#f6f2ec' },
  ];
}

type WallSide = 'back' | 'left' | 'front' | 'right';
const SKY_GAP = 30;
const EXTRUDE = { depth: WALL, bevelEnabled: false };
/** Local extrude frame (u, v, t) → room: where each wall sits, and its sky plane (position, rotation y). */
type V3 = [number, number, number];
const PLACE: Record<WallSide, (w: number, d: number) => { pos: V3; rot: number; sky: V3; skyRot: number }> = {
  back: (_w: number, d: number) => ({ pos: [0, 0, -d / 2 - WALL], rot: 0, sky: [0, 0, -d / 2 - WALL - SKY_GAP], skyRot: 0 }),
  front: (_w: number, d: number) => ({ pos: [0, 0, d / 2], rot: 0, sky: [0, 0, d / 2 + WALL + SKY_GAP], skyRot: Math.PI }),
  left: (w: number, _d: number) => ({ pos: [-w / 2, 0, 0], rot: -Math.PI / 2, sky: [-w / 2 - WALL - SKY_GAP, 0, 0], skyRot: Math.PI / 2 }),
  right: (w: number, _d: number) => ({ pos: [w / 2 + WALL, 0, 0], rot: -Math.PI / 2, sky: [w / 2 + WALL + SKY_GAP, 0, 0], skyRot: -Math.PI / 2 }),
};

/** One side wall: an extruded outline with door notches and window holes, its baseboard, and sky behind any hole. */
function Wall({ room, side, color, openings, night }: { room: Room; side: WallSide; color: string; openings: Opening[]; night: boolean }) {
  const { widthCm: w, depthCm: d, heightCm: h } = room;
  const len = wallLength(room, side);
  const holes = useMemo(() => wallOpenings(room, side, openings), [room, side, openings]);
  const shape = useMemo(() => {
    const s = new THREE.Shape(wallOutline(len, h, side === 'back' || side === 'front' ? WALL : 0, holes).map(([u, v]) => new THREE.Vector2(u, v)));
    for (const o of holes) {
      if (isNotch(o)) continue;
      const p = new THREE.Path();
      if (o.round) p.absarc((o.a0 + o.a1) / 2, (o.y0 + o.y1) / 2, (o.a1 - o.a0) / 2, 0, Math.PI * 2, true);
      else p.setFromPoints([new THREE.Vector2(o.a0, o.y0), new THREE.Vector2(o.a1, o.y0), new THREE.Vector2(o.a1, o.y1), new THREE.Vector2(o.a0, o.y1)]);
      s.holes.push(p);
    }
    return s;
  }, [len, h, side, holes]);
  const place = PLACE[side](w, d);
  const t = BASEBOARD.thickness;
  const alongX = side === 'back' || side === 'front';
  const inner = alongX ? (side === 'back' ? -d / 2 + t / 2 : d / 2 - t / 2) : side === 'left' ? -w / 2 + t / 2 : w / 2 - t / 2;
  return (
    <>
      <mesh position={place.pos} rotation-y={place.rot} receiveShadow>
        <extrudeGeometry args={[shape, EXTRUDE]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {baseboardSpans(len, holes).map(([a0, a1]) => (
        <mesh
          key={a0}
          position={alongX ? [(a0 + a1) / 2, BASEBOARD.height / 2, inner] : [inner, BASEBOARD.height / 2, (a0 + a1) / 2]}
          receiveShadow
        >
          <boxGeometry args={alongX ? [a1 - a0, BASEBOARD.height, t] : [t, BASEBOARD.height, a1 - a0]} />
          <meshStandardMaterial color={BASEBOARD.color} />
        </mesh>
      ))}
      {holes.length > 0 && (
        <mesh position={[place.sky[0], h / 2, place.sky[2]]} rotation-y={place.skyRot} raycast={() => null}>
          <planeGeometry args={[len + 400, h + 200]} />
          <meshBasicMaterial color={night ? '#141a2b' : '#bcd9f2'} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  );
}

/** Floor plus walls, in cm. Origin = floor center. `onFloorClick` gets the clicked floor point in cm. */
export function RoomMesh({
  room,
  openings,
  showGrid = true,
  closed = false,
  onFloorClick,
}: {
  room: Room;
  openings: Opening[];
  showGrid?: boolean;
  closed?: boolean;
  onFloorClick?(point: { x: number; z: number }): void;
}) {
  const { widthCm: w, depthCm: d } = room;
  const walls = roomWalls(room, closed);
  const night = useUiStore((s) => s.night);
  const grid = useUiStore((s) => (s.night ? GRID_NIGHT : GRID_DAY));
  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        receiveShadow
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          // A click on a shelf also reaches the floor behind it; only a click on the floor itself counts.
          if (!hitFirst(e)) return;
          // World metres → room cm (the scene is drawn at 1 unit = 1 cm, scaled by 0.01).
          if (isClick(e)) onFloorClick?.({ x: e.point.x * 100, z: e.point.z * 100 });
        }}
      >
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#cdb594" roughness={0.75} />
      </mesh>
      {showGrid && <gridHelper args={[Math.max(w, d), Math.round(Math.max(w, d) / 50), ...grid]} position-y={0.05} />}
      {walls.map((wall) =>
        wall.key === 'ceiling' ? (
          <mesh key={wall.key} position={wall.position} receiveShadow>
            <boxGeometry args={wall.size} />
            <meshStandardMaterial color={wall.color} />
          </mesh>
        ) : (
          <Wall key={wall.key} room={room} side={wall.key} color={wall.color} openings={openings} night={night} />
        ),
      )}
    </group>
  );
}
