import { useMemo } from 'react';
import { SpotLight, type Vector3 } from 'three';
import { columnCount, slotRect } from '../../domain/shelves';
import type { Book, Shelf } from '../../domain/types';
import { useUiStore } from '../../store/uiStore';
import { bookView } from './CameraFocus';

type Placed = { placement: { shelfId: string; row: number; col: number } | null };

/** How far under the slot's top board the lamp hangs, and how far back from the shelf front. Cm. */
const LAMP_DROP_CM = 1;
const LAMP_INSET_CM = 3;
/**
 * Reach as a multiple of the lamp's distance to the floor. three.js fades a light to nothing at its reach, so the floor
 * keeps about half the light and the books of the slot below, behind a board that casts no shadow, almost none.
 */
const REACH = 1.35;

export interface SlotLamp {
  key: string;
  /** World metres. */
  position: Vector3;
  target: Vector3;
  /** Cone half-angle (radians) and reach (metres), sized to the slot. */
  angle: number;
  distance: number;
}

/** A small lamp under the top of every slot of `shelf` that holds a book, aimed down at the books. */
export function slotLamps(shelf: Shelf, books: Placed[]): SlotLamp[] {
  const filled = new Set(books.map((b) => (b.placement?.shelfId === shelf.id ? `${b.placement.row}-${b.placement.col}` : '')));
  const lamps: SlotLamp[] = [];
  for (let r = 0; r < shelf.rowHeightsCm.length; r++) {
    for (let c = 0; c < columnCount(shelf, r); c++) {
      const key = `${r}-${c}`;
      if (!filled.has(key)) continue;
      const rect = slotRect(shelf, r, c);
      const x = rect.x + rect.width / 2;
      // Boards cast no shadow, so the beam itself is sized to the slot: as wide as it on its floor, ending there.
      const drop = rect.height - LAMP_DROP_CM;
      const front = shelf.depthCm / 2 - LAMP_INSET_CM;
      // The lamp hangs at the front and aims at the middle of the floor: the beam's axis runs on a slant.
      const axis = Math.hypot(drop, front);
      // bookView turns a shelf-local cm point into world metres.
      lamps.push({
        key,
        position: bookView(shelf, [x, rect.y + drop, front]).target,
        target: bookView(shelf, [x, rect.y, 0]).target,
        angle: Math.atan(rect.width / 2 / axis),
        distance: (axis * REACH) / 100,
      });
    }
  }
  return lamps;
}

/**
 * Sorot rak: a small lamp in every slot that holds books.
 * ponytail: one SpotLight per filled slot, fine for a few shelves; a crowded room may need fewer lights
 * (one per row, or a glow texture instead of real light).
 */
export function ShelfSpots({ shelves, books }: { shelves: Shelf[]; books: Book[] }) {
  const spot = useUiStore((s) => s.spot);
  if (!spot) return null;
  return shelves.flatMap((s) => slotLamps(s, books).map((l) => <Lamp key={`${s.id}-${l.key}`} lamp={l} />));
}

function Lamp({ lamp }: { lamp: SlotLamp }) {
  const light = useMemo(() => new SpotLight('#ffd6a0', 1.2, lamp.distance, lamp.angle, 0.25, 2), [lamp.distance, lamp.angle]);
  return (
    <>
      <primitive object={light} position={lamp.position} />
      {/* In the scene, so the light follows it when the shelf moves. */}
      <primitive object={light.target} position={lamp.target} />
      {/* The lamp itself: a small glowing puck against the board above. */}
      <mesh position={lamp.position}>
        <cylinderGeometry args={[0.018, 0.018, 0.006, 20]} />
        <meshBasicMaterial color="#fff1d6" toneMapped={false} />
      </mesh>
    </>
  );
}
