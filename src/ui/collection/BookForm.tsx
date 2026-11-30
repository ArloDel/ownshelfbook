import { checkBookSize, checkIsbn } from '../../domain/books';
import { normalizeIsbn } from '../../domain/isbn';
import { seriesSpineRatio } from '../../domain/covers';
import { lookupIsbn } from '../../lookup/isbnLookup';
import { Checkbox } from '@/components/ui/checkbox';
import { coverFromUrl } from './spineImage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useState, type FormEvent } from 'react';
import type { Book, BookType } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { SizeField, ThicknessField, useHeight, useThickness } from './ThicknessField';

export function BookForm({ book, onDone }: { book?: Book; onDone(): void }) {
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
  const [found, setFound] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [useCover, setUseCover] = useState(false);
  const thickness = useThickness(type, book?.thicknessCm);
  const height = useHeight(type, book?.heightCm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const name = editing ? 'Edit buku' : 'Tambah buku';

  /** Fill the fields still empty from the ISBN; what was typed already stays. */
  async function search() {
    setError(null);
    setFound(null);
    setCoverUrl(null);
    const clean = normalizeIsbn(isbn);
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
        // Offer it ticked only when the series has no picture yet: never replace one silently.
        const key = series.trim() || hit.series || title.trim() || hit.title;
        setUseCover(!useDataStore.getState().covers[key]);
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
    setSaving(true);
    try {
      if (!editing) {
        await addBook({ title, series, volume: vol, type, author, notes, isbn, thicknessCm: thickness.cm(), heightCm: height.cm() });
      } else {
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
      if (coverUrl && useCover) await saveFoundCover(coverUrl, series.trim() || title.trim());
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  /** The book is saved by now; a cover that will not load (offline, blocked) is skipped, not an error. */
  async function saveFoundCover(url: string, key: string) {
    try {
      const { books, setCover, setFront } = useDataStore.getState();
      const { spine, front } = await coverFromUrl(url, seriesSpineRatio(books, key));
      await setCover(key, spine);
      await setFront(key, front);
    } catch (err) {
      console.error(err);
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
      </div>
      {found && (
        <p role="status" className="hint">
          {found}
        </p>
      )}
      {coverUrl && (
        <label className="row found-cover">
          <img src={coverUrl} alt="Sampul hasil pencarian" />
          <Checkbox checked={useCover} onCheckedChange={(c) => setUseCover(c === true)} aria-label="Pakai sampul ini untuk gambar punggung dan sampul seri" />
          <span className="hint">Pakai sampul ini untuk gambar punggung dan sampul seri</span>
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
        <Button type="button" variant="ghost" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </div>
    </form>
  );
}
