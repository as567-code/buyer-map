const SMALL = new Set(['OF', 'AND', 'THE', 'FOR', 'IN', 'DE']);
const SUFFIX: Record<string, string> = { INC: 'Inc', CO: 'Co', LTD: 'Ltd', PLC: 'plc', NEW: 'New' };
/** Names filed in capitals whose usual spelling a simple rule would get wrong. */
const BRANDS: Record<string, string> = Object.fromEntries(
  `AAON AECOM AGCO BGSF CACI CBIZ DNOW EPAM GATX HEICO IDEX IQVIA PHINIA PAMT VTEX ICU KBR
   DaVita ServiceNow MasTec MetLife eBay FactSet HubSpot ResMed PepsiCo LabCorp MiMedx TriMas TriNet DexCom ePlus CoStar ArcBest`
    .split(/\s+/).map((b) => [b.toUpperCase(), b]),
);

/** True when a name has real capitalization, not just a lower-case legal suffix as in "CAMPBELL'S Co". */
const hasOwnCase = (s: string): boolean => /[a-z]/.test(s.replace(/\b(Inc|Corp|Co|Ltd)\b/g, ''));

/** Drops EDGAR's state suffixes ("/DE/") and calms names filed in capitals. Mixed-case names are left alone. */
export function cleanName(raw: string): string {
  let name = raw.replace(/\s*[/\\]\s*[A-Za-z]{2,12}\s*[/\\]?\s*$/, '').replace(/\s+/g, ' ').trim();
  if (hasOwnCase(name)) return name;
  name = name.toUpperCase();
  return name
    .split(' ')
    .map((word, i) => {
      const bare = word.replace(/[^A-Z]/g, '');
      const known = BRANDS[bare] ?? SUFFIX[bare];
      if (known) return word.replace(bare, known);
      if (i > 0 && SMALL.has(bare)) return word.toLowerCase();
      if (bare.length <= 3 && bare !== 'THE') return word;
      return word.replace(/[A-Z]+/g, (w, at: number) => (/['’]/.test(word[at - 1] ?? '') && w.length === 1 ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()));
    })
    .join(' ');
}

const NOISE = /\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|COMPANIES|LTD|LIMITED|PLC|LLC|LP|HOLDINGS?|GROUP|THE|NEW|DE|AND)\b/g;
const key = (s: string): string => s.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, '').replace(NOISE, '').replace(/\s+/g, '');
/** True when two names differ only by punctuation or a legal suffix. */
export const sameName = (a: string, b: string): boolean => key(cleanName(a)) === key(cleanName(b));

/**
 * The company's current name. The yearly files can still carry a name from before a change, so the company
 * header wins when the two differ. When they are the same name, keeps whichever has proper capitalization.
 */
export function bestName(filed: string, header = ''): string {
  if (!filed || !header) return cleanName(filed || header);
  if (!sameName(filed, header)) return cleanName(header);
  return cleanName(!hasOwnCase(filed) && hasOwnCase(header) ? header : filed);
}
