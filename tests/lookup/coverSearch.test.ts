import { createBook } from '../../src/domain/books';
import { findCover, LOOKUP_BUSY, titleMatches } from '../../src/lookup/coverSearch';
import { LOOKUP_OFFLINE } from '../../src/lookup/isbnLookup';

// Titles as Open Library really gives them.
test.each([
  ['Naruto 45', 'Naruto', 45],
  ['Naruto 01', 'Naruto', 1],
  ['ONE PIECE 61', 'One Piece', 61],
  ['Attack on Titan, Vol. 15', 'Attack on Titan', 15],
  ['Naruto, Vol. 45: Battlefield, Konoha', 'Naruto', 45],
  ['Bleach―ブリーチ― 20', 'Bleach', 20],
  ['Detective Conan nº 40', 'Detective Conan', 40],
  ['Détective Conan - Tome 40', 'Detective Conan', 40],
  ['名探偵コナン 40', '名探偵コナン', 40],
  ['Laskar Pelangi', 'laskar pelangi', undefined],
])('%s is %s %s', (found, name, volume) => {
  expect(titleMatches(found, name, volume)).toBe(true);
});

test.each([
  ['Bleach #19-20', 'Bleach', 20],
  ['Bleach #20', 'Bleach', 20],
  ['Naruto 43-45', 'Naruto', 45],
  ['Naruto 45-46', 'Naruto', 45],
  ['Bleach EXTREME 20', 'Bleach', 20],
  ['Attack on Titan Omnibus 5 (Vol. 13-15)', 'Attack on Titan', 15],
  ['Attack on Titan Before the fall Vol.15', 'Attack on Titan', 15],
  ['Harry Potter (series) 1-7', 'Harry Potter', 1],
  ['Naruto 外伝 1', 'Naruto', 1],
  ['Naruto 145', 'Naruto', 45],
  ['Boruto 45', 'Naruto', 45],
  ['Laskar Pelangi 2', 'Laskar Pelangi', undefined],
  ['Anything', '!!!', undefined],
])('%s is not %s %s', (found, name, volume) => {
  expect(titleMatches(found, name, volume)).toBe(false);
});

function answering(docs: unknown[], status = 200) {
  const asked: string[] = [];
  const f = (async (url: string) => {
    asked.push(url);
    if (url.includes('/search.json')) return { ok: status < 400, status, json: async () => ({ docs }) };
    return { ok: false, status: 404, json: async () => null };
  }) as unknown as typeof fetch;
  return { f, asked };
}

const naruto = (extra = {}) => createBook({ title: 'Naruto', series: 'Naruto', volume: 45, type: 'komik', ...extra });
const cover = (id: number) => `https://covers.openlibrary.org/b/id/${id}-L.jpg`;

test('a volume takes the first matching title that has a cover', async () => {
  const { f, asked } = answering([{ title: 'Naruto #43-45', cover_i: 1 }, { title: 'Naruto, Vol. 45' }, { title: 'Naruto 45', cover_i: 3 }]);
  expect(await findCover(naruto(), f)).toBe(cover(3));
  expect(asked).toHaveLength(1);
  expect(new URL(asked[0]).searchParams.get('title')).toBe('Naruto 45');
});

test('an omnibus named in the subtitle is skipped', async () => {
  const { f } = answering([{ title: 'Naruto 45', subtitle: '3-in-1 Edition', cover_i: 1 }]);
  expect(await findCover(naruto(), f)).toBeNull();
});

test('the ISBN of the book goes first; without a cover there the title is tried', async () => {
  const { f, asked } = answering([{ title: 'Naruto 45', cover_i: 3 }]);
  expect(await findCover(naruto({ isbn: '9781421506203' }), f)).toBe(cover(3));
  expect(asked[0]).toContain('/isbn/9781421506203.json');

  const byIsbn = (async () => ({ ok: true, status: 200, json: async () => ({ title: 'Naruto, Vol. 45', covers: [7] }) })) as unknown as typeof fetch;
  expect(await findCover(naruto({ isbn: '9781421506203' }), byIsbn)).toBe(cover(7));
});

test('a book without a volume needs its author to match', async () => {
  const docs = [
    { title: 'Bumi', author_name: ['Someone Else'], cover_i: 1 },
    { title: 'Bumi', author_name: ['Tere Liye'], cover_i: 2 },
  ];
  expect(await findCover(createBook({ title: 'Bumi', type: 'buku', author: 'Tere Liye' }), answering(docs).f)).toBe(cover(2));
  expect(await findCover(createBook({ title: 'Bumi', type: 'buku', author: 'Orang Lain' }), answering(docs).f)).toBeNull();
});

test('without an author, a book without a volume is only taken when there is one match', async () => {
  const bumi = createBook({ title: 'Bumi', type: 'buku' });
  expect(await findCover(bumi, answering([{ title: 'Bumi', cover_i: 1 }, { title: 'Bumi', cover_i: 2 }]).f)).toBeNull();
  expect(await findCover(bumi, answering([{ title: 'Bumi', cover_i: 1 }, { title: 'Bumi Manusia', cover_i: 2 }]).f)).toBe(cover(1));
});

test('an unnumbered book inside a series is searched by its own title', async () => {
  const { f, asked } = answering([{ title: 'Naruto Artbook', cover_i: 5 }]);
  expect(await findCover(createBook({ title: 'Naruto Artbook', series: 'Naruto', type: 'komik' }), f)).toBe(cover(5));
  expect(new URL(asked[0]).searchParams.get('title')).toBe('Naruto Artbook');
});

test('a busy service and no connection are errors, not "not found"', async () => {
  await expect(findCover(naruto(), answering([], 429).f)).rejects.toThrow(LOOKUP_BUSY);
  const down = (async () => {
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;
  await expect(findCover(naruto(), down)).rejects.toThrow(LOOKUP_OFFLINE);
});
