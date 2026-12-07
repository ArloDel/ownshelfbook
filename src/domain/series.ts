import { MAX_LAST_PUBLISHED } from './backup';
import { seriesKey } from './covers';
import type { Book, BookType } from './types';

/** Volume numbers 1..last that are not owned. Numbers past the maximum (older data) are ignored: they would list billions. `last` is the highest owned volume, or `lastPublished` when larger. */
export function missingVolumes(volumes: (number | undefined)[], lastPublished?: number): number[] {
  const owned = new Set(volumes.filter((v): v is number => v !== undefined && Number.isInteger(v) && v > 0 && v <= MAX_LAST_PUBLISHED));
  if (!owned.size) return [];
  const last = Math.max(...owned, lastPublished ?? 0);
  const missing: number[] = [];
  for (let v = 1; v <= last; v++) if (!owned.has(v)) missing.push(v);
  return missing;
}

/** Sorted volume numbers written short: `[3, 7, 8, 9]` → `3, 7–9`. */
export function volumeRanges(volumes: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < volumes.length; ) {
    let j = i;
    while (j + 1 < volumes.length && volumes[j + 1] === volumes[j] + 1) j++;
    parts.push(i === j ? String(volumes[i]) : `${volumes[i]}–${volumes[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

/** Order of the books inside a series: by volume (none first), then title. */
export const byVolume = (a: Book, b: Book): number => (a.volume ?? -1) - (b.volume ?? -1) || a.title.localeCompare(b.title);

/** Books per series (or title of a single book), sorted by name; the books of each in series order. */
export function groupBooks(books: Book[]): [string, Book[]][] {
  const groups = new Map<string, Book[]>();
  for (const b of books) {
    const list = groups.get(seriesKey(b));
    if (list) list.push(b);
    else groups.set(seriesKey(b), [b]);
  }
  for (const list of groups.values()) list.sort(byVolume);
  return [...groups].sort(([a], [b]) => a.localeCompare(b, 'id'));
}

/** The type most of the books have; a tie is 'komik'. */
export const seriesType = (books: Book[]): BookType =>
  books.filter((b) => b.type === 'komik').length * 2 >= books.length ? 'komik' : 'buku';

/** One series (or a single book) as a card in the catalog grid. */
export interface SeriesCard {
  /** seriesKey: the series name, or the title of a book without one. */
  name: string;
  count: number;
  /** See seriesType. */
  type: BookType;
  /** First book (by volume, then title) that has a front cover. */
  coverBookId?: string;
  /** Colour of the first book, for a card without a cover. */
  color: string;
  /** Volumes not owned, counted like the series heading does. */
  missing: number;
}

/** One card per series, sorted by name. Every type is returned; the grid filters by tab. */
export function seriesCards(
  books: Book[],
  fronts: Record<string, string>,
  lastPublished: Record<string, number>,
): SeriesCard[] {
  return groupBooks(books).map(([name, list]) => {
    return {
      name,
      count: list.length,
      type: seriesType(list),
      coverBookId: list.find((b) => fronts[b.id])?.id,
      color: list[0].color,
      missing: missingVolumes(
        list.map((b) => b.volume),
        lastPublished[name],
      ).length,
    };
  });
}

/** Every series with missing volumes, one line each by name: `Naruto: 3, 5–7`. Empty when nothing is missing. */
export function wishlistText(books: Book[], lastPublished: Record<string, number>): string {
  return groupBooks(books)
    .map(([name, list]) => [name, missingVolumes(list.map((b) => b.volume), lastPublished[name])] as const)
    .filter(([, missing]) => missing.length > 0)
    .map(([name, missing]) => `${name}: ${volumeRanges(missing)}`)
    .join('\n');
}
