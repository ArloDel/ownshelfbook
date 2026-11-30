import Dexie, { type EntityTable } from 'dexie';
import { migrateShelfV1 } from '../domain/shelves';
import type { Book, BookFront, Cover, LastPublished, Room, Shelf, ShelfV1 } from '../domain/types';

export const DEFAULT_ROOM: Room = { widthCm: 500, depthCm: 400, heightCm: 260 };

interface MetaRow {
  key: string;
  value: unknown;
}

export const db = new Dexie('ownshelfbook') as Dexie & {
  books: EntityTable<Book, 'id'>;
  shelves: EntityTable<Shelf, 'id'>;
  meta: EntityTable<MetaRow, 'key'>;
  covers: EntityTable<Cover, 'key'>;
  lastPublished: EntityTable<LastPublished, 'key'>;
  fronts: EntityTable<BookFront, 'bookId'>;
};

const STORES = {
  books: 'id, series, placement.shelfId',
  shelves: 'id',
  meta: 'key',
};

db.version(1).stores(STORES);

// v2: per-row columns. Old shelves had one flat colWidthsCm list shared by every row.
db.version(2)
  .stores(STORES)
  .upgrade((tx) =>
    tx
      .table('shelves')
      .toCollection()
      .modify((shelf: Shelf | ShelfV1) => {
        if (typeof shelf.colWidthsCm[0] === 'number') Object.assign(shelf, migrateShelfV1(shelf as ShelfV1));
      }),
  );

// v3: series spine images.
db.version(3).stores({ ...STORES, covers: 'key' });

// v4: last published volume per series.
db.version(4).stores({ ...STORES, covers: 'key', lastPublished: 'key' });

// v5: front covers belong to each book. A front cover kept per series is dropped, and so is a
// series row that held nothing else.
db.version(5)
  .stores({ ...STORES, covers: 'key', lastPublished: 'key', fronts: 'bookId' })
  .upgrade(async (tx) => {
    const covers = tx.table('covers');
    await covers.toCollection().modify((c: Partial<Cover> & { front?: string }) => {
      delete c.front;
    });
    await covers.filter((c: Partial<Cover>) => !c.image).delete();
  });
