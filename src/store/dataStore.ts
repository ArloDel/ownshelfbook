import { create } from 'zustand';
import { isLastPublishedVolume, MAX_COVER_CHARS, MAX_LAST_PUBLISHED, parseBackup, toBackup } from '../domain/backup';
import { createBook, createSeriesBooks, type NewBookInput, type NewSeriesInput } from '../domain/books';
import {
  fillLayer,
  flowRight,
  layerOf,
  moveBooksToLayer as moveBooksToLayerDomain,
  moveInSlot as moveInSlotDomain,
  moveToLayer as moveToLayerDomain,
  normalizeOrders,
  placeBooks as placeBooksDomain,
  returnBooksOutside,
  sortLayer,
  type SortBy,
  unplaceBooks as unplaceBooksDomain,
} from '../domain/placement';
import {
  canDoubleStack,
  clampDim,
  clampRiser,
  clampShelfToRoom,
  createShelf,
  fitRow,
  MAX_INNER_WIDTH_CM,
  MAX_ROWS_COLS,
  minInnerWidth,
} from '../domain/shelves';
import type { AppData, Book, Cover, LastPublished, Layer, Room, Shelf, ShelfModel, SlotRef } from '../domain/types';
import { DEFAULT_ROOM } from '../persistence/db';
import * as repo from '../persistence/repo';

export type BookPatch = Partial<Omit<Book, 'id' | 'placement'>>;

export interface DataState {
  loaded: boolean;
  room: Room;
  shelves: Shelf[];
  books: Book[];
  /** Series spine images by series key (`series ?? title`), as data URLs. */
  covers: Record<string, string>;
  /** Series front covers by series key, as data URLs. */
  fronts: Record<string, string>;
  /** Last published volume by series key. */
  lastPublished: Record<string, number>;
  /** Last persistence/load error, shown to the user; null when all is well. */
  error: string | null;
  clearError(): void;
  hydrate(): Promise<void>;
  addBook(input: NewBookInput): Promise<Book>;
  addSeries(input: NewSeriesInput): Promise<Book[]>;
  updateBook(id: string, patch: BookPatch): Promise<void>;
  deleteBooks(ids: string[]): Promise<void>;
  addShelf(model: ShelfModel): Promise<string>;
  updateShelf(id: string, patch: Partial<Shelf>): Promise<void>;
  /** Replace a shelf's shape (rows, columns, widths); books in slots that no longer exist go back to Belum ditata. */
  reshapeShelf(id: string, shape: Shelf): Promise<void>;
  duplicateShelf(id: string): Promise<string>;
  deleteShelf(id: string): Promise<void>;
  placeBooks(ids: string[], slot: SlotRef, layer?: Layer): Promise<void>;
  /** Move a placed book to the end of the other layer of its slot. */
  moveToLayer(id: string, layer: Layer): Promise<void>;
  /** Move several placed books to the end of `layer` in their own slots, keeping their order. */
  moveBooksToLayer(ids: string[], layer: Layer): Promise<void>;
  /** Put books into one layer of a slot only as far as they fit; resolves to the ids that did not fit. */
  fillSlot(ids: string[], slot: SlotRef, layer: Layer): Promise<string[]>;
  /** Put books into the same layer of the slots to the right of `slot`; resolves to the ids still left. */
  flowToRight(ids: string[], slot: SlotRef, layer: Layer): Promise<string[]>;
  unplaceBooks(ids: string[]): Promise<void>;
  moveInSlot(id: string, index: number): Promise<void>;
  /** Re-order one layer of a slot by series, title or author. */
  sortSlot(slot: SlotRef, layer: Layer, by: SortBy): Promise<void>;
  setRoom(room: Room): Promise<void>;
  importData(text: string): Promise<void>;
  exportData(): string;
  /** Save a series' spine image; its front cover is left as it is. */
  setCover(key: string, image: string): Promise<void>;
  /** Remove a series' spine image; its front cover stays. */
  removeCover(key: string): Promise<void>;
  /** Save a series' front cover, or remove it with null; the spine image is left as it is. */
  setFront(key: string, front: string | null): Promise<void>;
  /** Mark the last published volume of a series; null clears it. */
  setLastPublished(key: string, volume: number | null): Promise<void>;
}

/** Books whose object identity changed between two arrays (domain functions keep unchanged books by reference). */
const changedBooks = (before: Book[], after: Book[]) => {
  const prev = new Map(before.map((b) => [b.id, b]));
  return after.filter((b) => prev.get(b.id) !== b);
};

