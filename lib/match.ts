/**
 * Medicine fuzzy matching. Used by the autocomplete AND (Phase 4) to map AI-extracted
 * `medicine_query` strings like "napa 500", "azithro", "সেটিরিজিন" to rows in `medicines`.
 * Pure function over the catalogue (~200 rows), so it behaves identically on both DB drivers.
 */
import type { Medicine } from './types';
import { MEDICINE_ALIASES } from './seed/medicines';

const norm = (s: string) =>
  s
    .toLowerCase()
    // Keep letters, combining marks (Bangla vowel signs are \p{M}), digits and dots.
    .replace(/[^\p{L}\p{M}\p{N}\s.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Levenshtein distance with an early cutoff (we only care about small distances). */
function lev(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Score how well one query word matches one name word (0 = no match). */
function wordScore(q: string, w: string): number {
  if (w === q) return 10;
  if (w.startsWith(q)) return q.length >= 3 ? 8 : 4;
  if (q.length >= 4 && w.includes(q)) return 5;
  if (q.length >= 4) {
    const d = lev(q, w.slice(0, Math.max(q.length, Math.min(w.length, q.length + 2))), 2);
    if (d <= (q.length >= 7 ? 2 : 1)) return 6 - d * 2;
  }
  return 0;
}

export interface ScoredMedicine {
  medicine: Medicine;
  score: number;
}

/**
 * Rank medicines for a free-text query. Brand matches rank slightly above generic matches,
 * and a strength number in the query (e.g. "500") boosts rows with that strength.
 */
export function rankMedicines(query: string, medicines: Medicine[], limit = 8): ScoredMedicine[] {
  let q = norm(query);
  // Bangla/colloquial aliases → generic name.
  for (const [alias, generic] of Object.entries(MEDICINE_ALIASES)) {
    const a = norm(alias);
    if (q.includes(a)) q = q.replace(a, generic.toLowerCase());
  }
  const words = q.split(' ').filter(Boolean);
  const textWords = words.filter((w) => !/^\d/.test(w) && !['mg', 'ml', 'tab', 'tablet', 'cap', 'capsule', 'syrup', 'syp'].includes(w));
  const numbers = words.filter((w) => /^\d/.test(w)).map((w) => w.replace(/[^\d.]/g, ''));
  if (textWords.length === 0) return [];

  const out: ScoredMedicine[] = [];
  for (const m of medicines) {
    const brandWords = norm(m.brand_name ?? '').split(' ').filter(Boolean);
    const genericWords = norm(m.generic_name).split(' ').filter(Boolean);
    let score = 0;
    let brandHit = false;
    for (const qw of textWords) {
      const b = Math.max(0, ...brandWords.map((w) => wordScore(qw, w)));
      if (b > 0) brandHit = true;
      const g = Math.max(0, ...genericWords.map((w) => wordScore(qw, w)));
      const best = Math.max(b + (b > 0 ? 1 : 0), g);
      if (best === 0) {
        score = 0;
        break;
      }
      score += best;
    }
    if (score === 0) continue;
    // "napa" should prefer "Napa" over "Napa Extra": penalise brand words the query didn't mention.
    if (brandHit) score -= 0.3 * Math.max(0, brandWords.length - textWords.length);
    if (numbers.length && m.strength) {
      const s = m.strength.replace(/\s/g, '');
      if (numbers.some((n) => n && new RegExp(`(^|\\D)${n.replace('.', '\\.')}(\\D|$)`).test(s))) score += 3;
    }
    // Prefer tablets/capsules slightly when nothing else distinguishes rows.
    if (m.form === 'tablet' || m.form === 'capsule') score += 0.1;
    out.push({ medicine: m, score });
  }
  return out.sort((a, b) => b.score - a.score || (a.medicine.brand_name ?? '').localeCompare(b.medicine.brand_name ?? '')).slice(0, limit);
}

/** Short display name used in SMS and lists, e.g. "Napa 500mg". */
export function shortMedName(m: Pick<Medicine, 'brand_name' | 'generic_name' | 'strength'>) {
  const strength = m.strength && m.strength !== '—' ? ' ' + m.strength.replace(/\s+/g, '') : '';
  return `${m.brand_name ?? m.generic_name}${strength}`;
}
