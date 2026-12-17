import { blocksWalk, footprintSize } from './furniture';
import { rectsOverlap, type Rect } from './shelves';
import type { Furniture, Opening, OpeningKind, Room, Shelf, WallSide } from './types';

export interface OpeningPreset {
  label: string;
  widthCm: number;
  heightCm: number;
  elevationCm: number;
  hinge?: 'left' | 'right';
  swing?: 'in' | 'out';
}

export const OPENING_PRESETS: Record<OpeningKind, OpeningPreset> = {
  pintu: { label: 'Pintu', widthCm: 90, heightCm: 210, elevationCm: 0, hinge: 'left', swing: 'in' },
  'pintu-ganda': { label: 'Pintu ganda', widthCm: 160, heightCm: 210, elevationCm: 0, swing: 'in' },
  'pintu-geser': { label: 'Pintu geser', widthCm: 180, heightCm: 210, elevationCm: 0 },
  jendela: { label: 'Jendela', widthCm: 100, heightCm: 120, elevationCm: 90 },
  'jendela-lebar': { label: 'Jendela lebar', widthCm: 200, heightCm: 140, elevationCm: 70 },
  'jendela-bulat': { label: 'Jendela bulat', widthCm: 70, heightCm: 70, elevationCm: 140 },
};

export const OPENING_COLOR = '#f4efe6';
export const OPENING_MIN_CM = 30;
const ROUND_MIN_ELEVATION_CM = 10;

export const isDoor = (kind: OpeningKind): boolean => kind.startsWith('pintu');
export const hasHinge = (kind: OpeningKind): boolean => kind === 'pintu';
export const hasSwing = (kind: OpeningKind): boolean => kind === 'pintu' || kind === 'pintu-ganda';

export const wallLength = (room: Room, wall: WallSide): number =>
  wall === 'back' || wall === 'front' ? room.widthCm : room.depthCm;

export const alongFromFloor = (wall: WallSide, p: { x: number; z: number }): number =>
  wall === 'back' || wall === 'front' ? p.x : p.z;

export function createOpening(kind: OpeningKind, wall: WallSide = 'back', alongCm = 0): Opening {
  const { label: _label, ...p } = OPENING_PRESETS[kind];
  return { id: crypto.randomUUID(), kind, wall, alongCm, color: OPENING_COLOR, ...p };
}

/** `max` wins over `min` when the room is too small for the minimum. */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Sizes, elevation and position into the room; a hole never leaves its wall or reaches the ceiling. */
export function sanitizeOpening(o: Opening, room: Room): Opening {
  const p = OPENING_PRESETS[o.kind];
  const len = wallLength(room, o.wall);
  const maxW = Math.max(OPENING_MIN_CM, len - 20);
  const maxH = Math.max(OPENING_MIN_CM, room.heightCm - 10);
  const round = o.kind === 'jendela-bulat';

  const widthCm = clamp(Number.isFinite(o.widthCm) ? o.widthCm : p.widthCm, OPENING_MIN_CM, round ? Math.min(maxW, maxH) : maxW);
  const heightCm = round
    ? widthCm
    : clamp(Number.isFinite(o.heightCm) ? o.heightCm : p.heightCm, OPENING_MIN_CM, maxH);
  const maxElevation = Math.max(0, room.heightCm - 10 - heightCm);
  // A round hole on the floor would become a square notch in the wall.
  const minElevation = round ? Math.min(ROUND_MIN_ELEVATION_CM, maxElevation) : 0;
  const elevationCm = isDoor(o.kind)
    ? 0
    : clamp(Number.isFinite(o.elevationCm) ? o.elevationCm : p.elevationCm, minElevation, maxElevation);
  const reach = Math.max(0, len / 2 - 5 - widthCm / 2);
  const alongCm = clamp(Number.isFinite(o.alongCm) ? o.alongCm : 0, -reach, reach);

  const { hinge, swing, ...rest } = o;
  const out: Opening = { ...rest, widthCm, heightCm, elevationCm, alongCm };
  if (hasHinge(o.kind)) out.hinge = hinge ?? p.hinge;
  if (hasSwing(o.kind)) out.swing = swing ?? p.swing;
  return out;
}

/** Openings closer than this (cm) count as overlapping. */
const OPENING_GAP_CM = 5;

export function openingRect(o: Opening): { a0: number; a1: number; y0: number; y1: number } {
  return {
    a0: o.alongCm - o.widthCm / 2,
    a1: o.alongCm + o.widthCm / 2,
    y0: o.elevationCm,
    y1: o.elevationCm + o.heightCm,
  };
}

type OpeningRect = ReturnType<typeof openingRect>;

const rectsTooClose = (a: OpeningRect, b: OpeningRect): boolean =>
  a.a0 < b.a1 + OPENING_GAP_CM && b.a0 < a.a1 + OPENING_GAP_CM &&
  a.y0 < b.y1 + OPENING_GAP_CM && b.y0 < a.y1 + OPENING_GAP_CM;

export function overlappingOpenings(list: Opening[]): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (list[i].wall === list[j].wall && rectsTooClose(openingRect(list[i]), openingRect(list[j]))) {
        ids.add(list[i].id).add(list[j].id);
      }
    }
  }
  return ids;
}

