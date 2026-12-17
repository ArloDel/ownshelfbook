import type { ReactNode } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { doorZone, isDoor, openingFloorMark } from '../../domain/openings';
import type { Opening, Room } from '../../domain/types';

/** Wall thickness, as in RoomMesh. */
const WALL = 4;
const FRAME = 6;
const DEPTH = WALL + 2;
const LEAF = 4;
const PANEL = 2;
const ANGLE = (20 * Math.PI) / 180;
const MARK_COLOR = '#8f8a82';
const GLASS = '#a9cbe6';

type V3 = [number, number, number];

/**
 * Where a body sits: the hole's centre in the middle of its wall, turned so that local x runs along the wall
 * (to the right as seen from inside), y up, and +z into the room.
 */
function placeBody(o: Opening, room: Room): { position: V3; rotation: number } {
  const y = o.elevationCm + o.heightCm / 2;
  const { widthCm: w, depthCm: d } = room;
  switch (o.wall) {
    case 'back': return { position: [o.alongCm, y, -d / 2 - WALL / 2], rotation: 0 };
    case 'front': return { position: [o.alongCm, y, d / 2 + WALL / 2], rotation: Math.PI };
    case 'left': return { position: [-w / 2 - WALL / 2, y, o.alongCm], rotation: Math.PI / 2 };
    case 'right': return { position: [w / 2 + WALL / 2, y, o.alongCm], rotation: -Math.PI / 2 };
  }
}

function Box({ position, size, color }: { position: V3; size: V3; color: string }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

function Glass({ children }: { children: ReactNode }) {
  return (
    <mesh>
      {children}
      <meshStandardMaterial color={GLASS} transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} roughness={0.1} />
    </mesh>
  );
}

/** A door leaf hinged at `side` (−1 left, +1 right) of an inner span `width`, opened 20° toward `swing`. */
function Leaf({ side, width, span, height, swing, color }: { side: -1 | 1; width: number; span: number; height: number; swing: 1 | -1; color: string }) {
  // Turning by −a moves a leaf that runs toward +x into +z; a leaf running toward −x needs +a.
  return (
    <group position={[(side * span) / 2, 0, (swing * WALL) / 2]} rotation-y={side * swing * ANGLE}>
      <Box position={[(-side * width) / 2, 0, 0]} size={[width, height, LEAF]} color={color} />
    </group>
  );
}

function Body({ o, color }: { o: Opening; color: string }) {
  const W = o.widthCm;
  const H = o.heightCm;
  const iw = W - FRAME * 2;
  const top = H / 2 - FRAME / 2;
  const door = isDoor(o.kind);
  // Doors have no sill: the inner height runs down to the floor.
  const ih = door ? H - FRAME : H - FRAME * 2;
  const iy = door ? -FRAME / 2 : 0;
  const swing = o.swing === 'out' ? -1 : 1;

  if (o.kind === 'jendela-bulat') {
    const r = W / 2;
    return (
      <>
        <mesh castShadow receiveShadow>
          <torusGeometry args={[r - FRAME / 2, DEPTH / 2, 12, 48]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
        <Glass>
          <circleGeometry args={[r - FRAME, 48]} />
        </Glass>
      </>
    );
  }

  return (
    <>
      {/* Frame: a 6 cm lining inside the hole, a little deeper than the wall. */}
      <Box position={[-W / 2 + FRAME / 2, iy, 0]} size={[FRAME, ih, DEPTH]} color={color} />
      <Box position={[W / 2 - FRAME / 2, iy, 0]} size={[FRAME, ih, DEPTH]} color={color} />
      <Box position={[0, top, 0]} size={[W, FRAME, DEPTH]} color={color} />
      {!door && <Box position={[0, -top, 0]} size={[W, FRAME, DEPTH]} color={color} />}

      {o.kind === 'pintu' && (
        <group position={[0, iy, 0]}>
          <Leaf side={o.hinge === 'right' ? 1 : -1} width={iw} span={iw} height={ih} swing={swing} color={color} />
        </group>
      )}
      {o.kind === 'pintu-ganda' && (
        <group position={[0, iy, 0]}>
          <Leaf side={-1} width={iw / 2} span={iw} height={ih} swing={swing} color={color} />
          <Leaf side={1} width={iw / 2} span={iw} height={ih} swing={swing} color={color} />
        </group>
      )}
      {o.kind === 'pintu-geser' && (
        <group position={[0, iy, 0]}>
          {/* Two panels at different depths, the second slid half over the first; a rail above. */}
          <Box position={[-iw / 4, 0, PANEL / 2 + 0.5]} size={[iw / 2, ih, PANEL]} color={color} />
          <Box position={[0, 0, -PANEL / 2 - 0.5]} size={[iw / 2, ih, PANEL]} color={color} />
          <Box position={[0, ih / 2 - 1.5, 0]} size={[iw, 3, WALL]} color={color} />
        </group>
      )}
      {!door && (
        <>
          <Glass>
            <planeGeometry args={[iw, ih]} />
          </Glass>
          {o.kind === 'jendela' && <Box position={[0, 0, 0]} size={[4, ih, 4]} color={color} />}
          {o.kind === 'jendela-lebar' &&
            [-1, 1].map((s) => <Box key={s} position={[(s * iw) / 6, 0, 0]} size={[4, ih, 4]} color={color} />)}
        </>
      )}
    </>
  );
}

interface Props {
  opening: Opening;
  room: Room;
  showBody: boolean;
  showMark: boolean;
  tint?: string | null;
  onPointerDown?(e: ThreeEvent<PointerEvent>): void;
}

/** A door or window: its frame, leaves and glass in the wall's hole; in Tata a floor strip to pick it and a door's clear area. */
export function OpeningMesh({ opening, room, showBody, showMark, tint, onPointerDown }: Props) {
  const body = placeBody(opening, room);
  const mark = openingFloorMark(opening, room);
  const zone = doorZone(opening, room);
  return (
    <>
      {showBody && (
        <group position={body.position} rotation-y={body.rotation} onPointerDown={onPointerDown}>
          <Body o={opening} color={tint ?? opening.color} />
        </group>
      )}
      {showMark && (
        <mesh position={mark.position} rotation-x={-Math.PI / 2} onPointerDown={onPointerDown}>
          <planeGeometry args={mark.size} />
          <meshStandardMaterial color={tint ?? MARK_COLOR} roughness={0.9} />
        </mesh>
      )}
      {showMark && zone && (
        // The floor a door needs clear: only a hint, never a click target.
        <mesh position={[zone.position.x, 0.08, zone.position.z]} rotation-x={-Math.PI / 2} raycast={() => null}>
          <planeGeometry args={[zone.width, zone.depth]} />
          <meshStandardMaterial color={tint ?? MARK_COLOR} transparent opacity={0.18} depthWrite={false} roughness={0.9} />
        </mesh>
      )}
    </>
  );
}
