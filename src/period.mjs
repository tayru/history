// Calendar bands for this atlas. A boundary year without a month is ambiguous.
const bands = [
  [1, 800, 'Древность'],
  [801, 1546, 'Средневековье'],
  [1548, 1720, 'Царство'],
  [1722, 1916, 'Имперский'],
  [1917, 1922, 'Революция'],
  [1923, 1990, 'Советский'],
  [1992, new Date().getFullYear(), 'Современный'],
];
function band(start, end) {
  return bands.find(([min, max]) => start >= min && end <= max)?.[2] || '';
}
const centuries = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(
  ' '
);
export function period(value = '') {
  // The first listed dating describes the object or event. Never use image metadata.
  const first = (value || '').split(/[,;]/)[0].trim().replace(/[–—−]/g, '-').replace(/Х/g, 'X');
  if (!first || /многослой|не определ|не ясна|под вопросом|\?/i.test(first)) return '';
  if (/^скифское время$/i.test((value || '').trim())) return 'Древность';
  const bc = /до\s*н\.?\s*э\.?/i;
  if (bc.test(first)) {
    if (
      /средневек|новое время/i.test(first) ||
      bc.test(first.replace(bc, '')) ||
      /н\.?\s*э\.?/i.test(first.replace(bc, '')) ||
      /\d{4}/.test(first)
    )
      return '';
    return 'Древность';
  }
  if (/палеолит|мезолит|неолит|бронз/i.test(first)) {
    return /средневек|железн|н\.\s*э|\d{4}/i.test(first) ? '' : 'Древность';
  }
  if (/тыс|археол|железн/i.test(first)) return '';
  if (/средневек/i.test(first))
    return /^(?:позднее |раннее )?средневековье$/i.test(first) ? 'Средневековье' : '';
  const years = first.match(/\d{4}/g)?.map(Number) || [];
  const roman = first.match(/\b[IVX]+\b/g) || [];
  if (years.length) {
    if (roman.length || /\d{4}\s*-\s*\d{1,3}\b|\d{5}/.test(first)) return '';
    const end = Math.max(...years) + (/\d{4}-[ех]/.test(first) ? 9 : 0);
    return band(Math.min(...years), end);
  }
  if (!roman.length || !roman.every((v) => centuries.includes(v))) return '';
  const nums = roman.map((v) => centuries.indexOf(v) + 1);
  if (/^кон\.\s*XVIII\s*-\s*(?:нач\.\s*)?XIX\s*вв\.?$/i.test(first)) return 'Имперский';
  if (nums.length === 1) {
    if (nums[0] === 18 && /(?:сер|кон|2 пол|[34] четв)/i.test(first)) return 'Имперский';
    if (nums[0] === 20 && /сер/i.test(first)) return 'Советский';
    if (nums[0] === 21) return 'Современный';
  }
  return band((Math.min(...nums) - 1) * 100 + 1, Math.max(...nums) * 100);
}
export function epochKey(o) {
  return o.era || (String(o.year ?? '').trim() ? 'uncertain' : 'undated');
}

// A range crossing a boundary stays ambiguous. Split independently listed catalogue years only.
export function recordDates(year, verified) {
  const parts = (year || '').split(/[,;]/).map((part) => part.trim());
  const simple = parts.length > 1 && parts.every((part) =>
    /^(?:\d{4}(?:\s*[-–—]\s*\d{4})?\s*гг?\.?|[IVXХ]+(?:\s*[-–—]\s*[IVXХ]+)?\s*вв?\.?)$/u.test(part)
  );
  const dates = verified?.dates || (simple ? parts : [year]);
  return dates.map((date) => ({ date, era: period(date) }));
}
// A shared burial keeps both dates in chronological order. This only selects the default map symbol.
export function primaryPeriod(o) {
  if (
    o.epochs?.includes('Революция') &&
    /братск\S*\s+(?:могил|захорон)|могила л[её]тчиков/iu.test(o.title) &&
    o.dates?.some(({ date, era }) => era === 'Советский' && /\b194[1-5]\b/.test(date))
  ) return 'Советский';
  return o.epochs?.[0] || period(o.year);
}
export function epochKeys(o) {
  return o.epochs?.length ? o.epochs : [epochKey(o)];
}

// Keep a selected empty period visible after another filter or a shared URL narrows the list.
export function epochOptions(eras, counts, current) {
  return [
    ['', 'Все эпохи'],
    ...Object.entries(eras).map(([key, era]) => [key, era.name]),
    ['uncertain', 'Датировка есть, эпоха неясна'],
    ['undated', 'Без датировки'],
  ].filter(([key]) => !key || key === current || counts[key] > 0);
}
