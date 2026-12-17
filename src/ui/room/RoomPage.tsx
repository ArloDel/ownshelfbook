import { Footprints, Lamp, Moon } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useDataStore } from '../../store/dataStore';
import { useUiStore, type Mode } from '../../store/uiStore';
import { isTypingTarget } from '../scene/walk';
import { AddFurnitureMenu } from './AddFurnitureMenu';
import { AddOpeningMenu } from './AddOpeningMenu';
import { AddShelfMenu } from './AddShelfMenu';
import { ExploreCard } from './ExploreCard';
import { FurniturePanel } from './FurniturePanel';
import { OpeningPanel } from './OpeningPanel';
import { PhotoButton } from './PhotoButton';
import { RoomSettings } from './RoomSettings';
import { ShelfPanel } from './ShelfPanel';
import { SlotPanel } from './SlotPanel';
import { UnplacedList } from './UnplacedList';

const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: 'tata', label: 'Tata', hint: 'Atur letak dan bentuk rak' },
  { mode: 'isi', label: 'Isi', hint: 'Taruh buku ke slot rak' },
];

const HINTS: Record<Mode, string> = {
  tata: 'Klik rak untuk memilih, seret untuk menggeser. Seret area kosong untuk memutar kamera.',
  isi: 'Centang buku di Belum ditata, lalu taruh di slot ini.',
};
// three.js is most of the app's code: the panels show first, the 3D room follows when it has loaded.
const LazyScene = lazy(() => import('../scene/Scene').then((m) => ({ default: m.Scene })));
const Scene = () => (
  <Suspense fallback={null}>
    <LazyScene />
  </Suspense>
);

const PICK_SLOT = 'Klik salah satu slot rak di ruang 3D untuk mengisinya.';

/** The 3D room fills the page; lists and editors float over it and appear only when needed. */
/** True while the mouse is locked to the 3D view (exploring with mouse look). */
function usePointerLocked() {
  const [locked, setLocked] = useState(() => !!document.pointerLockElement);
  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement);
    document.addEventListener('pointerlockchange', onChange);
    return () => document.removeEventListener('pointerlockchange', onChange);
  }, []);
  return locked;
}

