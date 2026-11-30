import { ImageIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { seriesSpineRatio, spineCrop } from '../../domain/covers';
import { useDataStore } from '../../store/dataStore';
import { loadImage, NOT_AN_IMAGE, renderFront, renderSpine } from './spineImage';

/** The image button in a series heading, and the dialog that sets that series' spine image and front cover. */
export function SpineImageButton({ name }: { name: string }) {
  const saved = useDataStore((s) => s.covers[name]);
  const savedFront = useDataStore((s) => s.fronts[name]);
  const [open, setOpen] = useState(false);
  const thumb = saved ?? savedFront;
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`Gambar seri ${name}`} title="Gambar punggung dan sampul" onClick={() => setOpen(true)}>
        {thumb ? <img src={thumb} alt={`Gambar ${name}`} className="h-6 w-auto rounded-[2px]" /> : <ImageIcon aria-hidden />}
      </Button>
      {open && <SpineImageDialog name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A file button with a drop area; `label` names the hidden file input. */
function PickArea({ label, hint, onFile, children }: { label: string; hint: string; onFile(file: Blob | undefined): void; children?: ReactNode }) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div
      className="spine-drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        // Keep a drop here from reaching an outer drop area.
        e.stopPropagation();
        onFile(e.dataTransfer?.files?.[0]);
      }}
    >
      <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
        Pilih file
      </Button>
      <span className="hint">{hint}</span>
      {children}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label={label}
        className="visually-hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

function SpineImageDialog({ name, onClose }: { name: string; onClose(): void }) {
  const saved = useDataStore((s) => s.covers[name]);
  const savedFront = useDataStore((s) => s.fronts[name]);
  const ratio = useDataStore((s) => seriesSpineRatio(s.books, name));
  const { setCover, removeCover, setFront: saveFront } = useDataStore.getState();
  const sliderId = useId();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [pos, setPos] = useState(50);
  const [preview, setPreview] = useState<string | null>(null);
  const [front, setFront] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Free the shown source picture when it changes or the dialog closes.
  useEffect(() => () => void (sourceUrl && URL.revokeObjectURL?.(sourceUrl)), [sourceUrl]);

  useEffect(() => {
    if (!img) return;
    try {
      setPreview(renderSpine(img, ratio, pos / 100));
    } catch {
      setError(NOT_AN_IMAGE);
    }
  }, [img, ratio, pos]);

  async function takeSpine(file: Blob | undefined) {
    if (!file) return;
    setError(null);
    try {
      const loaded = await loadImage(file);
      setImg(loaded);
      setSourceUrl(URL.createObjectURL?.(file) ?? null);
    } catch {
      setImg(null);
      setPreview(null);
      setSourceUrl(null);
      setError(NOT_AN_IMAGE);
    }
  }

  async function takeFront(file: Blob | undefined) {
    if (!file) return;
    setError(null);
    try {
      setFront(renderFront(await loadImage(file)));
    } catch {
      setFront(null);
      setError(NOT_AN_IMAGE);
    }
  }

  const crop = img ? spineCrop(img.naturalWidth, img.naturalHeight, ratio, pos / 100) : null;
  const shownFront = front ?? savedFront;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* Paste anywhere in the dialog goes to the spine: Ctrl+V right after opening it is the quickest way in. */}
      <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md" onPaste={(e) => void takeSpine(e.clipboardData?.files?.[0])}>
        <DialogHeader>
          <DialogTitle>Gambar seri — {name}</DialogTitle>
          <DialogDescription>Untuk semua volume seri ini. Punggung tampil di setiap buku; sampul depan tampil di buku paling ujung barisan.</DialogDescription>
        </DialogHeader>

        <section role="group" aria-label="Punggung" className="picture-part">
          <h4>Punggung</h4>
          <PickArea label="Pilih file punggung" hint="atau tempel (Ctrl+V) / seret gambar ke sini" onFile={(f) => void takeSpine(f)} />
          {(preview || saved) && (
            <div className="spine-compare">
              {sourceUrl && crop && img && (
                <div className="spine-source">
                  {/* The frame is exactly the size of the shown picture, so the window lines up with it. */}
                  <span className="spine-frame">
                    <img src={sourceUrl} alt="Gambar sumber" />
                    <span
                      className="spine-window"
                      style={{ left: `${(crop.sx / img.naturalWidth) * 100}%`, width: `${(crop.sw / img.naturalWidth) * 100}%` }}
                    />
                  </span>
                </div>
              )}
              <figure className="spine-preview">
                <img src={preview ?? saved} alt="Pratinjau punggung" />
                <figcaption>1</figcaption>
              </figure>
            </div>
          )}
          {img && (
            <div className="field">
              <label htmlFor={sliderId}>Posisi potongan</label>
              <input id={sliderId} type="range" className="spine-slider" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} />
            </div>
          )}
          {saved && !preview && (
            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void removeCover(name)}>
              Hapus punggung
            </Button>
          )}
        </section>

        <section
          role="group"
          aria-label="Sampul depan"
          className="picture-part"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void takeFront(e.dataTransfer?.files?.[0]);
          }}
        >
          <h4>Sampul depan</h4>
          <PickArea label="Pilih file sampul" hint="atau seret gambar sampul ke sini" onFile={(f) => void takeFront(f)} />
          {shownFront && (
            <figure className="front-preview">
              <img src={shownFront} alt="Pratinjau sampul" />
            </figure>
          )}
          {savedFront && !front && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => void saveFront(name, null)}
            >
              Hapus sampul
            </Button>
          )}
        </section>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            disabled={(!preview && !front) || saving}
            onClick={async () => {
              setSaving(true);
              try {
                if (preview) await setCover(name, preview);
                if (front) await saveFront(name, front);
                onClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
