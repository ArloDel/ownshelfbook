import { Camera } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { downloadBlob } from '../common/download';
import { photoFileName, takePhoto } from '../scene/photo';

const FAILED = 'Foto gagal dibuat. Coba lagi setelah ruang 3D tampil.';

/** Saves what the 3D view shows right now as a PNG. */
export function PhotoButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function shoot() {
    setBusy(true);
    setError(null);
    try {
      const blob = await takePhoto();
      if (!blob) throw new Error(FAILED);
      downloadBlob(blob, photoFileName(new Date()));
    } catch (err) {
      console.error(err);
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={() => void shoot()} disabled={busy} title="Simpan tampilan ruang 3D sebagai gambar">
        <Camera data-icon="inline-start" aria-hidden />
        Foto rak
      </Button>
      {error && (
        <p role="alert" className="toast error" onClick={() => setError(null)}>
          {error}
        </p>
      )}
    </>
  );
}
