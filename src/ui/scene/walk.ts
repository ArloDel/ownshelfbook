import { footprintSize } from '../../domain/furniture';
import type { Furniture, Room, Shelf } from '../../domain/types';

/** Rules for walking around the room (Jelajahi). Positions are floor cm `{ x, z }`, angles radians. */

export interface Floor {
  x: number;
  z: number;
}

export const PLAYER_RADIUS_CM = 25;
export const WALK_SPEED_CM = 140;
export const RUN_SPEED_CM = 280;
export const MAX_PITCH = Math.PI / 3;
export const LOOK_RAD_PER_PX = (0.25 * Math.PI) / 180;
const EYE_CM = 160;
const HEAD_ROOM_CM = 20;
/** How much higher the eye is when standing on a stool. */
export const STOOL_CM = 45;
/** How fast the eye goes up onto or down off the stool (≈ 0.3 s). */
const EYE_SPEED_CM = 150;
const START_DISTANCE_CM = 150;
const STOP_SHORT_CM = 30;
const SEARCH_STEP_CM = 10;
/** Points tried on each search ring are about this far apart (cm). */
const SEARCH_SPACING_CM = 10;

export function eyeHeightCm(room: Room, onStool = false): number {
  return Math.min(EYE_CM + (onStool ? STOOL_CM : 0), room.heightCm - HEAD_ROOM_CM);
}

/** One frame of the eye moving toward its height; at once when motion is reduced. */
export function stepEye(cur: number, target: number, dt: number, reduced: boolean): number {
  const step = EYE_SPEED_CM * dt;
  if (reduced || Math.abs(target - cur) <= step) return target;
  return cur + Math.sign(target - cur) * step;
}

type Thing = Shelf | Furniture;

/** Inside a thing's turned footprint, grown by the body radius. */
function hitsShelf(p: Floor, s: Thing): boolean {
  const { width, depth } = footprintSize(s);
  const t = (s.rotationY * Math.PI) / 180;
  const dx = p.x - s.position.x;
  const dz = p.z - s.position.z;
  // Undo the shelf's turn (same rotation as its footprint corners).
  const lx = dx * Math.cos(t) - dz * Math.sin(t);
  const lz = dx * Math.sin(t) + dz * Math.cos(t);
  return Math.abs(lx) < width / 2 + PLAYER_RADIUS_CM && Math.abs(lz) < depth / 2 + PLAYER_RADIUS_CM;
}

export function isBlocked(p: Floor, room: Room, things: Thing[]): boolean {
  const hx = room.widthCm / 2 - PLAYER_RADIUS_CM;
  const hz = room.depthCm / 2 - PLAYER_RADIUS_CM;
  if (Math.abs(p.x) > hx || Math.abs(p.z) > hz) return true;
  return things.some((s) => hitsShelf(p, s));
}

/** Move by (dx, dz); when that is blocked, slide along whichever single axis is still free. */
export function moveWithCollision(from: Floor, dx: number, dz: number, room: Room, things: Thing[]): Floor {
  const both = { x: from.x + dx, z: from.z + dz };
  // Someone already inside a shelf (a crowded start) may always move, so they can walk out.
  if (isBlocked(from, room, things)) return both;
  if (!isBlocked(both, room, things)) return both;
  const alongX = { x: from.x + dx, z: from.z };
  if (dx !== 0 && !isBlocked(alongX, room, things)) return alongX;
  const alongZ = { x: from.x, z: from.z + dz };
  if (dz !== 0 && !isBlocked(alongZ, room, things)) return alongZ;
  return from;
}

/** Camera yaw that looks from `from` towards `to` (yaw 0 looks along −z). */
const yawTowards = (from: Floor, to: Floor) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

