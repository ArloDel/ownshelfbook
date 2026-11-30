/** Volume numbers 1..last that are not owned. `last` is the highest owned volume, or `lastPublished` when larger. */
export function missingVolumes(volumes: (number | undefined)[], lastPublished?: number): number[] {
  const owned = new Set(volumes.filter((v): v is number => v !== undefined && Number.isInteger(v) && v > 0));
  if (!owned.size) return [];
  const last = Math.max(...owned, lastPublished ?? 0);
  const missing: number[] = [];
  for (let v = 1; v <= last; v++) if (!owned.has(v)) missing.push(v);
  return missing;
}

/** Sorted volume numbers written short: `[3, 7, 8, 9]` → `3, 7–9`. */
export function volumeRanges(volumes: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < volumes.length; ) {
    let j = i;
    while (j + 1 < volumes.length && volumes[j + 1] === volumes[j] + 1) j++;
    parts.push(i === j ? String(volumes[i]) : `${volumes[i]}–${volumes[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}
