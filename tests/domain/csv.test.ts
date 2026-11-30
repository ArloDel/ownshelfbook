import { createBook } from '../../src/domain/books';
import { csvFileName, toCsv } from '../../src/domain/csv';
import { placeBooks } from '../../src/domain/placement';
import { createShelf } from '../../src/domain/shelves';

const HEADER = 'Judul,Seri,Volume,Jenis,Penulis,Tebal (cm),Tinggi (cm),Rak,Baris,Kolom,Lapisan,Catatan';
const lines = (csv: string) => csv.replace(/^﻿/, '').split('\r\n');

test('starts with a UTF-8 BOM and a header row', () => {
  const csv = toCsv([], []);
  expect(csv.startsWith('﻿')).toBe(true);
  expect(lines(csv)).toEqual([HEADER]);
});

test('one row per book, with where it stands', () => {
  const shelf = createShelf('kubus', 'Rak Kamar');
  const naruto = createBook({ title: 'Naruto', series: 'Naruto', volume: 2, type: 'komik', author: 'Kishimoto', thicknessCm: 1.5, heightCm: 18 });
  const books = placeBooks([naruto], [naruto.id], { shelfId: shelf.id, row: 1, col: 2 }, 'belakang');
  expect(lines(toCsv(books, [shelf]))[1]).toBe('Naruto,Naruto,2,Komik,Kishimoto,1.5,18,Rak Kamar,2,3,Belakang,');
});

test('an unplaced book leaves the place columns empty', () => {
  const b = createBook({ title: 'Laskar Pelangi', type: 'buku', thicknessCm: 3, heightCm: 21 });
  expect(lines(toCsv([b], []))[1]).toBe('Laskar Pelangi,,,Buku,,3,21,,,,,');
});

test('commas, quotes and line breaks are quoted', () => {
  const b = createBook({ title: 'Satu, Dua', type: 'buku', notes: 'Kata "bagus"\nbaris dua', thicknessCm: 3, heightCm: 21 });
  expect(toCsv([b], [])).toContain('"Satu, Dua",');
  expect(toCsv([b], [])).toContain(',"Kata ""bagus""\nbaris dua"');
});

test('a cell that starts like a formula is made plain text', () => {
  const b = createBook({ title: '=SUM(A1)', type: 'buku', thicknessCm: 3, heightCm: 21 });
  expect(lines(toCsv([b], []))[1].startsWith("'=SUM(A1),")).toBe(true);
});

test('rows are ordered by series, then volume', () => {
  const books = [
    createBook({ title: 'One Piece', series: 'One Piece', volume: 1, type: 'komik' }),
    createBook({ title: 'Naruto', series: 'Naruto', volume: 10, type: 'komik' }),
    createBook({ title: 'Naruto', series: 'Naruto', volume: 2, type: 'komik' }),
  ];
  expect(lines(toCsv(books, [])).slice(1).map((l) => l.split(',').slice(0, 3).join(' '))).toEqual([
    'Naruto Naruto 2',
    'Naruto Naruto 10',
    'One Piece One Piece 1',
  ]);
});

test('file name carries the date', () => {
  expect(csvFileName(new Date(2026, 10, 30))).toBe('ownshelfbook-koleksi-2026-11-30.csv');
});
