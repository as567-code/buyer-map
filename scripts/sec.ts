// Polite client for data.sec.gov: one shared pacer (about 4.5 requests a second), gzip cache on disk.
// Everything fetched is kept in .cache/, which git ignores.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

export const CACHE = join(import.meta.dirname, '..', '.cache');
const HOST = 'https://data.sec.gov';
const HEADERS = { 'User-Agent': 'research-demo/1.0', 'Accept-Encoding': 'gzip' };
const GAP_MS = 220;

let nextSlot = 0;
async function pace(): Promise<void> {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + GAP_MS;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
}

export const cik10 = (cik: number): string => String(cik).padStart(10, '0');
export const cachePath = (path: string): string => join(CACHE, path.replace(/^\//, '') + '.gz');
export const isCached = (path: string): boolean => existsSync(cachePath(path));

/** Reads a cached response. A cached 404 is stored as `null`. */
export function readCached<T>(path: string): T | null {
  return JSON.parse(gunzipSync(readFileSync(cachePath(path))).toString('utf8')) as T | null;
}

/** Fetches from data.sec.gov, bypassing the cache. Returns the raw body, or null on 404. */
export async function fetchRaw(path: string): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    await pace();
    try {
      const res = await fetch(HOST + path, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
      if (res.status === 404) return null;
      if (res.status === 403) throw new Error(`403 refused: ${path}`);
      if (res.ok) return await res.text();
      throw new Error(`HTTP ${res.status}: ${path}`);
    } catch (err) {
      if (attempt >= 4 || String(err).includes('403')) throw err;
      await new Promise((r) => setTimeout(r, 2000 * attempt ** 2));
    }
  }
}

export async function get<T>(path: string, slim?: (body: T) => unknown): Promise<T | null> {
  if (isCached(path)) return readCached<T>(path);
  const raw = await fetchRaw(path);
  const body = raw === null ? null : (JSON.parse(raw) as T);
  const file = cachePath(path);
  mkdirSync(dirname(file), { recursive: true });
  const text = body !== null && slim ? JSON.stringify(slim(body)) : (raw ?? 'null');
  writeFileSync(file + '.tmp', gzipSync(text));
  renameSync(file + '.tmp', file);
  return body;
}

/** Runs `job` over items with a few in flight; the pacer still caps the request rate. */
export async function each<T>(items: T[], job: (item: T) => Promise<unknown>, label: string): Promise<void> {
  let i = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (i < items.length) {
      const item = items[i++]!;
      await job(item);
      if (++done % 250 === 0) console.log(`${label}: ${done}/${items.length}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`${label}: ${done}/${items.length} done`);
}
