import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import records from './data/empire/municipal-photos.json' with { type: 'json' };

export function municipalPhotos(entries = records, folder = 'municipal') {
  if (!['municipal', 'domophoto'].includes(folder)) throw Error('Неизвестный каталог фотографий');
  const seen = new Set();
  return Object.entries(entries).map(([id, p]) => {
    const moscow = /^77\d{13}$/.test(id) &&
      /^https:\/\/www\.mos\.ru\/news\/item\/\d+\/$/.test(p.source) &&
      p.url.startsWith('https://www.mos.ru/upload/') &&
      p.terms === 'https://www.mos.ru/legal/rules/' &&
      /Департамента? (?:культурного наследия|городского имущества) города Москвы|Пресс-служба Мэра и Правительства Москвы|Mos\.ru/i.test(p.author);
    const pskov = /^60\d{13}$/.test(id) &&
      /^https:\/\/pskov\.ru\/photo\/[\d.]+\/\d+$/.test(p.source) &&
      p.url.startsWith('https://pskov.ru/sites/default/files/galleries/' + p.source.split('/').pop() + '/') &&
      p.terms === 'https://pskov.ru/about/info' && p.author === 'pskov.ru';
    const flickrOld = id === '392611474130004' &&
      p.source === 'https://www.flickr.com/photos/trolleway/54732210077' &&
      p.author === 'Artem Svetlov' &&
      p.url === 'https://live.staticflickr.com/65535/54732210077_63a0033295_b.jpg' &&
      p.sha256 === '0acac75a3adfb4b5e57c44861ae44971978fda2ef7c312acf79dbdecdd275c45' &&
      p.localSha256 === p.sha256 && p.terms === p.licenseUrl;
    const flickr = flickrOld || (id === '392211370470005' && p.source === 'https://www.flickr.com/photos/trolleway/54741264850' && p.author === 'Artem Svetlov' && p.url === 'https://live.staticflickr.com/65535/54741264850_4157c3c152_b.jpg' && p.sha256 === '8ca20459c1d99907ac0ce5825fdee3d0615028763d979bd9d7eac448686adde7' && p.localSha256 === p.sha256 && p.terms === p.licenseUrl);
    const domo = /^https:\/\/domophoto\.ru\/photo\/\d+\/$/.test(p.source) && /^https:\/\/domophoto\.ru\/building\/\d+\/$/.test(p.building) && /^https:\/\/domophoto\.ru\/photo\/[\d/]+\.jpg(?:\?\d+)?$/.test(p.url) && p.url.split('?')[0].endsWith('/' + p.source.split('/').at(-2) + '.jpg') && p.terms === p.source && !!p.author && !!p.buildingTitle;
    if (
      (!moscow && !flickr && !pskov && !domo) ||
      !(p.license === 'CC BY 4.0' || (domo && p.license === 'CC BY-SA 4.0')) ||
      p.licenseUrl !== (p.license === 'CC BY-SA 4.0' ? 'https://creativecommons.org/licenses/by-sa/4.0/' : 'https://creativecommons.org/licenses/by/4.0/') ||
      !p.match || !p.rights || !p.changes || !Number.isFinite(Date.parse(p.checkedAt)) ||
      !/^[a-f0-9]{64}$/.test(p.sha256) || seen.has(p.sha256) || seen.has(p.localSha256)
    ) throw Error('Проверить источник фотографии ' + id);
    if (domo && (!/^[a-f0-9]{64}$/.test(p.photoPageSha256) ||
        !/^[a-f0-9]{64}$/.test(p.buildingPageSha256) || p.photoPageSha256 === p.buildingPageSha256))
      throw Error('Нет подтверждения страниц ДомоФото ' + id);
    if (folder === 'domophoto') {
      if (!domo || !/^\d+$/.test(id) || p.source !== 'https://domophoto.ru/photo/' + id + '/' ||
          !p.author.trim() || (!p.address && !p.location) || !p.caption || !/^\d{4}$/.test(p.year))
        throw Error('Проверить публикацию ДомоФото ' + id);
    } else if (!/^\d{15}$/.test(id)) throw Error('Проверить номер объекта ' + id);
    const file = folder + '/' + id + '.jpg';
    const bytes = readFileSync(new URL('./data/' + file, import.meta.url));
    if (createHash('sha256').update(bytes).digest('hex') !== p.localSha256)
      throw Error('Изменилась копия фотографии ' + id);
    seen.add(p.sha256);
    seen.add(p.localSha256);
    return { id, file, bytes, p };
  });
}

