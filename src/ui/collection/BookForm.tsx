import { MAX_LAST_PUBLISHED } from '../../domain/backup';
import { checkBookSize, checkIsbn } from '../../domain/books';
import { normalizeIsbn } from '../../domain/isbn';
import { lookupIsbn } from '../../lookup/isbnLookup';
import { Checkbox } from '@/components/ui/checkbox';
import { canScan, ScanIsbn } from './ScanIsbn';
import { frontFromUrl, loadImage, NOT_AN_IMAGE, renderFront } from './spineImage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Book, BookType } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { SizeField, ThicknessField, useHeight, useThickness } from './ThicknessField';

export function BookForm({ book, onDone }: { book?: Book; /** `key`: the series or title saved; none when cancelled. */ onDone(key?: string): void }) {
  const addBook = useDataStore((s) => s.addBook);
  const updateBook = useDataStore((s) => s.updateBook);
  const editing = !!book;
  const [title, setTitle] = useState(book?.title ?? '');
  const [series, setSeries] = useState(book?.series ?? '');
  const [volume, setVolume] = useState(book?.volume?.toString() ?? '');
  const [type, setType] = useState<BookType>(book?.type ?? 'buku');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [notes, setNotes] = useState(book?.notes ?? '');
  const [color, setColor] = useState(book?.color ?? '#8a6d4b');
  const [isbn, setIsbn] = useState(book?.isbn ?? '');
  const [searching, setSearching] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [useCover, setUseCover] = useState(false);
  const savedFront = useDataStore((s) => (book ? s.fronts[book.id] : undefined));
  /** undefined: leave the saved front cover as it is; null: remove it; a string: the new one. */
  const [front, setFront] = useState<string | null | undefined>(undefined);
  const frontRef = useRef<HTMLInputElement>(null);
  const shownFront = front === undefined ? savedFront : front;
  const thickness = useThickness(type, book?.thicknessCm);
  const height = useHeight(type, book?.heightCm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const name = editing ? 'Edit buku' : 'Tambah buku';
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Fill the fields still empty from the ISBN; what was typed already stays. */
  async function search(raw = isbn) {
    setError(null);
    setFound(null);
    setCoverUrl(null);
    const clean = normalizeIsbn(raw);
    if (!clean) {
      setError('ISBN tidak valid. Periksa lagi angkanya.');
      return;
    }
    setIsbn(clean);
    setSearching(true);
    try {
      const hit = await lookupIsbn(clean);
      if (!hit) {
        setFound('Tidak ditemukan. Isi datanya sendiri; ISBN tetap disimpan.');
        return;
      }
      if (!title.trim()) setTitle(hit.title);
      if (!series.trim() && hit.series) setSeries(hit.series);
      if (!volume.trim() && hit.volume !== undefined) setVolume(String(hit.volume));
      if (!author.trim() && hit.author) setAuthor(hit.author);
      setFound(`Ditemukan di ${hit.source}.`);
      if (hit.coverUrl) {
        setCoverUrl(hit.coverUrl);
        // Offer it ticked only when this book shows no front cover yet: never replace one silently.
        setUseCover(!shownFront);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const vol = volume.trim() === '' ? undefined : Number(volume);
    if (vol !== undefined && (!Number.isInteger(vol) || vol < 0)) {
      setError('Volume harus bilangan bulat');
      return;
    }
    if (vol !== undefined && vol > MAX_LAST_PUBLISHED) {
      setError(`Nomor volume maksimal ${MAX_LAST_PUBLISHED}`);
      return;
    }
    setSaving(true);
    try {
      let id: string;
      if (!editing) {
        id = (await addBook({ title, series, volume: vol, type, author, notes, isbn, thicknessCm: thickness.cm(), heightCm: height.cm() })).id;
      } else {
        id = book.id;
        if (!title.trim()) throw new Error('Judul wajib diisi');
        // Same ranges and rounding as a new book.
        const t = Math.round(thickness.cm() * 10) / 10;
        const h = Math.round(height.cm() * 10) / 10;
        checkBookSize({ thicknessCm: t, heightCm: h });
        await updateBook(book.id, {
          title: title.trim(),
          series: series.trim() || undefined,
          volume: vol,
          type,
          author: author.trim() || undefined,
          notes: notes.trim() || undefined,
          isbn: checkIsbn(isbn),
          color,
          thicknessCm: t,
          heightCm: h,
        });
      }
      // A picked picture wins over the one found by ISBN.
      if (front !== undefined) await useDataStore.getState().setFront(id, front);
      else if (coverUrl && useCover) await saveFoundCover(coverUrl, id);
      // A found cover can take 15 s: by then the user may have left this form for something else.
      if (mounted.current) onDone(series.trim() || title.trim());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  /** The book is saved by now; a cover that will not load (offline, blocked) is skipped, not an error. */
  async function saveFoundCover(url: string, bookId: string) {
    try {
      await useDataStore.getState().setFront(bookId, await frontFromUrl(url));
    } catch (err) {
      console.error(err);
    }
  }

  async function pickFront(file: Blob | undefined) {
    if (!file) return;
    setError(null);
    try {
      setFront(renderFront(await loadImage(file)));
    } catch {
      setError(NOT_AN_IMAGE);
    }
  }

  return (
    <form aria-label={name} className="card form" onSubmit={submit}>
      <h3>{name}</h3>
      <div className="row isbn-row">
        <label className="field grow">
          <span>ISBN</span>
          <Input
            value={isbn}
            inputMode="numeric"
            placeholder="978…"
            // A new book usually starts from the barcode on its back.
            autoFocus={!editing}
            onChange={(e) => setIsbn(e.target.value)}
            onKeyDown={(e) => {
              // Enter here looks the book up; it does not save the form.
              if (e.key === 'Enter') {
                e.preventDefault();
                void search();
              }
            }}
          />
        </label>
        <Button type="button" variant="outline" disabled={searching || !isbn.trim()} onClick={() => void search()}>
          {searching ? 'Mencari…' : 'Cari'}
        </Button>
        {canScan() && (
          <Button type="button" variant="outline" aria-pressed={scanning} onClick={() => setScanning(!scanning)}>
            {scanning ? 'Tutup kamera' : 'Scan'}
          </Button>
        )}
      </div>
      {scanning && (
        <ScanIsbn
          onFound={(code) => {
            setScanning(false);
            setIsbn(code);
            void search(code);
          }}
          onError={(message) => {
            setScanning(false);
            setError(message);
          }}
        />
      )}
      {found && (
        <p role="status" className="hint">
          {found}
        </p>
      )}
      {coverUrl && front === undefined && (
        <label className="row found-cover">
          <img src={coverUrl} alt="Sampul hasil pencarian" />
          <Checkbox checked={useCover} onCheckedChange={(c) => setUseCover(c === true)} aria-label="Pakai sampul ini sebagai sampul depan buku ini" />
          <span className="hint">Pakai sampul ini sebagai sampul depan buku ini</span>
        </label>
      )}
      <label className="field">
        <span>Judul</span>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={editing} />
      </label>
      <div className="row">
        <label className="field grow">
          <span>Seri (opsional)</span>
          <Input value={series} onChange={(e) => setSeries(e.target.value)} />
        </label>
        <label className="field">
          <span>Volume</span>
          <Input type="number" min={0} value={volume} onChange={(e) => setVolume(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Jenis</span>
        <NativeSelect className="w-full" value={type} onChange={(e) => setType(e.target.value as BookType)}>
          <option value="komik">Komik</option>
          <option value="buku">Buku</option>
        </NativeSelect>
      </label>
      <label className="field">
        <span>Penulis (opsional)</span>
        <Input value={author} onChange={(e) => setAuthor(e.target.value)} />
      </label>
      <label className="field">
        <span>Catatan (opsional)</span>
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="field">
        <span>Sampul depan (opsional)</span>
        <div className="row found-cover">
          {shownFront && <img src={shownFront} alt="Sampul depan" />}
          <Button type="button" variant="outline" size="sm" onClick={() => frontRef.current?.click()}>
            {shownFront ? 'Ganti sampul' : 'Pilih sampul'}
          </Button>
          {shownFront && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setFront(null)}
            >
              Hapus sampul
            </Button>
          )}
          <input
            ref={frontRef}
            type="file"
            accept="image/*"
            aria-label="Pilih sampul depan"
            className="visually-hidden"
            onChange={(e) => {
              void pickFront(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        <span className="hint">Tampil di sisi buku ini saat ia berdiri paling ujung di barisan rak.</span>
      </div>
      <div className="row">
        <ThicknessField value={thickness.text} onChange={thickness.change} />
        <SizeField label="Tinggi (cm)" value={height.text} onChange={height.change} />
        {editing && (
          <label className="field">
            <span>Warna punggung</span>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="row end">
        <Button type="button" variant="ghost" onClick={() => onDone()}>
          Batal
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </div>
    </form>
  );
}
