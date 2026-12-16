import { db } from '../../src/persistence/db';
import { loadAll } from '../../src/persistence/repo';
import { createDataStore } from '../../src/store/dataStore';
import { setColumnCount, setRowCount } from '../../src/domain/shelves';
import { createShelf } from '../../src/domain/shelves';
import { toBackup } from '../../src/domain/backup';
import { overlappingOpenings } from '../../src/domain/openings';
import { DEFAULT_ROOM } from '../../src/persistence/db';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('addSeries persists and hydrates into a fresh store', async () => {
  const s1 = createDataStore();
  await s1.getState().hydrate();
  await s1.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const s2 = createDataStore();
  await s2.getState().hydrate();
  expect(s2.getState().loaded).toBe(true);
  expect(s2.getState().books.map((b) => b.volume).sort()).toEqual([1, 2, 3]);
});

async function storeWithPlacedBooks() {
  const s = createDataStore();
  await s.getState().hydrate();
  await s.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: 3 });
  const id = await s.getState().addShelf('kubus');
  const ids = s.getState().books.map((b) => b.id);
  await s.getState().placeBooks(ids, { shelfId: id, row: 3, col: 3 });
  return { s, id };
}

test('reshapeShelf returns books outside to unplaced', async () => {
  const { s, id } = await storeWithPlacedBooks();
  await s.getState().reshapeShelf(id, setRowCount(s.getState().shelves[0], 3));
  expect(s.getState().books).toHaveLength(3);
  expect(s.getState().books.every((b) => b.placement === null)).toBe(true);
  expect((await loadAll()).books.every((b) => b.placement === null)).toBe(true);
  expect(s.getState().shelves[0].rowHeightsCm).toHaveLength(3);
});

test('deleteShelf keeps its books unplaced', async () => {
  const { s, id } = await storeWithPlacedBooks();
  await s.getState().deleteShelf(id);
  expect(s.getState().shelves).toHaveLength(0);
  expect(s.getState().books).toHaveLength(3);
  expect(s.getState().books.every((b) => b.placement === null)).toBe(true);
  expect((await loadAll()).shelves).toHaveLength(0);
});

test('updateShelf clamps dimensions', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  const id = await s.getState().addShelf('rak-buku');
  await s.getState().updateShelf(id, { depthCm: -10, rowHeightsCm: [NaN, 1000] });
  expect(s.getState().shelves[0].depthCm).toBe(5);
  expect(s.getState().shelves[0].rowHeightsCm).toEqual([5, 300]);
});

test('setRoom clamps shelves inside the smaller room', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  const id = await s.getState().addShelf('rak-buku');
  await s.getState().updateShelf(id, { position: { x: 200, z: 0 } });
  await s.getState().setRoom({ widthCm: 100, depthCm: 100, heightCm: 260 });
  expect(Math.abs(s.getState().shelves[0].position.x)).toBeLessThanOrEqual(50 - 40);
});

test('deleteBooks keeps contiguous orders in the slot', async () => {
  const { s, id } = await storeWithPlacedBooks();
  const first = s.getState().books.find((b) => b.placement?.order === 0)!;
  await s.getState().deleteBooks([first.id]);
  const orders = s.getState().books.map((b) => b.placement!.order).sort();
  expect(orders).toEqual([0, 1]);
  expect(s.getState().books.every((b) => b.placement?.shelfId === id)).toBe(true);
});

test('importData rejects garbage and leaves data untouched', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  await s.getState().addSeries({ series: 'Keep', type: 'buku', from: 1, to: 2 });
  await expect(s.getState().importData('garbage')).rejects.toThrow();
  expect(s.getState().books).toHaveLength(2);
  expect((await loadAll()).books).toHaveLength(2);
});

test('export then import restores data', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  await s.getState().addSeries({ series: 'Keep', type: 'buku', from: 1, to: 2 });
  const text = s.getState().exportData();
  await s.getState().deleteBooks(s.getState().books.map((b) => b.id));
  await s.getState().importData(text);
  expect(s.getState().books).toHaveLength(2);
  expect((await loadAll()).books).toHaveLength(2);
});

