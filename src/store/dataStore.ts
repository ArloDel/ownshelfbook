import { create } from 'zustand';
import { seriesKey } from '../domain/covers';
import { createFurniture, sanitizeFurniture } from '../domain/furniture';
import { createOpening, overlappingOpenings, sanitizeOpening, wallLength } from '../domain/openings';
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
import type { AppData, Book, BookFront, Furniture, FurnitureKind, Opening, OpeningKind, Cover, LastPublished, Layer, Room, Shelf, ShelfModel, SlotRef } from '../domain/types';
import { DEFAULT_ROOM } from '../persistence/db';
import * as repo from '../persistence/repo';

export type BookPatch = Partial<Omit<Book, 'id' | 'placement'>>;

export interface DataState {
  loaded: boolean;
  room: Room;
  shelves: Shelf[];
  furniture: Furniture[];
  openings: Opening[];
  books: Book[];
  /** Series spine images by series key (`series ?? title`), as data URLs. */
  covers: Record<string, string>;
  /** Front covers by book id, as data URLs: every volume has its own. */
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
  /** Rename a series (or the title of a single book); its spine image and last published volume follow. */
  renameSeries(key: string, name: string): Promise<void>;
  deleteBooks(ids: string[]): Promise<void>;
  addShelf(model: ShelfModel): Promise<string>;
  updateShelf(id: string, patch: Partial<Shelf>): Promise<void>;
  /** Replace a shelf's shape (rows, columns, widths); books in slots that no longer exist go back to Belum ditata. */
  reshapeShelf(id: string, shape: Shelf): Promise<void>;
  duplicateShelf(id: string): Promise<string>;
  deleteShelf(id: string): Promise<void>;
  /** A new piece in the middle of the room. */
  addFurniture(kind: FurnitureKind): Promise<string>;
  updateFurniture(id: string, patch: Partial<Furniture>): Promise<void>;
  duplicateFurniture(id: string): Promise<string>;
  deleteFurniture(id: string): Promise<void>;
  /** A new door or window on the back wall, at the first free spot along it. */
  addOpening(kind: OpeningKind): Promise<string>;
  updateOpening(id: string, patch: Partial<Opening>): Promise<void>;
  duplicateOpening(id: string): Promise<string>;
  deleteOpening(id: string): Promise<void>;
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
  setCover(key: string, image: string): Promise<void>;
  removeCover(key: string): Promise<void>;
  /** Save one book's front cover, or remove it with null. */
  setFront(bookId: string, image: string | null): Promise<void>;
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
  if (dupe(d.books.map((b) => b.id)) || dupe(d.shelves.map((s) => s.id)) || dupe((d.furniture ?? []).map((f) => f.id)) || dupe((d.openings ?? []).map((o) => o.id))) {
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
  // A front cover only comes in with its book.
  const ids = new Set(books.map((b) => b.id));
  const fronts = d.fronts?.filter((f) => ids.has(f.bookId));
  return {
    room,
    shelves,
    books: normalizeOrders(books),
    covers: d.covers,
    fronts,
    lastPublished: d.lastPublished,
    ...(d.furniture ? { furniture: d.furniture.map((f) => sanitizeFurniture(f, room)) } : {}),
    ...(d.openings ? { openings: d.openings.map((o) => sanitizeOpening(o, room)) } : {}),
  };
}

function nextShelfName(shelves: Shelf[]): string {
  const nums = shelves.map((s) => /^Rak (\d+)$/.exec(s.name)?.[1]).filter(Boolean).map(Number);
  return `Rak ${Math.max(shelves.length, ...nums, 0) + 1}`;
}

const toCoverMap = (list: Cover[]): Record<string, string> =>
  Object.fromEntries(list.flatMap((c) => (c.image ? [[c.key, c.image]] : [])));
const toFrontMap = (list: BookFront[]): Record<string, string> => Object.fromEntries(list.map((f) => [f.bookId, f.image]));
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
      next: Partial<Pick<DataState, 'books' | 'shelves' | 'furniture' | 'openings' | 'room' | 'covers' | 'fronts' | 'lastPublished'>>,
      write: () => Promise<void>,
    ): Promise<boolean> {
      const { books, shelves, furniture, openings, room, covers, fronts, lastPublished } = get();
      set(next);
      try {
        await repo.transact(write);
        return true;
      } catch (err) {
        console.error(err);
        set({ books, shelves, furniture, openings, room, covers, fronts, lastPublished, error: SAVE_ERROR });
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

    /** Never keep an image a backup could not carry back in: that export would be refused on restore. */
    function checkImageSize(image: string) {
      if (image.length > MAX_COVER_CHARS) throw new Error('Gambar terlalu besar untuk disimpan. Pilih gambar lain.');
    }

    function furnitureById(id: string) {
      const f = get().furniture.find((x) => x.id === id);
      if (!f) throw new Error('Furnitur tidak ditemukan');
      return f;
    }

    const saveFurniture = (next: Furniture[]) => commit({ furniture: next }, () => repo.saveFurniture(next));

    function openingById(id: string) {
      const o = get().openings.find((x) => x.id === id);
      if (!o) throw new Error('Bukaan tidak ditemukan');
      return o;
    }

    const saveOpenings = (next: Opening[]) => commit({ openings: next }, () => repo.saveOpenings(next));

    const replaceShelf = (shelf: Shelf) => get().shelves.map((s) => (s.id === shelf.id ? shelf : s));

    return {
      loaded: false,
      room: DEFAULT_ROOM,
      shelves: [],
      furniture: [],
      openings: [],
      books: [],
      covers: {},
      fronts: {},
      lastPublished: {},
      error: null,

      clearError: () => set({ error: null }),

      async hydrate() {
        try {
          const { covers, fronts, lastPublished, ...data } = await repo.loadAll();
          set({ ...data, covers: toCoverMap(covers ?? []), fronts: toFrontMap(fronts ?? []), lastPublished: toLastMap(lastPublished ?? []), loaded: true, error: null });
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

      async renameSeries(key, name) {
        const to = name.trim();
        if (!to) throw new Error('Nama wajib diisi');
        if (to === key) return;
        const { books, covers, lastPublished } = get();
        // Two series joined by accident could not be told apart again.
        if (books.some((b) => seriesKey(b) === to)) throw new Error(`"${to}" sudah ada di koleksi`);
        const next = books.map((b) => {
          if (seriesKey(b) !== key) return b;
          // Volumes carry the series name as title; a book with a title of its own keeps it.
          return { ...b, title: b.title === key ? to : b.title, ...(b.series ? { series: to } : {}) };
        });
        // What a deleted series left under the new name goes too.
        const { [key]: cover, [to]: _oldCover, ...otherCovers } = covers;
        const { [key]: last, [to]: _oldLast, ...otherLast } = lastPublished;
        const ok = await commit(
          {
            books: next,
            covers: cover === undefined ? otherCovers : { ...otherCovers, [to]: cover },
            lastPublished: last === undefined ? otherLast : { ...otherLast, [to]: last },
          },
          async () => {
            await repo.saveBooks(changedBooks(books, next));
            for (const k of [key, to]) {
              await repo.deleteCover(k);
              await repo.deleteLastPublished(k);
            }
            if (cover !== undefined) await repo.saveCover({ key: to, image: cover });
            if (last !== undefined) await repo.saveLastPublished({ key: to, volume: last });
          },
        );
        if (!ok) throw new Error(SAVE_ERROR);
      },

      async deleteBooks(ids) {
        const gone = new Set(ids);
        const before = get().books;
        const next = normalizeOrders(before.filter((b) => !gone.has(b.id)));
        const changed = changedBooks(before, next);
        // A deleted book takes its front cover with it.
        const fronts = Object.fromEntries(Object.entries(get().fronts).filter(([id]) => !gone.has(id)));
        await commit({ books: next, fronts }, async () => {
          await repo.deleteBooks(ids);
          await repo.deleteFronts(ids);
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

      async addFurniture(kind) {
        const f = sanitizeFurniture(createFurniture(kind), get().room);
        await saveFurniture([...get().furniture, f]);
        return f.id;
      },

      async updateFurniture(id, patch) {
        const f = sanitizeFurniture({ ...furnitureById(id), ...patch, id }, get().room);
        await saveFurniture(get().furniture.map((x) => (x.id === id ? f : x)));
      },

      async duplicateFurniture(id) {
        const src = furnitureById(id);
        const copy = sanitizeFurniture({ ...src, id: crypto.randomUUID(), position: { x: src.position.x + 20, z: src.position.z } }, get().room);
        await saveFurniture([...get().furniture, copy]);
        return copy.id;
      },

      async deleteFurniture(id) {
        await saveFurniture(get().furniture.filter((f) => f.id !== id));
      },

      async addOpening(kind) {
        const { room, openings } = get();
        const base = sanitizeOpening(createOpening(kind), room);
        const reach = Math.max(0, wallLength(room, base.wall) / 2 - 5 - base.widthCm / 2);
        let o = base;
        search: for (let step = 0; step <= reach; step += 5) {
          for (const along of step === 0 ? [0] : [step, -step]) {
            const c = { ...base, alongCm: along };
            if (!overlappingOpenings([...openings, c]).has(c.id)) {
              o = c;
              break search;
            }
          }
        }
        await saveOpenings([...openings, o]);
        return o.id;
      },

      async updateOpening(id, patch) {
        const o = sanitizeOpening({ ...openingById(id), ...patch, id }, get().room);
        await saveOpenings(get().openings.map((x) => (x.id === id ? o : x)));
      },

      async duplicateOpening(id) {
        const src = openingById(id);
        const copy = sanitizeOpening({ ...src, id: crypto.randomUUID(), alongCm: src.alongCm + 20 }, get().room);
        await saveOpenings([...get().openings, copy]);
        return copy.id;
      },

      async deleteOpening(id) {
        await saveOpenings(get().openings.filter((o) => o.id !== id));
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
        const furniture = get().furniture.map((f) => sanitizeFurniture(f, r));
        const openings = get().openings.map((o) => sanitizeOpening(o, r));
        await commit({ room: r, shelves, furniture, openings }, async () => {
          await repo.saveRoom(r);
          await repo.saveShelves(shelves);
          await repo.saveFurniture(furniture);
          await repo.saveOpenings(openings);
        });
      },

      async importData(text) {
        const data = normaliseImport(parseBackup(text));
        await repo.replaceAll(data);
        const { covers, fronts, lastPublished, ...rest } = data;
        // A backup without images (or last published volumes) leaves the saved ones alone.
        set({
          ...rest,
          ...(covers ? { covers: toCoverMap(covers) } : {}),
          ...(fronts ? { fronts: toFrontMap(fronts) } : {}),
          ...(lastPublished ? { lastPublished: toLastMap(lastPublished) } : {}),
          error: null,
        });
      },

      exportData() {
        const { room, shelves, furniture, openings, books, covers, fronts, lastPublished } = get();
        return toBackup({
          room,
          shelves,
          furniture,
          openings,
          books,
          covers: Object.entries(covers).map(([key, image]) => ({ key, image })),
          fronts: Object.entries(fronts).map(([bookId, image]) => ({ bookId, image })),
          lastPublished: Object.entries(lastPublished).map(([key, volume]) => ({ key, volume })),
        });
      },

      async setCover(key, image) {
        checkImageSize(image);
        await commit({ covers: { ...get().covers, [key]: image } }, () => repo.saveCover({ key, image }));
      },

      async removeCover(key) {
        const { [key]: _gone, ...rest } = get().covers;
        await commit({ covers: rest }, () => repo.deleteCover(key));
      },

      async setFront(bookId, image) {
        const { [bookId]: _old, ...rest } = get().fronts;
        if (image === null) {
          await commit({ fronts: rest }, () => repo.deleteFronts([bookId]));
          return;
        }
        checkImageSize(image);
        await commit({ fronts: { ...rest, [bookId]: image } }, () => repo.saveFront({ bookId, image }));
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
