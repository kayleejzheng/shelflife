// US numeric and ISO dates are accepted only when valid and unambiguous in the header.
export function receiptPurchaseDate(text: string, now = new Date()): string | null {
  const dates = new Set<string>();
  const header = text.split(/\r?\n/).slice(0, 35).join('\n');
  const patterns = [ /\b(20\d{2})-(\d{2})-(\d{2})\b/g, /\b(\d{1,2})\/(\d{1,2})\/(20\d{2}|\d{2})\b/g ];
  for (let index = 0; index < patterns.length; index++) {
    for (const match of header.matchAll(patterns[index])) {
      const year = Number(index === 0 ? match[1] : match[3].length === 2 ? `20${match[3]}` : match[3]);
      const month = Number(index === 0 ? match[2] : match[1]);
      const day = Number(index === 0 ? match[3] : match[2]);
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || year < 2000) continue;
      if (date.getTime() > now.getTime() + 86400000) continue;
      dates.add(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    }
  }
  return dates.size === 1 ? [...dates][0] : null;
}
