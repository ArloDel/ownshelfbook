import { clampFootprint, shelfSize } from './shelves';
import type { Furniture, FurnitureKind, Room, Shelf } from './types';

export interface FurniturePreset {
  label: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm: number;
  color: string;
}

export const FURNITURE_PRESETS: Record<FurnitureKind, FurniturePreset> = {
  meja: { label: 'Meja', widthCm: 120, depthCm: 60, heightCm: 75, elevationCm: 0, color: '#a47c52' },
  kursi: { label: 'Kursi', widthCm: 45, depthCm: 50, heightCm: 90, elevationCm: 0, color: '#8a6a45' },
  kasur: { label: 'Tempat tidur', widthCm: 160, depthCm: 200, heightCm: 50, elevationCm: 0, color: '#6b7a99' },
  lemari: { label: 'Lemari', widthCm: 100, depthCm: 55, heightCm: 200, elevationCm: 0, color: '#9c7b5a' },
  tv: { label: 'TV', widthCm: 120, depthCm: 8, heightCm: 70, elevationCm: 50, color: '#2b2b2b' },
  sofa: { label: 'Sofa', widthCm: 200, depthCm: 90, heightCm: 80, elevationCm: 0, color: '#7a8b99' },
  karpet: { label: 'Karpet', widthCm: 200, depthCm: 140, heightCm: 1, elevationCm: 0, color: '#c97c6a' },
  lampu: { label: 'Lampu lantai', widthCm: 35, depthCm: 35, heightCm: 160, elevationCm: 0, color: '#555555' },
  nakas: { label: 'Nakas', widthCm: 45, depthCm: 40, heightCm: 55, elevationCm: 0, color: '#a47c52' },
  tanaman: { label: 'Tanaman', widthCm: 40, depthCm: 40, heightCm: 100, elevationCm: 0, color: '#b5654a' },
  // Small lamps start on top of a default nightstand (55 cm) and table (75 cm).
  'lampu-tidur': { label: 'Lampu tidur', widthCm: 25, depthCm: 25, heightCm: 40, elevationCm: 55, color: '#8a7a66' },
  'lampu-belajar': { label: 'Lampu belajar', widthCm: 15, depthCm: 25, heightCm: 45, elevationCm: 75, color: '#3f5a73' },
};

export const FURNITURE_MIN_CM = 1;
export const FURNITURE_MAX_CM = 500;

const ACCENT = '#3a3a3a';

export function createFurniture(kind: FurnitureKind, position = { x: 0, z: 0 }): Furniture {
  const { label: _label, ...p } = FURNITURE_PRESETS[kind];
  return { id: crypto.randomUUID(), kind, position: { ...position }, rotationY: 0, ...p };
}

/** One box. position = box centre, size = [x, y, z], both in cm local to the footprint centre at the base. */
export interface Part {
  key: string;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}

/** Box from its x/z centre, its base height, and its width, height, depth. */
const box = (key: string, cx: number, y0: number, cz: number, w: number, h: number, d: number, color: string): Part => ({
  key,
  position: [cx, y0 + h / 2, cz],
  size: [w, h, d],
  color,
});

/** Four legs of height `h`, at the corners of a W×D footprint. */
function legs(W: number, D: number, h: number, thick: number, color: string): Part[] {
  const out: Part[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      out.push(box(`kaki${out.length}`, sx * (W - thick) / 2, 0, sz * (D - thick) / 2, thick, h, thick, color));
    }
  }
  return out;
}