test('reshapeShelf with fewer columns in one row only unplaces that row removed columns', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  const id = await s.getState().addShelf('kubus');
  const [a, b] = await s.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: 2 });
  await s.getState().placeBooks([a.id], { shelfId: id, row: 1, col: 3 });
  await s.getState().placeBooks([b.id], { shelfId: id, row: 1, col: 0 });
  await s.getState().reshapeShelf(id, setColumnCount(s.getState().shelves[0], 1, 2));
  expect(s.getState().shelves[0].colWidthsCm[1]).toHaveLength(2);
  const byId = Object.fromEntries((await loadAll()).books.map((x) => [x.id, x.placement]));
  expect(byId[a.id]).toBeNull();
  expect(byId[b.id]).not.toBeNull();
});

test('import refits rows whose widths do not fill the shelf', async () => {
  const shelf = { ...createShelf('rak-buku', 'R'), innerWidthCm: 80 };
  shelf.colWidthsCm = [[10, 10], [80], [80], [80], [80]];
  const s = createDataStore();
  await s.getState().importData(toBackup({ room: DEFAULT_ROOM, shelves: [shelf], books: [] }));
  expect(s.getState().shelves[0].colWidthsCm[0]).toEqual([10, 68]);
});

describe('two layers', () => {
  async function storeWithBack() {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: 4 });
    const id = await s.getState().addShelf('kubus');
    const [a, b, c, d] = s.getState().books.map((x) => x.id);
    await s.getState().placeBooks([a, b], { shelfId: id, row: 0, col: 0 });
    await s.getState().placeBooks([c, d], { shelfId: id, row: 0, col: 0 }, 'belakang');
    return { s, id, ids: [a, b, c, d] };
  }

  test('placeBooks on the back layer is saved and loads back', async () => {
    const { ids } = await storeWithBack();
    const fresh = createDataStore();
    await fresh.getState().hydrate();
    const layerOfId = (id: string) => fresh.getState().books.find((x) => x.id === id)!.placement!.layer;
    expect(ids.map(layerOfId)).toEqual(['depan', 'depan', 'belakang', 'belakang']);
  });

  test('moveToLayer is saved', async () => {
    const { s, ids } = await storeWithBack();
    await s.getState().moveToLayer(ids[0], 'belakang');
    const saved = (await loadAll()).books.find((x) => x.id === ids[0])!;
    expect(saved.placement!.layer).toBe('belakang');
  });

  test('a shelf made shallower than 26 cm sends its back layer to unplaced', async () => {
    const { s, id, ids } = await storeWithBack();
    await s.getState().reshapeShelf(id, { ...s.getState().shelves[0], depthCm: 20 });
    const byId = (x: string) => s.getState().books.find((b) => b.id === x)!;
    expect(ids.map((x) => byId(x).placement === null)).toEqual([false, false, true, true]);
    expect(s.getState().shelves[0].depthCm).toBe(20);
  });

  test('import drops back-layer books on shallow shelves and clamps the riser', async () => {
    const shallow = { ...createShelf('dinding', 'D'), backRiserCm: 99 };
    const deep = createShelf('kubus', 'K');
    const s0 = createDataStore();
    await s0.getState().hydrate();
    await s0.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: 2 });
    const [a, b] = s0.getState().books;
    const books = [
      { ...a, placement: { shelfId: shallow.id, row: 0, col: 0, order: 0, layer: 'belakang' as const } },
      { ...b, placement: { shelfId: deep.id, row: 0, col: 0, order: 0, layer: 'belakang' as const } },
    ];
    const s = createDataStore();
    await s.getState().importData(toBackup({ room: DEFAULT_ROOM, shelves: [shallow, deep], books }));
    expect(s.getState().books.find((x) => x.id === a.id)!.placement).toBeNull();
    expect(s.getState().books.find((x) => x.id === b.id)!.placement!.layer).toBe('belakang');
    expect(s.getState().shelves.find((x) => x.id === shallow.id)!.backRiserCm).toBe(15);
  });
});

test('moveBooksToLayer moves and saves several books at once', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  await s.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: 3 });
  const id = await s.getState().addShelf('kubus');
  const ids = s.getState().books.map((b) => b.id);
  await s.getState().placeBooks(ids, { shelfId: id, row: 0, col: 0 });
  await s.getState().moveBooksToLayer([ids[0], ids[2]], 'belakang');
  const saved = (await loadAll()).books;
  const layer = (x: string) => saved.find((b) => b.id === x)!.placement!.layer;
  expect(ids.map(layer)).toEqual(['belakang', 'depan', 'belakang']);
});

