import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { seriesKey } from '../../domain/covers';
import { byVolume, missingVolumes, seriesType, volumeRanges } from '../../domain/series';
import type { Book } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { bookLabel, placementLabel } from '../common/labels';
import { BookForm } from './BookForm';
import { FindCovers } from './FindCovers';
import { SeriesProgress } from './SeriesProgress';
import { SpineImageButton } from './SpineImageDialog';

// ponytail: "Terbit s/d" goes up to 9999; past 200 empty boxes only the ranges show. Virtualize if that is ever too few.
const MAX_MISSING_BOXES = 200;

/** One series (or a single book) opened from the catalog: its volumes as covers, missing ones as empty boxes. */
export function SeriesDetail({ name, onBack }: { name: string; onBack(): void }) {
  const books = useDataStore((s) => s.books);
  const shelves = useDataStore((s) => s.shelves);
  const fronts = useDataStore((s) => s.fronts);
  const last = useDataStore((s) => s.lastPublished[name]);
  const deleteBooks = useDataStore((s) => s.deleteBooks);
  const [editing, setEditing] = useState<Book | null>(null);
  const [toDelete, setToDelete] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const list = books.filter((b) => seriesKey(b) === name).sort(byVolume);
  const missing = missingVolumes(
    list.map((b) => b.volume),
    last,
  );
  const boxes = missing.slice(0, MAX_MISSING_BOXES);
  const hidden = missing.slice(MAX_MISSING_BOXES);
  const items = [
    ...list.map((book) => ({ volume: book.volume ?? -1, book })),
    ...boxes.map((volume) => ({ volume, book: null })),
  ].sort((a, b) => a.volume - b.volume);

  // Only books still in this series count: an edit can move one away while it is picked.
  const ids = list.map((b) => b.id);
  const selected = ids.filter((id) => picked.has(id));
  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** When the last book here was renamed, follow it: this name has no books any more. */
  function editDone(key?: string) {
    setEditing(null);
    if (key && !useDataStore.getState().books.some((b) => seriesKey(b) === name)) useUiStore.getState().openSeriesView(key);
  }

  return (
    <section aria-label={name} className="series-detail">
      <div className="row">
        <Button variant="ghost" size="sm" onClick={onBack}>
          Kembali
        </Button>
        {list.length > 0 && <small className="text-xs text-muted-foreground">{`Koleksi › ${seriesType(list) === 'komik' ? 'Komik' : 'Buku'}`}</small>}
      </div>
      <header className="row">
        {list.length > 0 && (
          <Checkbox
            aria-label={`Pilih semua ${name}`}
            checked={selected.length === ids.length ? true : selected.length > 0 ? 'indeterminate' : false}
            onCheckedChange={(c) => setPicked(new Set(c === true ? ids : []))}
          />
        )}
        <h2 tabIndex={-1} className="outline-none">
          {name}
        </h2>
        <small>{list.length} buku</small>
        <SeriesProgress name={name} />
        {list.length > 0 && <SpineImageButton name={name} />}
      </header>
      <FindCovers books={list} />

      {editing && books.some((b) => b.id === editing.id) && <BookForm key={editing.id} book={editing} onDone={editDone} />}

      {list.length === 0 && <p className="empty">Tidak ada buku lagi di seri ini.</p>}

      {selected.length > 0 && (
        <section aria-label="Buku dipilih" className="row bulk-bar">
          <span className="grow">{selected.length} dipilih</span>
          <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>
            Batal pilih
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setToDelete(selected)}>
            Hapus {selected.length} buku
          </Button>
        </section>
      )}

      <ul aria-label={`Volume ${name}`} className="volume-grid">
        {items.map(({ volume, book }) =>
          book ? (
            <li key={book.id} aria-label={bookLabel(book)} className="volume-card">
              <Checkbox
                className="absolute top-2 left-2 border-muted-foreground bg-card"
                aria-label={`Pilih ${bookLabel(book)}`}
                checked={picked.has(book.id)}
                onCheckedChange={(c) => toggle(book.id, c === true)}
              />
              <div className="volume-cover" style={{ background: book.color }}>
                {fronts[book.id] ? <img src={fronts[book.id]} alt={`Sampul ${bookLabel(book)}`} /> : <span aria-hidden>{bookLabel(book)}</span>}
              </div>
              <strong>{book.volume !== undefined ? `Vol ${book.volume}` : book.title}</strong>
              <small className={book.placement ? 'placed' : undefined}>{placementLabel(book, shelves)}</small>
              <span className="row-actions">
                <Button variant="ghost" size="sm" onClick={() => setEditing(book)} aria-label={`Edit ${bookLabel(book)}`}>
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setToDelete([book.id])}
                  aria-label={`Hapus ${bookLabel(book)}`}
                >
                  Hapus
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
      {hidden.length > 0 && <p className="empty">Belum ada juga: vol {volumeRanges(hidden)}.</p>}

      <ConfirmDialog
        open={toDelete !== null}
        title="Hapus buku"
        message={`Hapus ${toDelete?.length ?? 0} buku? Buku yang sudah ditata juga hilang dari rak.`}
        confirmLabel="Hapus"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          const gone = toDelete ?? [];
          setToDelete(null);
          await deleteBooks(gone);
        }}
      />
    </section>
  );
}
