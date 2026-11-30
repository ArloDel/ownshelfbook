import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { canDoubleStack } from '../../domain/shelves';
import { suggestSlots, type SlotSuggestion } from '../../domain/suggest';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';

/** Under the picked books: up to three slots where they all fit; one click puts them there and opens the slot. */
export function SlotSuggestions({ ids }: { ids: string[] }) {
  const books = useDataStore((s) => s.books);
  const shelves = useDataStore((s) => s.shelves);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => suggestSlots(books, shelves, ids), [books, shelves, ids]);

  const label = (s: SlotSuggestion) => {
    const shelf = shelves.find((x) => x.id === s.shelfId)!;
    const where = `${shelf.name} T${s.row + 1}K${s.col + 1}`;
    return canDoubleStack(shelf) ? `${where} ${s.layer}` : where;
  };

  async function place(s: SlotSuggestion) {
    setBusy(true);
    try {
      const slot = { shelfId: s.shelfId, row: s.row, col: s.col };
      await useDataStore.getState().placeBooks(ids, slot, s.layer);
      const ui = useUiStore.getState();
      ui.clearChecked();
      // Mode first: switching mode clears the selected slot.
      ui.setMode('isi');
      ui.selectSlot(slot, s.layer);
      ui.focusShelf(s.shelfId);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label="Saran tempat" className="suggestions">
      <small className="hint">Saran tempat</small>
      {list.length === 0 ? (
        <p className="hint">Tidak ada slot yang muat untuk semua buku ini.</p>
      ) : (
        list.map((s) => (
          <Button
            key={`${s.shelfId}|${s.row}|${s.col}|${s.layer}`}
            variant="outline"
            size="sm"
            // One per line, wrapping inside the narrow sheet instead of spilling out of it.
            className="h-auto min-h-7 w-full justify-between py-1 text-left whitespace-normal"
            disabled={busy}
            aria-label={`Taruh di ${label(s)}`}
            onClick={() => void place(s)}
          >
            {label(s)}
            {s.sameSeries && <span className="tag">seri sama</span>}
          </Button>
        ))
      )}
    </div>
  );
}