describe('filling slots', () => {
  async function store(n: number) {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().addSeries({ series: 'X', type: 'komik', from: 1, to: n });
    const id = await s.getState().addShelf('kubus');
    return { s, id, ids: s.getState().books.map((b) => b.id) };
  }

  test('fillSlot saves what fits and returns the rest', async () => {
    const { s, id, ids } = await store(25);
    const rest = await s.getState().fillSlot(ids, { shelfId: id, row: 0, col: 0 }, 'belakang');
    expect(rest).toEqual(ids.slice(22));
    expect((await loadAll()).books.filter((b) => b.placement?.layer === 'belakang')).toHaveLength(22);
  });

  test('flowToRight saves into the next slots and returns what is left', async () => {
    const { s, id, ids } = await store(30);
    const rest = await s.getState().flowToRight(ids, { shelfId: id, row: 0, col: 2 }, 'belakang');
    expect(rest).toEqual(ids.slice(22));
    expect((await loadAll()).books.filter((b) => b.placement?.col === 3)).toHaveLength(22);
  });
});

describe('spine images', () => {
  const img = 'data:image/webp;base64,AAA';

  test('setCover is saved and loads into a fresh store; removeCover deletes it', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().setCover('Naruto', img);
    const fresh = createDataStore();
    await fresh.getState().hydrate();
    expect(fresh.getState().covers).toEqual({ Naruto: img });
    await fresh.getState().removeCover('Naruto');
    expect(fresh.getState().covers).toEqual({});
    expect((await loadAll()).covers).toEqual([]);
  });

  test('export then import brings the images back', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().setCover('Naruto', img);
    const text = s.getState().exportData();
    await s.getState().removeCover('Naruto');
    await s.getState().importData(text);
    expect(s.getState().covers).toEqual({ Naruto: img });
  });

  test('importing an older backup without images keeps the images', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().setCover('Naruto', img);
    const old = JSON.parse(s.getState().exportData());
    old.version = 2;
    delete old.covers;
    await s.getState().importData(JSON.stringify(old));
    expect(s.getState().covers).toEqual({ Naruto: img });
    expect((await loadAll()).covers).toHaveLength(1);
  });

  test('an image outlives its books and shows again when the series comes back', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
    await s.getState().setCover('Naruto', img);
    await s.getState().deleteBooks(s.getState().books.map((b) => b.id));
    await s.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
    expect(s.getState().covers.Naruto).toBe(img);
  });
});

test('an image too big for a backup is refused when saving, so every export can be restored', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  const huge = 'data:image/png;base64,' + 'A'.repeat(300_001);
  await expect(s.getState().setCover('Naruto', huge)).rejects.toThrow('Gambar terlalu besar');
  expect(s.getState().covers).toEqual({});
});

describe('last published volumes', () => {
  test('setLastPublished is saved, loads into a fresh store, and null removes it', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().setLastPublished('Naruto', 72);
    const fresh = createDataStore();
    await fresh.getState().hydrate();
    expect(fresh.getState().lastPublished).toEqual({ Naruto: 72 });
    await fresh.getState().setLastPublished('Naruto', null);
    expect(fresh.getState().lastPublished).toEqual({});
    expect((await loadAll()).lastPublished).toEqual([]);
  });

  test('export then import brings them back; an older file keeps them', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().setLastPublished('Naruto', 72);
    const text = s.getState().exportData();
    await s.getState().setLastPublished('Naruto', null);
    await s.getState().importData(text);
    expect(s.getState().lastPublished).toEqual({ Naruto: 72 });
    const old = JSON.parse(text);
    delete old.lastPublished;
    await s.getState().setLastPublished('Naruto', 10);
    await s.getState().importData(JSON.stringify(old));
    expect(s.getState().lastPublished).toEqual({ Naruto: 10 });
  });

  test('a volume outside 1–9999 is refused', async () => {
    const s = createDataStore();
    await s.getState().hydrate();
    await expect(s.getState().setLastPublished('Naruto', 0)).rejects.toThrow('Volume terbit');
    expect(s.getState().lastPublished).toEqual({});
  });
});

