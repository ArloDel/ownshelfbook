import { litShelves, spotFor } from '../../src/ui/scene/ShelfSpots';

test('a spotlight hangs above and in front of its shelf and points at it', () => {
  // 100 cm tall, 30 cm deep, turned a quarter: its front faces +x.
  const shelf = { position: { x: 200, z: 0 }, elevationCm: 0, rotationY: 90 };
  const { position, target } = spotFor(shelf, { height: 100, depth: 30 });
  expect(target.x).toBeCloseTo(2);
  expect(target.z).toBeCloseTo(0);
  expect(position.y).toBeGreaterThan(1);
  expect(position.x).toBeGreaterThan(target.x);
  expect(position.z).toBeCloseTo(0);
});

test('only shelves holding at least one book get a spotlight', () => {
  const shelves = [{ id: 'isi' }, { id: 'kosong' }, { id: 'juga-isi' }];
  const books = [
    { placement: { shelfId: 'isi' } },
    { placement: null },
    { placement: { shelfId: 'juga-isi' } },
    { placement: { shelfId: 'isi' } },
  ];
  expect(litShelves(shelves, books).map((s) => s.id)).toEqual(['isi', 'juga-isi']);
});