export interface Hole {
  id: string;
  round: boolean;
  door: boolean;
  a0: number;
  a1: number;
  y0: number;
  y1: number;
}

/** Holes to cut in one wall, in list order. A hole that does not fit, or overlaps one already kept, is skipped. */
export function wallOpenings(room: Room, wall: WallSide, list: Opening[]): Hole[] {
  const half = wallLength(room, wall) / 2;
  const kept: Hole[] = [];
  for (const o of list) {
    if (o.wall !== wall) continue;
    const r = openingRect(o);
    if (r.a0 < -half || r.a1 > half || r.y1 >= room.heightCm) continue;
    // Side walls have no overhang: a hole above the floor must stay strictly inside the edges.
    if ((wall === 'left' || wall === 'right') && r.y0 > 0 && (r.a0 <= -half || r.a1 >= half)) continue;
    if (kept.some((k) => rectsTooClose(k, r))) continue;
    kept.push({ id: o.id, round: o.kind === 'jendela-bulat', door: isDoor(o.kind), ...r });
  }
  return kept;
}

/** How far into the room a door needs clear floor. */
function zoneDepth(o: Opening): number {
  if (o.swing === 'out') return 30;
  if (o.kind === 'pintu') return o.widthCm;
  if (o.kind === 'pintu-ganda') return o.widthCm / 2;
  return 30;
}

/** Floor area a door needs clear, against its wall inside the room. Null for windows. */
export function doorZone(o: Opening, room: Room): Rect | null {
  if (!isDoor(o.kind)) return null;
  const d = zoneDepth(o);
  const sideWall = o.wall === 'left' || o.wall === 'right';
  const sign = o.wall === 'back' || o.wall === 'left' ? -1 : 1;
  const edge = (sideWall ? room.widthCm : room.depthCm) / 2;
  const across = sign * (edge - d / 2);
  return {
    position: sideWall ? { x: across, z: o.alongCm } : { x: o.alongCm, z: across },
    rotationY: 0,
    width: sideWall ? d : o.widthCm,
    depth: sideWall ? o.widthCm : d,
  };
}

/** Ids of shelves and furniture standing in a door's clear area. Rugs and things at or above 100 cm are skipped. */
export function blockedByDoors(things: (Shelf | Furniture)[], list: Opening[], room: Room): Set<string> {
  const zones = list.flatMap((o) => doorZone(o, room) ?? []);
  const ids = new Set<string>();
  for (const t of things) {
    if (t.elevationCm >= 100 || ('kind' in t && !blocksWalk(t))) continue;
    const rect: Rect = { position: t.position, rotationY: t.rotationY, ...footprintSize(t) };
    if (zones.some((z) => rectsOverlap(rect, z))) ids.add(t.id);
  }
  return ids;
}

const MARK_DEPTH_CM = 8;

/** A strip on the floor along the foot of the opening's wall, inside the room: its click target in Tata. */
export function openingFloorMark(o: Opening, room: Room): { position: [number, number, number]; size: [number, number] } {
  const y = 0.1;
  const inset = MARK_DEPTH_CM / 2;
  switch (o.wall) {
    case 'back': return { position: [o.alongCm, y, -room.depthCm / 2 + inset], size: [o.widthCm, MARK_DEPTH_CM] };
    case 'front': return { position: [o.alongCm, y, room.depthCm / 2 - inset], size: [o.widthCm, MARK_DEPTH_CM] };
    case 'left': return { position: [-room.widthCm / 2 + inset, y, o.alongCm], size: [MARK_DEPTH_CM, o.widthCm] };
    case 'right': return { position: [room.widthCm / 2 - inset, y, o.alongCm], size: [MARK_DEPTH_CM, o.widthCm] };
  }
}

const LIGHT_OUT_CM = 150;
const LIGHT_UP_CM = 100;
const LIGHT_IN_CM = 100;
const MAX_WINDOW_LIGHTS = 4;

/** Daylight spots, in room cm: one per window (first 4), outside the wall, aimed at the floor just inside. */
export function windowLights(list: Opening[], room: Room): { position: [number, number, number]; target: [number, number, number] }[] {
  return list
    .filter((o) => !isDoor(o.kind))
    .slice(0, MAX_WINDOW_LIGHTS)
    .map((o) => {
      const y = o.elevationCm + o.heightCm + LIGHT_UP_CM;
      const hw = room.widthCm / 2;
      const hd = room.depthCm / 2;
      const a = o.alongCm;
      switch (o.wall) {
        case 'back': return { position: [a, y, -hd - LIGHT_OUT_CM], target: [a, 0, -hd + LIGHT_IN_CM] };
        case 'front': return { position: [a, y, hd + LIGHT_OUT_CM], target: [a, 0, hd - LIGHT_IN_CM] };
        case 'left': return { position: [-hw - LIGHT_OUT_CM, y, a], target: [-hw + LIGHT_IN_CM, 0, a] };
        case 'right': return { position: [hw + LIGHT_OUT_CM, y, a], target: [hw - LIGHT_IN_CM, 0, a] };
      }
    });
}