describe('front covers per book', () => {
  const front = 'data:image/webp;base64,BBB';

  async function twoVolumes() {
    const s = createDataStore();
    await s.getState().hydrate();
    const [v1, v2] = await s.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
    return { s, v1, v2 };
  }

  test('each volume has its own front cover; it loads, exports and imports', async () => {
    const { s, v1, v2 } = await twoVolumes();
    await s.getState().setFront(v1.id, front);
    await s.getState().setFront(v2.id, 'data:image/webp;base64,CCC');
    const fresh = createDataStore();
    await fresh.getState().hydrate();
    expect(fresh.getState().fronts).toEqual({ [v1.id]: front, [v2.id]: 'data:image/webp;base64,CCC' });
    const text = fresh.getState().exportData();
    await fresh.getState().setFront(v1.id, null);
    expect(fresh.getState().fronts).toEqual({ [v2.id]: 'data:image/webp;base64,CCC' });
    await fresh.getState().importData(text);
    expect(fresh.getState().fronts[v1.id]).toBe(front);
  });

  test('the series spine image and the volume front covers do not touch each other', async () => {
    const { s, v1 } = await twoVolumes();
    await s.getState().setFront(v1.id, front);
    await s.getState().setCover('Naruto', 'data:image/webp;base64,AAA');
    await s.getState().removeCover('Naruto');
    expect(s.getState().fronts).toEqual({ [v1.id]: front });
  });

  test('deleting a book deletes its front cover', async () => {
    const { s, v1 } = await twoVolumes();
    await s.getState().setFront(v1.id, front);
    await s.getState().deleteBooks([v1.id]);
    expect(s.getState().fronts).toEqual({});
    expect((await loadAll()).fronts).toEqual([]);
  });

  test('a front cover too big for a backup is refused', async () => {
    const { s, v1 } = await twoVolumes();
    const huge = 'data:image/png;base64,' + 'A'.repeat(300_001);
    await expect(s.getState().setFront(v1.id, huge)).rejects.toThrow('Gambar terlalu besar');
    expect(s.getState().fronts).toEqual({});
  });
});

describe('renaming a series', () => {
  const spine = 'data:image/webp;base64,SPINE';

  async function naruto() {
    const s = createDataStore();
    await s.getState().hydrate();
    await s.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
    await s.getState().addBook({ title: 'Buku Seni', series: 'Naruto', type: 'komik' });
    await s.getState().addBook({ title: 'Bleach', type: 'komik' });
    await s.getState().setCover('Naruto', spine);
    await s.getState().setLastPublished('Naruto', 72);
    return s;
  }

  test('every book follows, with the spine image and the last published volume, also on disk', async () => {
    const s = await naruto();
    await s.getState().renameSeries('Naruto', '  Naruto Shippuden ');
    const names = (books: { title: string; series?: string }[]) => books.map((b) => `${b.series}/${b.title}`).sort();
    const wanted = ['Naruto Shippuden/Buku Seni', 'Naruto Shippuden/Naruto Shippuden', 'Naruto Shippuden/Naruto Shippuden', 'undefined/Bleach'];
    expect(names(s.getState().books)).toEqual(wanted);
    expect(s.getState().covers).toEqual({ 'Naruto Shippuden': spine });
    expect(s.getState().lastPublished).toEqual({ 'Naruto Shippuden': 72 });
    const saved = await loadAll();
    expect(names(saved.books)).toEqual(wanted);
    expect(saved.covers).toEqual([{ key: 'Naruto Shippuden', image: spine }]);
    expect(saved.lastPublished).toEqual([{ key: 'Naruto Shippuden', volume: 72 }]);
  });

  test('a single book gets the new title', async () => {
    const s = await naruto();
    await s.getState().renameSeries('Bleach', 'Bleach 1');
    expect(s.getState().books.find((b) => b.title === 'Bleach 1')).toMatchObject({ series: undefined });
  });

  test('an empty name, or one another series has, is refused; the same name changes nothing', async () => {
    const s = await naruto();
    const before = s.getState().books;
    await expect(s.getState().renameSeries('Naruto', '  ')).rejects.toThrow('Nama wajib diisi');
    await expect(s.getState().renameSeries('Naruto', 'Bleach')).rejects.toThrow('"Bleach" sudah ada di koleksi');
    await s.getState().renameSeries('Naruto', 'Naruto');
    expect(s.getState().books).toBe(before);
    expect(s.getState().covers).toEqual({ Naruto: spine });
  });

  test('leftovers of a deleted series under the new name do not mix in', async () => {
    const s = await naruto();
    await s.getState().setCover('One Piece', 'data:image/webp;base64,OLD');
    await s.getState().setLastPublished('One Piece', 100);
    await s.getState().renameSeries('Bleach', 'One Piece');
    expect(s.getState().covers).toEqual({ Naruto: spine });
    expect(s.getState().lastPublished).toEqual({ Naruto: 72 });
    expect((await loadAll()).covers).toEqual([{ key: 'Naruto', image: spine }]);
  });
});

