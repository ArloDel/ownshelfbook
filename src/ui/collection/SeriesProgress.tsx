import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { isLastPublishedVolume, MAX_LAST_PUBLISHED } from '../../domain/backup';
import { seriesKey } from '../../domain/covers';
import { missingVolumes, volumeRanges } from '../../domain/series';
import { useDataStore } from '../../store/dataStore';

/**
 * In a series heading: the volumes still missing, counted over the whole series (not just the
 * books a filter shows), and a field for the last published volume. Nothing for a group without volumes.
 */
export function SeriesProgress({ name }: { name: string }) {
  const books = useDataStore((s) => s.books);
  const last = useDataStore((s) => s.lastPublished[name]);
  const volumes = books.filter((b) => seriesKey(b) === name).map((b) => b.volume);
  if (!volumes.some((v) => v !== undefined)) return null;
  const missing = missingVolumes(volumes, last);
  return (
    <>
      {missing.length > 0 ? (
        <small className="missing-volumes">Belum ada vol {volumeRanges(missing)}</small>
      ) : (
        last !== undefined && <small className="complete-series">Lengkap</small>
      )}
      <LastPublishedField name={name} value={last} />
    </>
  );
}

/** Commits on Enter or blur; empty clears it, an invalid number goes back to the saved value. */
function LastPublishedField({ name, value }: { name: string; value: number | undefined }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => setText(value === undefined ? '' : String(value)), [value]);

  const commit = async () => {
    const trimmed = text.trim();
    if (trimmed === '') {
      if (value !== undefined) await useDataStore.getState().setLastPublished(name, null);
      return;
    }
    const n = Number(trimmed);
    if (!isLastPublishedVolume(n)) {
      setText(value === undefined ? '' : String(value));
      return;
    }
    if (n !== value) await useDataStore.getState().setLastPublished(name, n);
  };

  return (
    <Input
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_LAST_PUBLISHED}
      className="last-published h-7 w-24"
      placeholder="Terbit s/d"
      title="Volume terakhir yang sudah terbit"
      aria-label={`Volume terakhir terbit ${name}`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
