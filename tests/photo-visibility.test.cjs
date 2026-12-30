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
  assert.equal(fullCatalog.length, 4334);
  assert.equal(cat.length, 980);
  assert.equal(archiveData.catalog.length, 550);
  assert.equal(idMap.has('3630238005'), false);
  assert.ok(idMap.has('3630238003'));
  assert.equal(fullCatalog.find(o => o.id === '3630967000').lon, 39.9956434);
  assert.equal(idMap.get('3632645000').year, '1942–1943 гг.');
  assert.equal(idMap.get('3632645000').address, 'улица Центральная, 11');
  assert.deepEqual(idMap.get('3632647000').views.map(v=>v.file).sort(), ['110223607','110223610']);
  assert.match(idMap.get('3632647000').story.text, /августе 1942/);
  assert.equal(fullCatalog.find(o => o.id === '3632647000').year, '1943 г.');
  const parkSite = idMap.get('3631294000');
  assert.equal(parkSite.year, '1828 г.');
  assert.equal(parkSite.precise, 'yes');
  assert.equal(parkSite.views[0].license, 'Public domain');
  assert.match(parkSite.locationSource.url, /#page=84$/);
  assert.ok(idMap.get('3600528000').lon - parkSite.lon > 0.003);
  const patriots = idMap.get('3630244000');
  assert.equal(patriots.views.filter(v => v.part?.startsWith('3630244')).length, 12);
  assert.equal(patriots.year, '1969 г.');
  assert.equal(patriots.views[0].file, '51188119');
  assert.ok(patriots.views.every(v => v.src && v.author && v.license));
  assert.equal(idMap.has('3630244003'), false);
  const cemetery = idMap.get('3630740000');
  assert.equal(cemetery.year, '1942 г.');
  assert.ok(cemetery.views.every(v => v.author === 'Sharonavt' && v.license === 'CC BY-SA 4.0'));
  assert.equal(cemetery.pictureCount, 5);
  for (const id of ['3600000395', '3630333003']) {
    assert.equal(fullCatalog.find(o => o.id === id).hasPicture, false);
  }
  const vantit = idMap.get('3630211000');
  assert.equal(vantit.placeType, 'Археология');
  assert.equal(vantit.views[0].showCaption, true);
  assert.equal(vantit.preview.src, 'collection/15473427.jpg');
  assert.deepEqual(vantit.preview.credit.slice(0, 2), ['Dr Jorgen', 'CC0']);
  assert.match(vantit.views[0].title, /Лысая гора/);
  const shelter = idMap.get('3640024000');
  assert.equal(shelter.preview.src, 'images/3610018000.jpg');
  assert.equal(shelter.preview.url, idMap.get('3610018000').preview.url);
  assert.deepEqual(shelter.preview.credit.slice(0, 2), ['Анатолий Ионкин', 'CC BY-SA 3.0']);
  assert.match(shelter.views[0].title, /переднем плане/);
  assert.equal(shelter.pair, false);
  const wing = idMap.get('3600334001');
  assert.equal(wing.title, 'Крыло флигеля усадьбы Афанасьева');
  assert.equal(wing.year, 'XIX в.');
  assert.equal(wing.preview.src, 'collection/43771690.jpg');
  assert.equal(regionData.catalog.length, 430);
  assert.deepEqual(idMap.get('3600217000').preview.credit.slice(0, 2), ['Pskovskij', 'CC0']);
  assert.deepEqual(idMap.get('3600229001').preview.credit.slice(0, 2), ['FORTEPAN / Unknown · № 73956', 'CC BY-SA 3.0']);
  const tishanka = idMap.get('3630369004');
  assert.equal(tishanka.reg, '361620568990055');
  assert.deepEqual(tishanka.preview.credit.slice(0, 2), ['Ariadna727', 'CC BY-SA 4.0']);
  assert.equal(tishanka.precise, 'yes');
  assert.ok(!idMap.has('3630369000'));
  assert.equal(idMap.get('3630234011').year, '1910–1914 гг.');
  const stall = fullCatalog.find(o => o.id === '3630271001');
  assert.ok(stall.contextPhotos.some(v => v.file === '59066692' && v.context));
  assert.equal(idMap.has(stall.id), false);
  assert.equal(stall.hasPicture, false);
  assert.ok(idMap.get('3630169002').views.some(v => v.file === '15085074' && v.author === 'Шалин'));
  const tunnel = idMap.get('3630346001');
  assert.ok(tunnel.views.some(v => v.file === '91625413' && v.author === 'Georgy Gerasimov' && v.license === 'CC BY-SA 4.0'));
  assert.ok(!tunnel.views.some(v => v.file === '91625414'));
  assert.equal(idMap.get('3630077000').era, 'Имперский');
  assert.match(idMap.get('3640058000').story.text, /авиаузел/);
  assert.ok(idMap.get('3610053002').views.some(v => v.file === '28631097' && v.author && v.license));
  assert.equal(idMap.has('3630803000'), false);
  const shop = idMap.get('3630804000');
  assert.equal(shop.reg, '361410159810005');
  assert.equal(shop.year, 'нач. XIX в.');
  assert.equal(shop.catalogYear, 'кон. XIX в.');
  assert.match(shop.yearUrl, /LAW_250578/);
  assert.match(shop.yearNote, /начало XX/);
  for (const [group, building] of [['3630034000', '3630034001'], ['3630327000', '3600038000']]) {
    const ref = idMap.get(building), site = idMap.get(group);
    assert.deepEqual([site.lat, site.lon], [ref.lat, ref.lon]);
    assert.ok(site.locationSource.note.includes(ref.reg));
    assert.notEqual(site.reg, ref.reg);
  }
  assert.match(idMap.get('3630364000').story.text, /локомотивное депо/);
  assert.match(idMap.get('3600352000').story.text, /нечётной стороне/);
  const gardenin = idMap.get('3600352000');
  assert.equal(gardenin.preview.src, idMap.get('3600352001').preview.src);
  assert.equal(gardenin.views[0].author, 'Ku6epKpa6');
  assert.equal(gardenin.views[1].author, 'Insider');
  assert.notEqual(gardenin.views[1].src, idMap.get('3600352002').preview.src);
  assert.equal(fullCatalog.find(o => o.id === '3630803000').hasPicture, false);
  const reassigned = fullCatalog.find(o => o.id === '3630804000');
  assert.equal(reassigned.image, 'Лавка_16 (14).jpg');
  assert.match(reassigned.yearNote, /932/);
  const park = cat.find(o => o.id === '3610013011');
  const forest = cat.find(o => o.id === 'vrn-vgltu');
  assert.match(park.address, /Мичурина/);
  assert.match(forest.address, /Тимирязева/);
  assert.equal(park.year, '1924 г.');
  assert.equal(forest.year, '1951–1952 гг.');
  assert.ok(forest.lat - park.lat > .006 && park.lon - forest.lon > .006);
  assert.deepEqual(park.views.map(v => v.file), ['43857328']);
  assert.ok(forest.views.length >= 4);
  assert.ok(forest.views.every(v => !['43857328', '36527561'].includes(v.file)));
  assert.equal(forest.registerEntry, undefined);
  assert.equal(park.registerEntry.position, 125);
  assert.equal(park.registerEntry.page, 6);
  assert.equal(cat.filter(o => o.registerEntry).length, 773);
  for (const [id, position] of [['3630270000', 1706], ['3630271000', 1707], ['3600223001', 1821]])
    assert.equal(idMap.get(id).registerEntry.position, position);
  const station = cat.find(o => o.id === '3630290000');
  assert.equal(station.year, 'кон. XIX в.');
  assert.equal(station.catalogYear, 'нач. XX в.');
  assert.ok(station.views.some(v => v.file === '197513307' && v.date === 'не позднее 1900 года'));
  assert.ok(!station.imperialPhotos?.some(v => v.url.endsWith('197513307')));
  assert.equal(station.registerEntry.position, 1730);
  assert.ok(!cat.some(o => o.id === '3600000526'));
  const raw = new Map(fullCatalog.map(o => [o.id, o]));
  assert.equal(raw.get('3631270000').address, 'улица 3-го Интернационала, 96');
  for (const id of ['3631270000', '3631278000', '3600167000']) {
    assert.equal(raw.get(id).year, 'нач. XX в.');
    assert.equal(idMap.has(id), false, id);
  }
  for (const [id, event] of [
    ['3600157000', 'волостной исполком'],
    ['3600297000', 'встреча с Маяковским'],
    ['3640057000', 'открытие клуба'],
    ['3632375000', 'работа института'],
  ]) {
    const place = idMap.get(id);
    assert.ok(place.year.includes(event), id);
    assert.ok(place.yearNote && place.epochs.length && place.hasPicture, id);
  }
  assert.equal(raw.get('3600166000').image, 'БПТ Ленина 23.jpg');
  assert.ok(!raw.get('3600167000').hasPicture);
  assert.equal(raw.get('3600000409').regionUrl, undefined);
  assert.equal(raw.get('3630715000').regionUrl, undefined);
  assert.equal(raw.get('3631415000').year, '1943 г.');
  assert.equal(raw.get('3631415000').catalogYear, '1942 г.');
  assert.equal(raw.get('3630944000').year, '1944 г.');
  assert.equal(raw.get('3630269000').year, '1903–1911 гг.');
  assert.equal(raw.get('3630269002').preview.src, 'collection/73073935.jpg');
  assert.equal(raw.get('3630267000').preview.src, 'images/3600317000.jpg');
  assert.equal(raw.get('3600000427').preview.src, 'collection/43854573.jpg');
  assert.equal(raw.get('3630178000').preview.src, 'collection/43815945.jpg');
  assert.equal(idMap.has('3610009000'), false);
  assert.equal(raw.get('3610009000').externalPhotos.length, 8);
  assert.equal([...settle.values()].reduce((a, b) => a + b, 0), cat.length);
  assert.equal(districts.reduce((sum, d) => sum + d.count, 0), cat.length);
  for (const o of fullCatalog) {
    const ready = Boolean(!o.exhibitAt && o.pos && o.precise === 'yes' && o.year && o.year !== 'Датировка под вопросом' && o.dates.length &&
      o.dates.every((date) => date.date) && o.hasPicture && o.story?.text && o.story.url);
    assert.equal(idMap.has(o.id), ready, o.id);
    assert.equal(dataIndex.has(o), ready, o.id);
    if (ready) assert.equal(idMap.get(o.id), o);
    else assert.equal(related[o.id], undefined, o.id);
  }
  // A station can predate its surviving building. Keep both dates available for review.
  const rossosh = idMap.get('3600000568');
  assert.equal(rossosh.year, '1898 г.');
  assert.match(rossosh.yearNote, /1871/);
  assert.equal(idMap.get('3610013001').year, '1913–1916 гг.');
  assert.equal(idMap.get('3600000476').era, 'Древность');
  assert.ok(idMap.get('3610053002').story.text.includes('Войнич'));
  assert.equal(idMap.get('3630239014').year, 'до 1878 г.');
  assert.equal(idMap.get('3632090000').year, '1901 г.');
  assert.equal(idMap.get('3600197000').preview.src, 'collection/152952630.jpg');
  assert.deepEqual(idMap.get('3632370000').epochs, [
    'Древность', 'Средневековье', 'Царство', 'Имперский', 'Советский',
  ]);
  assert.equal(idMap.get('3632546000').year, '1999 г.');
  assert.equal(idMap.get('3600102000').catalogYear, '1917 г.');
  assert.equal(idMap.get('3631838000').year, 'XIX в.');
  assert.match(idMap.get('3631838000').yearNote, /1892.*1844/);
  assert.equal(idMap.get('3631064006').year, 'сер. XIX в.');
  assert.match(idMap.get('3631064006').yearNote, /1903.*соседний храм/);
  for (const id of ['3610052000', '3630235000', '3630253000', '3632738000']) {
    assert.ok(fullCatalog.some((o) => o.id === id));
    assert.equal(idMap.has(id), false, id);
  }
  const church = idMap.get('3600380000');
  assert.equal(church.title, 'Воскресенская церковь');
  assert.equal(church.catalogTitle, 'Казанская церковь');
  assert.ok(dataIndex.get(church).includes('казанская церковь'));
  assert.equal(church.preview.src, 'collection/142728727.jpg');
  assert.equal(church.catalogYear, '1787 г., 1850 г.');
  assert.equal(church.year, '1895–1896 гг. (начало строительства), 1907 г. (освящение)');
  assert.equal(idMap.get('3600394000').year, '1905–1915 гг.');
  assert.equal(idMap.get('3630233000').year, '1910–1911 гг.');
  assert.match(idMap.get('3630698000').year, /не позднее 1910/);
  assert.match(idMap.get('3600144001').year, /не позднее 1914/);
  assert.equal(idMap.get('3600000498').laterDate.date, '1918 г. (освящение)');
  assert.deepEqual(idMap.get('3600000498').epochs, ['Имперский']);
  assert.equal(idMap.get('3630068000').precise, 'yes');
  // Every public record with a 1917–1922 date must have an editorial decision.
  assert.ok(cat.every((o) => !o.epochs.includes('Революция')));
  for (const id of ['3600078000', '3600018000', '3630185000', '3630587000', '3600000401', '3631317000', '3630281000']) {
    const o = idMap.get(id);
    const building = ['3600078000', '3600018000'].includes(id);
    assert.ok(o.dates.some((item) => item.era === 'Революция'), id);
    assert.deepEqual(o.epochs, [building ? 'Имперский' : 'Советский'], id);
    assert.equal(o.era, o.epochs[0], id);
    if (!building) assert.ok(dataIndex.get(o).includes('гражданская война'), id);
  }
  assert.match(idMap.get('3600078000').year, /1918/);
  assert.match(idMap.get('3600078000').transition.label, /1915–1917/);
  for (const [era, ids] of [
    ['Современный', ['3630247000', '3630255000', '3630256000', '3630258000']],
    ['Имперский', ['3630029001', '3630029002', '3631064001']],
    ['Советский', ['3630200000', '3630260000', '3630178000']],
  ]) {
    for (const id of ids) {
      const o = idMap.get(id);
      assert.deepEqual(o.epochs, [era], id);
      assert.equal(o.era, era, id);
      if (era !== 'Современный') {
        assert.ok(o.dates.some((item) => item.date === o.laterDate.date), id);
        assert.ok(o.year.includes(o.laterDate.date), id);
      }
    }
  }
  assert.ok(dataIndex.get(idMap.get('3630260000')).includes('2018'));
  const museum = idMap.get('3600335000');
  const necropolis = idMap.get('3600528000');
  assert.deepEqual(necropolis.epochs, ['Советский']);
  assert.deepEqual(necropolis.burials.map(g => g.name), ['Алексей Кольцов', 'Иван Никитин', 'Елизавета Милицына']);
  for (const grave of necropolis.burials) {
    assert.equal(idMap.has(grave.id), false);
    assert.equal(m.exports.exhibitHosts.get(grave.id), necropolis.id);
    assert.equal(fullCatalog.find(x => x.id === grave.id).precise, 'no');
    assert.ok(fs.existsSync('dist/web/' + grave.image.src));
    assert.equal(grave.image.author, 'Insider');
    assert.match(grave.image.license, /^CC BY-SA/);
  }
  assert.equal(idMap.has('3640055000'), false);
  assert.equal(m.exports.exhibitHosts.get('3640055000'), museum.id);
  assert.deepEqual(museum.epochs, ['Имперский']);
  assert.ok(dataIndex.get(museum).includes('половецкие каменные бабы'));
  const [exhibit] = museum.exhibits;
  assert.equal(exhibit.era, 'Средневековье');
  assert.equal(exhibit.image.src, 'images/3640055000.jpg');
  assert.equal(exhibit.image.license, 'CC BY-SA 4.0');
  assert.notEqual(museum.preview.src, exhibit.image.src);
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
  for (const id of ['3600135000', '3630274000', '3600000580']) {
    const building = idMap.get(id);
    assert.deepEqual(building.epochs, ['Имперский']);
    assert.equal(building.laterDate.date, building.dates[1].date);
    assert.equal(building.dates[1].era, 'Советский');
  }
  assert.deepEqual(idMap.get('3630203000').epochs, ['Советский']);
  assert.equal(idMap.get('3600357000').preview.src, 'images/3600357000.jpg');
  assert.deepEqual(idMap.get('3600357000').preview.credit.slice(0, 2), ['Sparklinn', 'CC BY-SA 4.0']);
  assert.deepEqual(idMap.get('3630574000').epochs, ['Имперский']);
  assert.equal(idMap.get('3630574000').laterDate.date, '1918 г. (прекращение работ)');
  assert.deepEqual(idMap.get('3630574000').views.map(v=>v.src).sort(), ['domophoto/224975.jpg','domophoto/224977.jpg']);
  assert.equal(idMap.get('3630797000').preview.src, 'collection/138220912.jpg');
  assert.deepEqual(idMap.get('3630797000').preview.credit.slice(0, 2), ['Amberdamita', 'CC BY-SA 4.0']);
  assert.equal(idMap.get('3600000245').era, 'Древность');
  for (const id of ['3630072001', '3630072002']) assert.equal(idMap.get(id).year, '1913 г.');
  assert.equal(idMap.get('3630271002').preview.src, 'images/3630271000.jpg');
  assert.equal(idMap.get('3630271003').preview.src, 'images/3630271002.jpg');
  const stoll = idMap.get('3600013002');
  assert.match(stoll.title, /конца XIX века/);
  assert.equal(stoll.catalogYear, '1907-1911 гг., 1950-е гг.');
  assert.equal(stoll.year, 'кон. XIX в., 1950-е гг.');
  assert.equal(idMap.get('3600013003').year, '1907-1911 гг., 1950-е гг.');
  assert.equal(idMap.get('3630106003').preview.src, 'collection/43778419.jpg');
  assert.equal(idMap.get('3640013000').preview.src, 'collection/157357938.jpg');
  assert.equal(idMap.get('3630271004').preview.src, 'collection/59110326.jpg');
  assert.ok(idMap.get('3630271004').views.some((v) => v.src === 'collection/82461790.jpg'));
  assert.ok(idMap.get('3630271002').lat > idMap.get('3630271003').lat);
  assert.ok(idMap.get('3630271003').lat > idMap.get('3630271004').lat);
  assert.equal(idMap.get('3600273002').year, 'предположительно 1830–1840-е гг.');
  assert.equal(idMap.get('3600273002').lat, 51.6724);
  const narrow = idMap.get('3630034001');
  const wide = idMap.get('3630034002');
  assert.equal(narrow.preview.src, 'images/3630034002.jpg');
  assert.equal(wide.preview.src, 'images/3630034001.jpg');
  assert.equal(wide.year, 'не позднее 1913 г.');
  assert.ok(wide.lat > narrow.lat);
  assert.equal(idMap.get('3640136000').story.photoReport.url, 'https://pastvu.com/p/465126');
  assert.equal(idMap.get('3640034000').era, 'Советский');
  assert.equal(idMap.get('3610065000').address, 'площадь Леженина, 2а');
  assert.equal(idMap.get('3600000589').era, 'Имперский');
  assert.equal(idMap.get('3600000393').catalogYear, '1918 г.');
  assert.equal(idMap.get('3600000393').era, 'Имперский');
  for (const [id, file, count] of [['3630272000', '94846469', 3], ['3640111000', '95691155', 1]]) {
    const place = idMap.get(id);
    assert.equal(place.preview.src, 'collection/' + file + '.jpg');
    assert.equal(place.contextPhotos.length, count);
    for (const photo of place.contextPhotos) {
      assert.ok(photo.context && photo.author && photo.license && photo.url && photo.title);
      assert.ok(!place.views.some((v) => v.src === photo.src));
    }
  }
  assert.equal(idMap.get('3640111000').year, '2019 г.');
  assert.ok(!idMap.has('3600385000'));
  assert.ok(!fullCatalog.find((o) => o.id === '3600385000').hasPicture);
  assert.ok(!idMap.has('3630495000'));
  assert.equal(fullCatalog.find((o) => o.id === '3630495000').address, 'Советская улица, 155Б');
  const tradingHouse = idMap.get('3600136000');
  assert.equal(tradingHouse.catalogYear, '1918 г.');
  assert.equal(tradingHouse.era, 'Имперский');
  assert.match(tradingHouse.yearNote, /съезд/);
  assert.equal(idMap.get('3630694000').year, 'не позднее 1847 г.');
  assert.equal(idMap.get('3630229000').year, '1932 г.');
  assert.match(idMap.get('3630229000').yearNote, /надгробия/);
  for (const id of ['3600000560', '3600138000', '3600145000', '3600369000', '3600535000', '3630786000', '3600000682',
    '3600135000', '3630350000', '3630169006', '3631105000', '3600000245']) {
    const place = idMap.get(id);
    assert.equal(place.precise, 'yes', id);
    assert.equal(place.lat, place.locationSource.lat, id);
    assert.equal(place.lon, place.locationSource.lon, id);
  }
  for (const id of ['3640133000', '3631313000', '3600242000', '3640042000', '3600542001', '3631042000', '3631656000']) {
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

test('Устаревшая или неполная проверка не превращает ориентир в точную геометку', async () => {
  const { publishedCatalogue } = await import('../src/catalogue.mjs');
  const shell = JSON.parse(fs.readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]);
  const input = JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync('dist/web/voronezh.gz')));
  const { reviewedCoordinates: fixes, coordinates } = input.research.research;
  coordinates['3600000560'].lat += 0.001;
  fixes['3630068000'].previous.precise = 'no';
  fixes['3600369000'].reg = 'другая запись';
  fixes['3600145000'].url = '';
  fixes['3600535000'].lon = null;
  fixes['3630271002'].previous.lat += 0.001;
  fixes['3600273002'].address = 'Другой парк';
  fixes['3630271003'].catalogTitle = 'Другой корпус';
  const visible = publishedCatalogue({ ...shell, ...input });
  const ids = new Set(visible.map((o) => o.id));
  for (const id of ['3630271002', '3630271003', '3600273002']) {
    const source = input.region.catalog.find((o) => o.id === id);
    const actual = visible.find((o) => o.id === id);
    assert.deepEqual([actual.lat, actual.lon], [source.lat, source.lon], id);
    assert.notEqual(actual.lat, fixes[id].lat, id);
  }
  for (const id of ['3600000560', '3600369000', '3600145000', '3600535000', '3630068000']) assert.ok(!ids.has(id), id);
  assert.ok(ids.has('3630786000'));
});
