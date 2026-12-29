import { readFileSync, statSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { prepareCatalogue } from './src/catalogue.mjs';

// Keep the preload and the actual fetch on the same cache key for both editions.
export function regionalPage(html, raw, shell, archive) {
  const preload = '<link rel="preload" href="' + shell.archive + '"';
  return html
    .replace(preload, '<link rel="preload" href="' + archive + '"')
    .replace(raw, () => JSON.stringify({ ...shell, archive }).replaceAll('<', '\\u003c'));
}

// The source includes a grave alongside the house, and conflicting burial numbers or war dates.
const disputedPhotos = new Set(['4967-2', '4362-1', '4362-2', '4362-3', '4398-1', '4163-1']);

// In-memory overlay only. No private images or altered archives in a build directory.
export function regionalPreview(root) {
  const read = (file) => readFileSync(resolve(root, file));
  const html = read('index.html').toString();
  const raw = html.split('id="data">')[1].split('</script>')[0];
  const shell = JSON.parse(raw);
  const archive = JSON.parse(gunzipSync(read('voronezh.gz')));
  const manifest = JSON.parse(read('../../data/heritage.json'));
  const files = new Map();
  for (const [id, source] of Object.entries(archive.heritage)) {
    if (archive.research.research.disputedArticles?.[id]?.id === source.id) continue;
    const entry = manifest[id];
    if (entry?.id !== source.id) throw Error('Пересоберите атлас · ' + id);
    source.copies = entry.images.filter(([name]) => !disputedPhotos.has(name)).map(([name, date]) => {
      if (!/^\d+-\d+$/.test(name) || !name.startsWith(source.id + '-')) throw Error(name);
      const file = resolve(root, '../atlas-files/VrnHeritage', name + '.jpg');
      if (!statSync(file).isFile()) throw Error(name);
      const src = 'regional-review/' + name + '.jpg';
      files.set('/' + src, file);
      return [src, date];
    });
  }
  // Reuse only individually identified shots. The parent may itself be hidden.
  const parts = JSON.parse(read('../../data/regional-album-parts.json'));
  for (const [id, { parent, article, subject, frames }] of Object.entries(parts)) {
    const album = archive.heritage[parent];
    if (album?.id !== article || !album.copies || archive.heritage[id] ||
        archive.research.research.disputedArticles?.[id]) throw Error('Проверьте альбом ' + id);
    const copies = frames.map(({ file, date, sha256, interior }) => {
      const src = 'regional-review/' + file + '.jpg';
      if (!album.copies.some(([path]) => path === src) ||
          createHash('sha256').update(readFileSync(files.get('/' + src))).digest('hex') !== sha256)
        throw Error('Проверьте привязку снимка ' + file);
      return [src, date, interior || subject, !!interior];
    });
    archive.heritage[id] = { id: article, copies };
  }
  archive.regionalReview = true;
  const bytes = gzipSync(JSON.stringify(archive));
  const { cat } = prepareCatalogue(archive, shell.images, true);
  shell.pilotInfo.count = cat.length;
  shell.pilotInfo.epochs = [...new Set(cat.flatMap(o => o.epochs))];
  const page = Buffer.from(regionalPage(html, raw, shell, 'voronezh.gz?review=' + Date.now()));
  return { files, page, bytes, count: cat.length };
}
