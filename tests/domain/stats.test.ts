import { createBook } from '../../src/domain/books';
import { placeBooks } from '../../src/domain/placement';
import { createShelf } from '../../src/domain/shelves';
import { collectionStats, shelfStats } from '../../src/domain/stats';
import type { Book } from '../../src/domain/types';

const komik = (volume: number, thicknessCm = 1.5): Book =>
  createBook({ title: 'Naruto', series: 'Naruto', volume, type: 'komik', thicknessCm });
const buku = (title: string, thicknessCm = 3): Book => createBook({ title, type: 'buku', thicknessCm });

test('collection totals count books by type, series, unplaced and total thickness', () => {
  const shelf = createShelf('dinding', 'R');
  let books = [komik(1), komik(2), buku('A'), buku('B', 2.5)];
  books = placeBooks(books, [books[0].id], { shelfId: shelf.id, row: 0, col: 0 });
  expect(collectionStats(books)).toEqual({ total: 4, komik: 2, buku: 2, series: 1, unplaced: 3, thicknessCm: 8.5 });
});

test('an empty collection is all zeros', () => {
  expect(collectionStats([])).toEqual({ total: 0, komik: 0, buku: 0, series: 0, unplaced: 0, thicknessCm: 0 });
});

test('a single-layer shelf: used and free width, and how many more books fit', () => {
  // Rak dinding: 2 rows of one 100 cm slot, too shallow for a back layer.
  const shelf = createShelf('dinding', 'R');
  let books = [komik(1, 2), komik(2, 2), komik(3, 2)];
  books = placeBooks(books, books.map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 });
  expect(shelfStats(books, shelf)).toEqual({ books: 3, usedCm: 6, capacityCm: 200, freeCm: 194, fitsMore: 97 });
});

test('fits more counts per slot: leftovers in two slots do not add up to an extra book', () => {
  const shelf = createShelf('dinding', 'R');
  // 16 books of 6 cm in each 100 cm slot leave 4 cm twice: 8 cm in all, but no 6 cm book fits anywhere.
  let books = Array.from({ length: 32 }, (_, i) => buku(`B${i}`, 6));
  books = placeBooks(books, books.slice(0, 16).map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 });
  books = placeBooks(books, books.slice(16).map((b) => b.id), { shelfId: shelf.id, row: 1, col: 0 });
  const s = shelfStats(books, shelf);
  expect(s.freeCm).toBe(8);
  expect(s.fitsMore).toBe(0);
});

test('a deep shelf counts the back layer too', () => {
  // Rak kubus: 16 slots of 33 cm, deep enough for two layers.
  const shelf = createShelf('kubus', 'R');
  let books = [komik(1, 3), komik(2, 3)];
  books = placeBooks(books, [books[0].id], { shelfId: shelf.id, row: 0, col: 0 }, 'belakang');
  const s = shelfStats(books, shelf);
  expect(s.capacityCm).toBe(16 * 33 * 2);
  expect(s.usedCm).toBe(3);
  expect(s.books).toBe(1);
});

test('an overfull slot has no free width and never a negative count', () => {
  const shelf = createShelf('dinding', 'R');
  let books = [buku('A', 30), buku('B', 30), buku('C', 30), buku('D', 30)];
  books = placeBooks(books, books.map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 });
  const s = shelfStats(books, shelf);
  expect(s.usedCm).toBe(120);
  expect(s.freeCm).toBe(100);
  expect(s.fitsMore).toBe(3);
});

test('an empty shelf estimates with the average of the whole collection, or a comic when there are no books', () => {
  const shelf = createShelf('dinding', 'R');
  expect(shelfStats([buku('A', 4)], shelf).fitsMore).toBe(50);
  // No books at all: a default comic is 1.5 cm → 66 per 100 cm slot.
  expect(shelfStats([], shelf).fitsMore).toBe(132);
});
