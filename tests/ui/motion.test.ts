import { createShelf } from '../../src/domain/shelves';
import { bookView, focusDuration, slotView } from '../../src/ui/scene/CameraFocus';

test('camera flies normally and jumps when the user asks for less motion', () => {
  expect(focusDuration(false)).toBeCloseTo(0.7);
  expect(focusDuration(true)).toBe(0);
});

test('the camera looks at the book itself, from close in front of it', () => {
  const shelf = { position: { x: 100, z: 0 }, elevationCm: 0, rotationY: 90 };
  const { target, position } = bookView(shelf, [0, 50, 10]);
  // Turned a quarter, the shelf's front (+z) faces +x.
  expect(target.x).toBeCloseTo(1.1);
  expect(target.y).toBeCloseTo(0.5);
  expect(target.z).toBeCloseTo(0);
  expect(position.distanceTo(target)).toBeCloseTo(0.6);
  expect(position.x).toBeGreaterThan(target.x);
});

test('focusing on a selected slot looks at its middle from close in front, with all of it in view', () => {
  // kubus: 2 cm boards, 33 cm slots; slot 1-2 is the third column, second row.
  const shelf = { ...createShelf('kubus', 'K'), position: { x: 0, z: 0 } };
  const { target, position } = slotView(shelf, 1, 2);
  expect(target.x).toBeCloseTo((-69 + 2 * 35 + 16.5) / 100);
  expect(target.y).toBeCloseTo((2 + 35 + 16.5) / 100);
  expect(position.z).toBeGreaterThan(target.z);
  const distance = position.distanceTo(target);
  // Much closer than the whole shelf (at least 1.1 m away), yet the 33 cm slot fits a 50° view.
  expect(distance).toBeLessThan(0.7);
  expect(2 * distance * Math.tan((25 * Math.PI) / 180)).toBeGreaterThan(0.33);
});

test('on a narrow, upright screen the camera steps back so the whole slot width still fits', () => {
  const shelf = { ...createShelf('rak-buku', 'R'), position: { x: 0, z: 0 } };
  // rak-buku: 76 cm wide, 33 cm tall slots.
  const wide = slotView(shelf, 0, 0, 16 / 9);
  const narrow = slotView(shelf, 0, 0, 9 / 16);
  const d = narrow.position.distanceTo(narrow.target);
  expect(d).toBeGreaterThan(wide.position.distanceTo(wide.target));
  expect(2 * d * Math.tan((25 * Math.PI) / 180) * (9 / 16)).toBeGreaterThan(0.76);
});