/** Boxes of a piece in cm. The front faces +z, so backrests and headboards sit at -z. Rotation is the mesh's job. */
export function furnitureParts(f: Furniture): Part[] {
  const W = f.widthCm;
  const D = f.depthCm;
  const H = f.heightCm;
  const c = f.color;
  const m = Math.min(W, D);
  switch (f.kind) {
    case 'meja': {
      const t = H * 0.1;
      return [box('daun', 0, H - t, 0, W, t, D, c), ...legs(W, D, H - t, m * 0.08, c)];
    }
    case 'kursi': {
      const seatY = H * 0.45;
      const t = H * 0.06;
      const bd = D * 0.1;
      return [
        box('dudukan', 0, seatY, 0, W, t, D, c),
        ...legs(W, D, seatY, m * 0.1, c),
        box('sandaran', 0, seatY + t, (bd - D) / 2, W, H - seatY - t, bd, c),
      ];
    }
    case 'kasur': {
      const hd = D * 0.06;
      return [
        box('rangka', 0, 0, 0, W, H * 0.3, D, c),
        box('kasur', 0, H * 0.3, hd / 2, W * 0.96, H * 0.2, D - hd, '#f2efe8'),
        box('sandaran', 0, 0, (hd - D) / 2, W, H, hd, c),
      ];
    }
    case 'lemari': {
      const lip = D * 0.04;
      return [
        box('badan', 0, 0, -lip / 2, W, H, D - lip, c),
        box('pintu', 0, H * 0.02, (D - lip) / 2, W * 0.01, H * 0.96, lip, ACCENT),
        box('gagang1', -W * 0.05, H * 0.45, (D - lip) / 2, W * 0.02, H * 0.1, lip, ACCENT),
        box('gagang2', W * 0.05, H * 0.45, (D - lip) / 2, W * 0.02, H * 0.1, lip, ACCENT),
      ];
    }
    case 'tv':
      return [
        box('bingkai', 0, 0, -D * 0.2, W, H, D * 0.6, c),
        box('layar', 0, H * 0.05, D * 0.3, W * 0.94, H * 0.9, D * 0.4, '#111111'),
      ];
    case 'sofa': {
      const baseH = H * 0.4;
      return [
        box('alas', 0, 0, 0, W, baseH, D, c),
        box('sandaran', 0, baseH, -D * 0.375, W, H - baseH, D * 0.25, c),
        box('lengan1', -W * 0.45, baseH, D * 0.125, W * 0.1, H * 0.3, D * 0.75, c),
        box('lengan2', W * 0.45, baseH, D * 0.125, W * 0.1, H * 0.3, D * 0.75, c),
      ];
    }
    case 'karpet':
      return [box('lempeng', 0, 0, 0, W, H, D, c)];
    case 'lampu':
      return [
        box('alas', 0, 0, 0, W * 0.6, H * 0.04, D * 0.6, c),
        box('tiang', 0, H * 0.04, 0, W * 0.08, H * 0.8, D * 0.08, c),
        box('kap', 0, H * 0.84, 0, W * 0.5, H * 0.16, D * 0.5, '#f4e3b5'),
      ];
    case 'nakas': {
      const lip = D * 0.04;
      return [
        box('badan', 0, 0, -lip / 2, W, H, D - lip, c),
        box('laci', 0, H * 0.49, (D - lip) / 2, W * 0.9, H * 0.02, lip, ACCENT),
        box('gagang', 0, H * 0.62, (D - lip) / 2, W * 0.2, H * 0.06, lip, ACCENT),
      ];
    }
    case 'tanaman':
      return [
        box('pot', 0, 0, 0, W * 0.6, H * 0.3, D * 0.6, c),
        box('daun1', 0, H * 0.3, 0, W * 0.8, H * 0.35, D * 0.8, '#4f7a3a'),
        box('daun2', 0, H * 0.65, 0, W * 0.5, H * 0.35, D * 0.5, '#4f7a3a'),
      ];
    case 'lampu-tidur':
      return [
        box('alas', 0, 0, 0, W * 0.5, H * 0.08, D * 0.5, c),
        box('tiang', 0, H * 0.08, 0, W * 0.15, H * 0.5, D * 0.15, c),
        box('kap', 0, H * 0.58, 0, W, H * 0.42, D, '#f4e3b5'),
      ];
    case 'lampu-belajar':
      // Base and post at the back, an arm reaching forward, the head hanging over the desk at the front.
      return [
        box('alas', 0, 0, -D * 0.2, W, H * 0.05, D * 0.6, c),
        box('tiang', 0, H * 0.05, -D * 0.35, W * 0.12, H * 0.8, D * 0.1, c),
        box('lengan', 0, H * 0.85, -D * 0.1, W * 0.12, H * 0.08, D * 0.8, c),
        box('kepala', 0, H * 0.7, D * 0.4, W * 0.8, H * 0.3, D * 0.2, '#f4e3b5'),
      ];
  }
}

const clampSide = (v: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(FURNITURE_MAX_CM, Math.max(FURNITURE_MIN_CM, v)) : fallback;

/** Sizes to 1–500 cm, elevation to 0–room height, rotation to 0–359, then into the room. */
export function sanitizeFurniture(f: Furniture, room: Room): Furniture {
  const p = FURNITURE_PRESETS[f.kind];
  const widthCm = clampSide(f.widthCm, p.widthCm);
  const depthCm = clampSide(f.depthCm, p.depthCm);
  const rotationY = Number.isFinite(f.rotationY) ? ((f.rotationY % 360) + 360) % 360 : 0;
  const pos = {
    x: Number.isFinite(f.position.x) ? f.position.x : 0,
    z: Number.isFinite(f.position.z) ? f.position.z : 0,
  };
  return {
    ...f,
    widthCm,
    depthCm,
    heightCm: clampSide(f.heightCm, p.heightCm),
    rotationY,
    elevationCm: Number.isFinite(f.elevationCm) ? Math.min(room.heightCm, Math.max(0, f.elevationCm)) : 0,
    position: clampFootprint(pos, rotationY, widthCm, depthCm, room),
  };
}

/** Whether a walker bumps into it: not rugs, not things hung above head height. */
export const blocksWalk = (f: Furniture): boolean => f.kind !== 'karpet' && f.elevationCm < 100;

export function footprintSize(t: Shelf | Furniture): { width: number; depth: number } {
  if ('kind' in t) return { width: t.widthCm, depth: t.depthCm };
  const { width, depth } = shelfSize(t);
  return { width, depth };
}