describe('furniture', () => {
  async function fresh() {
    const s = createDataStore();
    await s.getState().hydrate();
    return s;
  }
  const reload = async () => (await fresh()).getState().furniture;

  test('a new piece is saved and comes back after hydrate', async () => {
    const s = await fresh();
    const id = await s.getState().addFurniture('meja');
    expect(s.getState().furniture.map((f) => f.id)).toEqual([id]);
    const back = await reload();
    expect(back).toHaveLength(1);
    expect(back[0].kind).toBe('meja');
  });

  test('updateFurniture clamps size and position', async () => {
    const s = await fresh();
    const id = await s.getState().addFurniture('meja');
    await s.getState().updateFurniture(id, { widthCm: 9999, position: { x: 5000, z: 0 } });
    const f = s.getState().furniture[0];
    expect(f.widthCm).toBe(500);
    expect(f.position.x).toBe(0);
    expect((await reload())[0].widthCm).toBe(500);
  });

  test('an unknown id is refused', async () => {
    const s = await fresh();
    await expect(s.getState().updateFurniture('nope', { widthCm: 10 })).rejects.toThrow('Furnitur tidak ditemukan');
    await expect(s.getState().duplicateFurniture('nope')).rejects.toThrow('Furnitur tidak ditemukan');
  });

  test('duplicate makes a second piece with its own id; delete removes it', async () => {
    const s = await fresh();
    const id = await s.getState().addFurniture('lemari');
    const copy = await s.getState().duplicateFurniture(id);
    expect(copy).not.toBe(id);
    expect(await reload()).toHaveLength(2);
    await s.getState().deleteFurniture(id);
    await s.getState().deleteFurniture(copy);
    expect(s.getState().furniture).toHaveLength(0);
    expect(await reload()).toHaveLength(0);
  });

  test('a failed save puts the furniture back', async () => {
    const s = await fresh();
    await s.getState().addFurniture('meja');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete();
    await s.getState().addFurniture('kursi');
    spy.mockRestore();
    expect(s.getState().furniture).toHaveLength(1);
    expect(s.getState().error).not.toBeNull();
  });

  test('exportData carries furniture', async () => {
    const s = await fresh();
    const id = await s.getState().addFurniture('meja');
    expect(JSON.parse(s.getState().exportData()).furniture.map((f: { id: string }) => f.id)).toEqual([id]);
  });

  test('importing a backup without furniture keeps the furniture', async () => {
    const s = await fresh();
    await s.getState().addFurniture('meja');
    await s.getState().importData(toBackup({ room: DEFAULT_ROOM, shelves: [], books: [] }));
    expect(s.getState().furniture).toHaveLength(1);
    expect(await reload()).toHaveLength(1);
  });

  test('importing a backup with furniture replaces it', async () => {
    const s = await fresh();
    await s.getState().addFurniture('meja');
    const other = createDataStore();
    await db.delete();
    await db.open();
    await other.getState().hydrate();
    await other.getState().addFurniture('kursi');
    await other.getState().addFurniture('kursi');
    const text = other.getState().exportData();
    await s.getState().importData(text);
    expect(s.getState().furniture).toHaveLength(2);
    expect(await reload()).toHaveLength(2);
  });

  test('a backup with two furniture of the same id is refused', async () => {
    const s = await fresh();
    await s.getState().addFurniture('meja');
    const f = s.getState().furniture[0];
    const text = toBackup({ room: DEFAULT_ROOM, shelves: [], books: [], furniture: [f, f] });
    await expect(s.getState().importData(text)).rejects.toThrow(/id ganda/);
  });
});

test('shrinking the room pulls furniture back inside', async () => {
  const s = createDataStore();
  await s.getState().hydrate();
  const id = await s.getState().addFurniture('meja');
  await s.getState().updateFurniture(id, { widthCm: 100, depthCm: 100, position: { x: 200, z: 0 } });
  await s.getState().setRoom({ ...DEFAULT_ROOM, widthCm: 200 });
  expect(s.getState().furniture[0].position.x).toBeLessThanOrEqual(50);
  expect((await loadAll()).furniture![0].position.x).toBeLessThanOrEqual(50);
});

