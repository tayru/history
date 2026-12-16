import { dateMeaning } from './dateMeaning.mjs';
export function describe(r) {
  const kind = r[5],
    category = r[6],
    d = r[9];
  const types = d.types?.map((t) => t.replace(/^Памятник /, ''));
  const designation = types?.length ? 'Памятник ' + new Intl.ListFormat('ru').format(types) : kind;
  const parts = [designation + ' ' + category.toLowerCase() + '.'];
  if (d.alternate) parts.push('В Викигиде объект указан под названием «' + d.alternate + '».');
  if (d.lostYear) parts.push('По данным Викигида, объект утрачен в ' + d.lostYear + ' году.');
  if (d.floors)
    parts.push('В Викигиде описано ' + d.construction + ' здание. Число этажей — ' + d.floors + '.');
  if (d.author) parts.push('Авторство по каталогу — ' + d.author.replace(/\.$/, '') + '.');
  if (d.style) parts.push('Архитектурный стиль — ' + d.style + '.');
  if (d.material) parts.push('Материалы по Викиданным — ' + d.material + '.');
  if (d.tags?.length)
    parts.push(
      'В реестре отмечены особенности объекта — ' + new Intl.ListFormat('ru').format(d.tags) + '.'
    );
  if (parts.length === 1) {
    if (d.doc) parts.push('В реестре указан документ «' + d.doc + '».');
    else parts.push('В реестре объект записан под учётным номером ' + d.ref + '.');
  }
  return parts.join(' ');
}
export function attachDetails(row, region, photo, detail) {
  if (!detail?.ref) throw Error('Нет справки ЕГРКН ' + row[0]);
  const { pt, address, ...d } = detail;
  const result = [...row, region, photo || null, d];
  const info = dateMeaning(row[0], row[1], row[2]);
  if (info) {
    d.dateInfo = info;
    if (info.year) result[2] = info.year;
  }
  if (!row[4].length && pt) result[4] = pt;
  if (!row[3]) result[3] = address || d.locality || '';
  return result;
}
export function coordinateSource(d) {
  return { wd: 'Викиданные', voyage: 'Викигид', approx: 'Викигид' }[d.source] || 'ЕГРКН';
}
