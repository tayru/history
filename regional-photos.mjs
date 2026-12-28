import assert from 'node:assert/strict';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { regionalPreview } from './regional-preview.mjs';
import { prepareCatalogue } from './src/catalogue.mjs';

const root = resolve('dist/voronezh');
const { page, bytes, files } = regionalPreview(root);
const html = page.toString();
const raw = html.split('id="data">')[1].split('</script>')[0];
const shell = JSON.parse(raw);
const archive = JSON.parse(gunzipSync(bytes));
const review = prepareCatalogue(structuredClone(archive), shell.images, true).cat;
const visible = new Set(review.map(o => o.id));
const photos = new Map();
delete archive.regionalReview;
archive.regionalPhotos = true;
for (const [id, item] of Object.entries(archive.heritage)) {
  if (!visible.has(id)) delete item.copies;
  if (!item.copies) continue;
  item.copies = item.copies.map(([src, ...metadata]) => {
    assert.ok(files.has('/' + src));
    const dest = src.replace(/^regional-review[/]/, 'heritage-photos/');
    assert.match(dest, /^heritage-photos[/]\d+-\d+\.jpg$/);
    if (!photos.has(dest)) photos.set(dest, files.get('/' + src));
    return [dest, ...metadata];
  });
}
const output = gzipSync(JSON.stringify(archive));
const { cat } = prepareCatalogue(archive, shell.images);
assert.deepEqual(cat.map(o => o.id), [...visible]);
assert.deepEqual(new Set(cat.flatMap(o => (o.inspection || []).map(v => v.src))), new Set(photos.keys()));
assert.ok(!gunzipSync(output).includes('regional-review/'));
shell.archive = 'voronezh.gz?v=' + createHash('sha256').update(output).digest('hex').slice(0, 16);
shell.pilotInfo.regionalPhotos = true;
const dir = mkdtempSync(resolve('dist/regional-site-'));
cpSync(root, dir, {recursive:true});
mkdirSync(resolve(dir,'heritage-photos'));
for (const [file, path] of photos) copyFileSync(path, resolve(dir,file));
writeFileSync(resolve(dir,'voronezh.gz'), output);
writeFileSync(resolve(dir,'index.html'), html.replace(raw, () => JSON.stringify(shell).replaceAll('<', '\\u003c')));
writeFileSync('dist/regional-site-path.txt', dir);
console.log({dir, places: cat.length, photos: photos.size});
