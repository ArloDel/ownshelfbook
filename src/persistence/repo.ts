import type { AppData, Book, BookFront, Cover, Furniture, LastPublished, Opening, Room, Shelf } from '../domain/types';
import { db, DEFAULT_ROOM } from './db';

export async function loadAll(): Promise<AppData> {
  const [books, shelves, roomRow, covers, lastPublished, fronts, furnitureRow, openingsRow] = await Promise.all([
    db.books.toArray(),
    db.shelves.toArray(),
    db.meta.get('room'),
    db.covers.toArray(),
    db.lastPublished.toArray(),
    db.fronts.toArray(),
    db.meta.get('furniture'),
    db.meta.get('openings'),
  ]);
  return {
    room: (roomRow?.value as Room | undefined) ?? DEFAULT_ROOM,
    shelves,
    books,
    covers,
    fronts,
    lastPublished,
    furniture: (furnitureRow?.value as Furniture[] | undefined) ?? [],
    openings: (openingsRow?.value as Opening[] | undefined) ?? [],
  };
}

export async function saveBooks(books: Book[]): Promise<void> {
  if (books.length) await db.books.bulkPut(books);
}

export async function deleteBooks(ids: string[]): Promise<void> {
  if (ids.length) await db.books.bulkDelete(ids);
}

export async function saveShelves(shelves: Shelf[]): Promise<void> {
  if (shelves.length) await db.shelves.bulkPut(shelves);
}

export async function deleteShelf(id: string): Promise<void> {
  await db.shelves.delete(id);
}

export async function saveRoom(room: Room): Promise<void> {
  await db.meta.put({ key: 'room', value: room });
}

export async function saveFurniture(list: Furniture[]): Promise<void> {
  await db.meta.put({ key: 'furniture', value: list });
}

export async function saveOpenings(list: Opening[]): Promise<void> {
  await db.meta.put({ key: 'openings', value: list });
}

export async function saveCover(cover: Cover): Promise<void> {
  await db.covers.put(cover);
}

export async function deleteCover(key: string): Promise<void> {
  await db.covers.delete(key);
}

export async function saveFront(f: BookFront): Promise<void> {
  await db.fronts.put(f);
}

export async function deleteFronts(bookIds: string[]): Promise<void> {
  if (bookIds.length) await db.fronts.bulkDelete(bookIds);
}

export async function saveLastPublished(l: LastPublished): Promise<void> {
  await db.lastPublished.put(l);
}

export async function deleteLastPublished(key: string): Promise<void> {
  await db.lastPublished.delete(key);
}

/** Replace everything; images and last published volumes are replaced only when given. */
export async function replaceAll(d: AppData): Promise<void> {
  await db.transaction('rw', [db.books, db.shelves, db.meta, db.covers, db.lastPublished, db.fronts], async () => {
    // meta.clear() would wipe furniture and openings; keep the old lists when the import has none (old backups).
    const kept = d.furniture === undefined ? await db.meta.get('furniture') : undefined;
    const keptOpenings = d.openings === undefined ? await db.meta.get('openings') : undefined;
    await Promise.all([db.books.clear(), db.shelves.clear(), db.meta.clear()]);
    await db.books.bulkPut(d.books);
    await db.shelves.bulkPut(d.shelves);
    await db.meta.put({ key: 'room', value: d.room });
    if (d.furniture !== undefined) await saveFurniture(d.furniture);
    else if (kept) await db.meta.put(kept);
    if (d.openings !== undefined) await saveOpenings(d.openings);
    else if (keptOpenings) await db.meta.put(keptOpenings);
    if (d.covers !== undefined) {
      await db.covers.clear();
      await db.covers.bulkPut(d.covers);
    }
    if (d.fronts !== undefined) {
      await db.fronts.clear();
      await db.fronts.bulkPut(d.fronts);
    }
    if (d.lastPublished !== undefined) {
      await db.lastPublished.clear();
      await db.lastPublished.bulkPut(d.lastPublished);
    }
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** Run several writes as one IndexedDB transaction: all succeed or none do. */
export async function transact(fn: () => Promise<void>): Promise<void> {
  await db.transaction('rw', [db.books, db.shelves, db.meta, db.covers, db.lastPublished, db.fronts], fn);
}
