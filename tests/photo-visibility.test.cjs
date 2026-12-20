const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  test = require('node:test');
test('Воронеж и область открываются целиком, фильтр с фото сохраняет исходный каталог', () => {
  const code = require('esbuild').buildSync({
    entryPoints: ['src/data.js'],
    bundle: true,
    format: 'cjs',
    write: false,
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  }).outputFiles[0].text;
  const shell = JSON.parse(fs
    .readFileSync('dist/web/index.html', 'utf8')
    .split('id="data">')[1]
    .split('</script>')[0]);
  const {archive,...base}=shell;
  const data=JSON.stringify({...base, ...JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync('dist/web/'+archive.split('?')[0]))) });
  const m = {};
  new Function('module', 'document', 'Image', 'Path2D', code)(
    m,
    { getElementById: () => ({ textContent: data, remove() {} }) },
    class {},
    class {}
  );
  const { cat, fullCatalog, idMap, archiveData, regionData, related, all } = m.exports;
  assert.equal(
    fullCatalog.length,
    JSON.parse(data).history.catalog.length + JSON.parse(data).region.catalog.length
  );
  assert.equal(all.catalog, cat);
  assert.equal(cat.length, archiveData.catalog.length + regionData.catalog.length);
  assert.equal(cat.length, idMap.size);
  for (const o of fullCatalog) assert.equal(idMap.get(o.id), o);
  const illustrated = cat.filter(m.exports.hasObjectPhoto);
  assert(illustrated.length > 0 && illustrated.length < cat.length);
  assert(illustrated.every((o) => o.hasPicture || o.article?.permissions?.length));
  assert.equal(cat.length, fullCatalog.length);
  assert(cat.some((o) => o.area === 'Воронеж' && o.epochs.includes('Археология')));
  console.log({ illustrated: illustrated.length, city: cat.filter((o) => o.area === 'Воронеж').length });
  for (const row of cat) for (const key of related[row.id] || []) assert(idMap.has(key));
  console.log({
    visible: cat.length,
    mapped: cat.filter((o) => o.pos).length,
    source: fullCatalog.length,
  });
});
