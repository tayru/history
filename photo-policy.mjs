import { ccTerms, checkCredit } from './public-rights.mjs';

// A facade's address can also appear on close-ups of separately protected works.
function needsSubjectReview(title, description, markup) {
  const categories = [...markup.matchAll(/\[\[\s*(?:Category|Категория)\s*:\s*([^\]|]+)/gi)].map(
    (match) => match[1]
  );
  const subject = [title, description, ...categories].join(' ').replaceAll('_', ' ');
  return /(?:мемориальн|памятн)\p{L}*\s+доск|скульптур|бюст|барельеф|горельеф|мозаик|мурал|граффити|стату[яиюйе]|памятник\s+(?!архитектур|культур|истори|градостроительств)|\b(?:plaques?|sculptures?|busts?|statues?|reliefs?|mosaics?|murals?|graffiti)\b/iu.test(
    subject
  );
}

export function inspectPhoto(o, candidate, page) {
  const info = page?.imageinfo?.[0];
  if (!info) return { skip: 'Нет метаданных' };
  const field = (k) => String(info.extmetadata?.[k]?.value || '').trim();
  const license = field('LicenseShortName');
  const terms = field('LicenseUrl')
    .replace(/^http:/, 'https:')
    .replace(/\/deed\.en$/, '')
    .replace(/\/$/, '');
  const expected = ccTerms(license);
  if (
    !expected ||
    / 2\.0$/.test(license) ||
    expected !== terms ||
    field('Restrictions') ||
    field('Permission')
  )
    return { skip: 'Ограничения или неподтверждённая лицензия' };
  const author = field('Artist')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .trim();
  if (!author || author.length > 100 || /unknown|неизвест|&[#\w]+;|[<>]/i.test(author))
    return { skip: 'Неясное авторство' };
  if (field('Attribution') && field('Attribution') !== author)
    return { skip: 'Индивидуальные условия подписи' };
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
  const text = page.revisions?.[0]?.slots?.main?.['*'];
  if (
    typeof text !== 'string' ||
    /\{\{\s*(?:no[ _-]?(?:fop|permission|licen[cs]e|source)|non[ _-]?free|fair[ _-]?use|deletion|delete|copyvio|disputed|personality[ _-]?rights|watermark|speedy)/i.test(
      text
    )
  )
    return { skip: 'Проверить предупреждения на странице файла' };
  const ids = new Set(desc.match(/(?<!\d)36(?:\d{13}|\d{8})(?!\d)/g) || []);
  // Only parse heritage templates, never arbitrary numbers in upload history.
  const markup = text.replace(/<!--[\s\S]*?-->|<nowiki>[\s\S]*?<\/nowiki>/gi, '');
  if (needsSubjectReview(page.title || candidate.title, desc, markup))
    return { skip: 'Проверить права на изображённое произведение' };
  const sources = [...markup.matchAll(/\|\s*source\s*=\s*([^\n\r]+)/gi)];
  if (sources.length !== 1 || !/^\{\{\s*own\s*\}\}\s*$/i.test(sources[0][1]))
    return { skip: 'Нужно подтверждение прав на исходник' };
  const code = license === 'CC0' ? 'cc-zero' : license.toLowerCase().replaceAll(' ', '-');
  if (
    ![...markup.matchAll(/\{\{\s*self\s*\|([^{}]+)\}\}/gi)].some((m) =>
      m[1]
        .toLowerCase()
        .split('|')
        .some((v) => v.trim() === code)
    )
  )
    return { skip: 'В описании нет заявления автора об этой лицензии' };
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
  const address = ' ' + norm(o.address) + ' ';
  if (
    !has(o.address) ||
    normalized
      .split(address)
      .slice(1)
      .some((rest) =>
        /^(?:(?:корпус|корп|к|строение|стр)\s*\d|лит(?:ер[аы]?)?\s*[а-яa-z](?: |$))/.test(rest)
      )
  )
    return { skip: 'Не совпадает адрес' };
  if (
    !Number.isSafeInteger(page.pageid) ||
    info.mime !== 'image/jpeg' ||
    !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(info.thumburl) ||
    !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(info.descriptionurl)
  )
    return { skip: 'Неподходящий файл' };
  try {
    checkCredit({
      file: 'collection/' + page.pageid + '.jpg',
      author,
      license,
      terms,
      url: info.descriptionurl,
    });
  } catch {
    return { skip: 'Проверить условия публикации' };
  }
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
