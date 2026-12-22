/** One company in a ranking: its sort position, whether it bought the next year, and its row in the panel. */
export interface Ranked { id: number; hit: boolean; /** Companies the method can't tell apart share a tie number. */ tie: number }

/**
 * Share of the top k that were hits. When the cut-off falls inside a tie, uses the average over every way
 * of breaking it, so a method gets no credit for a lucky order. `weight` repeats companies for the bootstrap.
 */
export function precisionAt(k: number, ranked: readonly Ranked[], weight?: ArrayLike<number>): number | null {
  let taken = 0;
  let hits = 0;
  for (let i = 0; i < ranked.length; ) {
    let size = 0;
    let good = 0;
    const tie = ranked[i]!.tie;
    for (; i < ranked.length && ranked[i]!.tie === tie; i++) {
      const w = weight ? weight[ranked[i]!.id]! : 1;
      size += w;
      if (ranked[i]!.hit) good += w;
    }
    if (size === 0) continue;
    if (taken + size >= k) return (hits + (good * (k - taken)) / size) / k;
    taken += size;
    hits += good;
  }
  return null; // fewer than k companies to rank
}

/** Small seeded generator (mulberry32), so every run gives the same intervals. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mean = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Middle 95% of the bootstrap values. */
export function interval(xs: number[]): [number, number] {
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number): number => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]!;
  return [at(0.025), at(0.975)];
}
