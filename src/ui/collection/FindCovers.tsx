import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { volumeRanges } from '../../domain/series';
import type { Book } from '../../domain/types';
import { findCover, SEARCH_PAUSE_MS } from '../../lookup/coverSearch';
import { useDataStore } from '../../store/dataStore';
import { frontFromUrl } from './spineImage';

interface Progress {
  running: boolean;
  /** Book being searched, from 1. */
  at: number;
  total: number;
  found: number;
  notFound: Book[];
  error?: string;
}

/** `vol 2–3, Buku Seni`: numbered books as ranges, the others by title. */
function nameBooks(books: Book[]): string {
  const volumes = books.flatMap((b) => (b.volume === undefined ? [] : [b.volume]));
  const titles = books.filter((b) => b.volume === undefined).map((b) => b.title);
  return [...(volumes.length ? [`vol ${volumeRanges(volumes)}`] : []), ...titles].join(', ');
}

/** Still there and still without a cover: the user may delete it or pick a picture while the search runs. */
const wantsCover = (id: string) => {
  const s = useDataStore.getState();
  return !s.fronts[id] && s.books.some((b) => b.id === id);
};

/** Finds a front cover for every book of a series that has none, one by one, and puts it on the book. */
export function FindCovers({ books }: { books: Book[] }) {
  const fronts = useDataStore((s) => s.fronts);
  const [progress, setProgress] = useState<Progress | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);

  const bare = books.filter((b) => !fronts[b.id]);

  async function start() {
    const { signal } = (run.current = new AbortController());
    const p: Progress = { running: true, at: 0, total: bare.length, found: 0, notFound: [] };
    const show = () => setProgress({ ...p });
    for (const book of bare) {
      if (p.at > 0) await new Promise((r) => setTimeout(r, SEARCH_PAUSE_MS));
      if (signal.aborted) break;
      p.at++;
      show();
      if (!wantsCover(book.id)) continue;
      let url: string | null;
      try {
        url = await findCover(book);
      } catch (err) {
        // No answer for this one means none for the rest either.
        p.error = (err as Error).message;
        break;
      }
      const image = url && !signal.aborted ? await frontFromUrl(url).catch(() => null) : null;
      if (signal.aborted) break;
      if (!wantsCover(book.id)) continue;
      if (!image) {
        p.notFound.push(book);
        continue;
      }
      try {
        await useDataStore.getState().setFront(book.id, image);
      } catch {
        p.notFound.push(book);
        continue;
      }
      if (wantsCover(book.id)) {
        p.error = 'Sampul tidak bisa disimpan. Pencarian dihentikan.';
        break;
      }
      p.found++;
    }
    p.running = false;
    show();
  }

  if (!bare.length && !progress) return null;
  return (
    <div className="row find-covers">
      {progress?.running ? (
        <>
          <Button variant="ghost" size="sm" onClick={() => run.current?.abort()}>
            Berhenti
          </Button>
          <small role="status">
            Mencari sampul {progress.at} dari {progress.total}…
          </small>
        </>
      ) : (
        <>
          {bare.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void start()}>
              Cari sampul
            </Button>
          )}
          <small role="status">
            {progress
              ? `${progress.found} sampul dipasang.${progress.notFound.length ? ` Tidak ketemu: ${nameBooks(progress.notFound)}.` : ''}`
              : 'Judul dan nomor volume dikirim ke Open Library. Sampulnya bisa dari edisi negara lain.'}
          </small>
          {progress?.error && (
            <small role="alert" className="error">
              {progress.error}
            </small>
          )}
        </>
      )}
    </div>
  );
}
