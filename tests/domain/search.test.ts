import { createBook, createSeriesBooks } from '../../src/domain/books';
import { matchesGroup, searchBooks, searchSeries } from '../../src/domain/search';

const books = [
  ...createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 72 }),
  ...createSeriesBooks({ series: 'One Piece', type: 'komik', from: 1, to: 3, author: 'Eiichiro Oda' }),
  createBook({ title: 'Laskar Pelangi', type: 'buku', author: 'Andrea Hirata' }),
];

test('trailing number matches the volume first', () => {
  expect(searchBooks(books, 'naruto 34')[0].volume).toBe(34);
});

test('case-insensitive match on series', () => {
  expect(searchBooks(books, 'PIECE')).toHaveLength(3);
});

test('matches author', () => {
  expect(searchBooks(books, 'hirata')[0].title).toBe('Laskar Pelangi');
});

test('empty query returns nothing', () => {
  expect(searchBooks(books, '   ')).toEqual([]);
});

test('limit caps results', () => {
  expect(searchBooks(books, 'naruto')).toHaveLength(20);
  expect(searchBooks(books, 'naruto', 5)).toHaveLength(5);
});

test('matchesGroup: blank query matches everything', () => {
  expect(matchesGroup('Naruto', [], '  ')).toBe(true);
});

test('matchesGroup: by group name, title or author', () => {
  const op = books.filter((b) => b.series === 'One Piece');
  expect(matchesGroup('One Piece', op, 'piece')).toBe(true);
  expect(matchesGroup('One Piece', op, 'ODA')).toBe(true);
  expect(matchesGroup('One Piece', op, 'naruto')).toBe(false);
});

test('searchSeries returns series with counts', () => {
  expect(searchSeries(books, 'o')).toEqual([
    { name: 'Naruto', count: 72 },
    { name: 'One Piece', count: 3 },
  ]);
});

test('searchSeries skips books without a series', () => {
  expect(searchSeries(books, 'laskar')).toEqual([]);
});

test('searchSeries is empty for a volume query', () => {
  expect(searchSeries(books, 'naruto 34')).toEqual([]);
});

test('searchSeries caps at the limit', () => {
  expect(searchSeries(books, 'o', 1)).toHaveLength(1);
});
