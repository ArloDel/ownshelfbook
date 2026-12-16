import {
  FURNITURE_PRESETS,
  blocksWalk,
  createFurniture,
  furnitureParts,
  sanitizeFurniture,
} from '../../src/domain/furniture';
import type { FurnitureKind, Room } from '../../src/domain/types';

const room: Room = { widthCm: 500, depthCm: 400, heightCm: 250 };
const kinds = Object.keys(FURNITURE_PRESETS) as FurnitureKind[];
const E = 1e-6;

describe('createFurniture', () => {
  it('uses the preset size and a unique id', () => {
    const a = createFurniture('meja');
    expect(a).toMatchObject({ widthCm: 120, depthCm: 60, heightCm: 75, elevationCm: 0, rotationY: 0, position: { x: 0, z: 0 } });
    expect(createFurniture('meja').id).not.toBe(a.id);
  });

  it('knows the tv hangs at 50 and the rug is flat', () => {
    expect(createFurniture('tv').elevationCm).toBe(50);
    expect(createFurniture('karpet').heightCm).toBe(1);
  });

  it('labels in Indonesian', () => {
    expect(FURNITURE_PRESETS.kasur.label).toBe('Tempat tidur');
    expect(FURNITURE_PRESETS.lampu.label).toBe('Lampu lantai');
  });

  it('puts the bedside lamp on a nightstand and the desk lamp on a table', () => {
    expect(FURNITURE_PRESETS['lampu-tidur'].label).toBe('Lampu tidur');
    expect(createFurniture('lampu-tidur')).toMatchObject({ widthCm: 25, depthCm: 25, heightCm: 40, elevationCm: 55 });
    expect(FURNITURE_PRESETS['lampu-belajar'].label).toBe('Lampu belajar');
    expect(createFurniture('lampu-belajar')).toMatchObject({ widthCm: 15, depthCm: 25, heightCm: 45, elevationCm: 75 });
  });
});

describe('furnitureParts', () => {
  for (const kind of kinds) {
    for (const [name, size] of [['default', {}], ['odd', { widthCm: 300, depthCm: 20, heightCm: 10 }]] as const) {
      it(`${kind} (${name}) stays inside its box`, () => {
        const f = { ...createFurniture(kind), ...size };
        const parts = furnitureParts(f);
        expect(parts.length).toBeGreaterThan(0);
        for (const p of parts) {
          const [x, y, z] = p.position;
          const [w, h, d] = p.size;
          expect(Math.abs(x) + w / 2).toBeLessThanOrEqual(f.widthCm / 2 + E);
          expect(Math.abs(z) + d / 2).toBeLessThanOrEqual(f.depthCm / 2 + E);
          expect(y - h / 2).toBeGreaterThanOrEqual(-E);
          expect(y + h / 2).toBeLessThanOrEqual(f.heightCm + E);
          expect(Math.min(w, h, d)).toBeGreaterThan(0);
        }
      });
    }
  }

  it('uses the furniture colour on at least one part', () => {
    for (const kind of kinds) {
      const f = { ...createFurniture(kind), color: '#123456' };
      expect(furnitureParts(f).some((p) => p.color === '#123456')).toBe(true);
    }
  });
});

describe('sanitizeFurniture', () => {
  it('clamps size, elevation and rotation', () => {
    const f = sanitizeFurniture({ ...createFurniture('meja'), widthCm: 0, heightCm: 9999, rotationY: -15, elevationCm: -5 }, room);
    expect(f).toMatchObject({ widthCm: 1, heightCm: 500, rotationY: 345, elevationCm: 0 });
  });

  it('clamps into the room, by rotated footprint', () => {
    const meja = createFurniture('meja');
    expect(sanitizeFurniture({ ...meja, position: { x: 1000, z: 0 } }, room).position.x).toBe(250 - 60);
    expect(sanitizeFurniture({ ...meja, rotationY: 90, position: { x: 1000, z: 0 } }, room).position.x).toBeCloseTo(250 - 30);
    expect(sanitizeFurniture({ ...meja, widthCm: 600, position: { x: 100, z: 0 } }, room).position.x).toBe(0);
  });

  it('turns a position that is not a number into 0', () => {
    const f = sanitizeFurniture({ ...createFurniture('meja'), position: { x: NaN, z: Infinity } }, room);
    expect(f.position).toEqual({ x: 0, z: 0 });
  });
});

describe('blocksWalk', () => {
  it('blocks for ordinary pieces only', () => {
    expect(blocksWalk(createFurniture('meja'))).toBe(true);
    expect(blocksWalk(createFurniture('karpet'))).toBe(false);
    expect(blocksWalk({ ...createFurniture('tv'), elevationCm: 120 })).toBe(false);
  });
});
