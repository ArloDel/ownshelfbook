import { useId, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Input } from '@/components/ui/input';
import { layerOf } from '../domain/placement';
import { searchBooks, searchSeries } from '../domain/search';
import type { Book } from '../domain/types';
import { useDataStore } from '../store/dataStore';
import { useUiStore } from '../store/uiStore';
import { bookLabel, placementLabel } from './common/labels';

const HIGHLIGHT_MS = 3000;

type Option = { kind: 'series'; name: string; count: number } | { kind: 'book'; book: Book };

export function SearchBox() {
  const books = useDataStore((s) => s.books);
  const shelves = useDataStore((s) => s.shelves);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const options = useMemo<Option[]>(
    () => [
      ...searchSeries(books, query).map((s) => ({ kind: 'series' as const, ...s })),
      ...searchBooks(books, query).map((book) => ({ kind: 'book' as const, book })),
    ],
    [books, query],
  );

  function close() {
    setOpen(false);
    setQuery('');
  }

  function chooseSeries(name: string) {
    const ui = useUiStore.getState();
    // Rendered at once, so the title is there to take the focus, also from the room page.
    flushSync(() => {
      ui.setPage('collection');
      ui.openSeriesView(name);
      close();
    });
    document.querySelector<HTMLElement>('.series-detail h2')?.focus();
  }

  function pick(o: Option) {
    if (o.kind === 'series') chooseSeries(o.name);
    else choose(o.book);
  }

  function choose(b: Book) {
    const ui = useUiStore.getState();
    ui.setPage('room');
    if (b.placement) {
      ui.setMode('isi');
      ui.selectSlot({ shelfId: b.placement.shelfId, row: b.placement.row, col: b.placement.col }, layerOf(b.placement));
      ui.focusBook(b.id, b.placement.shelfId);
    } else {
      ui.setUnplacedFilter(bookLabel(b));
      ui.focusBook(b.id, null);
    }
    close();
    setTimeout(() => {
      if (useUiStore.getState().highlightBookId === b.id) useUiStore.getState().focusBook(null, null);
    }, HIGHLIGHT_MS);
  }

  const show = open && query.trim() !== '';

  return (
    <div className="search">
      <Input
        type="search"
        className="border-transparent bg-muted focus-visible:bg-card"
        role="combobox"
        aria-label="Cari buku"
        aria-expanded={show}
        aria-controls={listId}
        aria-activedescendant={show && options[active] ? `${listId}-${active}` : undefined}
        placeholder="Cari judul, seri, penulis… (mis. naruto 34)"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((i) => Math.min(options.length - 1, i + 1));
          else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
          else if (e.key === 'Enter' && options[active]) pick(options[active]);
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {show && (
        <ul role="listbox" id={listId} className="search-results">
          {options.length === 0 && <li className="hint">Tidak ditemukan.</li>}
          {options.map((o, i) => (
            <li
              key={o.kind === 'series' ? `series:${o.name}` : o.book.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
            >
              {o.kind === 'series' ? (
                <>
                  <span className="grow">
                    Seri: {o.name} · {o.count} buku
                  </span>
                  <small>Koleksi</small>
                </>
              ) : (
                <>
                  <span className="swatch" style={{ background: o.book.color }} />
                  <span className="grow">{bookLabel(o.book)}</span>
                  <small>{placementLabel(o.book, shelves)}</small>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