describe('openings', () => {
  async function fresh() {
    const s = createDataStore();
    await s.getState().hydrate();
    return s;
  }
  const reload = async () => (await fresh()).getState().openings;

  test('a new window sits on the back wall at 0 and survives a reload', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('jendela');
    expect(s.getState().openings).toMatchObject([{ id, kind: 'jendela', wall: 'back', alongCm: 0 }]);
    expect(await reload()).toMatchObject([{ id, alongCm: 0 }]);
  });

  test('a second window takes the first free spot', async () => {
    const s = await fresh();
    await s.getState().addOpening('jendela');
    await s.getState().addOpening('jendela');
    expect(s.getState().openings[1].alongCm).toBe(105);
  });

  test('on a wall with no free spot the window is added at 0 and both overlap', async () => {
    const s = await fresh();
    await s.getState().setRoom({ ...DEFAULT_ROOM, widthCm: 100 });
    const a = await s.getState().addOpening('jendela');
    await s.getState().updateOpening(a, { widthCm: 60 });
    const b = await s.getState().addOpening('jendela-lebar');
    expect(s.getState().openings[1].alongCm).toBe(0);
    expect(overlappingOpenings(s.getState().openings)).toEqual(new Set([a, b]));
  });

  test('updateOpening clamps the size', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('jendela');
    await s.getState().updateOpening(id, { widthCm: 900 });
    expect(s.getState().openings[0].widthCm).toBe(DEFAULT_ROOM.widthCm - 20);
    expect((await reload())[0].widthCm).toBe(DEFAULT_ROOM.widthCm - 20);
  });

  test('moving to a shorter wall clamps along', async () => {
    const s = await fresh();
    await s.getState().setRoom({ widthCm: 800, depthCm: 400, heightCm: 250 });
    const id = await s.getState().addOpening('pintu');
    await s.getState().updateOpening(id, { alongCm: 200 });
    await s.getState().updateOpening(id, { wall: 'left' });
    expect(s.getState().openings[0].alongCm).toBe(150);
  });

  test('an unknown id is refused', async () => {
    const s = await fresh();
    await expect(s.getState().updateOpening('nope', { widthCm: 50 })).rejects.toThrow('Bukaan tidak ditemukan');
    await expect(s.getState().duplicateOpening('nope')).rejects.toThrow('Bukaan tidak ditemukan');
  });

  test('duplicate moves 20 along; delete removes', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('jendela');
    const copy = await s.getState().duplicateOpening(id);
    expect(copy).not.toBe(id);
    expect(s.getState().openings[1].alongCm).toBe(20);
    await s.getState().deleteOpening(id);
    await s.getState().deleteOpening(copy);
    expect(s.getState().openings).toHaveLength(0);
    expect(await reload()).toHaveLength(0);
  });

  test('shrinking the room re-clamps a wide window', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('jendela-lebar');
    await s.getState().setRoom({ widthCm: 200, depthCm: 400, heightCm: 150 });
    expect(s.getState().openings[0]).toMatchObject({ id, widthCm: 180, heightCm: 140, elevationCm: 0 });
    expect((await reload())[0]).toMatchObject({ widthCm: 180, heightCm: 140, elevationCm: 0 });
  });

  test('exportData carries openings', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('pintu');
    expect(JSON.parse(s.getState().exportData()).openings.map((o: { id: string }) => o.id)).toEqual([id]);
  });

  test('importing a v4 backup keeps the openings', async () => {
    const s = await fresh();
    await s.getState().addOpening('pintu');
    const v4 = { ...JSON.parse(toBackup({ room: DEFAULT_ROOM, shelves: [], books: [] })), version: 4 };
    delete v4.openings;
    await s.getState().importData(JSON.stringify(v4));
    expect(s.getState().openings).toHaveLength(1);
    expect(await reload()).toHaveLength(1);
  });

  test('a backup with openings replaces them; a duplicate id is refused', async () => {
    const s = await fresh();
    const id = await s.getState().addOpening('pintu');
    const o = s.getState().openings[0];
    await s.getState().importData(toBackup({ room: DEFAULT_ROOM, shelves: [], books: [], openings: [] }));
    expect(s.getState().openings).toHaveLength(0);
    const text = toBackup({ room: DEFAULT_ROOM, shelves: [], books: [], openings: [o, { ...o }] });
    await expect(s.getState().importData(text)).rejects.toThrow(/id ganda/);
    expect(id).toBe(o.id);
  });
});
