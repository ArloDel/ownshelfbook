import type { Hole } from '../../domain/openings';

/** Holes that reach the floor (doors, or a window at elevation 0) cut a notch in the outline. */
export const isNotch = (h: Hole): boolean => h.door || h.y0 <= 0;

const byStart = (holes: Hole[]) => holes.filter(isNotch).sort((a, b) => a.a0 - b.a0);

/** Outer contour of a wall, counter-clockwise (u = along the wall in cm, v = height). Doors notch the floor edge. */
export function wallOutline(length: number, height: number, ext: number, holes: Hole[]): [number, number][] {
  const lo = -length / 2 - ext;
  const hi = length / 2 + ext;
  const pts: [number, number][] = [[lo, 0]];
  const push = (p: [number, number]) => {
    const last = pts[pts.length - 1];
    if (last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
  };
  for (const h of byStart(holes)) {
    push([h.a0, 0]);
    push([h.a0, h.y1]);
    push([h.a1, h.y1]);
    push([h.a1, 0]);
  }
  push([hi, 0]);
  push([hi, height]);
  push([lo, height]);
  return pts;
}

/** The parts of the wall foot not covered by a door. */
export function baseboardSpans(length: number, holes: Hole[]): [number, number][] {
  const spans: [number, number][] = [];
  let from = -length / 2;
  for (const h of byStart(holes)) {
    if (h.a0 > from) spans.push([from, h.a0]);
    from = Math.max(from, h.a1);
  }
  if (from < length / 2) spans.push([from, length / 2]);
  return spans;
}
