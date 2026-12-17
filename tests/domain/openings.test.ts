import { describe, expect, it } from 'vitest';
import {
  alongFromFloor, blockedByDoors, createOpening, doorZone, OPENING_PRESETS, openingFloorMark, overlappingOpenings, sanitizeOpening, wallOpenings, windowLights,
} from '../../src/domain/openings';
import { createFurniture, footprintSize } from '../../src/domain/furniture';
import { createShelf, rectsOverlap } from '../../src/domain/shelves';
import type { Opening, Room } from '../../src/domain/types';

const room: Room = { widthCm: 500, depthCm: 400, heightCm: 260 };
const make = (o: Partial<Opening> & { kind?: Opening['kind'] }): Opening => ({
  ...createOpening(o.kind ?? 'pintu'),
  ...o,
});

describe('createOpening', () => {
  it('builds a door from its preset', () => {
    expect(createOpening('pintu')).toMatchObject({
      wall: 'back', alongCm: 0, widthCm: 90, heightCm: 210, elevationCm: 0, hinge: 'left', swing: 'in', color: '#f4efe6',
    });
  });

  it('round window has no hinge or swing', () => {
    const o = createOpening('jendela-bulat');
    expect(o).toMatchObject({ widthCm: 70, heightCm: 70, elevationCm: 140 });
    expect(o).not.toHaveProperty('hinge');
    expect(o).not.toHaveProperty('swing');
  });

  it('double door swings but has no hinge', () => {
    const o = createOpening('pintu-ganda');
    expect(o.swing).toBe('in');
    expect(o).not.toHaveProperty('hinge');
  });

  it('has six labelled presets', () => {
    expect(Object.keys(OPENING_PRESETS)).toHaveLength(6);
    expect(OPENING_PRESETS['pintu-geser'].label).toBe('Pintu geser');
  });
});

describe('sanitizeOpening', () => {
  it('clamps width to the wall length minus 20', () => {
    expect(sanitizeOpening(make({ widthCm: 900 }), room).widthCm).toBe(480);
  });
  it('clamps width up to 30', () => {
    expect(sanitizeOpening(make({ widthCm: 5 }), room).widthCm).toBe(30);
  });
  it('clamps height to the room height minus 10', () => {
    expect(sanitizeOpening(make({ heightCm: 300 }), room).heightCm).toBe(250);
  });
  it('keeps a window under the ceiling', () => {
    expect(sanitizeOpening(make({ kind: 'jendela', elevationCm: 200, heightCm: 120 }), room).elevationCm).toBe(130);
  });
  it('puts doors on the floor', () => {
    expect(sanitizeOpening(make({ elevationCm: 50 }), room).elevationCm).toBe(0);
  });
  it('keeps the centre 5 cm from the corners', () => {
    expect(sanitizeOpening(make({ alongCm: 1000 }), room).alongCm).toBe(200);
    expect(sanitizeOpening(make({ wall: 'left', alongCm: -1000 }), room).alongCm).toBe(-150);
  });
  it('falls back to the preset on NaN', () => {
    expect(sanitizeOpening(make({ widthCm: NaN }), room).widthCm).toBe(90);
  });
  it('keeps a round window round', () => {
    const r = sanitizeOpening(make({ kind: 'jendela-bulat', widthCm: 100, heightCm: 40 }), room);
    expect([r.widthCm, r.heightCm]).toEqual([100, 100]);
    const big = sanitizeOpening(make({ kind: 'jendela-bulat', widthCm: 400 }), room);
    expect([big.widthCm, big.heightCm]).toEqual([250, 250]);
  });
  it('lifts a round window at least 10 cm off the floor, so it never notches the wall', () => {
    expect(sanitizeOpening(make({ kind: 'jendela-bulat', elevationCm: 0 }), room).elevationCm).toBe(10);
    // Still capped under the ceiling when there is no room for 10 cm.
    expect(sanitizeOpening(make({ kind: 'jendela-bulat', widthCm: 400, elevationCm: 0 }), room).elevationCm).toBe(0);
  });
  it('drops a hinge from a window and fills a missing one on a door', () => {
    expect(sanitizeOpening(make({ kind: 'jendela', hinge: 'left' }), room)).not.toHaveProperty('hinge');
    const { hinge: _h, ...noHinge } = createOpening('pintu');
    expect(sanitizeOpening(noHinge, room).hinge).toBe('left');
  });
  it('survives a 50 cm room', () => {
    const r = sanitizeOpening(createOpening('pintu'), { widthCm: 50, depthCm: 50, heightCm: 50 });
    expect(r).toMatchObject({ widthCm: 30, heightCm: 40, alongCm: 0 });
    expect(Object.values(r).some((v) => typeof v === 'number' && Number.isNaN(v))).toBe(false);
  });
});