const clampRoom = (r: Room): Room => {
  const ok = (v: number, d: number) => Math.max(50, Number.isFinite(v) && v > 0 ? v : d);
  return {
    widthCm: ok(r.widthCm, DEFAULT_ROOM.widthCm),
    depthCm: ok(r.depthCm, DEFAULT_ROOM.depthCm),
    heightCm: ok(r.heightCm, DEFAULT_ROOM.heightCm),
  };
};

const DIM_FALLBACK = 30;

/** Keep rows, per-row columns and the inner width consistent; every row fills the shelf exactly. */
function sanitizeShape(s: Shelf): Pick<Shelf, 'rowHeightsCm' | 'colWidthsCm' | 'innerWidthCm' | 'boardThicknessCm'> {
  const b = Number.isFinite(s.boardThicknessCm) && s.boardThicknessCm > 0 ? Math.min(s.boardThicknessCm, 10) : 2;
  const heights = s.rowHeightsCm.slice(0, MAX_ROWS_COLS).map(clampDim);
  const rowHeightsCm = heights.length ? heights : [33];
  const source = s.colWidthsCm.length ? s.colWidthsCm : [[Number.isFinite(s.innerWidthCm) ? s.innerWidthCm : 76]];
  const cols = rowHeightsCm.map((_, i) => {
    const row = source[i] ?? source[source.length - 1];
    return (row.length ? row : [DIM_FALLBACK]).slice(0, MAX_ROWS_COLS);
  });
  const fallback = cols[0].reduce((a, w) => a + (Number.isFinite(w) ? w : 0), 0) + (cols[0].length - 1) * b;
  const wanted = Number.isFinite(s.innerWidthCm) && s.innerWidthCm > 0 ? s.innerWidthCm : fallback;
  const minimum = minInnerWidth({ ...s, boardThicknessCm: b, colWidthsCm: cols });
  const innerWidthCm = Math.min(MAX_INNER_WIDTH_CM, Math.max(minimum, wanted));
  return { rowHeightsCm, boardThicknessCm: b, innerWidthCm, colWidthsCm: cols.map((row) => fitRow(row, innerWidthCm, b)) };
}

function sanitizeShelf(s: Shelf, room: Room): Shelf {
  const elevation = Number.isFinite(s.elevationCm) ? Math.min(Math.max(0, s.elevationCm), room.heightCm) : 0;
  const rotation = Number.isFinite(s.rotationY) ? ((s.rotationY % 360) + 360) % 360 : 0;
  return clampShelfToRoom(
    {
      ...s,
      ...sanitizeShape(s),
      depthCm: clampDim(s.depthCm),
      ...(s.backRiserCm !== undefined ? { backRiserCm: clampRiser(s.backRiserCm) } : {}),
      elevationCm: elevation,
      rotationY: rotation,
      position: {
        x: Number.isFinite(s.position.x) ? s.position.x : 0,
        z: Number.isFinite(s.position.z) ? s.position.z : 0,
      },
    },
    room,
  );
}

/** Make imported data safe: unique ids, sane sizes, placements only into slots that exist. */
function normaliseImport(d: AppData): AppData {
  const dupe = (ids: string[]) => ids.find((id, i) => ids.indexOf(id) !== i);
  if (dupe(d.books.map((b) => b.id)) || dupe(d.shelves.map((s) => s.id))) {
    throw new Error('File cadangan tidak valid: ada id ganda');
  }
  const room = clampRoom(d.room);
  const shelves = d.shelves.map((s) => sanitizeShelf(s, room));
  const byId = new Map(shelves.map((s) => [s.id, s]));
  const books = d.books.map((b) => {
    const p = b.placement;
    if (!p) return b;
    const s = byId.get(p.shelfId);
    const valid =
      s &&
      (layerOf(p) === 'depan' || canDoubleStack(s)) &&
      Number.isInteger(p.row) &&
      Number.isInteger(p.col) &&
      p.row >= 0 &&
      p.col >= 0 &&
      p.row < s.rowHeightsCm.length &&
      p.col < s.colWidthsCm[p.row].length;
    return valid ? b : { ...b, placement: null };
  });
  return { room, shelves, books: normalizeOrders(books), covers: d.covers, lastPublished: d.lastPublished };
}

function nextShelfName(shelves: Shelf[]): string {
  const nums = shelves.map((s) => /^Rak (\d+)$/.exec(s.name)?.[1]).filter(Boolean).map(Number);
  return `Rak ${Math.max(shelves.length, ...nums, 0) + 1}`;
}

const toCoverMap = (list: Cover[]): Record<string, string> =>
  Object.fromEntries(list.flatMap((c) => (c.image ? [[c.key, c.image]] : [])));
const toFrontMap = (list: Cover[]): Record<string, string> =>
  Object.fromEntries(list.flatMap((c) => (c.front ? [[c.key, c.front]] : [])));
