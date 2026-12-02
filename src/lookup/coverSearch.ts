import type { Book } from '../domain/types';
import { lookupIsbn, LOOKUP_OFFLINE } from './isbnLookup';

export const LOOKUP_BUSY = 'Layanan pencarian sedang sibuk. Coba lagi nanti.';
/** Wait between two books: Open Library asks callers without a key to stay near one request a second. */
export const SEARCH_PAUSE_MS = 1000;
/** Searching is slower than reading one ISBN: eight seconds was seen for a common title. */
const SEARCH_TIMEOUT_MS = 20_000;

const KATAKANA = /[゠-ヿ]/g;
const VOLUME_WORD = '(?:vol|volume|v|no|n|tome|t|band|bd|jilid)';
const BUNDLE = /omnibus|\bin[- ]1\b|box set/i;

/** Lower case, no accents, letters and digits only, single spaces. Letters of any script stay. */
const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Whether a found title is exactly this volume of this series (or, without a volume, exactly this title).
 * Ranges, magazine issues (`#20`) and side series are not.
 */
export function titleMatches(found: string, name: string, volume: number | undefined): boolean {
  const wanted = norm(name);
  if (!wanted) return false;
  // Japanese titles repeat the name as a reading: "Bleach―ブリーチ― 20".
  const title = name.search(KATAKANA) === -1 ? found.replace(KATAKANA, ' ') : found;
  if (volume === undefined) return norm(title) === wanted;
  if (title.includes('#')) return false;
  const withoutSubtitle = title.replace(/(\d)\s*:.*$/, '$1');
  return new RegExp(`^${wanted}(?: ${VOLUME_WORD})? 0*${volume}$`, 'u').test(norm(withoutSubtitle));
}

interface Doc {
  title?: string;
  subtitle?: string;
  author_name?: string[];
  cover_i?: number;
}

/** One name holds all words of the other: "Rowling" and "J. K. Rowling". */
function sameAuthor(a: string, b: string): boolean {
  const [x, y] = [norm(a).split(' '), norm(b).split(' ')].sort((p, q) => p.length - q.length);
  return x[0] !== '' && x.every((w) => y.includes(w));
}

async function search(title: string, f: typeof fetch): Promise<Doc[]> {
  const params = new URLSearchParams({ title, fields: 'title,subtitle,author_name,cover_i', limit: '20' });
  let res: Response;
  try {
    res = await f(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) });
  } catch {
    throw new Error(LOOKUP_OFFLINE);
  }
  if (!res.ok) throw new Error(LOOKUP_BUSY);
  return ((await res.json()) as { docs?: Doc[] }).docs ?? [];
}

/**
 * The URL of a front cover for this book, or null when none is certain enough. Its own ISBN goes first,
 * then series and volume at Open Library, where the cover may be of another country's edition.
 * Rejects with LOOKUP_OFFLINE or LOOKUP_BUSY when the service gives no answer.
 */
export async function findCover(book: Book, f: typeof fetch = fetch): Promise<string | null> {
  if (book.isbn) {
    const hit = await lookupIsbn(book.isbn, f);
    if (hit?.coverUrl) return hit.coverUrl;
  }
  const { volume, author } = book;
  const name = volume === undefined ? book.title : (book.series ?? book.title);
  let hits = (await search(volume === undefined ? name : `${name} ${volume}`, f)).filter(
    (d) => d.title && (d.cover_i ?? 0) > 0 && !BUNDLE.test(`${d.title} ${d.subtitle ?? ''}`) && titleMatches(d.title, name, volume),
  );
  if (volume === undefined) {
    // A bare title is shared by many books: the author decides, or there must be just one.
    if (author) hits = hits.filter((d) => d.author_name?.some((found) => author.split(',').some((a) => sameAuthor(a, found))));
    else if (hits.length > 1) return null;
  }
  return hits.length ? `https://covers.openlibrary.org/b/id/${hits[0].cover_i}-L.jpg` : null;
}
