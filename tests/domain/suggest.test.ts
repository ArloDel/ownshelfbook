import { createBook } from '../../src/domain/books';
import { placeBooks } from '../../src/domain/placement';
import { createShelf } from '../../src/domain/shelves';
import { suggestSlots } from '../../src/domain/suggest';
import type { Book } from '../../src/domain/types';

const vol = (series: string, volume: number, thicknessCm = 2): Book =>
  createBook({ title: series, series, volume, type: 'komik', thicknessCm });
const where = (s: { row: number; col: number; layer: string }) => `T${s.row + 1}K${s.col + 1} ${s.layer}`;

test('a slot already holding the same series comes first', () => {
  // Rak dinding: two 100 cm slots, one layer.
  const shelf = createShelf('dinding', 'R');
  const owned = [vol('Naruto', 1), vol('Naruto', 2)];
  let books = [...owned, vol('Naruto', 3), vol('Naruto', 4)];
  books = placeBooks(books, owned.map((b) => b.id), { shelfId: shelf.id, row: 1, col: 0 });
  const ids = books.slice(2).map((b) => b.id);
  const s = suggestSlots(books, [shelf], ids);
  expect(where(s[0])).toBe('T2K1 depan');
  expect(s[0].sameSeries).toBe(true);
  expect(where(s[1])).toBe('T1K1 depan');
});

test('without the same series an empty slot comes before a partly used one', () => {
  const shelf = createShelf('dinding', 'R');
  const other = vol('Bleach', 1);
  let books = [other, vol('Naruto', 1)];
  books = placeBooks(books, [other.id], { shelfId: shelf.id, row: 0, col: 0 });
  const s = suggestSlots(books, [shelf], [books[1].id]);
  expect(s.map(where)).toEqual(['T2K1 depan', 'T1K1 depan']);
  expect(s.every((x) => !x.sameSeries)).toBe(true);
});

test('only slots where every picked book fits, by width and height', () => {
  const shelf = createShelf('dinding', 'R');
  // 99 cm already used in the first slot: two 2 cm books do not fit there.
  const filler = Array.from({ length: 33 }, (_, i) => createBook({ title: `F${i}`, type: 'buku', thicknessCm: 3 }));
  let books = [...filler, vol('Naruto', 1), vol('Naruto', 2)];
  books = placeBooks(books, filler.map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 });
  expect(suggestSlots(books, [shelf], books.slice(33).map((b) => b.id)).map(where)).toEqual(['T2K1 depan']);
  // Rak dinding rows are 25 cm: a 30 cm book fits nowhere.
  const tall = createBook({ title: 'Atlas', type: 'buku', heightCm: 30 });
  expect(suggestSlots([tall], [shelf], [tall.id])).toEqual([]);
});

test('a deep shelf also offers its back layers, back before front', () => {
  const shelf = createShelf('kubus', 'K');
  const b = vol('Naruto', 1);
  const s = suggestSlots([b], [shelf], [b.id]);
  expect(s.map(where).slice(0, 2)).toEqual(['T1K1 belakang', 'T1K1 depan']);
});

test('at most three suggestions by default, and none for an empty pick', () => {
  const shelf = createShelf('kubus', 'K');
  const b = vol('Naruto', 1);
  expect(suggestSlots([b], [shelf], [b.id])).toHaveLength(3);
  expect(suggestSlots([b], [shelf], [])).toEqual([]);
});

test('picked books already on the shelf do not count twice', () => {
  const shelf = createShelf('dinding', 'R');
  const big = Array.from({ length: 30 }, (_, i) => createBook({ title: `B${i}`, type: 'buku', thicknessCm: 3 }));
  let books = big;
  books = placeBooks(books, big.map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 });
  // Moving the same 90 cm into its own slot again would still fit.
  const s = suggestSlots(books, [shelf], big.map((b) => b.id));
  expect(s.map(where)).toContain('T1K1 depan');
});
