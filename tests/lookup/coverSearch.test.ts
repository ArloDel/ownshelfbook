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
  expect(await findCover(naruto(), f, 0)).toBe(cover(3));
  expect(asked).toHaveLength(1);
  expect(new URL(asked[0]).searchParams.get('title')).toBe('Naruto 45');
});

test('an omnibus named in the subtitle is skipped', async () => {
  const { f } = answering([{ title: 'Naruto 45', subtitle: '3-in-1 Edition', cover_i: 1 }]);
  expect(await findCover(naruto(), f, 0)).toBeNull();
});

test('the ISBN of the book goes first; without a cover there the title is tried', async () => {
  const { f, asked } = answering([{ title: 'Naruto 45', cover_i: 3 }]);
  expect(await findCover(naruto({ isbn: '9781421506203' }), f, 0)).toBe(cover(3));
  expect(asked[0]).toContain('/isbn/9781421506203.json');

  const byIsbn = (async () => ({ ok: true, status: 200, json: async () => ({ title: 'Naruto, Vol. 45', covers: [7] }) })) as unknown as typeof fetch;
  expect(await findCover(naruto({ isbn: '9781421506203' }), byIsbn, 0)).toBe(cover(7));
});

test('a book without a volume needs its author to match', async () => {
  const docs = [
    { title: 'Bumi', author_name: ['Someone Else'], cover_i: 1 },
    { title: 'Bumi', author_name: ['Tere Liye'], cover_i: 2 },
  ];
  expect(await findCover(createBook({ title: 'Bumi', type: 'buku', author: 'Tere Liye' }), answering(docs).f, 0)).toBe(cover(2));
  expect(await findCover(createBook({ title: 'Bumi', type: 'buku', author: 'Orang Lain' }), answering(docs).f, 0)).toBeNull();
});

test('without an author, a book without a volume is only taken when there is one match', async () => {
  const bumi = createBook({ title: 'Bumi', type: 'buku' });
  expect(await findCover(bumi, answering([{ title: 'Bumi', cover_i: 1 }, { title: 'Bumi', cover_i: 2 }]).f, 0)).toBeNull();
  expect(await findCover(bumi, answering([{ title: 'Bumi', cover_i: 1 }, { title: 'Bumi Manusia', cover_i: 2 }]).f, 0)).toBe(cover(1));
});

test('an unnumbered book inside a series is searched by its own title', async () => {
  const { f, asked } = answering([{ title: 'Naruto Artbook', cover_i: 5 }]);
  expect(await findCover(createBook({ title: 'Naruto Artbook', series: 'Naruto', type: 'komik' }), f, 0)).toBe(cover(5));
  expect(new URL(asked[0]).searchParams.get('title')).toBe('Naruto Artbook');
});

test('a busy service and no connection are errors, not "not found"', async () => {
  await expect(findCover(naruto(), answering([], 429).f, 0)).rejects.toThrow(LOOKUP_BUSY);
  const down = (async () => {
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;
  await expect(findCover(naruto(), down, 0)).rejects.toThrow(LOOKUP_OFFLINE);
});

describe('a series that Open Library names partly in the subtitle', () => {
  const name = '20th Century Boys Perfect Edition';
  const boys = (volume: number, series = name) => createBook({ title: series, series, volume, type: 'komik' });
  const doc = (volume: number, work: number, edition?: number) => ({
    title: '20th Century Boys',
    subtitle: `The Perfect Edition, Vol. ${volume}`,
    cover_i: work,
    editions: { docs: edition ? [{ title: '20th Century Boys', subtitle: `The Perfect Edition, Vol. ${volume}`, cover_i: edition }] : [] },
  });

  /** The title search knows nothing, the wide search (`q`) does: as Open Library answers. */
  function wide(docs: unknown[]) {
    const asked: URLSearchParams[] = [];
    const f = (async (url: string) => {
      const params = new URL(url).searchParams;
      asked.push(params);
      return { ok: true, status: 200, json: async () => ({ docs: params.has('q') ? docs : [] }) };
    }) as unknown as typeof fetch;
    return { f, asked };
  }

  test('is found by the wide search when the title search finds nothing', async () => {
    const { f, asked } = wide([doc(1, 10521307)]);
    expect(await findCover(boys(1), f, 0)).toBe(cover(10521307));
    expect(asked.map((p) => p.get('title') ?? p.get('q'))).toEqual([`${name} 1`, `${name} 01`, `${name} vol 1`]);
    // Open Library leaves the editions out unless the key is asked for too.
    expect(asked[0].get('fields')!.split(',')).toEqual(expect.arrayContaining(['key', 'editions', 'editions.subtitle', 'editions.cover_i']));
  });

  test('takes the cover of the matching edition: the one of the work can be another volume', async () => {
    expect(await findCover(boys(2), wide([doc(2, 8805127, 8843529)]).f, 0)).toBe(cover(8843529));
  });

  test('only takes the asked volume', async () => {
    expect(await findCover(boys(2), wide([doc(12, 1), doc(1, 2), doc(3, 3)]).f, 0)).toBeNull();
  });

  test('the ordinary edition does not take a Perfect Edition cover, nor the other way round', async () => {
    expect(await findCover(boys(1, '20th Century Boys'), wide([doc(1, 10521307)]).f, 0)).toBeNull();
    expect(await findCover(boys(3), wide([{ title: '20th Century Boys, Vol. 3', cover_i: 13756343 }]).f, 0)).toBeNull();
  });
});

test('an edition that is a bundle is passed over', async () => {
  const docs = [
    { title: 'Naruto #43-45', cover_i: 1, editions: { docs: [{ title: 'Naruto 3-in-1', subtitle: '[a compilation of volumes 43-44-45]', cover_i: 1 }] } },
    { title: 'Naruto 45', cover_i: 2, editions: { docs: [{ title: 'Naruto, Vol 45', subtitle: 'Battlefield, Konoha', cover_i: 3 }] } },
  ];
  expect(await findCover(naruto(), answering(docs).f, 0)).toBe(cover(3));
});

test('"the" counts at the start of a name only', () => {
  expect(titleMatches('20th Century Boys The Perfect Edition, Vol. 1', '20th Century Boys: Perfect Edition', 1)).toBe(true);
  expect(titleMatches('Boys 1', 'The Boys', 1)).toBe(false);
});

test('volumes 1 to 9 are also searched as 01 to 09, and the work with most editions wins over a spin-off', async () => {
  const asked: (string | null)[] = [];
  const f = (async (url: string) => {
    const title = new URL(url).searchParams.get('title');
    asked.push(title);
    const novel = { title: 'Naruto, Tome 1', subtitle: 'Les techniques secrètes', cover_i: 13913360, edition_count: 1 };
    const manga = { title: 'Naruto 01', cover_i: 1020779, edition_count: 27, editions: { docs: [{ title: 'Naruto, Vol. 1', cover_i: 14998083 }] } };
    return { ok: true, status: 200, json: async () => ({ docs: title === 'Naruto 01' ? [manga] : [novel] }) };
  }) as unknown as typeof fetch;
  expect(await findCover(naruto({ volume: 1 }), f, 0)).toBe(cover(14998083));
  expect(asked).toEqual(['Naruto 1', 'Naruto 01']);
});
