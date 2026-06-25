// Phonetic encoding for fuzzy name matching — produces a deterministic code so that
// similar-SOUNDING names (Kumar/Koomar, Agarwal/Aggarwal, Smith/Smyth, Krishna/Krishnaa)
// collapse to the same value. Used as the INPUT to a blind index (HMAC(phonetic(name))), so
// equality on the index ≈ "sounds the same" without ever decrypting. A metaphone-style
// reduction tuned with equivalences common in Indian transliteration. Pure + tested.

/** Lowercase, strip diacritics, keep a–z only. */
export function normalizeName(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

const SKIP = new Set(['a', 'e', 'i', 'o', 'u', 'y', 'h']); // vowels + silent (after first char)

// Consonant classes — letters that sound alike map to one code (incl. l/r and m/n merges
// common across Indian languages/transliterations).
function consonantClass(ch: string): string {
  if ('bp'.includes(ch)) return 'b';
  if ('fv'.includes(ch)) return 'f';
  if ('dt'.includes(ch)) return 't';
  if ('gk'.includes(ch)) return 'k';
  if ('sz'.includes(ch)) return 's';
  if ('mn'.includes(ch)) return 'n';
  if ('lr'.includes(ch)) return 'r';
  return ch; // j, etc. pass through
}

/** Phonetic code: first sound preserved, the rest reduced to consonant classes with vowels
 *  and silent letters dropped and runs collapsed. Empty string for empty/non-alpha input. */
export function phoneticCode(name: string | null | undefined): string {
  let s = normalizeName(name);
  if (!s) return '';
  // Digraph + transliteration equivalences before classing.
  s = s
    .replace(/ph/g, 'f')
    .replace(/gh/g, 'g')
    .replace(/ck/g, 'k')
    .replace(/sch/g, 'sk')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/wr/g, 'r')
    .replace(/w/g, 'v') // v/w merge (Vinod/Winod)
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ii/g, 'i')
    .replace(/c(?=[eiy])/g, 's') // soft c
    .replace(/c/g, 'k');
  const first = s[0]!;
  let out = first;
  let prev = '';
  for (const ch of s.slice(1)) {
    if (SKIP.has(ch)) continue;
    const c = consonantClass(ch);
    if (c !== prev) out += c;
    prev = c;
  }
  return out;
}
