import { describe, expect, it } from 'vitest';
import { baseboardSpans, wallOutline } from '../../src/ui/scene/wallShape';
import type { Hole } from '../../src/domain/openings';

const hole = (o: Partial<Hole>): Hole => ({ id: 'x', round: false, door: true, a0: -45, a1: 45, y0: 0, y1: 210, ...o });

describe('wallOutline', () => {
  it('is the four corners without holes', () => {
    expect(wallOutline(500, 260, 4, [])).toEqual([[-254, 0], [254, 0], [254, 260], [-254, 260]]);
  });
  it('notches the floor edge for a door', () => {
    expect(wallOutline(500, 260, 4, [hole({})])).toEqual([
      [-254, 0], [-45, 0], [-45, 210], [45, 210], [45, 0], [254, 0], [254, 260], [-254, 260],
    ]);
  });
  it('ignores window holes', () => {
    expect(wallOutline(500, 260, 4, [hole({ door: false, y0: 90, y1: 210 })])).toHaveLength(4);
  });
  it('notches the floor for a window at elevation 0', () => {
    expect(wallOutline(500, 260, 4, [hole({ door: false, y0: 0, y1: 120 })])).toHaveLength(8);
  });
  it('does not repeat a point when a door touches the corner', () => {
    const o = wallOutline(500, 260, 0, [hole({ a0: -250, a1: -160 })]);
    expect(o).toEqual([[-250, 0], [-250, 210], [-160, 210], [-160, 0], [250, 0], [250, 260], [-250, 260]]);
  });
});

describe('baseboardSpans', () => {
  it('splits around a door', () => {
    expect(baseboardSpans(500, [hole({})])).toEqual([[-250, -45], [45, 250]]);
  });
  it('leaves no empty span for a door at the corner', () => {
    expect(baseboardSpans(500, [hole({ a0: -250, a1: -160 })])).toEqual([[-160, 250]]);
  });
  it('ignores windows', () => {
    expect(baseboardSpans(500, [hole({ door: false, y0: 90 })])).toEqual([[-250, 250]]);
  });
});
