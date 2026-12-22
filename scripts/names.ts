const SMALL = new Set(['OF', 'AND', 'THE', 'FOR', 'IN', 'DE']);
const SUFFIX: Record<string, string> = { INC: 'Inc', CO: 'Co', LTD: 'Ltd', PLC: 'plc', NEW: 'New' };

/** Drops EDGAR's state suffixes ("/DE/") and calms names filed in capitals. Mixed-case names are left alone. */
export function cleanName(raw: string): string {
  const name = raw.replace(/\s*[/\\]\s*[A-Z]{2,3}\s*[/\\]?\s*$/, '').replace(/\s+/g, ' ').trim();
  if (/[a-z]/.test(name)) return name;
  return name
    .split(' ')
    .map((word, i) => {
      const bare = word.replace(/[^A-Z]/g, '');
      if (SUFFIX[bare]) return word.replace(bare, SUFFIX[bare]);
      if (i > 0 && SMALL.has(bare)) return word.toLowerCase();
      if (bare.length <= 3 && bare !== 'THE') return word;
      return word.replace(/[A-Z]+/g, (w, at: number) => (at > 0 && word[at - 1] === "'" ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()));
    })
    .join(' ');
}

const NOISE = /\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|COMPANIES|LTD|LIMITED|PLC|LLC|LP|HOLDINGS?|GROUP|THE|NEW|DE|AND)\b/g;
const key = (s: string): string => s.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, '').replace(NOISE, '').replace(/\s+/g, '');
/** True when two names differ only by punctuation or a legal suffix. */
export const sameName = (a: string, b: string): boolean => key(cleanName(a)) === key(cleanName(b));