export function RoomPage() {
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const checkedCount = useUiStore((s) => s.checkedBookIds.length);
  const selectedShelfId = useUiStore((s) => s.selectedShelfId);
  const shelfSelected = useDataStore((s) => s.shelves.some((x) => x.id === selectedShelfId));
  const selectedFurnitureId = useUiStore((s) => s.selectedFurnitureId);
  const furnitureSelected = useDataStore((s) => s.furniture.some((x) => x.id === selectedFurnitureId));
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const openingSelected = useDataStore((s) => s.openings.some((x) => x.id === selectedOpeningId));
  const slot = useUiStore((s) => s.selectedSlot);
  const slotShelf = useDataStore((s) => s.shelves.find((x) => x.id === slot?.shelfId));
  const unplacedCount = useDataStore((s) => s.books.filter((b) => b.placement === null).length);
  const [listOpen, setListOpen] = useState(true);
  const exploring = useUiStore((s) => s.exploring);
  const locked = usePointerLocked();
  const night = useUiStore((s) => s.night);
  const spot = useUiStore((s) => s.spot);
  const { startExplore } = useUiStore.getState();

  // Esc while exploring: first let go of a pinned book card, then leave. Space steps on or off the stool.
  useEffect(() => {
    if (!exploring) return;
    const onKey = (e: KeyboardEvent) => {
      const ui = useUiStore.getState();
      // A focused button answers Space itself; a text field keeps its space.
      if (e.code === 'Space' && !e.repeat && !isTypingTarget(e.target) && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        ui.setOnStool(!ui.onStool);
      }
      // Letter shortcuts: not while typing, not held down, not with a modifier (Ctrl+N is the browser's).
      const shortcut = !e.repeat && !isTypingTarget(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey;
      if (shortcut && e.code === 'KeyN') ui.setNight(!ui.night);
      if (shortcut && e.code === 'KeyL') ui.setSpot(!ui.spot);
      if (shortcut && e.code === 'KeyQ') ui.stopExplore();
      if (e.key !== 'Escape') return;
      if (ui.exploreCard?.pinned) ui.setExploreCard(null);
      else ui.stopExplore();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exploring]);

  const slotSelected =
    !!slot && !!slotShelf && slot.row < slotShelf.rowHeightsCm.length && slot.col < slotShelf.colWidthsCm[slot.row].length;

  let caption = HINTS[mode];
  if (mode === 'isi' && !slotSelected) {
    caption = checkedCount > 0 ? `${PICK_SLOT} ${checkedCount} buku dipilih dan siap ditaruh.` : PICK_SLOT;
  }

  if (exploring) {
    return (
      <div className="room exploring">
        <div className="canvas-wrap">
          <Scene />
        </div>
        {/* No buttons: the keys do it all, so nothing covers the room. Not locked yet, the hint stays. */}
        <p key={String(locked)} className={locked ? 'explore-hint' : 'explore-hint waiting'}>
          {locked
            ? 'Gerak mouse untuk menoleh · klik lantai untuk berjalan ke sana · WASD jalan · Shift lari · Space bangku · N malam · L sorot · Q keluar · Esc lepas mouse'
            : 'Klik untuk menoleh dengan mouse · WASD jalan · Shift lari · Space bangku · N malam · L sorot · Q keluar'}
        </p>
        {locked && <div className="explore-aim" aria-hidden />}
        <ExploreCard />
      </div>
    );
  }

  return (
    <div className="room">
      <div className="canvas-wrap">
        <Scene />
      </div>

      {listOpen ? (
        <aside className="sheet sheet-left">
          <UnplacedList onCollapse={() => setListOpen(false)} />
        </aside>
      ) : (
        <Button variant="outline" className="sheet-chip" aria-expanded={false} onClick={() => setListOpen(true)}>
          Belum ditata <span className="count">{unplacedCount}</span>
        </Button>
      )}

      {mode === 'tata' && shelfSelected && (
        <aside className="sheet sheet-right" aria-label="Pengaturan rak">
          <ShelfPanel />
        </aside>
      )}
      {mode === 'tata' && furnitureSelected && (
        <aside className="sheet sheet-right" aria-label="Pengaturan furnitur">
          <FurniturePanel />
        </aside>
      )}
      {mode === 'tata' && openingSelected && (
        <aside className="sheet sheet-right" aria-label="Pengaturan pintu/jendela">
          <OpeningPanel />
        </aside>
      )}
      {mode === 'isi' && slotSelected && (
        <aside className="sheet sheet-right" aria-label="Panel slot">
          <SlotPanel />
        </aside>
      )}

      <div className="room-dock">
        <p className="caption">{caption}</p>
        <div role="toolbar" aria-label="Alat ruang" className="room-toolbar">
          <ToggleGroup
            type="single"
            role="radiogroup"
            aria-label="Mode"
            spacing={0}
            value={mode}
            // Radix lets a single toggle group go empty; keep one mode always on.
            onValueChange={(v) => v && setMode(v as Mode)}
            className="rounded-full bg-muted p-0.5"
          >
            {MODES.map((m) => (
              <ToggleGroupItem
                key={m.mode}
                value={m.mode}
                title={m.hint}
                size="sm"
                className="rounded-full! px-4! text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm"
              >
                {m.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Separator orientation="vertical" className="mx-1 h-6!" />
          <Button variant="ghost" onClick={startExplore}>
            <Footprints data-icon="inline-start" aria-hidden />
            Jelajahi
          </Button>
          <PhotoButton />
          <Button variant="ghost" className="aria-pressed:bg-muted" aria-pressed={night} onClick={() => useUiStore.getState().setNight(!night)}>
            <Moon data-icon="inline-start" aria-hidden />
            Lampu malam
          </Button>
          <Button variant="ghost" className="aria-pressed:bg-muted" aria-pressed={spot} onClick={() => useUiStore.getState().setSpot(!spot)}>
            <Lamp data-icon="inline-start" aria-hidden />
            Sorot rak
          </Button>
          <AddShelfMenu />
          <AddFurnitureMenu />
          <AddOpeningMenu />
          <RoomSettings />
        </div>
      </div>
    </div>
  );
}
