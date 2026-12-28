import { readFileSync, writeFileSync } from 'node:fs';
import { digest } from './media-inventory.mjs';
const read = (f) => readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
const previous = new Map(JSON.parse(read('data/source-audit.json')).evidence.map((v) => [v.file, v]));
const csv = read('data/CREDITS.csv');
const rows = csv.trim().split('\n').slice(1);
const notes = {
  '48.jpg': 'Имя без сведений о загрузке',
  '73.jpg': 'Организация, без сведений о загрузке',
  '75.jpg': 'Перевод Post of USSR',
  '78.jpg': 'Художник из описания марки, скан Mariluna',
  'collection/138918078.jpg': 'Без слова «фотографы»',
  'collection/138918076.jpg': 'Без слова «фотографы»',
  'collection/2501750.jpg': 'Подпись с I,',
  'collection/27219127.jpg': 'Сохранено имя автора скана',
  'collection/56814813.jpg': 'Указана также площадка Wikimedia Commons',
  'collection/9006758.jpg': 'Автор и загрузивший файл',
  'images/3600000576.jpg': 'Имя из сведений о загрузившем файл',
};
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const evidence = rows.map((line) => {
  const [file, author, license, url, , hash] = line
    .slice(1, -1)
    .split('","')
    .map((s) => s.replaceAll('""', '"'));
  const raw = read('dist/rights/sources/' + hash + '.json');
  const data = JSON.parse(raw),
    page = data.page,
    info = page.imageinfo[0],
    rev = page.revisions[0],
    text = rev.slots.main.content;
  const label = info.extmetadata.LicenseShortName.value;
  const artist = (info.extmetadata.Artist?.value || '')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .trim();
  const pd =
    license === 'Public domain'
      ? Array.from(text.matchAll(/\{\{\s*(PD[^\n}|]{0,55})/gi), (m) => m[1])
      : [];
  const prior = previous.get(file);
  // Commons reports one default licence even when the exact reviewed revision offers two.
  if (file === 'collection/157357938.jpg' && prior?.responseSha256 === digest(raw) &&
      prior.conversion?.copySha256 === hash && data.url === url && author === artist &&
      license === prior.license && license === 'CC BY 3.0' && text.includes('{{cc-by-3.0|') &&
      text.includes('{{cc-by-4.0|') && prior.originalSha1 === info.sha1) return prior;
  // A bulk review may be newer than the per-file response in dist.
  // Keep the entire verified entry together, including its response hash.
  if (prior && Date.parse(prior.checked) > Date.parse(data.checked)) {
    if (prior.originalSha1 !== info.sha1 || prior.license !== license ||
        prior.artist !== artist || data.url !== url ||
        (prior.conversion && prior.conversion.copySha256 !== hash))
      throw Error('Устаревший ответ не совпадает с проверенным источником · ' + file);
    return prior;
  }
  const sourceTitle = info.extmetadata.ObjectName?.value?.trim();
  if (!sourceTitle || (prior?.conversion && prior.conversion.copySha256 !== hash))
    throw Error('Проверить название или обработку снимка · ' + file);
  const warning =
    /\{\{\s*(?:no[ _-]?fop|non[ _-]?free[ _-]?content|fair[ _-]?use|no[ _-]?licen[cs]e)/i.test(text);
  if (
    (prior && prior.originalSha1 !== info.sha1) ||
    (warning && !prior?.objectWarning) ||
    (notes[file] && prior?.artist !== artist) ||
    (prior && JSON.stringify(pd) !== JSON.stringify(prior.pd))
  )
    throw Error('Изменились сведения источника, проверьте вручную · ' + file);
  const note =
    norm(author) === norm(artist)
      ? ''
      : author === 'Автор неизвестен' && /^(unknownauthor)+$/.test(norm(artist))
        ? 'Перевод Unknown author'
        : notes[file];
  if (
    data.url !== url ||
    !rev.revid ||
    !info.sha1 ||
    norm(license) !== norm(label) ||
    note === undefined ||
    /\{\{(?:delete\b|copyvio|no permission|disputed)/i.test(text) ||
    (license === 'Public domain' && !pd.length)
  )
    throw Error(file + ' ' + artist + ' ' + label);
  return {
    file,
    checked: data.checked,
    revision: 'https://' + new URL(url).hostname + '/w/index.php?oldid=' + rev.revid,
    originalSha1: info.sha1,
    sourceTitle,
    ...(prior?.conversion && { conversion: prior.conversion }),
    license: label,
    artist,
    note: !note && prior?.responseSha256 === digest(raw) && prior.artist === artist &&
      prior.license === license ? prior.note : note,
    pd,
    objectWarning: warning,
    responseSha256: digest(raw),
  };
});
const result = { creditsSha256: digest(csv), evidence };
writeFileSync('data/source-audit.json', JSON.stringify(result, null, 1) + '\n');
console.log(evidence.length, evidence.filter((v) => v.pd.length).length);
