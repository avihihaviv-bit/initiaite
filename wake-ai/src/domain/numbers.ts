/** Spoken numbers to digits, in English and Hebrew. Recognisers return either, often mixed. */
const EN: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100 };
const HE: Record<string, number> = {
  אפס: 0, אחת: 1, אחד: 1, שתיים: 2, שתים: 2, שניים: 2, שתי: 2, שלוש: 3, שלושה: 3, שלושת: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, שש: 6, שישה: 6, ששה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10,
  עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50, שישים: 60, ששים: 60, מאה: 100,
};
/** Hebrew glues "and / at / to / the / from" to the word. */
const PREFIX = /^(ו?[בלהמכש]?ה?)([א-ת]+)$/;
const hebrew = (w: string): { pre: string; n: number } | null => {
  if (w in HE) return { pre: '', n: HE[w] as number };
  const m = PREFIX.exec(w);
  if (!m) return null;
  for (let i = 1; i <= Math.min(3, w.length - 2); i++) {
    const rest = w.slice(i);
    if (rest in HE && /^ו?[בלהמכש]?ה?$/.test(w.slice(0, i))) return { pre: w.slice(0, i), n: HE[rest] as number };
  }
  return null;
};

export function digits(text: string): string {
  const words = text.replace(/[־–]/g, '-').replace(/([a-z])-([a-z])/gi, (all, a, b) => (/(?:twenty|thirty|forty|fifty)-/i.test(text) ? `${a} ${b}` : all)).split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const raw = words[i] as string, m = /^([^\p{L}\p{N}]*)([\p{L}]+)([^\p{L}\p{N}]*)$/u.exec(raw);
    if (!m) { out.push(raw); continue; }
    const w = (m[2] as string).toLowerCase(), tail = m[3] as string;
    if (w in EN) {
      let n = EN[w] as number;
      const next = (words[i + 1] ?? '').toLowerCase().replace(/[^a-z]/g, '');
      if (n >= 20 && n < 100 && !tail && (EN[next] ?? 0) > 0 && (EN[next] as number) < 10) { n += EN[next] as number; i++; }
      out.push(m[1] + String(n) + ((words[i] as string).match(/[^\p{L}\p{N}]+$/u)?.[0] ?? ''));
      continue;
    }
    // "יום שני" is Monday, "יום אחד" one day: day names are left alone.
    const h = /^(?:ב?יום|ימי)$/.test(words[i - 1] ?? '') ? null : hebrew(w);
    if (!h) { out.push(raw); continue; }
    let n = h.n, end = tail;
    const peek = () => (end ? null : hebrew((words[i + 1] ?? '').replace(/[^א-ת]/g, '')));
    const take = () => { i++; end = (words[i] as string).match(/[^א-ת]+$/)?.[0] ?? ''; };
    let next = peek();
    if (n < 10 && next?.n === 10 && !next.pre) { n += 10; take(); next = peek(); } // אחת עשרה
    else if (n >= 20 && next?.pre === 'ו' && next.n < 10 && next.n > 0) { n += next.n; take(); next = peek(); } // עשרים וחמש
    let shown = String(n);
    if (n >= 1 && n <= 12 && next?.pre === 'ו' && next.n >= 5) { // שש ועשרים -> 6:20
      let minutes = next.n;
      take();
      const more = peek();
      if (minutes >= 20 && more?.pre === 'ו' && more.n < 10) { minutes += more.n; take(); }
      shown = `${n}:${String(minutes).padStart(2, '0')}`;
    }
    out.push(`${m[1]}${h.pre}${shown}${end}`);
  }
  return out.join(' ');
}
