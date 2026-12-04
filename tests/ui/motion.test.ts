import { bookView, focusDuration } from '../../src/ui/scene/CameraFocus';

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
