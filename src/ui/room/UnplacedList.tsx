import { Minus } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { groupBooks } from '../collection/CollectionPage';
import { bookLabel } from '../common/labels';
import { SlotSuggestions } from './SlotSuggestions';

export function UnplacedList({ onCollapse }: { onCollapse?(): void } = {}) {
  const books = useDataStore((s) => s.books);
  const checked = useUiStore((s) => s.checkedBookIds);
  const toggleChecked = useUiStore((s) => s.toggleChecked);
  const setChecked = useUiStore((s) => s.setChecked);
  const filter = useUiStore((s) => s.unplacedFilter);
  const setFilter = useUiStore((s) => s.setUnplacedFilter);
  const highlight = useUiStore((s) => s.highlightBookId);

  const unplaced = useMemo(() => books.filter((b) => b.placement === null), [books]);
  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? unplaced.filter((b) => `${bookLabel(b)} ${b.series ?? ''} ${b.author ?? ''}`.toLowerCase().includes(q)) : unplaced;
    return groupBooks(list);
  }, [unplaced, filter]);
  const checkedSet = new Set(checked);

  const toggleGroup = (ids: string[], all: boolean) => {
    const rest = checked.filter((id) => !ids.includes(id));
    setChecked(all ? rest : [...rest, ...ids]);
  };

  return (
    <section aria-label="Belum ditata" className="unplaced">
      <header className="row">
        <h3 className="grow">Belum ditata</h3>
        <small className="count">{unplaced.length}</small>
        {onCollapse && (
          <Button variant="ghost" size="icon-sm" aria-label="Sembunyikan Belum ditata" title="Sembunyikan" onClick={onCollapse}>
            <Minus aria-hidden />
          </Button>
        )}
      </header>
      <Input
        type="search"
        placeholder="Saring judul…"
        aria-label="Saring buku belum ditata"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {checked.length > 0 && (
        <div className="row checked-bar">
          <span className="grow">{checked.length} dipilih</span>
          <Button variant="ghost" size="sm" onClick={() => setChecked([])}>
            Batal pilih
          </Button>
        </div>
      )}
      {checked.length > 0 && <SlotSuggestions ids={checked} />}
      {unplaced.length === 0 && <p className="hint">Semua buku sudah ditata.</p>}
      {groups.map(([name, list]) => {
        const ids = list.map((b) => b.id);
        const all = ids.every((id) => checkedSet.has(id));
        const some = !all && ids.some((id) => checkedSet.has(id));
        return (
          <div key={name} className="unplaced-group">
            <label className="row group-head">
              <Checkbox checked={all ? true : some ? 'indeterminate' : false} onCheckedChange={() => toggleGroup(ids, all)} aria-label={`Pilih semua ${name}`} />
              <strong className="grow">{name}</strong>
              <small>{list.length}</small>
            </label>
            <ul>
              {list.map((b) => (
                <li key={b.id} className={b.id === highlight ? 'highlight' : undefined}>
                  <label className="row">
                    <Checkbox checked={checkedSet.has(b.id)} onCheckedChange={() => toggleChecked(b.id)} aria-label={bookLabel(b)} />
                    <span className="swatch" style={{ background: b.color }} />
                    <span>{bookLabel(b)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
