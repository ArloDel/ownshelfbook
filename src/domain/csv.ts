import { seriesKey } from './covers';
import { layerOf } from './placement';
import type { Book, Shelf } from './types';

const HEADER = ['Judul', 'Seri', 'Volume', 'Jenis', 'Penulis', 'Tebal (cm)', 'Tinggi (cm)', 'Rak', 'Baris', 'Kolom', 'Lapisan', 'Catatan'];

/** Quote a cell when it needs it; a cell that a spreadsheet would run as a formula gets a leading `'`. */
function cell(value: string | number | undefined): string {
  let s = value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(s) && typeof value === 'string') s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function row(b: Book, shelves: Map<string, Shelf>): string[] {
  const p = b.placement;
  const shelf = p ? shelves.get(p.shelfId) : undefined;
  return [
    cell(b.title),
    cell(b.series),
    cell(b.volume),
    cell(b.type === 'komik' ? 'Komik' : 'Buku'),
    cell(b.author),
    cell(b.thicknessCm),
    cell(b.heightCm),
    cell(p ? (shelf?.name ?? '') : undefined),
    cell(p ? p.row + 1 : undefined),
    cell(p ? p.col + 1 : undefined),
    cell(p ? (layerOf(p) === 'belakang' ? 'Belakang' : 'Depan') : undefined),
    cell(b.notes),
  ];
}

/**
 * The collection as CSV for a spreadsheet: one row per book, ordered like the collection page.
 * Starts with a UTF-8 BOM so Excel reads accented letters right; lines end with CRLF.
 */
export function toCsv(books: Book[], shelves: Shelf[]): string {
  const byId = new Map(shelves.map((s) => [s.id, s]));
  const sorted = [...books].sort(
    (a, b) =>
      seriesKey(a).localeCompare(seriesKey(b), 'id') || (a.volume ?? 0) - (b.volume ?? 0) || a.title.localeCompare(b.title, 'id'),
  );
  return '﻿' + [HEADER.map(cell), ...sorted.map((b) => row(b, byId))].map((r) => r.join(',')).join('\r\n');
}

export function csvFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `ownshelfbook-koleksi-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}
