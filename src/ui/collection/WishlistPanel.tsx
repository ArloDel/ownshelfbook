import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { wishlistText } from '../../domain/series';
import { useDataStore } from '../../store/dataStore';

/** Every missing volume as one shopping list to copy, folded away until opened. */
export function WishlistPanel() {
  const books = useDataStore((s) => s.books);
  const lastPublished = useDataStore((s) => s.lastPublished);
  const titleId = useId();
  const text = useMemo(() => wishlistText(books, lastPublished), [books, lastPublished]);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }

  return (
    <details className="stats" role="group" aria-labelledby={titleId}>
      <summary id={titleId}>Daftar belanja</summary>
      {text ? (
        <>
          <pre className="wishlist">{text}</pre>
          <Button size="sm" variant="outline" onClick={() => void copy()}>
            {copied ? 'Tersalin' : 'Salin'}
          </Button>
        </>
      ) : (
        <p className="empty">Tidak ada volume yang hilang.</p>
      )}
    </details>
  );
}
