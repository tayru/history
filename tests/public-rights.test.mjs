import { publishedCatalogue } from '../src/catalogue.mjs';
import { municipalPhotos } from '../municipal-photos.mjs';
import { createHash } from 'node:crypto';
import { mapFiles } from '../mapFiles.mjs';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkCredit, checkWebTree } from '../public-rights.mjs';
import { readingPages } from '../pages.mjs';
import { archiveCredit } from '../src/photoCredits.mjs';
import { permissionsFor } from '../regional-access.mjs';
import { inventory } from '../media-inventory.mjs';
import { bridgePhotos } from '../src/sharedHouses.mjs';

const load = (k) => JSON.parse(readFileSync(new URL('../' + k + '.json', import.meta.url)));
const base = {
  file: 'test.jpg',
  author: 'Автор',
  url: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
  license: 'CC BY-SA 4.0',
  terms: 'https://creativecommons.org/licenses/by-sa/4.0/',
};
test('Для публикации нужны автор, источник и точная версия лицензии', () => {
  assert.doesNotThrow(() => checkCredit(base));
  for (const patch of [
    { author: ' ' },
    { author: 'Автор неизвестен' },
    { license: 'CC BY 4.0' },
    { license: 'CC BY-NC 4.0' },
    { license: 'CC BY-ND 4.0' },
    { terms: base.url },
    { terms: '' },
    { license: 'Attribution', terms: base.url },
    { url: 'https://commons.wikimedia.org.example.org/wiki/File:Test.jpg' },
    { terms: base.terms.replace('4.0', '3.0') },
    { url: 'https://ru.wikivoyage.org/wiki/Файл:Test.jpg' },
    { url: load('data/links-only')['83.jpg'].url },
  ])
    assert.throws(() => checkCredit({ ...base, ...patch }), /Права/);
  assert.deepEqual(archiveCredit([1], { 1: ['Автор', 'by-sa/4.0'] }), [
    base.author,
    base.license,
    base.terms,
  ]);
});
test('Публичная папка содержит только материалы из реестра и используемые карты', () => {
  const { photos, linked } = inventory(load);
  const html = readFileSync(new URL('../dist/web/index.html', import.meta.url), 'utf8');
  const shell = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
  const archive = shell.archive.split('?')[0];
  assert.equal(archive, 'voronezh.gz');
  assert.equal(shell.geo, undefined);
  assert.equal(shell.history, undefined);
  const payload = gunzipSync(readFileSync('dist/web/' + archive)).toString();
  assert.doesNotMatch(payload, /atlas-files\/|VrnHeritage\/|PastVu\//);
  const built = { ...shell, ...JSON.parse(payload) };
  const expected = new Set([
    archive,
    'index.html',
    'CREDITS.csv',
    'sources.json',
    'osm-points.json',
    ...Object.values(built.geo.blocks),
  ]);
  const verifiedPlans = load('data/source-audit').evidence;
  for (const year of [1760, 1773, 1774, 1866, 1871, 1910, 1989]) {
    const picture = built.pictures[year];
    const path = picture.original || picture.url;
    const source = verifiedPlans.find((v) => v.file === year + '.jpg');
    assert.ok(path === year + '.jpg' || path === 'plan-originals/' + year + '.jpg');
    const scan = readFileSync('dist/web/' + path);
    assert.equal(createHash('sha1').update(scan).digest('hex'), source.originalSha1);
    assert.equal(scan.length, picture.originalBytes);
    expected.add(path);
  }
  const proofs = load('data/city-plans-evidence');
  for (const plan of load('data/city-plans')) {
    const proof = proofs[plan.region];
    const path = 'plans/' + plan.region + (plan.format === 'png' ? '.png' : '.jpg');
    assert.equal(proof.source, plan.url);
    assert.ok(proof.checked && proof.basis && proof.revision);
    if (proof.linkOnly) {
      assert.ok(!plan.image && !existsSync('dist/web/' + path));
      continue;
    }
    assert.equal(plan.image, proof.original);
    assert.equal(plan.license, 'Public domain');
    if (plan.region === '64') {
      assert.equal(plan.url, 'https://commons.wikimedia.org/wiki/File:1903_Saratov.png');
      assert.ok(proof.templates.includes('PD-Russia-1996'));
    } else assert.ok(proof.templates.some((t) => /^PD-old(?:-|$)/i.test(t)));
    const bytes = readFileSync('dist/web/' + path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), proof.copySha256);
    if (proof.preview)
      assert.equal(
        proof.preview.replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/'),
        plan.image.replace('/commons/', '/commons/thumb/') +
          (plan.region === '52' ? '/1920px-' : '/1280px-') +
          plan.image.split('/').pop()
      );
    else assert.equal(createHash('sha1').update(bytes).digest('hex'), proof.originalSha1);
    expected.add(path);
  }
  const csv = readFileSync('dist/web/CREDITS.csv', 'utf8');
  assert.equal(csv, readFileSync('data/CREDITS.csv', 'utf8').replaceAll('\r\n', '\n'));
  const published = load('dist/web/sources');
  const audit = load('data/source-audit');
  assert.equal(published.creditsSha256, audit.creditsSha256);
  assert.deepEqual(
    published.evidence,
    audit.evidence.map(({ file, checked, revision, originalSha1, license }) => ({
      file,
      checked,
      revision,
      originalSha1,
      license,
    }))
  );
  assert.ok(audit.evidence.every((v) => !v.objectWarning));
  // Only independently reviewed dates may differ from the raw inventory.
  const dates = new Map([
    ['141710844570005', 2001],
    ['741711243050005', 1963],
    ['571411311280004', 1999],
    ['671510325750006', 1912],
    ['671510325810006', 1841],
    ['671410064410006', 1912],
    ['251410017620006', 1913],
    ['251410017630006', 1892],
    ['251410017640006', 1954],
  ]);
  assert.equal(built.empire, undefined);
  const all = [];
  const corrections = load('data/empire/coordinate-corrections');
  const osm = load('data/empire/osm-points');
  assert.deepEqual(load('dist/web/osm-points'), osm);
  const points = { ...load('data/empire/point-expansion'), ...osm.records };
  const details = JSON.parse(gunzipSync(readFileSync('data/empire/details.json.gz')));
  for (const [id] of load('data/empire/index')) {
    assert.match(id, /^\d{2}$/);
    expected.add('regions/' + id + '/map.gz');
    const file = 'empire/' + id + '.gz';
    const rows = JSON.parse(gunzipSync(readFileSync('dist/web/' + file)));
    assert.deepEqual(
      rows.map((row) => row.slice(0, 7)),
      JSON.parse(gunzipSync(readFileSync('data/' + file))).map((row, i) => {
        if (dates.has(row[0])) {
          const info = rows[i][9].dateInfo;
          assert.equal(info.original, row[2]);
          assert.ok(info.url.startsWith('https://'));
          row[2] = dates.get(row[0]) + ' г.';
          dates.delete(row[0]);
        }
        const d = details[row[0]];
        if (row[0] === '162411417810035') row[1] = 'Корпус 2 (Главный производственный корпус)';
        if (row[0] === '671410103750005')
          row[3] = 'Смоленская область, город Смоленск, ул. Коммунистическая, 6';
        row[3] ||= d.address || d.locality || '';
        if (!row[4].length && d.pt) row[4] = d.pt;
        const correction = corrections[row[0]];
        if (correction) {
          assert.equal(correction.region, id);
          assert.deepEqual(row[4], correction.previous);
          assert.equal(correction.ref, d.ref);
          assert.equal(correction.qid, d.qid);
          assert.equal(rows[i][9].pointRevision, correction.revision);
          assert.equal(rows[i][9].source, 'voyage');
          row[4] = correction.pt;
        }
        const point = points[row[0]];
        if (point) {
          assert.equal(point.region, id);
          assert.equal(row[4].length, 0);
          assert.equal(point.ref, d.ref);
          assert.equal(Boolean(rows[i][9].approx), Boolean(point.approx));
          assert.equal(rows[i][9].pointRevision, point.revision);
          assert.equal(rows[i][9].source, point.source);
          row[4] = point.pt;
        }
        return row;
      })
    );
    for (const row of rows) {
      assert.equal(row[7], id);
      assert.equal(row.length, 10);
      if (/^Q[1-9]\d*$/.test(row[0])) {
        assert.equal(row[9].qid, row[0]);
        assert.equal(row[9].source, 'wd');
        assert.ok(row[9].wdRevision && row[9].note && !row[9].ref);
      } else {
        assert.match(row[0], /^\d{15}$/);
        assert.ok(row[9].ref);
      }
    }
    all.push(...rows);
    expected.add(file);
  }
  assert.equal(dates.size, 0);
  assert.deepEqual(JSON.parse(gunzipSync(readFileSync('dist/web/empire/all.gz'))), all);
  assert.equal(all.filter((row) => row[4].length).length, 34482 + Object.keys(points).length);
  expected.add('empire/all.gz');
  const visiblePlaces = publishedCatalogue(built);
  const history = { ...built.history, catalog: visiblePlaces.filter((o) => o.town === undefined) };
  const pages = readingPages({ history, region: built.region });
  assert.ok(!pages.has('places/3640133000/index.html'));
  assert.doesNotMatch(pages.get('sitemap.xml'), /places\/3640133000/);
  assert.doesNotMatch(pages.get('streets/bolshaya-dvoryanskaya/index.html'), /3640133000|3600097000/);
  assert.ok(pages.has('places/kamenny-most/index.html') && pages.has('sitemap.xml'));
  assert.equal(pages.get('streets/bolshaya-dvoryanskaya/index.html').match(/<li>/g).length, 41);
  const gymnasium = pages.get('places/vrn-gymnasium-2/index.html');
  assert.match(gymnasium, /puppet-shut\.ru/);
  assert.doesNotMatch(gymnasium, /#vrn-gymnasium-2|undefined/);
  for (const [path, content] of pages) {
    assert.doesNotMatch(content, /<(img|script|iframe)\b/i);
    assert.equal(readFileSync('dist/web/' + path, 'utf8'), content);
    expected.add(path);
  }
  const links = new Set([
    ...built.photos.outside.map((row) => row[3]),
    ...[...built.history.catalog, ...built.region.catalog].flatMap(
      (o) => o.externalPhotos?.map((pair) => pair[1]) || []
    ),
  ]);
  for (const [file, item] of photos) {
    if (file.startsWith('embedded/')) continue;
    if (!linked[file]) expected.add(file);
    else {
      assert.equal(existsSync(new URL('../data/' + file, import.meta.url)), false);
      assert.equal(item.url, linked[file].url);
      const { audit, copySha256 } = linked[file];
      if (audit) {
        assert.equal(audit.file, file);
        assert.equal(audit.license, item.license);
        assert.match(audit.revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
        assert.match(audit.responseSha256, /^[a-f0-9]{64}$/);
        assert.match(copySha256, /^[a-f0-9]{64}$/);
      }
      if (['images/3630245000.jpg', 'images/3630257000.jpg'].includes(file)) {
        assert.match(item.url, /^https:\/\/ru\.wikivoyage\.org\/wiki\/Файл:/);
        assert.match(linked[file].warning, /^https:\/\/ru\.wikivoyage\.org\/w\/index\.php\?oldid=\d+$/);
        assert.throws(() => checkCredit(item), /Права/);
      } else {
        assert.ok(item.url.startsWith('https://commons.wikimedia.org/wiki/File:'));
      }
      assert.equal(links.has(item.url), !linked[file].mismatch, file);
    }
  }
  assert.equal(Object.keys(built.heritage).length, 908);
  assert.ok(
    Object.values(built.heritage).every((v) => !v.permissions && !v.images && !v.copies && !v.liveCount)
  );
  assert.deepEqual(built.personal, {});
  assert.doesNotMatch(html, /atlas-files\/|VrnHeritage\/|PastVu\//);
  for (const p of built.photos.places) {
    assert.ok(p.frames.length);
    const pair = built.photos.pairs[p.id];
    if (pair) assert.ok(p.frames[pair[0]] && p.frames[pair[1]] && pair[0] !== pair[1]);
  }
  for (const file of expected) assert.ok(existsSync('dist/web/' + file), file);
  if (existsSync(mapFiles['earth.pmtiles'])) {
    for (const [name, source] of Object.entries(mapFiles)) {
      assert.ok(readFileSync('dist/web/' + name).equals(readFileSync(source)), name);
      expected.add(name);
    }
  }
  for (const { id, file, bytes, p } of municipalPhotos()) {
    expected.add(file);
    assert.deepEqual(readFileSync('dist/web/' + file), bytes);
    assert.equal(built.images[file], file);
    assert.equal(built.empireMedia[id].credit[0], p.source);
    assert.ok(built.empireMedia[id].credit[1].includes(p.author));
    assert.equal(built.empireMedia[id].credit[3], p.licenseUrl);
  }
  const places = new Map([...built.history.catalog, ...built.region.catalog].map((o) => [o.id, o]));
  const national = new Set(all.map((row) => row[0]));
  for (const [place, items] of inventory(load).pilotPhotos) {
    const views = places.get(place).licensedViews;
    assert.equal(views.length, items.length);
    for (const { p, file, bytes, year, caption } of items) {
      expected.add(file);
      assert.deepEqual(readFileSync('dist/web/' + file), bytes);
      assert.equal(built.images[file], file);
      const view = views.find((v) => v.image === file);
      assert.equal(view.url, p.source);
      assert.equal(view.author, p.author);
      assert.equal(view.license, p.license);
      assert.equal(view.terms, p.licenseUrl);
      assert.equal(view.date, year);
      assert.equal(view.title, caption);
      assert.ok(built.cardNotes[view.url].note.includes(p.changes));
      assert.equal(built.cardNotes[view.url].url, p.building);
      const shared = shell.bridge.find((o) => o.id === place && o.reg === p.location?.reg);
      if (p.national) {
        assert.ok(national.has(p.national.reg));
        assert.deepEqual(shared?.items?.find((v) => v.url === p.source), { ...view, src: file });
        assert.deepEqual(shell.cardNotes[view.url], built.cardNotes[view.url]);
      } else {
        assert.ok(!shared?.items?.some((v) => v.url === p.source));
      }
    }
  }
  checkWebTree('dist/web', expected);
  expected.delete('index.html');
  assert.throws(() => checkWebTree('dist/web', expected), /index.html/);
});
test('Снимки с другим или пустым номером ЕГРОКН не переходят в российский каталог', () => {
  for (const [reg, catalogueReg] of [['', ''], ['123', '456'], ['123', undefined]]) {
    const place = { reg, licensedViews: [{ catalogueReg, image: 'jpg' }] };
    assert.equal(bridgePhotos(place, {}, { jpg: 'file' }), undefined);
  }
});
test('Областная привязка требует подтверждённого места даже без номера дома', () => {
  const missingPoint = load('data/pilot-domophoto');
  missingPoint['216213'].title = 'Борисоглебск, Ленинская улица, 84';
  assert.throws(() => inventory((k) => (k === 'data/pilot-domophoto' ? missingPoint : load(k))));
  const changed = load('data/pilot-domophoto');
  Object.values(changed).find((p) => p.national).national.pt[0] += 0.001;
  assert.throws(() => inventory((k) => (k === 'data/pilot-domophoto' ? changed : load(k))));
  for (const field of ['town', 'district', 'lat', 'lon', 'title', 'reg']) {
    const records = load('data/pilot-domophoto');
    const photo = Object.values(records).find((p) => p.location && !p.address);
    photo.location[field] = null;
    assert.throws(() => inventory((k) => (k === 'data/pilot-domophoto' ? records : load(k))));
  }
});
test('Одинаковые названия магазинов Зайцева в Павловске не смешивают фотографии разных домов', () => {
  const { pilotPhotos } = inventory(load);
  for (const [place, building, files] of [
    ['3600000523', '289411', ['244270']],
    ['3600250000', '289412', ['244271', '244272']],
  ]) {
    const records = pilotPhotos.get(place);
    for (const id of files) {
      const { p } = records.find((r) => r.id === id);
      assert.equal(p.building, 'https://domophoto.ru/building/' + building + '/');
      assert.equal(p.author, 'Valery');
      assert.equal(p.license, 'CC BY 4.0');
    }
    assert.ok(!records.some(({ p }) => p.building?.endsWith(building === '289411' ? '/289412/' : '/289411/')));
  }
});
test('Внешние галереи с пометкой Copyright не добавляют снимки в локальные подборки', () => {
  const links = load('data/research').domophotoBuildings;
  const records = load('data/domophoto-links-evidence');
  const places = new Map([...load('data/history').catalog, ...load('data/region').catalog].map((p) => [p.id, p]));
  const published = new Set([...Object.values(load('data/pilot-domophoto')),
    ...Object.values(load('data/empire/municipal-photos'))].map((p) => p.source));
  assert.equal(records['3600542002'].building, 'https://domophoto.ru/building/219908/');
  for (const [id, r] of Object.entries(records)) {
    assert.equal(r.status, 'link-only');
    assert.equal(r.building, 'https://domophoto.ru/building/' + links[id] + '/');
    assert.match(r.buildingPageSha256, /^[a-f0-9]{64}$/);
    const p = places.get(id);
    const [lat, lon] = r.point;
    const distance = 111000 * Math.hypot(lat - p.lat, (lon - p.lon) * Math.cos(lat * Math.PI / 180));
    assert.ok(distance <= 15 && r.match && r.photos.length, id);
    for (const pic of r.photos) {
      assert.ok(pic.author && pic.date);
      assert.equal(pic.license, 'Copyright');
      assert.match(pic.source, /^https:\/\/domophoto\.ru\/photo\/\d+\/$/);
      assert.match(pic.photoPageSha256, /^[a-f0-9]{64}$/);
      assert.ok(!published.has(pic.source), pic.source);
    }
  }
});
test('Один вид банковского ансамбля отдельно указывает оба здания и не подменяет соседний дом', () => {
  const { pilotPhotos } = inventory(load);
  const bank = (id) => pilotPhotos.get(id)?.find((item) => item.id === '216207');
  assert.match(bank('3630714000').caption, /второй корпус/);
  assert.match(bank('3600000560').caption, /слева от ворот/);
  assert.match(bank('3600000682').caption, /справа от ворот/);
  assert.equal(bank('3600138000'), undefined);
  assert.deepEqual(pilotPhotos.get('3631730000').map((v) => v.p.source).sort(), [
    'https://domophoto.ru/photo/242867/', 'https://domophoto.ru/photo/242868/',
  ]);
});
test('Фасад и резьба в Тюковке требуют совпадения номера дома и точки из реестра', () => {
  const { pilotPhotos } = inventory(load);
  assert.deepEqual(pilotPhotos.get('3630786000').map((v) => v.id).sort(), ['237656', '237657']);
  const change = (name, mutate) => (k) => {
    const records = load(k);
    if (k === 'data/' + name) mutate(records);
    return records;
  };
  assert.throws(() => inventory(change('research', (r) => { r.coordinates['3630786000'].lat += 0.001; })));
  assert.throws(() => inventory(change('research', (r) => { r.addresses['361610518360005'] = 'ул. Советская, 7'; })));
  assert.throws(() => inventory(change('pilot-domophoto', (r) => { r['237657'].title = r['237657'].title.replace('17.', '17а.'); })));
});
test('Привязка ДомоФото требует совпадения карточки, снимка, источника и лицензии', () => {
  const change = (name, field, value) => (k) => {
    const records = load(k);
    if (k === 'data/' + name) Object.values(records)[0][field] = value;
    return records;
  };
  for (const [field, value] of [
    ['address', 'Другой адрес'],
    ['source', 'https://domophoto.ru/photo/999999999/'],
    ['license', 'Copyright'],
    ['localSha256', '0'.repeat(64)],
    ['photoPageSha256', ''],
  ])
    assert.throws(() => inventory(change('pilot-domophoto', field, value)));
  for (const field of ['reg', 'localSha256', 'source'])
    assert.throws(() => inventory(change('pilot-photo-links', field, '')));
});
test('Допуск к снимку требует точного URL и ссылки на основание без передачи документа в браузер', () => {
  const src = 'https://vrn-heritage.ru/wp-content/uploads/2022/09/1.jpg';
  const document = Buffer.from('abc');
  const grant = { id: 1, src, author: 'Автор', proof: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };
  const readProof = (key) => { assert.equal(key, grant.proof); return document; };
  assert.deepEqual(permissionsFor(2, [grant]), []);
  assert.deepEqual(permissionsFor(1, [grant], readProof), [{ src, author: 'Автор' }]);
  assert.throws(() => permissionsFor(1, [grant], () => Buffer.from('other')));
  assert.throws(() => permissionsFor(1, [grant], () => null));
  assert.throws(() => permissionsFor(1, [grant, grant], readProof));
  for (const change of [
    { proof: '' },
    { proof: 'проверено' },
    { proof: '../document' },
    { author: '' },
    { src: src + '?next' },
    { src: src.replace('/09/', '/../') },
    { src: src.replace('.ru', '.ru.evil') },
  ])
    assert.throws(() => permissionsFor(1, [{ ...grant, ...change }], () => document));
});
