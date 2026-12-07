import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { seriesKey } from '../../domain/covers';
import { seriesType } from '../../domain/series';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { BookForm } from './BookForm';
import { SeriesDetail } from './SeriesDetail';
import { SeriesForm } from './SeriesForm';
import { SeriesGrid, type StatusFilter } from './SeriesGrid';
import { StatsPanel } from './StatsPanel';
import { WishlistPanel } from './WishlistPanel';

/** The catalog: a grid of series, or the one series opened from it. */
export function CollectionPage() {
  const books = useDataStore((s) => s.books);
  const query = useUiStore((s) => s.collectionQuery);
  const type = useUiStore((s) => s.collectionType);
  const openSeries = useUiStore((s) => s.openSeries);
  const { setCollectionQuery, setCollectionType, openSeriesView, closeSeries } = useUiStore.getState();
  const [status, setStatus] = useState<StatusFilter>('semua');
  const [panel, setPanel] = useState<'add' | 'series' | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const shownSeries = useRef(openSeries);
  const gridScroll = useRef<number[]>([]);
  /** The page scrolls in `.page`, on phones the whole document does. */
  const scrollers = () => [rootRef.current?.closest('.page'), document.documentElement].filter((el) => !!el);

  // Grid and series page share one scroller: a series opens at its top, and going back finds the card again.
  useLayoutEffect(() => {
    const before = shownSeries.current;
    if (before === openSeries) return;
    shownSeries.current = openSeries;
    const root = rootRef.current!;
    if (openSeries !== null) {
      for (const el of scrollers()) el.scrollTop = 0;
      root.querySelector<HTMLElement>('.series-detail h2')?.focus({ preventScroll: true });
      return;
    }
    scrollers().forEach((el, i) => (el.scrollTop = gridScroll.current[i] ?? 0));
    const card = [...root.querySelectorAll<HTMLElement>('.series-card')].find((el) => el.dataset.series === before);
    // A card that is gone or filtered out: the tab it would be in. Focus scrolls only when out of sight.
    (card ?? root.querySelector<HTMLElement>('[role=tab][aria-selected=true]'))?.focus();
  }, [openSeries]);

  function openCard(name: string) {
    gridScroll.current = scrollers().map((el) => el.scrollTop);
    openSeriesView(name);
  }

  /** Back to the tab that holds the series, whichever way it was opened. */
  function back() {
    const list = books.filter((b) => seriesKey(b) === openSeries);
    closeSeries(list.length ? seriesType(list) : undefined);
  }

  /** `key` is the series (or title) just saved; none when cancelled. */
  function formDone(key?: string) {
    setPanel(null);
    if (key) openSeriesView(key);
  }

  return (
    <div className="collection" ref={rootRef}>
      <div className="toolbar">
        <h2>{books.length} buku</h2>
        {openSeries === null && (
          <>
            <label className="field field-inline">
              <span>Status</span>
              <NativeSelect size="sm" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                <option value="semua">Semua</option>
                <option value="ditata">Ditata</option>
                <option value="belum">Belum ditata</option>
              </NativeSelect>
            </label>
            <Input
              type="search"
              className="h-8 w-auto min-w-36 max-w-64 flex-1"
              aria-label="Cari seri"
              placeholder="Cari seri, judul, penulis…"
              value={query}
              onChange={(e) => setCollectionQuery(e.target.value)}
            />
          </>
        )}
        <span className="spacer" />
        <Button variant="ghost" onClick={() => setPanel('add')}>
          Tambah buku
        </Button>
        <Button onClick={() => setPanel('series')}>Tambah berseri</Button>
      </div>

      {panel === 'add' && <BookForm onDone={formDone} />}
      {panel === 'series' && <SeriesForm onDone={formDone} />}

      {/* Hidden, not removed, under an open series: it stays unfolded and the grid keeps its height. */}
      {books.length > 0 && (
        <div hidden={openSeries !== null}>
          <StatsPanel />
          <WishlistPanel />
        </div>
      )}

      {openSeries !== null ? (
        <SeriesDetail key={openSeries} name={openSeries} onBack={back} />
      ) : books.length > 0 ? (
        <SeriesGrid type={type} onTypeChange={setCollectionType} query={query} status={status} onOpen={openCard} />
      ) : (
        !panel && (
          <p className="empty">
            Koleksimu masih kosong. Mulai dengan &ldquo;Tambah berseri&rdquo; untuk memasukkan banyak volume sekaligus.
          </p>
        )
      )}
    </div>
  );
}
