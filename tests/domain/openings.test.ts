import { describe, expect, it } from 'vitest';
import { alongFromFloor, createOpening, OPENING_PRESETS, sanitizeOpening } from '../../src/domain/openings';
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
