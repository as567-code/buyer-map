/** Rough center of each state (latitude, longitude). Only used to discount far-away buyers a little. */
export const STATES: Record<string, { name: string; at: readonly [number, number] }> = {
  AL: { name: 'Alabama', at: [32.8, -86.8] }, AK: { name: 'Alaska', at: [64.1, -152.3] },
  AZ: { name: 'Arizona', at: [34.3, -111.7] }, AR: { name: 'Arkansas', at: [34.9, -92.4] },
  CA: { name: 'California', at: [37.2, -119.5] }, CO: { name: 'Colorado', at: [39.0, -105.5] },
  CT: { name: 'Connecticut', at: [41.6, -72.7] }, DE: { name: 'Delaware', at: [39.0, -75.5] },
  DC: { name: 'Washington, DC', at: [38.9, -77.0] }, FL: { name: 'Florida', at: [28.6, -82.4] },
  GA: { name: 'Georgia', at: [32.6, -83.4] }, HI: { name: 'Hawaii', at: [20.3, -156.4] },
  ID: { name: 'Idaho', at: [44.4, -114.6] }, IL: { name: 'Illinois', at: [40.0, -89.2] },
  IN: { name: 'Indiana', at: [39.9, -86.3] }, IA: { name: 'Iowa', at: [42.1, -93.5] },
  KS: { name: 'Kansas', at: [38.5, -98.4] }, KY: { name: 'Kentucky', at: [37.5, -85.3] },
  LA: { name: 'Louisiana', at: [31.1, -92.0] }, ME: { name: 'Maine', at: [45.4, -69.2] },
  MD: { name: 'Maryland', at: [39.0, -76.8] }, MA: { name: 'Massachusetts', at: [42.3, -71.8] },
  MI: { name: 'Michigan', at: [44.3, -85.4] }, MN: { name: 'Minnesota', at: [46.3, -94.3] },
  MS: { name: 'Mississippi', at: [32.7, -89.7] }, MO: { name: 'Missouri', at: [38.4, -92.5] },
  MT: { name: 'Montana', at: [47.1, -109.6] }, NE: { name: 'Nebraska', at: [41.5, -99.8] },
  NV: { name: 'Nevada', at: [39.3, -116.6] }, NH: { name: 'New Hampshire', at: [43.7, -71.6] },
  NJ: { name: 'New Jersey', at: [40.2, -74.7] }, NM: { name: 'New Mexico', at: [34.4, -106.1] },
  NY: { name: 'New York', at: [42.9, -75.5] }, NC: { name: 'North Carolina', at: [35.6, -79.4] },
  ND: { name: 'North Dakota', at: [47.5, -100.5] }, OH: { name: 'Ohio', at: [40.3, -82.8] },
  OK: { name: 'Oklahoma', at: [35.6, -97.5] }, OR: { name: 'Oregon', at: [43.9, -120.6] },
  PA: { name: 'Pennsylvania', at: [40.9, -77.8] }, RI: { name: 'Rhode Island', at: [41.7, -71.6] },
  SC: { name: 'South Carolina', at: [33.9, -80.9] }, SD: { name: 'South Dakota', at: [44.4, -100.2] },
  TN: { name: 'Tennessee', at: [35.9, -86.4] }, TX: { name: 'Texas', at: [31.5, -99.3] },
  UT: { name: 'Utah', at: [39.3, -111.7] }, VT: { name: 'Vermont', at: [44.1, -72.7] },
  VA: { name: 'Virginia', at: [37.5, -78.9] }, WA: { name: 'Washington', at: [47.4, -120.4] },
  WV: { name: 'West Virginia', at: [38.6, -80.6] }, WI: { name: 'Wisconsin', at: [44.6, -90.0] },
  WY: { name: 'Wyoming', at: [43.0, -107.6] },
};

export const isState = (code: string): boolean => Object.hasOwn(STATES, code);

/** Miles between two state centers, or null when either is not a US state. */
export function milesBetween(a: string, b: string): number | null {
  if (!isState(a) || !isState(b)) return null;
  if (a === b) return 0;
  const rad = Math.PI / 180;
  const [lat1, lon1] = STATES[a]!.at;
  const [lat2, lon2] = STATES[b]!.at;
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h));
}
