export function inspectPhoto(o, candidate, page) {
  const info = page?.imageinfo?.[0];
  if (!info) return { skip: 'Нет метаданных' };
  const field = (k) => String(info.extmetadata?.[k]?.value || '').trim();
  const license = field('LicenseShortName');
  const terms = field('LicenseUrl')
    .replace(/^http:/, 'https:')
    .replace(/\/$/, '');
  const match = /^CC (BY(?:-SA)?) ([34]\.0)$/.exec(license);
  const expected =
    license === 'CC0'
      ? 'https://creativecommons.org/publicdomain/zero/1.0'
      : match
        ? 'https://creativecommons.org/licenses/' + match[1].toLowerCase() + '/' + match[2]
        : null;
  if (!expected || expected !== terms || field('Restrictions') || field('Permission'))
    return { skip: 'Ограничения или неподтверждённая лицензия' };
  const author = field('Artist')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .trim();
  if (!author || author.length > 100 || /unknown|неизвест|&[#\w]+;|[<>]/i.test(author))
    return { skip: 'Неясное авторство' };
  if (!candidate.sources.some((s) => ['P18', 'Commons ID', 'geo'].includes(s)))
    return { skip: 'Нет привязки' };
  if (
    o.kind !== 'Архитектура' ||
    o.lost ||
    !o.reg ||
    !o.address ||
    /памятник|скульптур|бюст|мемориал/i.test(o.title)
  )
    return { skip: 'Вне автоподбора' };
  const desc = field('ImageDescription').replace(/<[^>]*>/g, ' ');
  const norm = (s) =>
    s
      .toLowerCase()
      .replaceAll('ё', 'е')
      .replace(/[^а-яa-z0-9]+/g, ' ')
      .trim();
  const has = (s) => (' ' + norm(desc) + ' ').includes(' ' + norm(s) + ' ');
  if (![o.reg, o.address, o.town || 'Воронеж', o.title].every(has))
    return { skip: 'Не совпадают реестр, название и адрес' };
  if (
    !Number.isSafeInteger(page.pageid) ||
    info.mime !== 'image/jpeg' ||
    !/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(info.thumburl) ||
    !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(info.descriptionurl)
  )
    return { skip: 'Неподходящий файл' };
  return {
    item: {
      file: String(page.pageid),
      title: o.title,
      author,
      license,
      terms,
      url: info.descriptionurl,
      date: field('DateTimeOriginal').match(/^(\d{4})-/)?.[1] || '',
    },
    src: info.thumburl,
  };
}
