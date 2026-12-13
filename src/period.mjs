// Classify the first catalogue date, never the upload or shooting year.
export function period(value = '') {
  const first = value.split(/[,;]/)[0].trim().replace(/[–—]/g, '-');
  if (!first || /до н|тыс|археол/i.test(first)) return '';
  const years = first.match(/\d{4}/g)?.map(Number) || [];
  if (!years.length) {
    if (/\bXIX\b/.test(first) && !/\b(?:XVIII|XX|XVII)\b/.test(first)) return 'Имперский';
    if (/(?:сер|кон|2 пол).*XVIII/.test(first) && !first.includes('-')) return 'Имперский';
    if (/сер.*\bXX\b/.test(first) && !first.includes('-')) return 'Советский';
    return '';
  }
  if (/[IVX]{2}|\d{4}\s*-\s*\d{1,3}\b/.test(first)) return '';
  const start = Math.min(...years),
    end = Math.max(...years) + (/\d{4}-[ех]/.test(first) ? 9 : 0);
  if (start >= 1722 && end <= 1916) return 'Имперский';
  if (start >= 1918 && end <= 1990) return 'Советский';
  return '';
}
