import phaseLabels from './phaseLabels.json' with { type: 'json' };
const smolensk = 'https://www.smoladmin.ru/o-smolenske/turizm/dostoprimechatelnosti/pamyatniki/';
const kamchatka = 'https://www.piragis.ru/books/petropavlovsk-kamchatsky/-10.html';
const verified = {
  141710844570005: [
    2001,
    'Установка бюста',
    'В 1907–1913 годах И. И. Крафт был губернатором Якутской области. Бюст на площади Дружбы народов создал скульптор В. Печенев.',
    'https://www.virtualyakutia.ru/node/319',
  ],
  741711243050005: [
    1963,
    'Установка памятника',
    'В 1832 году горный инженер И. И. Редикорцев обнаружил пласт угля. Памятник ему в Копейске создали скульптор В. С. Зайков и архитектор М. Г. Семёнов.',
    'https://pik174.ru/catalog/obekty-monumentalnogo-iskusstva/pamyatnik-i-i-redikortsevu-g-kopeysk-tsentralnaya-chast-goroda-/',
  ],
  571411311280004: [
    1999,
    'Открытие бюста',
    'Бюст у Орловского университета открыли 6 июня к двухсотлетию со дня рождения поэта. Скульптор — Валерий Михеев.',
    'https://rutraveller.ru/place/76679',
  ],
  671510325750006: [
    1912,
    'Открытие',
    '1812 год — Смоленское сражение.',
    smolensk + 'pamyatnik-sofijskomu-polku/?svColor=2',
  ],
  671510325810006: [
    1841,
    'Открытие',
    '1812 год — оборона Смоленска.',
    smolensk +
      'pamyatnik-geroicheskim-zaschitnikam-smolenska-ot-francuzskih-vojsk-4-5-avgusta-1812-goda/',
  ],
  671410064410006: [
    1912,
    'Первое открытие',
    '1812 год — Вяземское сражение.',
    'https://vyazma.admin-smolensk.ru/deyatelnost/inklyuzivnyj-turizm/',
  ],
  251410017620006: [1913, 'Установка обелиска', '1741–1779 — годы жизни Чарльза Клерка.', kamchatka],
  251410017630006: [
    1892,
    'Установка каменного памятника',
    '1741–1788 — годы жизни Лаперуза. На улицу Ленинскую памятник перенесли в 1935 году.',
    kamchatka,
  ],
  251410017640006: [
    1954,
    'Установка памятника',
    '1854 год — оборона Петропавловска. Макет батареи появился позднее.',
    kamchatka,
  ],
};
export function yearOverlap(title, year) {
  const years = new Set(String(title).match(/(?<!\d)[12]\d{3}(?!\d)/g));
  return (String(year).match(/(?<!\d)[12]\d{3}(?!\d)/g) || []).some((y) => years.has(y));
}
export function dateMeaning(id, title, year) {
  const row = verified[id];
  if (row) {
    const [value, label, note, url] = row;
    return { year: value + ' г.', label, note, url, original: year };
  }
  if (!year || !yearOverlap(title, year)) return;
  if (
    /^Памятное место/i.test(title) &&
    /^\d{4}(?:\s*г(?:\.|ода)?)?$/.test(year) &&
    /где|на котором/i.test(title)
  )
    return { label: 'Событие', note: 'Дата относится к истории места.' };
  if (
    /^(?:памятник|обелиск|монумент|мемориал|могил|захоронение|братская могила)/i.test(title) &&
    !/^памятник архитектуры/i.test(title)
  )
    return {
      label: 'По каталогу',
      note: 'Датировка может относиться к событию или годам жизни человека. Год установки отдельно не подтверждён.',
    };
  return {
    label: 'По каталогу',
    note: 'Назначение даты не уточнено. По ней нельзя установить год строительства.',
  };
}
// Each caption matches both the regional record and its exact catalogue date.
// Evidence is in the record's dating note or linked historical account.
export function phaseLabel(o, date) {
  return phaseLabels[o.id]?.[date];
}

export function dateLabel(o) {
  // The record already renders this source and its specific explanation below the date.
  if (!o.facts && o.yearUrl && o.yearNote) return;
  return o.facts?.dateInfo || (!o.dating && dateMeaning(o.reg, o.title, o.year));
}

// Remove only a generated sentence matching the source record. A corrected date
// must not leave the old catalogue year in either the intro or the search index.
export function catalogDescription(text, { title, catalogYear, year }) {
  const prefix = title + ' — ';
  if (!year || !text?.startsWith(prefix)) return text;
  let body = text.slice(prefix.length);
  if (catalogYear && body.includes('Датировка по каталогу — ')) {
    const expanded = catalogYear
      .replaceAll('кон.', 'конец')
      .replaceAll('нач.', 'начало')
      .replaceAll('сер.', 'середина')
      .replaceAll('до н.э.', 'до н. э.')
      .replaceAll(' - ', ' – ');
    for (const date of new Set([catalogYear, expanded])) {
      body = body.replace('Датировка по каталогу — ' + date.replace(/\.+$/, '') + '.', '');
    }
  }
  return prefix + body
    .replace('Датировка в перечне не указана.', '')
    .replace('В списке археологических памятников дата не указана.', '')
    .replace(/ {2,}/g, ' ')
    .trim();
}
