import { checkBookSize, createBook, createSeriesBooks, seriesColor } from '../../src/domain/books';

test('createBook komik uses komik defaults', () => {
  const b = createBook({ title: 'Naruto', type: 'komik', series: 'Naruto', volume: 3 });
  expect(b).toMatchObject({ title: 'Naruto', volume: 3, thicknessCm: 1.5, heightCm: 18, placement: null });
  expect(b.id).toBeTruthy();
});

test('createBook buku uses buku defaults', () => {
  expect(createBook({ title: 'Laskar Pelangi', type: 'buku' })).toMatchObject({ thicknessCm: 3, heightCm: 21 });
});

test('createBook rejects blank title', () => {
  expect(() => createBook({ title: '  ', type: 'buku' })).toThrow('Judul wajib diisi');
});

test('seriesColor is deterministic and hex', () => {
  expect(seriesColor('Naruto')).toBe(seriesColor('Naruto'));
  expect(seriesColor('Naruto')).toMatch(/^#[0-9a-f]{6}$/);
});

test('books of the same series share default color', () => {
  expect(createBook({ title: 'A', type: 'komik', series: 'One Piece' }).color)
    .toBe(createBook({ title: 'B', type: 'komik', series: 'One Piece' }).color);
});

describe('createSeriesBooks', () => {
  test('creates volumes from..to inclusive', () => {
    const books = createSeriesBooks({ series: 'Naruto', type: 'komik', from: 1, to: 72 });
    expect(books).toHaveLength(72);
    expect(books[0].volume).toBe(1);
    expect(books[71].volume).toBe(72);
    expect(books[0].title).toBe('Naruto');
    expect(new Set(books.map((b) => b.id)).size).toBe(72);
  });

  test.each([
    [{ from: 5, to: 1 }],
    [{ from: 0, to: 3 }],
    [{ from: 1.5, to: 3 }],
    [{ from: 1, to: 501 }],
  ])('rejects bad range %o', (r) => {
    expect(() => createSeriesBooks({ series: 'X', type: 'komik', ...r })).toThrow();
  });

  test('rejects blank series', () => {
    expect(() => createSeriesBooks({ series: '', type: 'komik', from: 1, to: 2 })).toThrow();
  });
});

test('createBook takes a custom thickness, rounded to 0.1 cm', () => {
  expect(createBook({ title: 'Tebal', type: 'buku', thicknessCm: 4.56 })).toMatchObject({ thicknessCm: 4.6, heightCm: 21 });
});

test('createBook rejects a thickness outside the allowed range', () => {
  expect(() => createBook({ title: 'X', type: 'komik', thicknessCm: 0 })).toThrow('Tebal harus antara 0,1 dan 30 cm');
  expect(() => createBook({ title: 'X', type: 'komik', thicknessCm: 31 })).toThrow('Tebal harus antara 0,1 dan 30 cm');
  expect(() => createBook({ title: 'X', type: 'komik', thicknessCm: NaN })).toThrow('Tebal harus antara 0,1 dan 30 cm');
});

test('createSeriesBooks gives every volume the custom thickness', () => {
  const books = createSeriesBooks({ series: 'One Piece', type: 'komik', from: 1, to: 3, thicknessCm: 1.8 });
  expect(books.map((b) => b.thicknessCm)).toEqual([1.8, 1.8, 1.8]);
});

test('createBook takes a custom height, rounded to 0.1 cm', () => {
  expect(createBook({ title: 'Tinggi', type: 'komik', heightCm: 19.26 })).toMatchObject({ heightCm: 19.3, thicknessCm: 1.5 });
});

test('createBook rejects a height outside 5–60 cm', () => {
  for (const h of [4.9, 61, NaN]) {
    expect(() => createBook({ title: 'X', type: 'buku', heightCm: h })).toThrow('Tinggi harus antara 5 dan 60 cm');
  }
});

test('createSeriesBooks gives every volume the custom height', () => {
  const books = createSeriesBooks({ series: 'Berserk', type: 'komik', from: 1, to: 3, heightCm: 25.7 });
  expect(books.map((b) => b.heightCm)).toEqual([25.7, 25.7, 25.7]);
});

test('checkBookSize accepts sizes in range and names the first one out of range', () => {
  expect(() => checkBookSize({ thicknessCm: 2, heightCm: 20 })).not.toThrow();
  expect(() => checkBookSize({ thicknessCm: 0, heightCm: 20 })).toThrow('Tebal harus antara 0,1 dan 30 cm');
  expect(() => checkBookSize({ thicknessCm: 2, heightCm: 70 })).toThrow('Tinggi harus antara 5 dan 60 cm');
});

describe('ISBN on a book', () => {
  test('a new book keeps its ISBN as ISBN-13', () => {
    expect(createBook({ title: 'Claymore', type: 'komik', isbn: '1-4215-0620-3' }).isbn).toBe('9781421506203');
  });

  test('an empty ISBN is left out, an invalid one is refused', () => {
    expect(createBook({ title: 'A', type: 'buku', isbn: '  ' }).isbn).toBeUndefined();
    expect(() => createBook({ title: 'A', type: 'buku', isbn: '123' })).toThrow('ISBN tidak valid');
  });
});

test('a series batch cannot go past volume 9999', () => {
  expect(createSeriesBooks({ series: 'X', type: 'komik', from: 9999, to: 9999 })).toHaveLength(1);
  expect(() => createSeriesBooks({ series: 'X', type: 'komik', from: 10000, to: 10000 })).toThrow('Nomor volume maksimal 9999');
});
