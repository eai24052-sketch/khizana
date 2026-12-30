/** One spelling for search: no diacritics, one alef, ه for ة, ي for ى */
export const normalize = (text: string) => text.toLowerCase()
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const stem = (word: string) => (word.length > 4 && word.startsWith('ال') ? word.slice(2) : word);

/** 0 when a word is missing; a title that starts with the query ranks first */
export function score(query: string, title: string, author: string, subject: string) {
  const words = normalize(query).split(' ').filter(Boolean).map(stem);
  if (!words.length) return 1;
  const parts: [string, number][] = [[normalize(title), 5], [normalize(author), 3], [normalize(subject), 1]];
  let total = 0;
  for (const word of words) {
    const best = Math.max(...parts.map(([text, weight]) => {
      if (!text.includes(word)) return 0;
      return text.split(' ').some(t => stem(t) === word) ? weight * 2 : weight;
    }));
    if (!best) return 0;
    total += best;
  }
  return total + (stem(parts[0]![0]).startsWith(words.join(' ')) ? 10 : 0);
}

export const LOAN_DAYS = 14;
export const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
