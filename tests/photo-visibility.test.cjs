const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  test = require('node:test');
test('Скрытые карточки остаются в базе, но отсутствуют в каталоге и связях', () => {
  const code = require('esbuild').buildSync({
    entryPoints: ['src/data.js'],
    bundle: true,
    format: 'cjs',
    write: false,
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  }).outputFiles[0].text;
  const data = fs
    .readFileSync('dist/web/index.html', 'utf8')
    .split('id="data">')[1]
    .split('</script>')[0];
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
  for (const o of fullCatalog)
    assert.equal(idMap.has(o.id), !!(o.hasPicture || o.article?.permissions?.length));
  for (const row of cat) for (const key of related[row.id] || []) assert(idMap.has(key));
  console.log({
    visible: cat.length,
    mapped: cat.filter((o) => o.pos).length,
    source: fullCatalog.length,
  });
});
