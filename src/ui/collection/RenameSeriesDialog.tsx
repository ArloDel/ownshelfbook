import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDataStore } from '../../store/dataStore';

/** Renames a series, or the title of a single book, from its card in the catalog. */
export function RenameSeriesDialog({ name, onClose }: { name: string; onClose(): void }) {
  const [text, setText] = useState(name);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await useDataStore.getState().renameSeries(name, text);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Edit nama</DialogTitle>
            <DialogDescription>Semua volume, gambar punggung, dan &ldquo;Terbit s/d&rdquo; ikut ke nama baru.</DialogDescription>
          </DialogHeader>
          <label className="field">
            <span>Nama</span>
            <Input value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit">Simpan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
