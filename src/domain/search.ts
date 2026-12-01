import type { Book } from './types';

const haystack = (b: Book) => `${b.title} ${b.series ?? ''} ${b.author ?? ''}`.toLowerCase();

const normalize = (query: string) => query.trim().toLowerCase().replace(/\s+/g, ' ');

/** Case-insensitive search on title/series/author; a trailing number ranks that volume first. */
export function searchBooks(books: Book[], query: string, limit = 20): Book[] {
  const q = normalize(query);
  if (!q) return [];
  const m = /^(.*?)\s*(\d+)$/.exec(q);
  const text = m ? m[1].trim() : q;
  const volume = m ? Number(m[2]) : undefined;

  const matches = books.filter((b) => {
    const h = haystack(b);
    if (h.includes(q)) return true;
    return text !== '' && h.includes(text) && (volume === undefined || b.volume !== undefined);
  });
  const rank = (b: Book) => (volume !== undefined && b.volume === volume ? 0 : 1);
  return matches
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.series ?? a.title).localeCompare(b.series ?? b.title) ||
        (a.volume ?? 0) - (b.volume ?? 0),
    )
    .slice(0, limit);
}

/** A collection group matches when the query is blank, or its name or any book's title/author holds it. */
export function matchesGroup(name: string, books: Book[], query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  return name.toLowerCase().includes(q) || books.some((b) => haystack(b).includes(q));
}

/** Series whose name holds the query, with their book count. None for a volume query like "naruto 34". */
export function searchSeries(books: Book[], query: string, limit = 5): { name: string; count: number }[] {
  const q = normalize(query);
  if (!q || /\s\d+$/.test(q)) return [];
  const counts = new Map<string, number>();
  for (const b of books) {
    if (b.series && b.series.toLowerCase().includes(q)) counts.set(b.series, (counts.get(b.series) ?? 0) + 1);
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    .slice(0, limit);
}
