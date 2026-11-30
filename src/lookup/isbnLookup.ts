import { parseTitleVolume } from '../domain/isbn';

/** What a lookup found. `title` is the series name when the title carried a volume, as in the collection. */
export interface IsbnResult {
  title: string;
  series?: string;
  volume?: number;
  author?: string;
  coverUrl?: string;
  source: 'Open Library' | 'Google Books';
}

export const LOOKUP_OFFLINE = 'Tidak bisa menghubungi layanan pencarian. Periksa koneksi internet lalu coba lagi.';

const OPEN_LIBRARY = 'https://openlibrary.org';
const GOOGLE_BOOKS = 'https://www.googleapis.com/books/v1/volumes?q=isbn:';
/** Enough authors for a manga or an anthology; more is noise on a spine. */
const MAX_AUTHORS = 3;
/** Per request: a service that has not answered by then counts as unreachable. */
export const LOOKUP_TIMEOUT_MS = 10_000;

type Fetch = typeof fetch;
interface Ctx {
  f: Fetch;
  timeoutMs: number;
}

/** JSON of a URL, null when the service answers but has nothing (404, quota…). Throws only when unreachable. */
async function getJson(url: string, { f, timeoutMs }: Ctx): Promise<unknown | null> {
  const res = await f(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function shape(rawTitle: string, author: string | undefined, coverUrl: string | undefined, source: IsbnResult['source']): IsbnResult {
  const { series, volume } = parseTitleVolume(rawTitle);
  return {
    title: series ?? rawTitle.trim(),
    ...(series ? { series, volume } : {}),
    ...(author ? { author } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    source,
  };
}

interface OlEdition {
  title?: string;
  authors?: { key?: string }[];
  covers?: number[];
}

async function fromOpenLibrary(isbn: string, ctx: Ctx): Promise<IsbnResult | null> {
  const ed = (await getJson(`${OPEN_LIBRARY}/isbn/${isbn}.json`, ctx)) as OlEdition | null;
  if (!ed?.title) return null;
  const keys = (ed.authors ?? []).map((a) => a.key).filter((k): k is string => !!k).slice(0, MAX_AUTHORS);
  // An author page that fails leaves that name out rather than failing the whole lookup.
  const names = await Promise.all(
    keys.map((k) => getJson(`${OPEN_LIBRARY}${k}.json`, ctx).then((a) => (a as { name?: string } | null)?.name, () => undefined)),
  );
  const author = names.filter(Boolean).join(', ') || undefined;
  const cover = ed.covers?.find((id) => id > 0);
  return shape(ed.title, author, cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : undefined, 'Open Library');
}

interface GbAnswer {
  items?: { volumeInfo?: { title?: string; authors?: string[]; imageLinks?: { thumbnail?: string } } }[];
}

async function fromGoogleBooks(isbn: string, ctx: Ctx): Promise<IsbnResult | null> {
  const info = ((await getJson(`${GOOGLE_BOOKS}${isbn}`, ctx)) as GbAnswer | null)?.items?.[0]?.volumeInfo;
  if (!info?.title) return null;
  const thumb = info.imageLinks?.thumbnail?.replace(/^http:/, 'https:');
  return shape(info.title, info.authors?.slice(0, MAX_AUTHORS).join(', ') || undefined, thumb, 'Google Books');
}

/**
 * Look an ISBN-13 up: Open Library first, then Google Books. Only the ISBN is sent.
 * Resolves to null when neither knows it; rejects with LOOKUP_OFFLINE when neither can be reached.
 */
export async function lookupIsbn(isbn: string, f: Fetch = fetch, timeoutMs = LOOKUP_TIMEOUT_MS): Promise<IsbnResult | null> {
  let reached = false;
  for (const source of [fromOpenLibrary, fromGoogleBooks]) {
    try {
      const found = await source(isbn, { f, timeoutMs });
      reached = true;
      if (found) return found;
    } catch {
      // Unreachable: try the next service.
    }
  }
  if (!reached) throw new Error(LOOKUP_OFFLINE);
  return null;
}
