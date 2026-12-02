import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { seriesKey } from '../../domain/covers';
import { byVolume, missingVolumes } from '../../domain/series';
import type { Book } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { bookLabel, placementLabel } from '../common/labels';
import { BookForm } from './BookForm';
import { SeriesProgress } from './SeriesProgress';
import { SpineImageButton } from './SpineImageDialog';

// ponytail: "Terbit s/d" goes up to 9999; past 200 empty boxes only a count shows. Virtualize if that is ever too few.
const MAX_MISSING_BOXES = 200;

/** One series (or a single book) opened from the catalog: its volumes as covers, missing ones as empty boxes. */
export function SeriesDetail({ name, onBack }: { name: string; onBack(): void }) {
  const books = useDataStore((s) => s.books);
  const shelves = useDataStore((s) => s.shelves);
  const fronts = useDataStore((s) => s.fronts);
  const last = useDataStore((s) => s.lastPublished[name]);
  const [editing, setEditing] = useState<Book | null>(null);

  const list = books.filter((b) => seriesKey(b) === name).sort(byVolume);
  const missing = missingVolumes(
    list.map((b) => b.volume),
    last,
  );
  const boxes = missing.slice(0, MAX_MISSING_BOXES);
  const hidden = missing.length - boxes.length;
  const items = [
    ...list.map((book) => ({ volume: book.volume ?? 0, book })),
    ...boxes.map((volume) => ({ volume, book: null })),
  ].sort((a, b) => a.volume - b.volume);

  return (
    <section aria-label={name} className="series-detail">
      <Button variant="ghost" size="sm" onClick={onBack}>
        Kembali
      </Button>
      <header className="row">
        <h2>{name}</h2>
        <small>{list.length} buku</small>
        <SeriesProgress name={name} />
        {list.length > 0 && <SpineImageButton name={name} />}
      </header>

      {editing && <BookForm key={editing.id} book={editing} onDone={() => setEditing(null)} />}

      {list.length === 0 && <p className="empty">Tidak ada buku lagi di seri ini.</p>}

      <ul aria-label={`Volume ${name}`} className="volume-grid">
        {items.map(({ volume, book }) =>
          book ? (
            <li key={book.id} aria-label={bookLabel(book)} className="volume-card">
              <div className="volume-cover" style={{ background: book.color }}>
                {fronts[book.id] ? <img src={fronts[book.id]} alt={`Sampul ${bookLabel(book)}`} /> : <span aria-hidden>{bookLabel(book)}</span>}
              </div>
              <strong>{book.volume !== undefined ? `Vol ${book.volume}` : book.title}</strong>
              <small className={book.placement ? 'placed' : undefined}>{placementLabel(book, shelves)}</small>
              <span className="row-actions">
                <Button variant="ghost" size="sm" onClick={() => setEditing(book)} aria-label={`Edit ${bookLabel(book)}`}>
                  Edit
                </Button>
              </span>
            </li>
          ) : (
            <li key={`missing-${volume}`} aria-label={`Vol ${volume} belum ada`} className="volume-card missing">
              <div className="volume-cover">{volume}</div>
              <small>Belum ada</small>
            </li>
          ),
        )}
      </ul>
      {hidden > 0 && <p className="empty">{hidden} volume lain belum ada.</p>}
    </section>
  );
}