describe('alongFromFloor', () => {
  it('reads x on back/front and z on left/right', () => {
    expect(alongFromFloor('left', { x: 3, z: 7 })).toBe(7);
    expect(alongFromFloor('front', { x: 3, z: 7 })).toBe(3);
  });
});

describe('overlappingOpenings', () => {
  const win = (id: string, wall: Opening['wall'], alongCm: number, extra: Partial<Opening> = {}) =>
    make({ kind: 'jendela', id, wall, alongCm, ...extra });

  it('flags two windows that touch', () => {
    expect([...overlappingOpenings([win('a', 'back', 0), win('b', 'back', 100)])].sort()).toEqual(['a', 'b']);
  });

  it('a gap of exactly 5 cm is fine', () => {
    expect(overlappingOpenings([win('a', 'back', 0), win('b', 'back', 105)]).size).toBe(0);
  });

  it('ignores openings on different walls', () => {
    expect(overlappingOpenings([win('a', 'back', 0), win('b', 'left', 0)]).size).toBe(0);
  });

  it('a window 5 cm above a door is fine', () => {
    const door = make({ kind: 'pintu', id: 'd' });
    expect(overlappingOpenings([door, win('w', 'back', 0, { elevationCm: 215 })]).size).toBe(0);
  });
});

describe('wallOpenings', () => {
  it('keeps list order and drops an opening that overlaps one already kept', () => {
    const a = make({ kind: 'pintu', id: 'A' });
    const b = make({ kind: 'jendela', id: 'B', alongCm: 20 });
    const c = make({ kind: 'jendela', id: 'C', alongCm: 200 });
    const holes = wallOpenings(room, 'back', [a, b, c]);
    expect(holes.map((h) => h.id)).toEqual(['A', 'C']);
    expect(holes[0].door).toBe(true);
    expect(holes[1].door).toBe(false);
  });

  it('skips a hole that does not fit the wall', () => {
    const wide = make({ kind: 'jendela', id: 'W', widthCm: 600 });
    expect(wallOpenings(room, 'back', [wide])).toEqual([]);
  });

  it('skips a hole whose top touches the ceiling', () => {
    const tall = make({ kind: 'jendela', id: 'T', elevationCm: 140, heightCm: 120 });
    expect(wallOpenings(room, 'back', [tall])).toEqual([]);
  });

  it('skips a window touching a side edge of a left or right wall, but keeps it on the back wall', () => {
    const edge = (wall: Opening['wall'], half: number) => make({ kind: 'jendela', id: 'E', wall, alongCm: -half + 50 });
    expect(wallOpenings(room, 'left', [edge('left', 200)])).toEqual([]);
    expect(wallOpenings(room, 'back', [edge('back', 250)]).map((h) => h.id)).toEqual(['E']);
  });

  it('keeps a door at the corner of a left wall', () => {
    expect(wallOpenings(room, 'left', [make({ kind: 'pintu', wall: 'left', alongCm: -155 })])).toHaveLength(1);
  });

  it('only returns the asked wall', () => {
    expect(wallOpenings(room, 'left', [make({ kind: 'pintu' })])).toEqual([]);
  });
});

