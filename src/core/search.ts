// Typo-tolerant product search — the "Blinkit never says no results" engine.
//
// A query is scored against each product by the BEST of several signals:
//   • exact / prefix / substring match on name, brand, category
//   • character-trigram (n-gram) Jaccard similarity  → catches transpositions
//   • bounded Levenshtein edit distance              → catches typos ("amlu"→Amul)
//   • token-level fuzzy match                          → multi-word queries
// If NOTHING clears a relevance floor (a gibberish query like "ciswrfjln", or a
// toddler mashing keys) we DON'T return empty — we flag `fallback` and surface
// popular products instead, with an optional "did you mean" for near-misses.
//
// Pure + deterministic: same query + catalog → same ranking.

export interface Searchable {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  /** Popularity prior (rating, times-bought, etc.) — breaks ties + ranks fallback. */
  popularity?: number;
}

export type MatchKind = 'exact' | 'prefix' | 'substring' | 'fuzzy' | 'popular';

export interface SearchHit<T> {
  item: T;
  score: number; // 0..1
  matched: MatchKind;
}

export interface SearchResponse<T> {
  query: string;
  normalized: string;
  hits: SearchHit<T>[];
  /** True when the query matched nothing real and we're showing popular items. */
  fallback: boolean;
  /** Closest real term when the query looks like a typo of it. */
  didYouMean?: string;
}

export interface SearchOptions {
  limit?: number;
  /** Min score for a real (non-fallback) match. */
  threshold?: number;
}

const DEFAULTS = { limit: 24, threshold: 0.34 } as const;

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

/** Character trigrams of a string (padded), for set-similarity. */
function trigrams(s: string): Set<string> {
  const p = `  ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < p.length - 2; i += 1) out.add(p.slice(i, i + 3));
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

/** Levenshtein distance, capped at `max` for speed (returns max+1 if exceeded). */
export function levenshtein(a: string, b: string, max = 4): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = curr;
  }
  return prev[b.length] ?? max + 1;
}

/** Similarity of a query token to a candidate word via edit distance (0..1). */
function editSim(q: string, w: string): number {
  const max = Math.max(2, Math.floor(Math.max(q.length, w.length) * 0.34));
  const d = levenshtein(q, w, max);
  if (d > max) return 0;
  return 1 - d / Math.max(q.length, w.length);
}

/** Best score of a single query token against one candidate word. */
function tokenScore(qt: string, word: string): number {
  if (!qt || !word) return 0;
  if (qt === word) return 1;
  if (word.startsWith(qt)) return 0.9;
  if (word.includes(qt)) return 0.72;
  const tri = jaccard(trigrams(qt), trigrams(word));
  const edit = editSim(qt, word);
  return Math.max(tri * 0.8, edit * 0.82);
}

function scoreItem<T extends Searchable>(qTokens: string[], item: T): number {
  const fields = [item.name, item.brand, item.category];
  const words = fields.flatMap((f) => tokens(f));
  if (words.length === 0) return 0;

  // Each query token contributes its best match across the product's words.
  let sum = 0;
  for (const qt of qTokens) {
    let best = 0;
    for (const w of words) {
      const s = tokenScore(qt, w);
      if (s > best) best = s;
      if (best === 1) break;
    }
    sum += best;
  }
  let score = sum / qTokens.length;

  // Whole-query substring on the name is a strong boost (e.g. "toned milk").
  const nq = qTokens.join(' ');
  if (normalize(item.name).includes(nq) && nq.length >= 3) score = Math.max(score, 0.95);

  return score;
}

export function searchProducts<T extends Searchable>(
  query: string,
  items: T[],
  opts: SearchOptions = {},
): SearchResponse<T> {
  const limit = opts.limit ?? DEFAULTS.limit;
  const threshold = opts.threshold ?? DEFAULTS.threshold;
  const normalized = normalize(query);
  const qTokens = tokens(query);

  if (qTokens.length === 0) {
    return { query, normalized, hits: popular(items, limit), fallback: false };
  }

  const scored = items
    .map((item) => ({ item, score: scoreItem(qTokens, item) }))
    .filter((r) => r.score > 0.05)
    .sort((a, b) =>
      b.score - a.score ||
      (b.item.popularity ?? 0) - (a.item.popularity ?? 0) ||
      a.item.product_id.localeCompare(b.item.product_id),
    );

  const good = scored.filter((r) => r.score >= threshold);

  if (good.length === 0) {
    // Gibberish / no real match → never dead-end; show popular + a guess.
    return {
      query,
      normalized,
      hits: popular(items, limit),
      fallback: true,
      didYouMean: guess(qTokens, items),
    };
  }

  const hits: SearchHit<T>[] = good.slice(0, limit).map((r) => ({
    item: r.item,
    score: r.score,
    matched: kindFor(r.score),
  }));
  return { query, normalized, hits, fallback: false, didYouMean: guess(qTokens, items) };
}

function kindFor(score: number): MatchKind {
  if (score >= 0.95) return 'exact';
  if (score >= 0.85) return 'prefix';
  if (score >= 0.6) return 'substring';
  return 'fuzzy';
}

function popular<T extends Searchable>(items: T[], limit: number): SearchHit<T>[] {
  return [...items]
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0) || a.product_id.localeCompare(b.product_id))
    .slice(0, limit)
    .map((item) => ({ item, score: 0, matched: 'popular' as const }));
}

/** Closest real product/brand word to the query (a "did you mean" suggestion). */
function guess<T extends Searchable>(qTokens: string[], items: T[]): string | undefined {
  const qt = qTokens[qTokens.length - 1];
  if (!qt || qt.length < 3) return undefined;
  let best: { word: string; sim: number } | null = null;
  for (const item of items) {
    for (const w of new Set([...tokens(item.name), ...tokens(item.brand)])) {
      if (w.length < 3 || w === qt) continue;
      const sim = editSim(qt, w);
      if (sim >= 0.6 && (!best || sim > best.sim)) best = { word: w, sim };
    }
  }
  return best?.word;
}
