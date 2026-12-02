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

/** Lower case, no accents, letters and digits only, single spaces, no "the" past the start. Letters of any script stay. */
const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/ the(?= )/g, '');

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

interface Edition {
  title?: string;
  subtitle?: string;
  cover_i?: number;
}

/** A work, with the one edition of it that fits the search best. */
interface Doc extends Edition {
  author_name?: string[];
  edition_count?: number;
  editions?: { docs?: Edition[] };
}

/** The name can be split: "20th Century Boys" with subtitle "The Perfect Edition, Vol. 1". */
function editionMatches({ title, subtitle, cover_i }: Edition, name: string, volume: number | undefined): boolean {
  if (!title || !(cover_i! > 0) || BUNDLE.test(`${title} ${subtitle ?? ''}`)) return false;
  return titleMatches(title, name, volume) || (!!subtitle && titleMatches(`${title} ${subtitle}`, name, volume));
}

/** Cover of the matching edition, else of the work: a work can carry the picture of another volume. */
const coverOf = (d: Doc, name: string, volume: number | undefined) =>
  [...(d.editions?.docs ?? []), d].find((e) => editionMatches(e, name, volume))?.cover_i;

/** One name holds all words of the other: "Rowling" and "J. K. Rowling". */
function sameAuthor(a: string, b: string): boolean {
  const [x, y] = [norm(a).split(' '), norm(b).split(' ')].sort((p, q) => p.length - q.length);
  return x[0] !== '' && x.every((w) => y.includes(w));
}

/** Without `key` Open Library leaves the editions out. */
const FIELDS = 'key,title,subtitle,author_name,cover_i,edition_count,editions,editions.key,editions.title,editions.subtitle,editions.cover_i';

async function search(query: { title: string } | { q: string }, f: typeof fetch): Promise<Doc[]> {
  const params = new URLSearchParams({ ...query, fields: FIELDS, limit: '20' });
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
 * then series and volume at Open Library, where the cover may be of another country's edition: first in
 * titles, then everywhere, because part of the name can be in the subtitle.
 * Rejects with LOOKUP_OFFLINE or LOOKUP_BUSY when the service gives no answer.
 */
export async function findCover(book: Book, f: typeof fetch = fetch, pauseMs = SEARCH_PAUSE_MS): Promise<string | null> {
  if (book.isbn) {
    const hit = await lookupIsbn(book.isbn, f);
    if (hit?.coverUrl) return hit.coverUrl;
  }
  const { volume, author } = book;
  const name = volume === undefined ? book.title : (book.series ?? book.title);
  const matching = async (query: Parameters<typeof search>[0]) => {
    const hits = (await search(query, f)).flatMap((d) => {
      const cover = coverOf(d, name, volume);
      return cover ? [{ cover, authors: d.author_name ?? [], editions: d.edition_count ?? 0 }] : [];
    });
    // The series itself has many editions; a novel or picture book with the same name and number has one or two.
    if (volume !== undefined) return hits.sort((a, b) => b.editions - a.editions)[0];
    // A bare title is shared by many books: the author decides, or there must be just one.
    if (author) return hits.find((h) => h.authors.some((found) => author.split(',').some((a) => sameAuthor(a, found))));
    return hits.length === 1 ? hits[0] : undefined;
  };
  const pause = () => new Promise((r) => setTimeout(r, pauseMs));
  let hit = await matching({ title: volume === undefined ? name : `${name} ${volume}` });
  if (volume !== undefined && volume < 10) {
    // Many first volumes are listed as "Naruto 01", which a search for "1" does not find.
    await pause();
    const padded = await matching({ title: `${name} 0${volume}` });
    if (padded && padded.editions > (hit?.editions ?? -1)) hit = padded;
  }
  if (!hit) {
    await pause();
    hit = await matching({ q: volume === undefined ? name : `${name} vol ${volume}` });
  }
  return hit ? `https://covers.openlibrary.org/b/id/${hit.cover}-L.jpg` : null;
}
