import { useEffect, useRef } from 'react';
import { normalizeIsbn } from '../../domain/isbn';

type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };

/** The browser's own barcode reader; not in the TS lib yet. */
declare const BarcodeDetector: { new (options?: { formats: string[] }): Detector };

/** Any browser with a camera can scan. */
export const canScan = () => !!globalThis.navigator?.mediaDevices?.getUserMedia;

/** The browser's own reader where it has one (Chrome on Android and macOS, Safari), else zxing, loaded only then. */
async function makeDetector(): Promise<Detector> {
  const formats: ['ean_13'] = ['ean_13'];
  if ('BarcodeDetector' in globalThis) return new BarcodeDetector({ formats });
  const [{ BarcodeDetector: Zxing, prepareZXingModule }, { default: wasm }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  // The .wasm comes with the app, not from a CDN, so scanning works offline.
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
  return new Zxing({ formats });
}

export const CAMERA_REFUSED = 'Kamera tidak bisa dibuka. Izinkan akses kamera, atau ketik ISBN-nya.';

/** The back camera, read a few times a second until it sees a valid ISBN. Unmount to turn it off. */
export function ScanIsbn({ onFound, onError }: { onFound(isbn: string): void; onError(message: string): void }) {
  const video = useRef<HTMLVideoElement>(null);
  // The latest handlers, so a new render of the form does not restart the camera.
  const on = useRef({ onFound, onError });
  on.current = { onFound, onError };

  useEffect(() => {
    let live = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let detector: Detector;
    const look = async () => {
      if (!live || !video.current) return;
      try {
        for (const code of await detector.detect(video.current)) {
          const isbn = normalizeIsbn(code.rawValue);
          if (isbn && live) return on.current.onFound(isbn);
        }
      } catch {
        // No frame yet; try again.
      }
      if (live) timer = setTimeout(look, 250);
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(
      async (s) => {
        stream = s;
        detector = await makeDetector();
        if (!live || !video.current) return s.getTracks().forEach((t) => t.stop());
        video.current.srcObject = s;
        await video.current.play();
        void look();
      },
      () => live && on.current.onError(CAMERA_REFUSED),
    );
    return () => {
      live = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return <video ref={video} aria-label="Kamera" className="scan-video" muted playsInline />;
}
