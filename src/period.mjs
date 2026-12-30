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
    // A site may span many periods, e.g. «палеолит – кон. XX в.».
    // Without separate dates the first term cannot classify the whole site.
    return /средневек|железн|н\.\s*э|\d{4}|\b[IVX]+\s*в/i.test(first) ? '' : 'Древность';
  }
  if (/тыс|археол|железн/i.test(first)) return '';
  if (/средневек/i.test(first)) {
    const medieval = /^(?:позднее |раннее )?средневековье(?:\s*\(([^()]+)\))?$/i.exec(first);
    if (!medieval) return '';
    // Explicit centuries must also lie entirely within the atlas band.
    return !medieval[1] || period(medieval[1]) === 'Средневековье' ? 'Средневековье' : '';
  }
  const years = first.match(/\d{4}/g)?.map(Number) || [];
  const roman = first.match(/\b[IVX]+\b/g) || [];
  if (years.length) {
    // Here 1917 marks the revolution, not the construction year.
    if (/^(?:кон\. XIX - нач\. XX вв\.|нач\. XX в\.) \(до революции 1917 года\)$/i.test(first))
      return 'Имперский';
    // A dated photograph sets an upper bound, not a construction year.
    const limit = /^(?:кон\. XIX - нач\. XX вв\.|нач(?:\.|ало)\s+XX\s*в\.)\s*\(не позднее (19\d\d) г\.\)$/i.exec(first);
    if (limit) return Number(limit[1]) >= 1901 ? band(1901, Number(limit[1])) : '';
    // The full 1720s cross the 1721 boundary. Their middle years fall after it.
    if (/^(?:с середины|середина)\s+1720-х\s+(?:гг\.|годов)$/i.test(first)) return 'Имперский';
    // Only the explicitly early part predates 1917. The full decade straddles the boundary.
    if (/^нач(?:\.|ало)\s+1910-х(?:\s+(?:гг?\.?|годов))?$/i.test(first)) return 'Имперский';
    // The full 1920s straddle the Civil War boundary. Their closing years do not.
    if (/^кон(?:\.|ец)\s+1920-х(?:\s*-\s*нач(?:\.|ало)\s+1930-х)?(?:\s+(?:гг?\.?|годов))?$/i.test(first))
      return 'Советский';
    if (roman.length || /\d{4}\s*-\s*\d{1,3}\b|\d{5}/.test(first)) return '';
    const end = Math.max(...years) + (/\d{4}\s*-\s*[ех]/.test(first) ? 9 : 0);
    return band(Math.min(...years), end);
  }
  if (!roman.length || !roman.every((v) => centuries.includes(v))) return '';
  const nums = roman.map((v) => centuries.indexOf(v) + 1);
  if (/^кон(?:\.|ец)\s*XVIII\s*-\s*(?:(?:нач\.|начало|середина)\s*)?XIX\s*вв?\.?$/i.test(first)) return 'Имперский';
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

// Only top-level lists of dates, never explanatory text or alternatives in parentheses.
// Keep the full label (e.g. "1956 г. (восстановление)") with its own period.
function listedDates(year) {
  const parts = year.split(/[,;]/).map((part) => part.trim());
  if (parts.length < 2 || /либо|(?:^|\s)или\s|возможно|вероятно|\?/i.test(year)) return [year];
  const dated = parts.every((part) => {
    const outside = part.replace(/\([^()]*\)/g, '');
    if (/[()]/.test(outside)) return false;
    return (
      /\b\d{4}\s*(?:г|[-–—])/.test(outside) ||
      /[IVXХ]+\s*(?:вв?(?:\.|$)|тыс\.|[-–—])/iu.test(part) ||
      /палеолит|мезолит|неолит|бронз|железный век|средневековье|новое время|древняя русь/iu.test(outside)
    );
  });
  return dated ? parts : [year];
}

export function recordDates(year, verified) {
  const dates = verified?.dates || listedDates(year || '');
  return dates.map((date) => ({ date, era: period(date) }));
}
// A 1917–1922 date can refer to an event at an older building. Only reclassify
// reviewed entries, retaining the original dates for search and source checks.
export function atlasDates(o) {
  // A transfer, restoration or later catalogue date is shown in the details only.
  const dates = o.laterDate ? o.dates.filter((item) => item.date !== o.laterDate.date) : o.dates;
  if (!o.transition) return dates;
  return dates.map((item) =>
    item.era === 'Революция' ? { ...item, era: o.transition.era } : item
  );
}
export function atlasYear(o) {
  if (o.laterDate) return atlasDates(o).map((item) => item.date).join(', ');
  return o.transition?.label || o.year;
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

// Group only for navigation. Keep the actual period of each date for sources and map symbols.
export const preRevolution = 'Дореволюционный';
export const since1917 = 'С 1917 года';
export function filterEpoch(key) {
  if (['Археология', 'Древность', 'Средневековье'].includes(key)) return preRevolution;
  if (key === 'Революция' || key === 'Советский' || key === 'Современный') return since1917;
  return key === 'Царство' || key === 'Имперский' ? preRevolution : key;
}
// A span can cross a regime boundary while still falling entirely before 1917.
// Only accept complete century expressions, not an arbitrary year in a caption.
function before1917(date) {
  const label = date.trim().replace(/[–—−]/g, '-').replace(/Х/g, 'X');
  const span = /^(?:славянский период и древнерусское время|ранний железный век) \(([^()]+)\)$/i.exec(label);
  const match = /^([IVX]+)(?:\s*(в\.\s*до н\.э\.)?\s*-\s*([IVX]+))?\s*вв?\.(?:\s*н\.э\.)?$/.exec(span?.[1] || label);
  if (!match) return false;
  const first = centuries.indexOf(match[1]);
  const last = centuries.indexOf(match[3] || match[1]);
  return first >= 0 && last >= 0 && last < 19 && (!!match[2] || first <= last);
}
export function filterEpochs(o) {
  if (!o.dates?.some(d => !d.era)) return [...new Set(epochKeys(o).map(filterEpoch))];
  if (!o.dates.every(d => d.era || (d.date && before1917(d.date)))) return [];
  return [...new Set(o.dates.map(d => d.era ? filterEpoch(d.era) : preRevolution))];
}
export function selectedEpoch(o, filter) {
  return (filter && o.epochs?.find((key) => filterEpoch(key) === filterEpoch(filter))) || o.era;
}

// Keep a selected empty period visible after another filter or a shared URL narrows the list.
export function epochOptions(eras, counts, current) {
  return [
    ['', 'Все эпохи'],
    ...Object.entries(eras).map(([key, era]) => [key, era.name]),
    ['uncertain', 'Датировка есть, эпоха неясна'],
    ['undated', 'Без датировки'],
  ].filter(([key]) => !key || eras[key]?.persistent || key === current || counts[key] > 0);
}
