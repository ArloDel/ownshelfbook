/** ISBN-13 check digit for its first 12 digits. */
function check13(first12: string): number {
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

/**
 * Clean an ISBN as typed or scanned (dashes, spaces) and check it.
 * An ISBN-10 is turned into its ISBN-13. Returns null when it is not a valid ISBN.
 */
export function normalizeIsbn(input: string): string | null {
  const s = input.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(s)) return check13(s.slice(0, 12)) === Number(s[12]) ? s : null;
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((acc, ch, i) => acc + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const first12 = '978' + s.slice(0, 9);
    return first12 + check13(first12);
  }
  return null;
}

/** Highest number read as a volume when no "vol" word stands before it; larger ones are years or editions. */
const MAX_BARE_VOLUME = 999;

/**
 * Split a looked-up title into series and volume: `Claymore, Volume 3`, `Naruto, Vol. 12`,
 * `Detektif Conan 98`. A title without a volume gives neither.
 */
export function parseTitleVolume(title: string): { series?: string; volume?: number } {
  const t = title.trim();
  const marked = /^(.*?)[,:\s]*\b(?:vol(?:ume)?\.?|jilid)\s*(\d+)\s*$/i.exec(t);
  if (marked && marked[1]) return { series: marked[1].trim(), volume: Number(marked[2]) };
  const bare = /^(.*?\S)[,\s]+(\d+)$/.exec(t);
  if (bare && Number(bare[2]) <= MAX_BARE_VOLUME) return { series: bare[1].replace(/[,:]$/, '').trim(), volume: Number(bare[2]) };
  return { series: undefined, volume: undefined };
}
