import { create } from 'zustand';
import type { BookType, Layer, SlotRef } from '../domain/types';

export type Page = 'room' | 'collection';
export type Mode = 'tata' | 'isi';

/** The card for the book being pointed at while exploring, hanging under the screen point `x`, `y`; `pinned` keeps it after the pointer leaves. */
export interface ExploreCard {
  bookId: string;
  x: number;
  y: number;
  pinned: boolean;
}

export interface UiState {
  page: Page;
  mode: Mode;
  selectedShelfId: string | null;
  selectedSlot: SlotRef | null;
  selectedFurnitureId: string | null;
  selectedOpeningId: string | null;
  /** Which layer of the selected slot the slot panel shows and places into. */
  slotLayer: Layer;
  checkedBookIds: string[];
  highlightBookId: string | null;
  focusShelfId: string | null;
  unplacedFilter: string;
  /** Text in the collection page's "Cari seri" box. */
  collectionQuery: string;
  /** Tab of the catalog. */
  collectionType: BookType;
  /** Series (or single book title) opened from the catalog; null shows the catalog itself. */
  openSeries: string | null;
  /** Walking around the room (Jelajahi): no panels, no editing. */
  exploring: boolean;
  exploreCard: ExploreCard | null;
  /** Standing on a stool while exploring: the eye is higher, to see the back rows of tall shelves. */
  onStool: boolean;
  /** The room lit by a lamp at night instead of daylight; kept for the next visit. */
  night: boolean;
  /** A spotlight over every shelf; kept for the next visit. */
  spot: boolean;
  setPage(page: Page): void;
  setMode(mode: Mode): void;
  selectShelf(id: string | null): void;
  selectFurniture(id: string | null): void;
  selectOpening(id: string | null): void;
  selectSlot(slot: SlotRef | null, layer?: Layer): void;
  setSlotLayer(layer: Layer): void;
  toggleChecked(id: string): void;
  setChecked(ids: string[]): void;
  clearChecked(): void;
  focusBook(id: string | null, shelfId?: string | null): void;
  focusShelf(id: string | null): void;
  setUnplacedFilter(text: string): void;
  setCollectionQuery(text: string): void;
  setCollectionType(type: BookType): void;
  openSeriesView(name: string): void;
  /** Back to the catalog, on the tab of `type` when given. */
  closeSeries(type?: BookType): void;
  startExplore(): void;
  stopExplore(): void;
  setExploreCard(card: ExploreCard | null): void;
  setOnStool(on: boolean): void;
  setNight(on: boolean): void;
  setSpot(on: boolean): void;
}

const NIGHT_KEY = 'ownshelfbook.night';
const SPOT_KEY = 'ownshelfbook.spot';

export const createUiStore = () =>
  create<UiState>()((set, get) => ({
    page: 'room',
    mode: 'tata',
    selectedShelfId: null,
    selectedSlot: null,
    selectedFurnitureId: null,
    selectedOpeningId: null,
    // Fill the back row first: a slot opens on its back layer (single-layer shelves show the front).
    slotLayer: 'belakang',
    checkedBookIds: [],
    highlightBookId: null,
    focusShelfId: null,
    unplacedFilter: '',
    collectionQuery: '',
    collectionType: 'komik',
    openSeries: null,
    exploring: false,
    exploreCard: null,
    onStool: false,
    night: localStorage.getItem(NIGHT_KEY) === '1',
    spot: localStorage.getItem(SPOT_KEY) === '1',
    // Exploring belongs to the room page: leaving it ends the walk.
    setPage: (page) => set(page === 'room' ? { page } : { page, exploring: false, exploreCard: null }),
    setMode: (mode) => set({ mode, selectedSlot: null }),
    selectShelf: (selectedShelfId) => set({ selectedShelfId, selectedFurnitureId: null, selectedOpeningId: null }),
    selectSlot: (selectedSlot, slotLayer = 'belakang') =>
      set({ selectedSlot, slotLayer, selectedShelfId: selectedSlot?.shelfId ?? get().selectedShelfId, selectedFurnitureId: null, selectedOpeningId: null }),
    selectFurniture: (selectedFurnitureId) => set({ selectedFurnitureId, selectedShelfId: null, selectedSlot: null, selectedOpeningId: null }),
    selectOpening: (selectedOpeningId) => set({ selectedOpeningId, selectedShelfId: null, selectedSlot: null, selectedFurnitureId: null }),
    setSlotLayer: (slotLayer) => set({ slotLayer }),
    toggleChecked: (id) => {
      const ids = get().checkedBookIds;
      set({ checkedBookIds: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
    },
    setChecked: (checkedBookIds) => set({ checkedBookIds }),
    clearChecked: () => set({ checkedBookIds: [] }),
    focusBook: (highlightBookId, shelfId = null) => set({ highlightBookId, focusShelfId: shelfId }),
    focusShelf: (focusShelfId) => set({ focusShelfId }),
    setUnplacedFilter: (unplacedFilter) => set({ unplacedFilter }),
    setCollectionQuery: (collectionQuery) => set({ collectionQuery }),
    setCollectionType: (collectionType) => set({ collectionType }),
    openSeriesView: (openSeries) => set({ openSeries }),
    closeSeries: (type) => set({ openSeries: null, collectionType: type ?? get().collectionType }),
    startExplore: () => set({ exploring: true, selectedShelfId: null, selectedSlot: null, focusShelfId: null, exploreCard: null, onStool: false }),
    stopExplore: () => set({ exploring: false, exploreCard: null }),
    setExploreCard: (exploreCard) => set({ exploreCard }),
    setOnStool: (onStool) => set({ onStool }),
    setNight: (night) => {
      localStorage.setItem(NIGHT_KEY, night ? '1' : '0');
      set({ night });
    },
    setSpot: (spot) => {
      localStorage.setItem(SPOT_KEY, spot ? '1' : '0');
      set({ spot });
    },
  }));

export const useUiStore = createUiStore();
