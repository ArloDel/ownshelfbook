import { FURNITURE_PRESETS } from './furniture';
import { OPENING_PRESETS } from './openings';
import { migrateShelfV1 } from './shelves';
import type { AppData, Book, BookFront, Cover, Furniture, LastPublished, Opening, Room, Shelf, ShelfV1 } from './types';

export const BACKUP_VERSION = 5;
/** Longest image (characters of its data URL) a backup may carry, ~220 KB: stops large photos coming in. */
export const MAX_COVER_CHARS = 300_000;
/** Highest volume a series can be marked as published up to, and the highest a new or edited book can have. */
export const MAX_LAST_PUBLISHED = 9999;

export const isLastPublishedVolume = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_LAST_PUBLISHED;

export function toBackup(d: AppData): string {
  const body = {
    version: BACKUP_VERSION,
    room: d.room,
    shelves: d.shelves,
    books: d.books,
    ...(d.covers ? { covers: d.covers } : {}),
    ...(d.fronts ? { fronts: d.fronts } : {}),
    ...(d.lastPublished ? { lastPublished: d.lastPublished } : {}),
    ...(d.furniture ? { furniture: d.furniture } : {}),
    ...(d.openings ? { openings: d.openings } : {}),
  };
  return JSON.stringify(body, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNumList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isNum);
const optStr = (v: unknown) => v === undefined || isStr(v);

function fail(what: string): never {
  throw new Error(`File cadangan tidak valid: ${what}`);
}

function checkRoom(r: unknown): Room {
  if (!isObj(r) || !isNum(r.widthCm) || !isNum(r.depthCm) || !isNum(r.heightCm)) fail('data ruangan');
  return r as unknown as Room;
}

function checkShelf(s: unknown, i: number, version: number): Shelf {
  const ok =
    isObj(s) &&
    isStr(s.id) &&
    isStr(s.name) &&
    ['rak-buku', 'kubus', 'dinding', 'rendah'].includes(s.model as string) &&
    isObj(s.position) &&
    isNum(s.position.x) &&
    isNum(s.position.z) &&
    isNum(s.rotationY) &&
    isNum(s.elevationCm) &&
    isNumList(s.rowHeightsCm) &&
    (version === 1
      ? isNumList(s.colWidthsCm)
      : isNum(s.innerWidthCm) &&
        Array.isArray(s.colWidthsCm) &&
        Array.isArray(s.rowHeightsCm) &&
        s.colWidthsCm.length === s.rowHeightsCm.length &&
        s.colWidthsCm.every(isNumList)) &&
    isNum(s.depthCm) &&
    isNum(s.boardThicknessCm) &&
    isStr(s.color) &&
    (s.backRiserCm === undefined || isNum(s.backRiserCm));
  if (!ok) fail(`rak ke-${i + 1}`);
  return version === 1 ? migrateShelfV1(s as unknown as ShelfV1) : (s as unknown as Shelf);
}

function checkBook(b: unknown, i: number): Book {
  const p = isObj(b) ? b.placement : undefined;
  const placementOk =
    p === null ||
    (isObj(p) &&
      isStr(p.shelfId) &&
      isNum(p.row) &&
      isNum(p.col) &&
      isNum(p.order) &&
      (p.layer === undefined || p.layer === 'depan' || p.layer === 'belakang'));
  const ok =
    isObj(b) &&
    isStr(b.id) &&
    isStr(b.title) &&
    (b.type === 'komik' || b.type === 'buku') &&
    optStr(b.series) &&
    (b.volume === undefined || isNum(b.volume)) &&
    optStr(b.author) &&
    optStr(b.notes) &&
    optStr(b.isbn) &&
    isStr(b.color) &&
    isNum(b.thicknessCm) &&
    isNum(b.heightCm) &&
    isNum(b.createdAt) &&
    placementOk;
  if (!ok) fail(`buku ke-${i + 1}`);
  return b as unknown as Book;
}

const isInlineImage = (v: unknown): v is string => isStr(v) && v.startsWith('data:image/') && v.length <= MAX_COVER_CHARS;

/**
 * A series spine image. Files from before front covers moved to each book may carry a `front`
 * per series, even without a spine image: that front cover is dropped (null for a row with nothing left).
 */
function checkCover(c: unknown, i: number): Cover | null {
  const ok =
    isObj(c) &&
    isStr(c.key) &&
    (c.image !== undefined || c.front !== undefined) &&
    (c.image === undefined || isInlineImage(c.image)) &&
    (c.front === undefined || isInlineImage(c.front));
  if (!ok) fail(`gambar ke-${i + 1}`);
  return c.image === undefined ? null : { key: c.key as string, image: c.image as string };
}

function checkFront(f: unknown, i: number): BookFront {
  if (!isObj(f) || !isStr(f.bookId) || !isInlineImage(f.image)) fail(`sampul ke-${i + 1}`);
  return { bookId: f.bookId as string, image: f.image as string };
}

function checkLastPublished(l: unknown, i: number): LastPublished {
  if (!isObj(l) || !isStr(l.key) || !isLastPublishedVolume(l.volume)) fail(`volume terbit ke-${i + 1}`);
  return { key: l.key as string, volume: l.volume as number };
}

function checkFurniture(f: unknown, i: number): Furniture {
  const ok =
    isObj(f) &&
    isStr(f.id) &&
    isStr(f.kind) &&
    Object.hasOwn(FURNITURE_PRESETS, f.kind) &&
    isObj(f.position) &&
    isNum(f.position.x) &&
    isNum(f.position.z) &&
    isNum(f.rotationY) &&
    isNum(f.elevationCm) &&
    isNum(f.widthCm) &&
    isNum(f.depthCm) &&
    isNum(f.heightCm) &&
    isStr(f.color) &&
    /^#[0-9a-f]{6}$/i.test(f.color);
  if (!ok) fail(`furnitur ke-${i + 1}`);
  return f as unknown as Furniture;
}

function checkOpening(o: unknown, i: number): Opening {
  const ok =
    isObj(o) &&
    isStr(o.id) &&
    isStr(o.kind) &&
    Object.hasOwn(OPENING_PRESETS, o.kind) &&
    isStr(o.wall) &&
    ['back', 'left', 'front', 'right'].includes(o.wall) &&
    isNum(o.alongCm) &&
    isNum(o.widthCm) &&
    isNum(o.heightCm) &&
    isNum(o.elevationCm) &&
    isStr(o.color) &&
    /^#[0-9a-f]{6}$/i.test(o.color) &&
    (o.hinge === undefined || o.hinge === 'left' || o.hinge === 'right') &&
    (o.swing === undefined || o.swing === 'in' || o.swing === 'out');
  if (!ok) fail(`bukaan ke-${i + 1}`);
  return o as unknown as Opening;
}

export function parseBackup(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    fail('bukan file JSON');
  }
  if (!isObj(raw)) fail('format tidak dikenal');
  const version = raw.version;
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== BACKUP_VERSION) fail(`versi ${String(version)} tidak didukung`);
  if (raw.covers !== undefined && !Array.isArray(raw.covers)) fail('daftar gambar');
  if (raw.lastPublished !== undefined && !Array.isArray(raw.lastPublished)) fail('daftar volume terbit');
  if (raw.fronts !== undefined && !Array.isArray(raw.fronts)) fail('daftar sampul');
  if (raw.furniture !== undefined && !Array.isArray(raw.furniture)) fail('daftar furnitur');
  if (raw.openings !== undefined && !Array.isArray(raw.openings)) fail('daftar bukaan');
  if (!Array.isArray(raw.shelves) || !Array.isArray(raw.books)) fail('daftar rak/buku tidak ada');
  return {
    room: checkRoom(raw.room),
    shelves: raw.shelves.map((sh, i) => checkShelf(sh, i, version as number)),
    books: raw.books.map(checkBook),
    ...(Array.isArray(raw.covers) ? { covers: raw.covers.map(checkCover).filter((c): c is Cover => c !== null) } : {}),
    ...(Array.isArray(raw.fronts) ? { fronts: raw.fronts.map(checkFront) } : {}),
    ...(Array.isArray(raw.lastPublished) ? { lastPublished: raw.lastPublished.map(checkLastPublished) } : {}),
    ...(Array.isArray(raw.furniture) ? { furniture: raw.furniture.map(checkFurniture) } : {}),
    ...(Array.isArray(raw.openings) ? { openings: raw.openings.map(checkOpening) } : {}),
  };
}

export function backupFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `ownshelfbook-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}
