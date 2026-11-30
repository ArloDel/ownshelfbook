import { db, DEFAULT_ROOM } from '../../src/persistence/db';
import { deleteLastPublished, loadAll, replaceAll, saveLastPublished } from '../../src/persistence/repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const naruto = { key: 'Naruto', volume: 72 };
const empty = { room: DEFAULT_ROOM, shelves: [], books: [] };

test('a last published volume is saved, loaded and deleted', async () => {
  await saveLastPublished(naruto);
  expect((await loadAll()).lastPublished).toEqual([naruto]);
  await deleteLastPublished('Naruto');
  expect((await loadAll()).lastPublished).toEqual([]);
});

test('replacing all data keeps them unless new ones are given', async () => {
  await saveLastPublished(naruto);
  await replaceAll({ ...empty, lastPublished: undefined });
  expect((await loadAll()).lastPublished).toEqual([naruto]);
  await replaceAll({ ...empty, lastPublished: [] });
  expect((await loadAll()).lastPublished).toEqual([]);
});
