/**
 * Seller industries, and which SEC industry codes count as the same field or a neighboring one.
 * These pairings are judgment calls, kept in one place so they can be argued with. A prefix such as
 * '17' covers every code that starts with it. The first match wins, so "same" is checked before "near".
 */
export interface Industry {
  id: string;
  label: string;
  same: readonly string[];
  near: readonly string[];
}

export const INDUSTRIES: readonly Industry[] = [
  { id: 'hvac', label: 'HVAC contractor', same: ['17'], near: ['3585', '3430', '3564', '5070', '7340', '1623'] },
  { id: 'plumbing', label: 'Plumbing contractor', same: ['17'], near: ['3430', '3490', '5070', '7340', '1623', '4941'] },
  { id: 'electrical', label: 'Electrical contractor', same: ['17'], near: ['1623', '3613', '3640', '3620', '3621', '5063', '7340'] },
  { id: 'roofing', label: 'Roofing contractor', same: ['17'], near: ['2950', '3060', '3290', '5030', '5031', '5200', '5211', '7340'] },
  { id: 'fire-safety', label: 'Fire and life safety', same: ['7381', '7382', '3669'], near: ['17', '3569', '7340', '5063'] },
  { id: 'landscaping', label: 'Landscaping', same: ['0700', '0780'], near: ['7340', '3524', '5190', '5200', '5080'] },
  { id: 'pest-cleaning', label: 'Pest control or commercial cleaning', same: ['7340'], near: ['0700', '7200', '2842', '8744'] },
  { id: 'waste', label: 'Waste and environmental services', same: ['4950', '4953', '4955'], near: ['8711', '8744', '4941', '2990'] },
  { id: 'paving', label: 'Paving and civil construction', same: ['1600', '1623', '1400'], near: ['2950', '3241', '3270', '3272', '8711'] },
  { id: 'engineering', label: 'Engineering and testing', same: ['8700', '8711', '8734'], near: ['1600', '7373', '8731', '8742'] },
  { id: 'building-supply', label: 'Building products supplier', same: ['5030', '5031', '5070', '5200', '5211', '5063'], near: ['1700', '2421', '2430', '3430', '3442', '3290', '5051', '5090'] },
  { id: 'trucking', label: 'Trucking', same: ['4210', '4213'], near: ['4731', '4700', '4400', '4011', '4220', '7510'] },
  { id: 'freight', label: 'Freight brokerage and logistics', same: ['4731', '4700'], near: ['4210', '4213', '4220', '4400', '4412', '4513', '7510'] },
  { id: 'staffing', label: 'Staffing', same: ['7361', '7363'], near: ['8700', '8741', '8742'] },
  { id: 'accounting', label: 'Accounting, payroll and advisory', same: ['8700', '8742'], near: ['7374', '7361', '7363', '7200', '8741', '6411', '6282'] },
  { id: 'insurance', label: 'Insurance agency', same: ['6411'], near: ['6311', '6321', '6324', '6331', '6351', '6361', '6399'] },
  { id: 'dental-physician', label: 'Dental, physician or therapy practice', same: ['8000', '8011', '8060', '8090', '8093'], near: ['5047', '3843', '8050', '8062', '8071', '8082', '6324'] },
  { id: 'home-health', label: 'Home health and senior care', same: ['8050', '8051', '8082'], near: ['8000', '8011', '8060', '8062', '8090', '8093', '6324'] },
  { id: 'medical-equipment', label: 'Medical equipment', same: ['3841', '3842', '3843', '3844', '3845', '5047'], near: ['3821', '3826', '3851', '5122', '8082'] },
  { id: 'metal', label: 'Metal stamping and fabrication', same: ['341', '342', '343', '344', '345', '346', '347', '349'], near: ['3310', '3312', '3317', '3350', '3360', '3540', '3714', '5051'] },
  { id: 'machinery', label: 'Industrial machinery and components', same: ['351', '352', '353', '354', '355', '356', '358', '359'], near: ['34', '3620', '3621', '3714', '3823', '5080', '5084'] },
  { id: 'distribution', label: 'Industrial distribution', same: ['5000', '5051', '5063', '5070', '5072', '5080', '5084', '5085', '5090', '5160'], near: ['5010', '5013', '5030', '5031', '5065', '5190', '7350', '7359'] },
  { id: 'printing', label: 'Printing and signage', same: ['2750', '2761', '2780', '2790', '7330'], near: ['2650', '2670', '3990', '7310', '7311', '7331'] },
  { id: 'food', label: 'Food and drink manufacturing', same: ['20'], near: ['0100', '0200', '5140', '5141', '5150', '5180'] },
  { id: 'software', label: 'Software', same: ['7371', '7372', '7373', '7374'], near: ['7370', '3570', '3576', '3577', '7320'] },
  { id: 'it-services', label: 'IT services', same: ['7370', '7371', '7373', '7374'], near: ['5045', '7372', '8742'] },
  { id: 'auto', label: 'Car repair, parts and dealerships', same: ['5500', '5531', '7500'], near: ['5010', '5013', '3714', '7510'] },
  { id: 'education', label: 'Education', same: ['82'], near: ['8351', '2731', '2741'] },
];

/**
 * Companies whose SEC code hides what they are known for, placed by hand. Kept short on purpose, and the
 * page says so whenever one of these is used.
 */
export const PLACED: readonly { cik: number; name: string; industry: string; field: Field; why: string }[] = [
  { cik: 944148, name: 'CBIZ', industry: 'accounting', field: 'same', why: 'an accounting and advisory firm' },
  { cik: 1796209, name: 'APi Group', industry: 'fire-safety', field: 'same', why: 'runs fire and life safety services' },
  { cik: 1637810, name: 'FirstService', industry: 'fire-safety', field: 'same', why: 'owns Century Fire Protection' },
  { cik: 1637810, name: 'FirstService', industry: 'roofing', field: 'same', why: 'owns a roofing contractor group' },
  { cik: 723254, name: 'Cintas', industry: 'fire-safety', field: 'near', why: 'runs a fire protection service' },
  { cik: 19584, name: 'Chemed', industry: 'plumbing', field: 'same', why: 'owns Roto-Rooter' },
  { cik: 1650729, name: 'SiteOne', industry: 'landscaping', field: 'near', why: 'supplies landscapers' },
  { cik: 1580905, name: 'Installed Building Products', industry: 'roofing', field: 'near', why: 'installs insulation and gutters' },
];

const byId = new Map(INDUSTRIES.map((i) => [i.id, i]));
export const industryById = (id: string): Industry | undefined => byId.get(id);

export type Field = 'same' | 'near';
export interface FieldMatch { field: Field; /** Set when the company was placed by hand rather than by its code. */ placed?: string }

/** How close a company is to the seller's industry, or null when unrelated. */
export function fieldMatch(industry: Industry, sic: string, cik?: number): FieldMatch | null {
  const hand = PLACED.find((p) => p.cik === cik && p.industry === industry.id);
  if (hand) return { field: hand.field, placed: hand.why };
  if (!sic) return null;
  if (industry.same.some((p) => sic.startsWith(p))) return { field: 'same' };
  if (industry.near.some((p) => sic.startsWith(p))) return { field: 'near' };
  return null;
}