const toLastMap = (list: LastPublished[]): Record<string, number> => Object.fromEntries(list.map((l) => [l.key, l.volume]));

const SAVE_ERROR = 'Perubahan gagal disimpan ke penyimpanan browser dan dibatalkan. Coba lagi, atau ekspor cadangan.';

export const createDataStore = () =>
  create<DataState>()((set, get) => {
    /**
     * Apply a state change optimistically, then persist it in one transaction.
     * If the write fails, restore the previous state and surface an error — never keep
     * a change on screen that is not on disk.
     */
    async function commit(
      next: Partial<Pick<DataState, 'books' | 'shelves' | 'room' | 'covers' | 'fronts' | 'lastPublished'>>,
      write: () => Promise<void>,
    ): Promise<boolean> {
      const { books, shelves, room, covers, fronts, lastPublished } = get();
      set(next);
      try {
        await repo.transact(write);
        return true;
      } catch (err) {
        console.error(err);
        set({ books, shelves, room, covers, fronts, lastPublished, error: SAVE_ERROR });
        return false;
      }
    }

    function shelfById(id: string) {
      const s = get().shelves.find((x) => x.id === id);
      if (!s) throw new Error('Rak tidak ditemukan');
      return s;
    }

    async function commitBooks(next: Book[]) {
      const changed = changedBooks(get().books, next);
      await commit({ books: next }, () => repo.saveBooks(changed));
    }

    /** Store one series' spine image and front cover; null leaves that picture out, and no picture at all drops the row. */
    async function savePictures(key: string, image: string | null, front: string | null) {
      // Never keep an image a backup could not carry back in: that export would be refused on restore.
      if ((image?.length ?? 0) > MAX_COVER_CHARS || (front?.length ?? 0) > MAX_COVER_CHARS) {
        throw new Error('Gambar terlalu besar untuk disimpan. Pilih gambar lain.');
      }
      const { [key]: _spine, ...covers } = get().covers;
      const { [key]: _front, ...fronts } = get().fronts;
      if (image) covers[key] = image;
      if (front) fronts[key] = front;
      await commit({ covers, fronts }, () =>
        image || front
          ? repo.saveCover({ key, ...(image ? { image } : {}), ...(front ? { front } : {}) })
          : repo.deleteCover(key),
      );
    }

    const replaceShelf =(shelf: Shelf) => get().shelves.map((s) => (s.id === shelf.id ? shelf : s));

    return {
      loaded: false,
      room: DEFAULT_ROOM,
      shelves: [],
      books: [],
      covers: {},
      fronts: {},
      lastPublished: {},
      error: null,

      clearError: () => set({ error: null }),

      async hydrate() {
        try {
          const { covers, lastPublished, ...data } = await repo.loadAll();
          set({ ...data, covers: toCoverMap(covers ?? []), fronts: toFrontMap(covers ?? []), lastPublished: toLastMap(lastPublished ?? []), loaded: true, error: null });
        } catch (err) {
          console.error(err);
          set({ error: 'Gagal memuat data dari penyimpanan browser. Muat ulang halaman untuk mencoba lagi.' });
        }
      },

      async addBook(input) {
        const book = createBook(input);
        const ok = await commit({ books: [...get().books, book] }, () => repo.saveBooks([book]));
        if (!ok) throw new Error(SAVE_ERROR);
        return book;
      },

      async addSeries(input) {
        const books = createSeriesBooks(input);
        const ok = await commit({ books: [...get().books, ...books] }, () => repo.saveBooks(books));
        if (!ok) throw new Error(SAVE_ERROR);
        return books;
      },

      async updateBook(id, patch) {
        const { id: _ignoreId, placement: _ignorePlacement, ...rest } = patch as Partial<Book>;
        await commitBooks(get().books.map((b) => (b.id === id ? { ...b, ...rest } : b)));
      },

      async deleteBooks(ids) {
        const gone = new Set(ids);
        const before = get().books;
        const next = normalizeOrders(before.filter((b) => !gone.has(b.id)));
        const changed = changedBooks(before, next);
        await commit({ books: next }, async () => {
          await repo.deleteBooks(ids);
          await repo.saveBooks(changed);
        });
      },

      async addShelf(model) {
        const { room, shelves } = get();
        const shelf = clampShelfToRoom(createShelf(model, nextShelfName(shelves)), room);
        await commit({ shelves: [...shelves, shelf] }, () => repo.saveShelves([shelf]));
        return shelf.id;
      },

      async updateShelf(id, patch) {
        const shelf = sanitizeShelf({ ...shelfById(id), ...patch, id }, get().room);
        await commit({ shelves: replaceShelf(shelf) }, () => repo.saveShelves([shelf]));
      },

      async reshapeShelf(id, shape) {
        const reshaped = sanitizeShelf({ ...shelfById(id), ...shape, id }, get().room);
        const before = get().books;
        const books = returnBooksOutside(before, reshaped);
        const changed = changedBooks(before, books);
        await commit({ books, shelves: replaceShelf(reshaped) }, async () => {
          await repo.saveBooks(changed);
          await repo.saveShelves([reshaped]);
        });
      },

      async duplicateShelf(id) {
        const src = shelfById(id);
        const copy = clampShelfToRoom(
          {
            ...src,
            id: crypto.randomUUID(),
            name: `${src.name} (salinan)`,
            position: { x: src.position.x + 20, z: src.position.z },
            rowHeightsCm: [...src.rowHeightsCm],
            colWidthsCm: src.colWidthsCm.map((row) => [...row]),
          },
          get().room,
        );
        await commit({ shelves: [...get().shelves, copy] }, () => repo.saveShelves([copy]));
        return copy.id;
      },

      async deleteShelf(id) {
        const before = get().books;
        const books = returnBooksOutside(before, { id, rowHeightsCm: [], colWidthsCm: [] });
        const changed = changedBooks(before, books);
        await commit({ books, shelves: get().shelves.filter((s) => s.id !== id) }, async () => {
          await repo.saveBooks(changed);
          await repo.deleteShelf(id);
        });
      },

      async placeBooks(ids, slot, layer = 'depan') {
        await commitBooks(placeBooksDomain(get().books, ids, slot, layer));
      },

      async moveToLayer(id, layer) {
        await commitBooks(moveToLayerDomain(get().books, id, layer));
      },

      async fillSlot(ids, slot, layer) {
        const r = fillLayer(get().books, ids, shelfById(slot.shelfId), slot, layer);
        if (r.placed.length) await commitBooks(r.books);
        return r.rest;
      },

      async flowToRight(ids, slot, layer) {
        const r = flowRight(get().books, ids, shelfById(slot.shelfId), slot, layer);
        if (r.placed.length) await commitBooks(r.books);
        return r.rest;
      },

      async moveBooksToLayer(ids, layer) {
        await commitBooks(moveBooksToLayerDomain(get().books, ids, layer));
      },

      async unplaceBooks(ids) {
        await commitBooks(unplaceBooksDomain(get().books, ids));
      },

      async moveInSlot(id, index) {
        await commitBooks(moveInSlotDomain(get().books, id, index));
      },

      async sortSlot(slot, layer, by) {
        await commitBooks(sortLayer(get().books, slot, layer, by));
      },

      async setRoom(room) {
        const r = clampRoom(room);
        const shelves = get().shelves.map((s) => clampShelfToRoom(s, r));
        await commit({ room: r, shelves }, async () => {
          await repo.saveRoom(r);
          await repo.saveShelves(shelves);
        });
      },

      async importData(text) {
        const data = normaliseImport(parseBackup(text));
        await repo.replaceAll(data);
        const { covers, lastPublished, ...rest } = data;
        // A backup without images (or last published volumes) leaves the saved ones alone.
        set({
          ...rest,
          ...(covers ? { covers: toCoverMap(covers), fronts: toFrontMap(covers) } : {}),
          ...(lastPublished ? { lastPublished: toLastMap(lastPublished) } : {}),
          error: null,
        });
      },

      exportData() {
        const { room, shelves, books, covers, fronts, lastPublished } = get();
        return toBackup({
          room,
          shelves,
          books,
          covers: [...new Set([...Object.keys(covers), ...Object.keys(fronts)])].map((key) => ({
            key,
            ...(covers[key] ? { image: covers[key] } : {}),
            ...(fronts[key] ? { front: fronts[key] } : {}),
          })),
          lastPublished: Object.entries(lastPublished).map(([key, volume]) => ({ key, volume })),
        });
      },

      async setCover(key, image) {
        await savePictures(key, image, get().fronts[key] ?? null);
      },

      async removeCover(key) {
        await savePictures(key, null, get().fronts[key] ?? null);
      },

      async setFront(key, front) {
        await savePictures(key, get().covers[key] ?? null, front);
      },

      async setLastPublished(key, volume) {
        const { [key]: _old, ...rest } = get().lastPublished;
        if (volume === null) {
          await commit({ lastPublished: rest }, () => repo.deleteLastPublished(key));
          return;
        }
        if (!isLastPublishedVolume(volume)) throw new Error(`Volume terbit harus bilangan bulat 1–${MAX_LAST_PUBLISHED}.`);
        await commit({ lastPublished: { ...rest, [key]: volume } }, () => repo.saveLastPublished({ key, volume }));
      },
    };
  });

export const useDataStore = createDataStore();
