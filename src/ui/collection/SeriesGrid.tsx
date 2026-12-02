import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { matchesGroup } from '../../domain/search';
import { groupBooks, seriesCards, type SeriesCard as Card } from '../../domain/series';
import type { BookType } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { RenameSeriesDialog } from './RenameSeriesDialog';

const TABS: { type: BookType; label: string }[] = [
  { type: 'komik', label: 'Komik' },
  { type: 'buku', label: 'Buku' },
];

export type StatusFilter = 'semua' | 'ditata' | 'belum';

interface Props {
  type: BookType;
  onTypeChange(type: BookType): void;
  /** Text of the "Cari seri" box; blank shows everything. */
  query: string;
  /** Keeps a series when any of its books has this status; the card still counts all of them. */
  status?: StatusFilter;
  onOpen(name: string): void;
}

/** The catalog: a tab per type, and in it one cover card per series (or single book). */
export function SeriesGrid({ type, onTypeChange, query, status = 'semua', onOpen }: Props) {
  const books = useDataStore((s) => s.books);
  const fronts = useDataStore((s) => s.fronts);
  const lastPublished = useDataStore((s) => s.lastPublished);

  const deleteBooks = useDataStore((s) => s.deleteBooks);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const cards = useMemo(() => seriesCards(books, fronts, lastPublished), [books, fronts, lastPublished]);
  const groups = useMemo(() => new Map(groupBooks(books)), [books]);
  const found = cards.filter((c) => {
    const list = groups.get(c.name) ?? [];
    return (status === 'semua' || list.some((b) => (b.placement !== null) === (status === 'ditata'))) && matchesGroup(c.name, list, query);
  });
  const shown = found.filter((c) => c.type === type);

  return (
    <Tabs value={type} onValueChange={(v) => onTypeChange(v as BookType)} className="gap-6">
      <TabsList variant="line" aria-label="Jenis" className="gap-4 p-0">
        {TABS.map((t) => (
          <TabsTrigger key={t.type} value={t.type} className="flex-none px-1 data-active:after:bg-primary">
            {t.label} <small className="text-xs">{found.filter((c) => c.type === t.type).length}</small>
          </TabsTrigger>
        ))}
      </TabsList>
      {/* The panel itself is no stop for Tab: the cards in it are. */}
      <TabsContent value={type} tabIndex={-1}>
        {shown.length === 0 ? (
          <p className="empty">{cards.some((c) => c.type === type) ? `Tidak ada ${type} yang cocok.` : `Belum ada ${type}.`}</p>
        ) : (
          <ul className="volume-grid series-grid">
            {shown.map((c) => (
              <li key={c.name} className="volume-card">
                <SeriesCard card={c} cover={c.coverBookId && fronts[c.coverBookId]} onOpen={onOpen} />
                <span className="row-actions">
                  <Button variant="ghost" size="sm" onClick={() => setRenaming(c.name)} aria-label={`Edit nama ${c.name}`}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setDeleting(c.name)}
                    aria-label={`Hapus ${c.name}`}
                  >
                    Hapus
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
      {renaming !== null && <RenameSeriesDialog name={renaming} onClose={() => setRenaming(null)} />}
      {deleting !== null && (
        <ConfirmDialog
          open
          title="Hapus seri"
          message={`Hapus "${deleting}" beserta semua isinya (${groups.get(deleting)?.length ?? 0} buku)? Buku yang sudah ditata juga hilang dari rak.`}
          confirmLabel="Hapus"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const list = groups.get(deleting) ?? [];
            setDeleting(null);
            void deleteBooks(list.map((b) => b.id));
          }}
        />
      )}
    </Tabs>
  );
}

function SeriesCard({ card, cover, onOpen }: { card: Card; cover?: string; onOpen(name: string): void }) {
  const incomplete = card.missing > 0;
  return (
    <button
      type="button"
      className="volume-card series-card"
      data-series={card.name}
      aria-label={`${card.name}, ${card.count} buku${incomplete ? ', belum lengkap' : ''}`}
      title={card.name}
      onClick={() => onOpen(card.name)}
    >
      <span className="volume-cover" style={{ background: card.color }}>
        {cover ? <img src={cover} alt="" /> : <span>{card.name}</span>}
      </span>
      <strong>{card.name}</strong>
      <small>{card.count} buku</small>
      {incomplete && <small className="incomplete">Belum lengkap</small>}
    </button>
  );
}
