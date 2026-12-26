import { dateMeaning } from './dateMeaning.mjs';

const list = new Intl.ListFormat('ru');
const comparableTitle = (value) =>
  value
    .toLowerCase()
    .replace(/["«»„“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '');

const terms = new Map([
  ['портики', 'Портик можно узнать по ряду опор под общим перекрытием перед фасадом.'],
  ['пилястры', 'Пилястры похожи на плоские колонны, которые слегка выступают из стены.'],
  ['фронтоны', 'Фронтон завершает фасад сверху. Часто он имеет форму треугольника.'],
  ['наличники', 'Наличники обрамляют окна или двери. Сравните их рисунок на разных проёмах.'],
  ['карнизы', 'Карниз выступает из стены и подчёркивает горизонталь фасада.'],
  ['своды', 'Свод — изогнутое перекрытие, которое опирается на стены или столбы.'],
]);

export function detailHint(d) {
  if (!d.tags || d.lostYear || d.note) return;
  for (const [term, hint] of terms) if (d.tags.includes(term)) return hint;
}

export function describe(r) {
  const kind = r[5],
    category = r[6],
    d = r[9];
  if (r[0] === d.qid) return d.note;
  const types = d.types?.map((t) => t.replace(/^Памятник /, ''));
  const designation = kind === 'Памятник' && types?.length ? 'Памятник ' + list.format(types) : kind;
  const parts = [designation + ' ' + category.toLowerCase() + '.'];
  // Keep the first paragraph for the card. Further facts share its existing sources panel.
  const details = [];
  function add(text) {
    if (details.length || parts.join(' ').length + text.length >= 230) details.push(text);
    else parts.push(text);
  }
  if (d.note) parts.push(d.note);
  if (d.lostYear) parts.push('По данным Викигида, объект утрачен в ' + d.lostYear + ' году.');
  if (d.alternate && comparableTitle(d.alternate) !== comparableTitle(r[1]))
    add('В Викигиде — «' + d.alternate + '».');
  if (d.floors) add('По Викигиду, здание ' + d.construction + '. Этажей — ' + d.floors + '.');
  if (d.author) add('Авторство по каталогу — ' + d.author.replace(/\.$/, '') + '.');
  if (d.style) add('Стиль — ' + d.style + '.');
  if (d.material) add('Материалы по Викиданным — ' + d.material + '.');
  if (d.tags?.length) {
    add('Детали по реестру — ' + list.format(d.tags) + '.');
    const hint = detailHint(d);
    if (hint && !details.length) add(hint);
  }
  if (parts.length === 1 && !details.length) {
    if (d.doc && !d.alternate) details.push('Документ из реестра — ' + d.doc.replace(/\.$/, '') + '.');
    else details.push('Учётный номер — ' + d.ref + '.');
  }
  return [parts.join(' '), details.join(' ')].filter(Boolean).join('\n');
}
export function attachDetails(row, region, photo, detail) {
  // Standalone Wikidata records must never be presented as registry entries.
  if (/^Q[1-9]\d*$/.test(row[0])) {
    if (
      detail?.qid !== row[0] ||
      detail.source !== 'wd' ||
      !detail.wdRevision ||
      !detail.note ||
      !detail.dateInfo?.note ||
      detail.ref ||
      row[6]
    )
      throw Error('Неполная карточка Викиданных ' + row[0]);
  } else if (!detail?.ref || !/^\d{15}$/.test(row[0])) throw Error('Нет справки ЕГРОКН ' + row[0]);
  const { pt, address, pointRegion, registryFields, correction, ...d } = detail;
  if (pointRegion && (pointRegion !== region || row[4].length))
    throw Error('Координаты уже указаны или изменён регион ' + row[0]);
  const result = [...row, region, photo || null, d];
  const info = dateMeaning(row[0], row[1], row[2]);
  if (info) {
    d.dateInfo = info;
    if (info.year) result[2] = info.year;
  }
  if (correction) {
    const { previous, revision } = correction;
    if (region !== correction.region || pt || row[4].length !== 2 ||
        previous.some((value, i) => row[4][i] !== value))
      throw Error('Изменилась исходная точка ' + row[0]);
    result[4] = correction.pt;
    d.source = 'voyage';
    d.pointRevision = revision;
    if (correction.complex) {
      d.approx = true;
      d.complexSource = correction.checkUrl;
    }
  }
  if (!row[4].length && pt) result[4] = pt;
  if (!row[3]) result[3] = address || d.locality || '';
  if (registryFields) {
    const { region: code, previous, title, registryName, address: updated, locality } = registryFields;
    if (
      region !== code ||
      (previous && previous !== row[1]) ||
      (updated && (row[3] || address || d.locality !== locality))
    )
      throw Error('Проверить расхождение с реестром ' + row[0]);
    if (title) result[1] = title;
    if (registryName) d.registryName = registryName;
    if (updated) {
      result[3] = updated;
      delete d.locality;
    }
  }
  return result;
}
export function coordinateSource(d) {
  return (
    { decree: 'План в приказе Иркутской области', osm: 'OpenStreetMap', wd: 'Викиданные', voyage: 'Викигид', approx: 'Викигид' }[d.source] || 'ЕГРКН'
  );
}
