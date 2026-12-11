import { createShelf } from '../../src/domain/shelves';
import { slotLamps } from '../../src/ui/scene/ShelfSpots';

const placed = (shelfId: string, row: number, col: number) => ({ placement: { shelfId, row, col } });

test('a lamp hangs in every slot that holds a book, and only there', () => {
  const shelf = { ...createShelf('kubus', 'K'), id: 'k' };
  const books = [placed('k', 0, 0), placed('k', 0, 0), placed('k', 2, 3), placed('lain', 1, 1), { placement: null }];
  expect(slotLamps(shelf, books).map((l) => l.key)).toEqual(['0-0', '2-3']);
});

test('a lamp sits just under the top of its slot, at the front, and shines down on the books', () => {
  // kubus: 2 cm boards, 33 cm slots, 35 cm deep; slot 0-0 spans 2..35 cm up, left edge at -69 cm.
  const shelf = { ...createShelf('kubus', 'K'), id: 'k', position: { x: 100, z: 0 } };
  const [lamp] = slotLamps(shelf, [placed('k', 0, 0)]);
  expect(lamp.position.y).toBeGreaterThan(0.3);
  expect(lamp.position.y).toBeLessThan(0.35);
  expect(lamp.position.x).toBeCloseTo(1 - 0.525);
  expect(lamp.position.z).toBeGreaterThan(0.1);
  expect(lamp.target.y).toBeLessThan(lamp.position.y);
  expect(lamp.target.x).toBeCloseTo(lamp.position.x);
});

test('the beam stays inside its own slot: no wider than the slot, no deeper than its floor', () => {
  // Boards cast no shadow here, so the cone itself has to stop at the slot's sides and floor.
  const shelf = { ...createShelf('kubus', 'K'), id: 'k' };
  const [lamp] = slotLamps(shelf, [placed('k', 1, 1)]);
  const dropCm = lamp.position.y * 100 - (2 + 33 + 2); // down to the floor of row 1
  expect(Math.tan(lamp.angle) * dropCm).toBeLessThanOrEqual(33 / 2);
  // three.js fades a light with distance d by (1 - (d / distance)^4)^2: bright on its own floor,
  // nearly gone at the tops of 24 cm books in the slot below (2 cm board + 9 cm gap further down).
  const fade = (dCm: number) => Math.max(0, 1 - (dCm / (lamp.distance * 100)) ** 4) ** 2;
  expect(fade(dropCm)).toBeGreaterThan(0.4);
  expect(fade(dropCm + 2 + 9)).toBeLessThan(0.1);
});
