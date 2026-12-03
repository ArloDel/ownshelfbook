import { Vector3, type Camera } from 'three';
import { BOOK_DEPTH } from './bookLook';
import type { PlacedBook } from './BooksMesh';

/** The first part of the way is sliding out, the rest is turning the cover to the front. */
const SLIDE_PART = 0.5;
/** How far a turning book rises, as a part of its height: the spines beside it stay in view. */
const LIFT = 0.5;
/** Air (cm) between the shelf and the turning book. */
const CLEAR_CM = 0.5;

const OUT_SECONDS = 0.3;
const BACK_SECONDS = 0.2;

/** Where a book is drawn: shelf-local cm, radians. */
export interface Pose {
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number, number];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** How far along a book is after `dt` seconds more; with less motion it is there at once. */
export const stepPull = (t: number, out: boolean, dt: number, reduced: boolean): number =>
  reduced ? (out ? 1 : 0) : clamp01(t + (out ? dt / OUT_SECONDS : -dt / BACK_SECONDS));

/**
 * A book on its way out of the shelf: `t` 0 = in its place, 1 = in front of the shelf with its cover facing out.
 * ponytail: a back book slides straight through the front row; give it a path over the top if that looks wrong.
 */
export function pulledPose(p: PlacedBook, t: number): Pose {
  const slide = clamp01(t / SLIDE_PART);
  const turn = clamp01((t - SLIDE_PART) / (1 - SLIDE_PART));
  const [w, h, d] = p.size;
  const [x, y, z] = p.local;
  // Books are drawn thinner where the shelf is short of room; outside it they get their own depth back.
  const fullDepth = BOOK_DEPTH[p.book.type];
  const angle = turn === 0 ? 0 : (-Math.PI / 2) * turn;
  // As close to the shelf as the book's corners allow at this angle.
  const outZ = p.shelf.depthCm / 2 + (fullDepth * Math.cos(angle) - w * Math.sin(angle)) / 2 + CLEAR_CM;
  const tilt = p.tilt * (1 - slide);
  const halfHeight = (a: number) => (w * Math.sin(a) + h * Math.cos(a)) / 2;
  return {
    // Straightening up, a leaning book keeps its foot on the board.
    position: [x, y - halfHeight(p.tilt) + halfHeight(tilt) + h * LIFT * turn, mix(z, outZ, slide)],
    rotation: [0, angle, tilt],
    size: [w, h, mix(d, fullDepth, slide)],
  };
}

const UP = new Vector3(0, 1, 0);

/**
 * Where the foot of a book's place, at the front edge of its shelf, is on the screen (client px).
 * Null when that point is behind the camera (world units there are metres).
 */
export function footOnScreen(
  p: PlacedBook,
  camera: Camera,
  screen: { left: number; top: number; width: number; height: number },
): { x: number; y: number } | null {
  const { position, elevationCm, rotationY, depthCm } = p.shelf;
  const v = new Vector3(p.local[0], p.local[1] - p.size[1] / 2, depthCm / 2)
    .applyAxisAngle(UP, (rotationY * Math.PI) / 180)
    .add(new Vector3(position.x, elevationCm, position.z))
    .divideScalar(100)
    .applyMatrix4(camera.matrixWorldInverse);
  if (v.z >= 0) return null;
  v.applyMatrix4(camera.projectionMatrix);
  return { x: screen.left + ((v.x + 1) / 2) * screen.width, y: screen.top + ((1 - v.y) / 2) * screen.height };
}
