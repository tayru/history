import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import records from './data/empire/municipal-photos.json' with { type: 'json' };

export function municipalPhotos(entries = records) {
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
    const flickr = id === '392611474130004' &&
      p.source === 'https://www.flickr.com/photos/trolleway/54732210077' &&
      p.author === 'Artem Svetlov' &&
      p.url === 'https://live.staticflickr.com/65535/54732210077_63a0033295_b.jpg' &&
      p.sha256 === '0acac75a3adfb4b5e57c44861ae44971978fda2ef7c312acf79dbdecdd275c45' &&
      p.localSha256 === p.sha256 && p.terms === p.licenseUrl;
    if (
      (!moscow && !flickr && !pskov) ||
      p.license !== 'CC BY 4.0' ||
      p.licenseUrl !== 'https://creativecommons.org/licenses/by/4.0/' ||
      !p.match || !p.rights || !p.changes || !Number.isFinite(Date.parse(p.checkedAt)) ||
      !/^[a-f0-9]{64}$/.test(p.sha256) || seen.has(p.sha256) || seen.has(p.localSha256)
    ) throw Error('Проверить источник фотографии ' + id);
    const file = 'municipal/' + id + '.jpg';
    const bytes = readFileSync(new URL('./data/' + file, import.meta.url));
    if (createHash('sha256').update(bytes).digest('hex') !== p.localSha256)
      throw Error('Изменилась копия фотографии ' + id);
    seen.add(p.sha256);
    seen.add(p.localSha256);
    return { id, file, bytes, p };
  });
}