describe('doorZone', () => {
  it('pintu zone is as deep as it is wide', () => {
    expect(doorZone(make({ kind: 'pintu' }), room)).toEqual({ position: { x: 0, z: -155 }, rotationY: 0, width: 90, depth: 90 });
  });

  it('door swinging out only needs 30 cm', () => {
    expect(doorZone(make({ kind: 'pintu', swing: 'out' }), room)).toMatchObject({ position: { x: 0, z: -185 }, depth: 30 });
  });

  it('double door on a side wall swaps width and depth', () => {
    const o = make({ kind: 'pintu-ganda', wall: 'left', alongCm: 50 });
    expect(doorZone(o, room)).toMatchObject({ position: { x: -210, z: 50 }, width: 80, depth: 160 });
  });

  it('sliding door uses 30 cm; front wall sits at +z', () => {
    expect(doorZone(make({ kind: 'pintu-geser', wall: 'front' }), room)).toMatchObject({ position: { x: 0, z: 185 }, width: 180, depth: 30 });
  });

  it('windows have no zone', () => {
    expect(doorZone(make({ kind: 'jendela' }), room)).toBeNull();
  });
});

describe('blockedByDoors', () => {
  const door = make({ kind: 'pintu', id: 'd' }); // zone x -45..45, z -200..-110

  it('marks furniture standing in the zone', () => {
    const f = createFurniture('meja', { x: 0, z: -170 });
    expect(blockedByDoors([f], [door], room)).toEqual(new Set([f.id]));
  });

  it('ignores rugs and things hung high', () => {
    const rug = createFurniture('karpet', { x: 0, z: -170 });
    const tv = { ...createFurniture('tv', { x: 0, z: -170 }), elevationCm: 100 };
    expect(blockedByDoors([rug, tv], [door], room).size).toBe(0);
  });

  it('uses the rotated footprint', () => {
    const shelf = { ...createShelf('rak-buku', 'r'), elevationCm: 0, rotationY: 45, depthCm: 120 };
    const { width, depth } = footprintSize(shelf);
    // A 45 degree rect reaches (width + depth) / 2 * cos45 sideways, past its unrotated half width.
    // Centre is 1 cm beyond the zone edge (x = 45) plus the unrotated half width, so only the rotated corner gets in.
    const reach = ((width + depth) / 2) * Math.SQRT1_2;
    shelf.position = { x: 45 + width / 2 + 1, z: -155 };
    expect(reach).toBeGreaterThan(width / 2 + 1);
    expect(rectsOverlap({ ...shelf, rotationY: 0, ...footprintSize(shelf) }, doorZone(door, room)!)).toBe(false);
    expect(blockedByDoors([shelf], [door], room)).toEqual(new Set([shelf.id]));
  });

  it('leaves furniture outside the zone alone', () => {
    const f = createFurniture('meja', { x: 150, z: 0 });
    expect(blockedByDoors([f], [door], room).size).toBe(0);
  });
});

describe('openingFloorMark', () => {
  it('lies along the foot of the back wall, inside the room', () => {
    expect(openingFloorMark(make({ wall: 'back', alongCm: 50 }), room)).toEqual({ position: [50, 0.1, -196], size: [90, 8] });
  });

  it('turns with a side wall', () => {
    expect(openingFloorMark(make({ wall: 'right', alongCm: 50 }), room)).toEqual({ position: [246, 0.1, 50], size: [8, 90] });
  });
});

describe('windowLights', () => {
  it('puts a light outside the wall, aimed at the floor inside', () => {
    expect(windowLights([make({ kind: 'jendela', wall: 'back', alongCm: 0 })], room)).toEqual([
      { position: [0, 310, -350], target: [0, 0, -100] },
    ]);
  });

  it('turns with a side wall', () => {
    expect(windowLights([make({ kind: 'jendela', wall: 'right', alongCm: 40 })], room)).toEqual([
      { position: [400, 310, 40], target: [150, 0, 40] },
    ]);
  });

  it('keeps at most 4 windows', () => {
    const six = Array.from({ length: 6 }, () => make({ kind: 'jendela' }));
    expect(windowLights(six, room)).toHaveLength(4);
  });

  it('ignores doors', () => {
    expect(windowLights([make({ kind: 'pintu' }), make({ kind: 'jendela-bulat' })], room)).toHaveLength(1);
  });
});
