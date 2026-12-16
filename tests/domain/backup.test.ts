import { createBook } from '../../src/domain/books';
import { createFurniture } from '../../src/domain/furniture';
import { createOpening } from '../../src/domain/openings';
import { backupFileName, parseBackup, toBackup } from '../../src/domain/backup';
import { createShelf } from '../../src/domain/shelves';
import type { AppData } from '../../src/domain/types';

const data: AppData = {
  room: { widthCm: 500, depthCm: 400, heightCm: 260 },
  shelves: [createShelf('kubus', 'K')],
  books: [createBook({ title: 'Naruto', type: 'komik', series: 'Naruto', volume: 1 })],
};

test('round trip', () => {
  expect(parseBackup(toBackup(data))).toEqual(data);
});

test('rejects non-JSON', () => {
  expect(() => parseBackup('nope')).toThrow();
});

test('rejects other versions', () => {
  const obj = JSON.parse(toBackup(data));
  obj.version = 99;
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

test('rejects a book without title', () => {
  const obj = JSON.parse(toBackup(data));
  delete obj.books[0].title;
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

test('rejects a shelf with bad dimensions list', () => {
  const obj = JSON.parse(toBackup(data));
  obj.shelves[0].rowHeightsCm = 'x';
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

test('rejects missing room', () => {
  const obj = JSON.parse(toBackup(data));
  delete obj.room;
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

test('backupFileName uses local date', () => {
  expect(backupFileName(new Date(2026, 10, 3))).toBe('ownshelfbook-backup-2026-11-03.json');
});

test('writes version 4', () => {
  expect(JSON.parse(toBackup(data)).version).toBe(4);
});

test('v1 files are converted to per-row columns', () => {
  const obj = JSON.parse(toBackup(data));
  obj.version = 1;
  const { innerWidthCm: _i, ...shelf } = obj.shelves[0];
  obj.shelves = [{ ...shelf, colWidthsCm: [30, 40] }];
  const parsed = parseBackup(JSON.stringify(obj));
  expect(parsed.shelves[0].colWidthsCm).toEqual([[30, 40], [30, 40], [30, 40], [30, 40]]);
  expect(parsed.shelves[0].innerWidthCm).toBe(72);
});

test('v2 rejects column lists that do not match the rows', () => {
  const obj = JSON.parse(toBackup(data));
  obj.shelves[0].colWidthsCm = [[33]];
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

test('v2 rejects a shelf without inner width', () => {
  const obj = JSON.parse(toBackup(data));
  delete obj.shelves[0].innerWidthCm;
  expect(() => parseBackup(JSON.stringify(obj))).toThrow();
});

describe('layers in backups', () => {
  const withBack = () => {
    const obj = JSON.parse(toBackup(data));
    obj.books[0].placement = { shelfId: data.shelves[0].id, row: 0, col: 0, order: 0, layer: 'belakang' };
    obj.shelves[0].backRiserCm = 6;
    return obj;
  };

  test('a back-layer book and a riser height load as they are', () => {
    const d = parseBackup(JSON.stringify(withBack()));
    expect(d.books[0].placement!.layer).toBe('belakang');
    expect(d.shelves[0].backRiserCm).toBe(6);
  });

  test('an unknown layer or a riser that is not a number is rejected', () => {
    const badLayer = withBack();
    badLayer.books[0].placement.layer = 'samping';
    expect(() => parseBackup(JSON.stringify(badLayer))).toThrow('buku ke-1');
    const badRiser = withBack();
    badRiser.shelves[0].backRiserCm = 'x';
    expect(() => parseBackup(JSON.stringify(badRiser))).toThrow('rak ke-1');
  });

  test('older files without layers or risers still load', () => {
    const obj = JSON.parse(toBackup(data));
    obj.books[0].placement = { shelfId: data.shelves[0].id, row: 0, col: 0, order: 0 };
    const d = parseBackup(JSON.stringify(obj));
    expect(d.books[0].placement!.layer).toBeUndefined();
    expect(d.shelves[0].backRiserCm).toBeUndefined();
  });
});

describe('spine images in backups', () => {
  const withCovers = { ...data, covers: [{ key: 'Naruto', image: 'data:image/webp;base64,AAA' }] };

  test('images make the round trip', () => {
    expect(parseBackup(toBackup(withCovers))).toEqual(withCovers);
  });

  test('a version 2 file has no images', () => {
    const obj = JSON.parse(toBackup(data));
    obj.version = 2;
    expect(parseBackup(JSON.stringify(obj)).covers).toBeUndefined();
  });

  test('an image that is not an inline picture, or is too big, is rejected', () => {
    const notInline = JSON.parse(toBackup(withCovers));
    notInline.covers[0].image = 'http://x';
    expect(() => parseBackup(JSON.stringify(notInline))).toThrow('gambar ke-1');
    const huge = JSON.parse(toBackup(withCovers));
    huge.covers[0].image = 'data:image/webp;base64,' + 'A'.repeat(300_001 - 'data:image/webp;base64,'.length);
    expect(() => parseBackup(JSON.stringify(huge))).toThrow('gambar ke-1');
  });

  test('version 5 is still refused', () => {
    const obj = JSON.parse(toBackup(data));
    obj.version = 5;
    expect(() => parseBackup(JSON.stringify(obj))).toThrow();
  });
});

describe('last published volumes in backups', () => {
  const withLast = { ...data, lastPublished: [{ key: 'Naruto', volume: 72 }] };

  test('they make the round trip', () => {
    expect(parseBackup(toBackup(withLast))).toEqual(withLast);
  });

  test('a file without them has none', () => {
    expect(parseBackup(toBackup(data)).lastPublished).toBeUndefined();
  });

  test('a volume that is not a whole number from 1 to 9999 is rejected', () => {
    for (const volume of [0, 2.5, 10_000, '72']) {
      const obj = JSON.parse(toBackup(withLast));
      obj.lastPublished[0].volume = volume;
      expect(() => parseBackup(JSON.stringify(obj))).toThrow('volume terbit ke-1');
    }
  });
});

describe('front covers in backups', () => {
  const id = data.books[0].id;
  const withFront = { ...data, fronts: [{ bookId: id, image: 'data:image/webp;base64,BBB' }] };

  test('each book front cover makes the round trip', () => {
    expect(parseBackup(toBackup(withFront))).toEqual(withFront);
    expect(parseBackup(toBackup(data)).fronts).toBeUndefined();
  });

  test('a front cover that is not an inline picture, or is too big, is rejected', () => {
    const notInline = JSON.parse(toBackup(withFront));
    notInline.fronts[0].image = 'http://x';
    expect(() => parseBackup(JSON.stringify(notInline))).toThrow('sampul ke-1');
    const huge = JSON.parse(toBackup(withFront));
    huge.fronts[0].image = 'data:image/webp;base64,' + 'A'.repeat(300_001);
    expect(() => parseBackup(JSON.stringify(huge))).toThrow('sampul ke-1');
  });

  test('an older file with a front cover per series still loads; that front cover is dropped', () => {
    const old = JSON.parse(toBackup(data));
    old.covers = [
      { key: 'Naruto', image: 'data:image/webp;base64,AAA', front: 'data:image/webp;base64,BBB' },
      { key: 'Bleach', front: 'data:image/webp;base64,CCC' },
    ];
    expect(parseBackup(JSON.stringify(old)).covers).toEqual([{ key: 'Naruto', image: 'data:image/webp;base64,AAA' }]);
  });
});

describe('ISBN in backups', () => {
  test('a book ISBN makes the round trip; a non-text ISBN is rejected', () => {
    const withIsbn = { ...data, books: [{ ...data.books[0], isbn: '9781421506203' }] };
    expect(parseBackup(toBackup(withIsbn))).toEqual(withIsbn);
    const bad = JSON.parse(toBackup(withIsbn));
    bad.books[0].isbn = 9781421506203;
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('buku ke-1');
  });
});

describe('furniture in backups', () => {
  const sofa = createFurniture('sofa');
  const withFurniture = { ...data, furniture: [sofa] };

  test('furniture makes the round trip', () => {
    expect(parseBackup(toBackup(withFurniture)).furniture).toEqual([sofa]);
  });

  test('a version 3 file without furniture loads with no furniture key', () => {
    const obj = JSON.parse(toBackup(data));
    obj.version = 3;
    expect('furniture' in parseBackup(JSON.stringify(obj))).toBe(false);
  });

  test('an unknown kind or a non-number size is rejected', () => {
    for (const bad of [{ ...sofa, kind: 'kulkas' }, { ...sofa, widthCm: 'x' }, { ...sofa, color: 'red' }]) {
      const obj = JSON.parse(toBackup(withFurniture));
      obj.furniture = [bad];
      expect(() => parseBackup(JSON.stringify(obj))).toThrow(/furnitur ke-1/);
    }
  });

  test('a furniture list that is not a list is rejected', () => {
    const obj = JSON.parse(toBackup(data));
    obj.furniture = {};
    expect(() => parseBackup(JSON.stringify(obj))).toThrow(/daftar furnitur/);
  });
});

describe('openings in backups', () => {
  const door = createOpening('pintu', 'back', 100);
  const round = createOpening('jendela-bulat', 'left', 150);
  const withOpenings = { ...data, openings: [door, round] };

  test('openings make the round trip', () => {
    expect(parseBackup(toBackup(withOpenings)).openings).toEqual([door, round]);
  });

  test('a version 4 file without openings loads with no openings key', () => {
    const obj = JSON.parse(toBackup(data));
    obj.version = 4;
    expect('openings' in parseBackup(JSON.stringify(obj))).toBe(false);
  });

  test('a bad kind, wall, size, colour or hinge is rejected', () => {
    for (const bad of [
      { ...door, kind: 'gerbang' },
      { ...door, wall: 'up' },
      { ...door, widthCm: 'x' },
      { ...door, color: 'red' },
      { ...door, hinge: 'middle' },
    ]) {
      const obj = JSON.parse(toBackup(withOpenings));
      obj.openings = [bad];
      expect(() => parseBackup(JSON.stringify(obj))).toThrow(/bukaan ke-1/);
    }
  });

  test('an openings list that is not a list is rejected', () => {
    const obj = JSON.parse(toBackup(data));
    obj.openings = {};
    expect(() => parseBackup(JSON.stringify(obj))).toThrow(/daftar bukaan/);
  });

  test('version 6 is refused', () => {
    const obj = JSON.parse(toBackup(data));
    obj.version = 6;
    expect(() => parseBackup(JSON.stringify(obj))).toThrow(/versi 6/);
  });
});
