import { createBook, createSeriesBooks } from '../../src/domain/books';
import { groupBooks, missingVolumes, seriesCards, volumeRanges, wishlistText } from '../../src/domain/series';

test('gaps between owned volumes are missing', () => {
  expect(missingVolumes([1, 2, 4, 5])).toEqual([3]);
  expect(missingVolumes([2, 6])).toEqual([1, 3, 4, 5]);
});

test('volumes after the last owned one count up to the last published', () => {
  expect(missingVolumes([1, 2, 3], 6)).toEqual([4, 5, 6]);
  // A last published below what is owned changes nothing.
  expect(missingVolumes([1, 2, 3], 2)).toEqual([]);
});

test('duplicates, unnumbered and non-whole volumes are ignored', () => {
  expect(missingVolumes([1, 1, undefined, 3, 2.5])).toEqual([2]);
});

test('a group without numbered volumes has nothing missing', () => {
  expect(missingVolumes([undefined])).toEqual([]);
  expect(missingVolumes([], 5)).toEqual([]);
});

test('volumes 0 and below are not counted', () => {
  expect(missingVolumes([0, 2])).toEqual([1]);
});

test('ranges are written short', () => {
  expect(volumeRanges([3])).toBe('3');
  expect(volumeRanges([3, 7, 8, 9])).toBe('3, 7–9');
  expect(volumeRanges([1, 2, 4, 5, 6, 10])).toBe('1–2, 4–6, 10');
  expect(volumeRanges([])).toBe('');
});

test('one card per series, sorted by name, with count and first color', () => {
  const naruto = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const bleach = createSeriesBooks({ series: 'Bleach', type: 'komik', from: 1, to: 2 });
  const cards = seriesCards([...naruto, ...bleach], {}, {});
  expect(cards.map((c) => [c.name, c.count])).toEqual([
    ['Bleach', 2],
    ['Naruto', 3],
  ]);
  expect(cards[1].color).toBe(naruto[0].color);
  expect(cards[1].coverBookId).toBeUndefined();
});

test('a mixed series sits once, under its most common type; a tie is komik', () => {
  const [a, b] = createSeriesBooks({ series: 'X', type: 'komik', from: 1, to: 2 });
  const c = createBook({ title: 'X', series: 'X', volume: 3, type: 'buku' });
  expect(seriesCards([a, b, c], {}, {}).map((k) => [k.name, k.type])).toEqual([['X', 'komik']]);
  const d = createBook({ title: 'Y', series: 'Y', volume: 1, type: 'buku' });
  const e = createBook({ title: 'Y', series: 'Y', volume: 2, type: 'komik' });
  expect(seriesCards([d, e], {}, {})[0].type).toBe('komik');
});

test('the cover is the lowest volume that has a front image', () => {
  const vols = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const fronts = { [vols[2].id]: 'data:3', [vols[1].id]: 'data:2' };
  expect(seriesCards(vols, fronts, {})[0].coverBookId).toBe(vols[1].id);
});

test('a single book is its own card, named by title, nothing missing', () => {
  const book = createBook({ title: 'Laskar Pelangi', type: 'buku' });
  expect(seriesCards([book], {}, {})).toEqual([
    { name: 'Laskar Pelangi', count: 1, type: 'buku', coverBookId: undefined, color: book.color, missing: 0 },
  ]);
});

test('missing counts gaps and volumes up to the last published, not unnumbered books', () => {
  const vols = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 4 }).filter((b) => b.volume !== 2);
  const extra = createBook({ title: 'Naruto Artbook', series: 'Naruto', type: 'komik' });
  expect(seriesCards([...vols, extra], {}, {})[0].missing).toBe(1);
  expect(seriesCards([...vols, extra], {}, { Naruto: 6 })[0].missing).toBe(3);
});

test('a volume number past 9999 (an ISBN typed as volume) is not counted', () => {
  expect(missingVolumes([1, 3, 10000])).toEqual([2]);
  expect(missingVolumes([9786020000000])).toEqual([]);
});

test('books added out of order are put in volume order, also for the cover', () => {
  const [v1, v2, v3] = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  expect(groupBooks([v3, v1, v2])).toEqual([['Naruto', [v1, v2, v3]]]);
  expect(seriesCards([v3, v1, v2], { [v3.id]: 'data:3', [v2.id]: 'data:2' }, {})[0].coverBookId).toBe(v2.id);
});

test('the wishlist lists every series with gaps, one line each, by name', () => {
  const naruto = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 8 }).filter((b) => ![3, 5, 6].includes(b.volume!));
  const bleach = createSeriesBooks({ series: 'Bleach', type: 'komik', from: 1, to: 2 });
  const full = createSeriesBooks({ series: 'One Piece', type: 'komik', from: 1, to: 2 });
  const single = createBook({ title: 'Laskar Pelangi', type: 'buku' });
  expect(wishlistText([...naruto, ...bleach, ...full, single], { Bleach: 4, Naruto: 7 })).toBe('Bleach: 3–4\nNaruto: 3, 5–6');
});

test('a collection without gaps has an empty wishlist', () => {
  expect(wishlistText(createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 3 }), {})).toBe('');
});
