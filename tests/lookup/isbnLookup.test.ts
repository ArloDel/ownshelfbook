import { lookupIsbn, LOOKUP_OFFLINE } from '../../src/lookup/isbnLookup';

type Routes = Record<string, { status?: number; body?: unknown } | 'fail'>;

/** A fetch that answers from a table of URL prefixes, and records what was asked. */
function fakeFetch(routes: Routes) {
  const asked: string[] = [];
  const fn = vi.fn(async (url: string) => {
    asked.push(url);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    const r = key ? routes[key] : { status: 404 };
    if (r === 'fail') throw new TypeError('Failed to fetch');
    const status = r.status ?? 200;
    return { ok: status < 400, status, json: async () => r.body } as Response;
  });
  return { fn: fn as unknown as typeof fetch, asked };
}

const OL = 'https://openlibrary.org';
const GB = 'https://www.googleapis.com/books/v1/volumes?q=isbn:';

test('Open Library gives title, series and volume, author and a cover', async () => {
  const { fn, asked } = fakeFetch({
    [`${OL}/isbn/9781421506203.json`]: { body: { title: 'Claymore, Volume 3', authors: [{ key: '/authors/OL2993146A' }], covers: [765231] } },
    [`${OL}/authors/OL2993146A.json`]: { body: { name: 'Norihiro Yagi' } },
  });
  expect(await lookupIsbn('9781421506203', fn)).toEqual({
    title: 'Claymore',
    series: 'Claymore',
    volume: 3,
    author: 'Norihiro Yagi',
    coverUrl: 'https://covers.openlibrary.org/b/id/765231-L.jpg',
    source: 'Open Library',
  });
  // Only the ISBN leaves the browser.
  expect(asked.every((u) => u.includes('9781421506203') || u.includes('/authors/'))).toBe(true);
});

test('a title without a volume stays whole', async () => {
  const { fn } = fakeFetch({ [`${OL}/isbn/9789793062792.json`]: { body: { title: 'Laskar Pelangi' } } });
  expect(await lookupIsbn('9789793062792', fn)).toEqual({ title: 'Laskar Pelangi', source: 'Open Library' });
});

test('not in Open Library: Google Books is asked next', async () => {
  const { fn } = fakeFetch({
    [GB]: {
      body: {
        items: [{ volumeInfo: { title: 'Detektif Conan 98', authors: ['Gosho Aoyama'], imageLinks: { thumbnail: 'http://books.google.com/x.jpg' } } }],
      },
    },
  });
  expect(await lookupIsbn('9786020492083', fn)).toEqual({
    title: 'Detektif Conan',
    series: 'Detektif Conan',
    volume: 98,
    author: 'Gosho Aoyama',
    coverUrl: 'https://books.google.com/x.jpg',
    source: 'Google Books',
  });
});

test('found nowhere gives null; a busy Google Books counts as not found', async () => {
  expect(await lookupIsbn('9786020492083', fakeFetch({ [GB]: { body: { totalItems: 0 } } }).fn)).toBeNull();
  expect(await lookupIsbn('9786020492083', fakeFetch({ [GB]: { status: 429 } }).fn)).toBeNull();
});

test('an author that cannot be read is left out, the rest still comes back', async () => {
  const { fn } = fakeFetch({
    [`${OL}/isbn/9781421506203.json`]: { body: { title: 'Claymore, Volume 3', authors: [{ key: '/authors/OL1A' }] } },
    [`${OL}/authors/`]: 'fail',
  });
  expect(await lookupIsbn('9781421506203', fn)).toMatchObject({ title: 'Claymore', volume: 3 });
});

test('no network at all says so', async () => {
  await expect(lookupIsbn('9781421506203', fakeFetch({ [OL]: 'fail', [GB]: 'fail' }).fn)).rejects.toThrow(LOOKUP_OFFLINE);
});

test('a service that never answers is given up on after the time limit', async () => {
  // Answers only by failing when the request is aborted.
  const hanging = vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('timeout', 'TimeoutError')))),
  ) as unknown as typeof fetch;
  await expect(lookupIsbn('9781421506203', hanging, 20)).rejects.toThrow(LOOKUP_OFFLINE);
});
