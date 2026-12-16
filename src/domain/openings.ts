import type { Opening, OpeningKind, Room, WallSide } from './types';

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
  const elevationCm = isDoor(o.kind)
    ? 0
    : clamp(Number.isFinite(o.elevationCm) ? o.elevationCm : p.elevationCm, 0, Math.max(0, room.heightCm - 10 - heightCm));
  const reach = Math.max(0, len / 2 - 5 - widthCm / 2);
  const alongCm = clamp(Number.isFinite(o.alongCm) ? o.alongCm : 0, -reach, reach);

  const { hinge, swing, ...rest } = o;
  const out: Opening = { ...rest, widthCm, heightCm, elevationCm, alongCm };
  if (hasHinge(o.kind)) out.hinge = hinge ?? p.hinge;
  if (hasSwing(o.kind)) out.swing = swing ?? p.swing;
  return out;
}