/** Where a walk starts: in front of the shelf nearest the middle, else the middle; always a free spot. */
export function startPoint(room: Room, things: Thing[]): Floor & { yaw: number } {
  const middle = { x: 0, z: 0 };
  const nearest = things.filter((t) => !('kind' in t)).sort(
    (a, b) => Math.hypot(a.position.x, a.position.z) - Math.hypot(b.position.x, b.position.z),
  )[0];
  let spot: Floor & { yaw: number } = { ...middle, yaw: 0 };
  if (nearest) {
    const t = (nearest.rotationY * Math.PI) / 180;
    const front = { x: nearest.position.x + Math.sin(t) * START_DISTANCE_CM, z: nearest.position.z + Math.cos(t) * START_DISTANCE_CM };
    spot = { ...front, yaw: yawTowards(front, nearest.position) };
  }
  if (!isBlocked(spot, room, things)) return spot;
  // Rings around the middle, 10 cm apart, until a free spot turns up.
  const reach = Math.max(room.widthCm, room.depthCm) / 2;
  if (!isBlocked(middle, room, things)) return { ...middle, yaw: nearest ? yawTowards(middle, nearest.position) : 0 };
  for (let r = SEARCH_STEP_CM; r <= reach; r += SEARCH_STEP_CM) {
    const directions = Math.max(8, Math.ceil((2 * Math.PI * r) / SEARCH_SPACING_CM));
    for (let k = 0; k < directions; k++) {
      const a = (k / directions) * Math.PI * 2;
      const p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
      if (!isBlocked(p, room, things)) return { ...p, yaw: nearest ? yawTowards(p, nearest.position) : 0 };
    }
  }
  return { ...middle, yaw: 0 };
}

/** Dragging turns the view; up/down stops at ±60°. */
export function look(yaw: number, pitch: number, dxPx: number, dyPx: number): { yaw: number; pitch: number } {
  return {
    yaw: yaw - dxPx * LOOK_RAD_PER_PX,
    pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - dyPx * LOOK_RAD_PER_PX)),
  };
}

/** One step of walking to a clicked spot, stopping 30 cm short of it. */
export function stepToward(pos: Floor, target: Floor, maxStepCm: number): { pos: Floor; done: boolean } {
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  const left = Math.hypot(dx, dz) - STOP_SHORT_CM;
  if (left <= 0) return { pos, done: true };
  const step = Math.min(maxStepCm, left);
  const k = step / (left + STOP_SHORT_CM);
  return { pos: { x: pos.x + dx * k, z: pos.z + dz * k }, done: step >= left };
}

/** Keys typed into a text field must not walk. */
export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const editable = el.isContentEditable || ['', 'true', 'plaintext-only'].includes(el.getAttribute('contenteditable') ?? 'no');
  return editable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Walk to a spot in one go (no animation), in 10 cm steps that stop where something is in the way. */
export function walkStraight(from: Floor, target: Floor, room: Room, things: Thing[]): Floor {
  let pos = from;
  for (let i = 0; i < 1000; i++) {
    const step = stepToward(pos, target, SEARCH_SPACING_CM);
    const next = moveWithCollision(pos, step.pos.x - pos.x, step.pos.z - pos.z, room, things);
    if (Math.hypot(next.x - pos.x, next.z - pos.z) < 0.5) return next;
    pos = next;
    if (step.done) return pos;
  }
  return pos;
}

export type WalkDir = 'fwd' | 'back' | 'left' | 'right';
const WALK_KEYS: Record<string, WalkDir> = {
  KeyW: 'fwd',
  ArrowUp: 'fwd',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

/** The walking direction for a key; with Ctrl, Cmd or Alt the key belongs to the browser. */
export function walkKey(e: { code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): WalkDir | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  return WALK_KEYS[e.code] ?? null;
}

/** Head bob while walking: `phase` counts steps (π each), `amp` is the bob height in cm. */
export interface Bob {
  phase: number;
  amp: number;
}
const BOB_WALK = { stepCm: 75, ampCm: 1.5 };
const BOB_RUN = { stepCm: 100, ampCm: 3 };
/** How quickly the bob fades in and out (per second). */
const BOB_EASE = 6;

/** One frame of the bob: the phase follows the distance walked, the size eases toward walking or still. */
export function stepBob(b: Bob, movedCm: number, dt: number, running: boolean, reduced: boolean): Bob {
  if (reduced) return { phase: b.phase, amp: 0 };
  const gait = running ? BOB_RUN : BOB_WALK;
  const target = movedCm > 0 ? gait.ampCm : 0;
  const amp = b.amp + (target - b.amp) * Math.min(1, dt * BOB_EASE);
  return { phase: b.phase + (movedCm / gait.stepCm) * Math.PI, amp: amp < 0.001 ? 0 : amp };
}

/** The eye offset in cm: up and down once a step, side to side once every two steps. */
export function bobOffset(b: Bob): { up: number; side: number } {
  if (b.amp === 0) return { up: 0, side: 0 };
  return { up: b.amp * Math.sin(b.phase * 2), side: b.amp * 0.5 * Math.sin(b.phase) };
}
