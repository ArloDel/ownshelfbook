import { useId, useMemo } from 'react';
import { collectionStats, shelfStats } from '../../domain/stats';
import { useDataStore } from '../../store/dataStore';

const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/** Lengths under a metre in cm, longer ones in m: `6 cm`, `1,9 m`. */
export function formatLength(cm: number): string {
  return cm < 100 ? `${decimal.format(cm)} cm` : `${decimal.format(cm / 100)} m`;
}

/** Collection totals and the space left on every shelf, folded away until opened. */
export function StatsPanel() {
  const books = useDataStore((s) => s.books);
  const shelves = useDataStore((s) => s.shelves);
  const titleId = useId();
  const totals = useMemo(() => collectionStats(books), [books]);
  const perShelf = useMemo(() => shelves.map((s) => ({ shelf: s, stats: shelfStats(books, s) })), [books, shelves]);

  return (
    <details className="stats" role="group" aria-labelledby={titleId}>
      <summary id={titleId}>Statistik</summary>
      <dl className="stats-totals">
        <div>
          <dt>Total buku</dt>
          <dd>{totals.total}</dd>
        </div>
        <div>
          <dt>Komik / buku</dt>
          <dd>
            {totals.komik} / {totals.buku}
          </dd>
        </div>
        <div>
          <dt>Seri</dt>
          <dd>{totals.series}</dd>
        </div>
        <div>
          <dt>Belum ditata</dt>
          <dd>{totals.unplaced}</dd>
        </div>
        <div>
          <dt>Panjang semua punggung</dt>
          <dd>{formatLength(totals.thicknessCm)}</dd>
        </div>
      </dl>
      {shelves.length === 0 ? (
        <p className="empty">Belum ada rak.</p>
      ) : (
        <table className="stats-shelves">
          <thead>
            <tr>
              <th scope="col">Rak</th>
              <th scope="col">Buku</th>
              <th scope="col">Terpakai</th>
              <th scope="col">Sisa</th>
              <th scope="col" title="Perkiraan jumlah buku (tebal rata-rata) yang masih muat">
                Muat lagi
              </th>
            </tr>
          </thead>
          <tbody>
            {perShelf.map(({ shelf, stats }) => (
              <tr key={shelf.id}>
                <td>{shelf.name}</td>
                <td>{stats.books}</td>
                <td>{formatLength(stats.usedCm)}</td>
                <td>{formatLength(stats.freeCm)}</td>
                <td>±{stats.fitsMore}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}
