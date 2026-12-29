import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { regionalPage, regionalPreview } from '../regional-preview.mjs';
import { prepareCatalogue } from '../src/catalogue.mjs';
import { publicationGaps } from '../src/catalogVisibility.mjs';

test('Частный просмотр добавляет только снимки областного каталога и не меняет публичный архив', {
  skip: !process.env.ATLAS_TEST_LOCAL_ARCHIVE,
}, () => {
  const root = 'dist/voronezh/';
  const original = readFileSync(root + 'voronezh.gz');
  const { page, bytes, files, count } = regionalPreview(root);
  const shell = JSON.parse(page.toString().split('id="data">')[1].split('</script>')[0]);
  assert.ok(page.toString().includes('rel="preload" href="' + shell.archive + '"'));
  const publishedHtml = regionalPage(page.toString(), page.toString().split('id="data">')[1].split('</script>')[0],
    shell, 'voronezh.gz?v=release');
  assert.ok(publishedHtml.includes('rel="preload" href="voronezh.gz?v=release"'));
  assert.ok(!publishedHtml.includes('voronezh.gz?review='));
  const unpack = data => JSON.parse(gunzipSync(data));
  const live = prepareCatalogue(unpack(original), shell.images);
  const local = prepareCatalogue(unpack(bytes), shell.images, true);
  assert.deepEqual(readFileSync(root + 'voronezh.gz'), original);
  assert.equal(unpack(original).regionalReview, undefined);
  assert.equal(shell.pilotInfo.count, count);
  assert.equal(local.cat.length, count);
  const published = new Set(live.cat.map(o => o.id));
  const shown = new Map(local.cat.map(o => [o.id,o]));
  for (const id of published) assert.ok(shown.has(id));
  const added = local.cat.filter(o => !published.has(o.id));
  for (const o of added) {
    assert.deepEqual(publicationGaps(o), ['credit']);
    assert.ok(files.has('/' + o.preview.src));
    assert.equal(o.preview.url, o.regionUrl);
  }
  assert.ok(added.some(o => o.id === '3600229001'));
  for (const id of ['3600000409','3630715000']) assert.ok(!unpack(bytes).heritage[id].copies);
  for (const id of ['3630981000','3631458000','3631457000']) {
    assert.equal(local.fullCatalog.find(o => o.id === id).precise, 'yes', id);
  }
  for (const name of ['4967-2', '4362-1', '4362-2', '4362-3', '4398-1', '4163-1'])
    assert.ok(!files.has('/regional-review/' + name + '.jpg'), name);
  assert.ok(files.has('/regional-review/4967-1.jpg'));
  for (const id of ['3600000563', '3600154000', '3600186000', '3630723000']) {
    assert.equal(shown.get(id)?.precise, 'yes', id);
    assert.match(shown.get(id).locationSource.url, /^https:\/\/www\.openstreetmap\.org\/way\//);
  }
  assert.equal(shown.get('3630723000').year, 'нач. XX в. (не позднее 1902 г.)');
  assert.equal(shown.get('3630949000').year, '1943 г.');
  for (const [id, source] of [['3631359000', '10135'], ['3631409000', '5320']]) {
    assert.equal(shown.get(id)?.locationSource.url, 'https://pomnim.1sept.ru/' + source);
    assert.equal(shown.get(id).precise, 'yes');
  }
  for (const id of ['3630311000', '3630316000']) assert.ok(!shown.has(id));
  const dated = local.fullCatalog.find(o => o.id === '3600538000');
  assert.equal(shown.get('3600526000').locationSource.url, 'https://www.openstreetmap.org/way/209992411');
  assert.equal(shown.get('3600538000').locationSource.url, 'https://www.openstreetmap.org/way/260100132');
  assert.ok(!shown.has('3600538001'));
  assert.ok(!shown.has('3600223001'));
  assert.equal(dated.dates.length, 5);
  assert.ok(dated.dates.every(v => v.era === 'Имперский'));
  const parts = JSON.parse(readFileSync('data/regional-album-parts.json', 'utf8'));
  for (const [id, { article, frames }] of Object.entries(parts)) {
    assert.ok(!published.has(id), id);
    const item = shown.get(id);
    assert.equal(item.inspection.length, frames.length);
    assert.equal(new URL(item.regionUrl).searchParams.get('q'), String(article));
    assert.deepEqual(item.inspection.map(v => v.src), frames.map(v => 'regional-review/' + v.file + '.jpg'));
    assert.ok(item.inspection.every(v => v.regional && !v.author && !v.license));
  }
  assert.equal(shown.get('3630331002').preview.src, 'regional-review/3818-5.jpg');
  assert.equal(shown.get('3630331003').preview.src, 'regional-review/3818-4.jpg');
  assert.equal(shown.get('3631482002').views.find(v => v.interior).date, '2007');
  assert.equal(shown.get('3600360004').preview.src, 'regional-review/4014-5.jpg');
  assert.ok(!shown.has('3600360003'));
  assert.equal(shown.get('3631608001').preview.src, 'regional-review/9963-2.jpg');
  assert.equal(shown.get('3631608002').preview.src, 'regional-review/9963-3.jpg');
  assert.ok(!shown.has('3631587002'));
  assert.ok(!shown.has('3630271001'));
  const all = local.cat.flatMap(o => o.inspection || []);
  console.log({published:published.size, added:added.length, visible:count, photos:all.length,
    sources:local.cat.filter(o => o.inspection?.length).length, privateFiles:files.size});
});
