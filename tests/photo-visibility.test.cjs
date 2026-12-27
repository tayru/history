const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  test = require('node:test');
test('Объекты Воронежа и области доступны во всех индексах только после проверки полноты', () => {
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
  const { dataIndex, districts, photoObjects, settle, oldVoronezh, avenue } = m.exports;
  assert.equal(fullCatalog.length, 4332);
  assert.equal(cat.length, 636);
  assert.equal(archiveData.catalog.length, 436);
  assert.equal(regionData.catalog.length, 200);
  assert.equal([...settle.values()].reduce((a, b) => a + b, 0), cat.length);
  assert.equal(districts.reduce((sum, d) => sum + d.count, 0), cat.length);
  for (const o of fullCatalog) {
    const ready = Boolean(o.pos && o.precise === 'yes' && o.year && o.epochs.length &&
      o.dates.every((date) => date.era) && o.hasPicture && o.story?.text && o.story.url);
    assert.equal(idMap.has(o.id), ready, o.id);
    assert.equal(dataIndex.has(o), ready, o.id);
    if (ready) assert.equal(idMap.get(o.id), o);
    else assert.equal(related[o.id], undefined, o.id);
  }
  for (const o of [...oldVoronezh, ...avenue, ...photoObjects.values()]) assert(idMap.has(o.id));
  const illustrated = cat.filter(m.exports.hasObjectPhoto);
  assert.equal(illustrated.length, cat.length);
  for (const o of cat) {
    assert.equal(o.hasPicture, o.pictureCount > 0, o.id);
    assert.ok(o.pos.every(Number.isFinite), o.id);
    assert.ok(o.preview.credit[0] && o.preview.credit[1], o.id);
    assert.ok(fs.existsSync('dist/web/' + o.preview.src), o.id);
    assert.ok(o.preview.src, o.id);
    assert.match(o.preview.url, /^https?:\/\//, o.id);
  }
  for (const id of ['3610016000', '3600252000']) {
    assert.ok(idMap.get(id).preview?.src, id);
  }
  const { renames, placesByName } = m.exports;
  for (const name of renames) {
    const linked = placesByName.get(name);
    if (!linked) continue;
    for (const o of linked) {
      assert.ok(idMap.has(o.id), o.id);
      assert.equal(o.area, name.area, name.before);
      assert.ok(o.former?.includes(name) || o.historicalCity?.names.includes(name), name.before);
    }
  }
  assert.ok(fullCatalog.some((o) => o.area === 'Воронеж' && o.epochs.includes('Древность')));
  for (const id of ['3640133000', '3631313000', '3630229000', '3640042000']) {
    assert.ok(fullCatalog.some((o) => o.id === id), id);
    assert.equal(idMap.has(id), false, id);
  }
  console.log({ illustrated: illustrated.length, city: cat.filter((o) => o.area === 'Воронеж').length });
  for (const row of cat) for (const key of related[row.id] || []) assert(idMap.has(key));
  console.log({
    visible: cat.length,
    mapped: cat.filter((o) => o.pos).length,
    source: fullCatalog.length,
  });
});
