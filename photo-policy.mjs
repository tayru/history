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
    (!o.reg && !/^36\d{8}$/.test(o.id)) ||
    !o.address ||
    /памятник|скульптур|бюст|мемориал/i.test(o.title)
  )
    return { skip: 'Вне автоподбора' };
  const desc = field('ImageDescription').replace(/<[^>]*>/g, ' ');
  const text = page.revisions?.[0]?.slots?.main?.['*'] ?? '';
  const ids = new Set(desc.match(/(?<!\d)36(?:\d{13}|\d{8})(?!\d)/g) || []);
  // Only parse heritage templates, never arbitrary numbers in upload history.
  const markup = text.replace(/<!--[\s\S]*?-->|<nowiki>[\s\S]*?<\/nowiki>/gi, '');
  for (const match of markup.matchAll(
    /\{\{\s*(?:Cultural[ _]+heritage[ _]+Russia|WLM-RU|ОКН)\s*\|\s*(?:1\s*=\s*)?(36(?:\d{13}|\d{8}))\s*(?=[|}])/gi
  ))
    ids.add(match[1]);
  if (!ids.size) return { skip: 'Нет номера памятника' };
  if ([...ids].some((id) => id !== o.reg && id !== o.id))
    return { skip: 'Другой номер памятника', ids: [...ids] };
  const norm = (s) =>
    s
      .toLowerCase()
      .replaceAll('ё', 'е')
      .replace(/(?<![а-я])ул\.(?=\s|[а-я])/g, 'улица ')
      .replace(/(?<![а-я])пер\.(?=\s|[а-я])/g, 'переулок ')
      .replace(/(\d)\s*\/\s*(?=\d)/g, '$1дробь')
      .replace(/[^а-яa-z0-9]+/g, ' ')
      .trim();
  const normalized = ' ' + norm(desc) + ' ';
  const has = (s) => !!norm(s) && normalized.includes(' ' + norm(s) + ' ');
  const town = o.town || 'Воронеж';
  const names = [o.title];
  if (o.wiki) {
    const suffix = ' (' + town + ')';
    const alias = o.wiki.replaceAll('_', ' ');
    names.push(alias.endsWith(suffix) ? alias.slice(0, -suffix.length) : alias);
  }
  if (!has(town) || !names.some(has)) return { skip: 'Не совпадают название или населённый пункт' };
  if (!has(o.address)) return { skip: 'Не совпадает адрес' };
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
