/**
 * Typo tolerance without a database extension. This is the fallback used when pg_trgm is not installed, and it is
 * also what picks the single best correction for "Did you mean" (S 4.3.9).
 */

/** Classic edit distance (insert, delete, substitute), two rows of memory. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** How many edits a typed word of this length may be away from a dictionary word. Short words get no slack. */
export function maxEdits(length: number): number {
  if (length < 4) return 0;
  return length <= 5 ? 1 : 2;
}

/** Distance to a dictionary word; the typed word may also be a mistyped start of a longer word ("plumbr" to "plumber(s)"). */
export function fuzzyDistance(token: string, word: string): number {
  return Math.min(levenshtein(token, word), levenshtein(token, word.slice(0, token.length)), levenshtein(token, word.slice(0, token.length + 1)));
}

/** True when some dictionary word already contains the typed word (so nothing needs correcting). */
export function hasDirectHit(token: string, words: Iterable<string>): boolean {
  for (const w of words) if (w.includes(token)) return true;
  return false;
}

/** The closest dictionary word within the allowed edits, or null. Ties go to the smaller distance, then the shorter word. */
export function bestCorrection(token: string, words: Iterable<string>): string | null {
  const limit = maxEdits(token.length);
  if (limit === 0) return null;
  // Smaller distance first; then a word at least as long as the typed one (a typo rarely drops letters off a whole word); then shorter.
  const rank = (w: string, d: number) => [d, w.length < token.length ? 1 : 0, w.length] as const;
  let best: { word: string; r: readonly [number, number, number] } | null = null;
  for (const w of words) {
    if (Math.abs(w.length - token.length) > limit + 3) continue;
    const d = fuzzyDistance(token, w);
    if (d === 0 || d > limit) continue;
    const r = rank(w, d);
    if (!best || r[0] < best.r[0] || (r[0] === best.r[0] && (r[1] < best.r[1] || (r[1] === best.r[1] && (r[2] < best.r[2] || (r[2] === best.r[2] && w < best.word)))))) best = { word: w, r };
  }
  return best?.word ?? null;
}

/**
 * Corrects each word that no dictionary word contains. Returns the corrected tokens, or null when nothing could
 * be improved (so the caller does not offer a "Did you mean" identical to what was typed).
 */
export function correctTokens(tokens: string[], words: Set<string>): string[] | null {
  let changed = false;
  const out = tokens.map((t) => {
    if (hasDirectHit(t, words)) return t;
    const fix = bestCorrection(t, words);
    if (fix && fix !== t) {
      changed = true;
      return fix;
    }
    return t;
  });
  return changed ? out : null;
}
