const words = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** 0..1 word-level similarity, tolerant of recogniser slips. Not speaker verification. */
export function phraseSimilarity(expected: string, heard: string): number {
  const a = words(expected), b = words(heard);
  if (!a.length) return 0;
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  a.forEach((w, i) => {
    const next = [i + 1];
    b.forEach((v, j) => next.push(Math.min((row[j + 1] as number) + 1, (next[j] as number) + 1, (row[j] as number) + (w === v ? 0 : 1))));
    row = next;
  });
  return Math.max(0, 1 - (row[b.length] as number) / Math.max(a.length, b.length));
}
export const phraseMatches = (expected: string, heard: string) => phraseSimilarity(expected, heard) >= 0.7;
