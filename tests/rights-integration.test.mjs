import subjects from '../data/empire/subject-review.json' with { type: 'json' };
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { checkPublicDomain, checkedSources } from '../public-rights.mjs';
import { regionalMedia } from '../regional-media.mjs';
import index from '../data/image-index.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };
import pd from '../data/pd-review.json' with { type: 'json' };
import pdCredits from '../data/pd-credits.json' with { type: 'json' };
import secondary from '../data/empire/exception-review.json' with { type: 'json' };
const json = (path) => JSON.parse(readFileSync(path));
const shell = JSON.parse(
  readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]
);
const uncompressed = (file) => JSON.parse(gunzipSync(readFileSync('dist/web/' + file)));
const bulk = JSON.parse(gunzipSync(readFileSync('data/empire/commons-review.json.gz')));
const replacements = json('data/empire/pair-replacements.json');
const pilot = uncompressed('voronezh.gz');

test('Восемь сверенных списков Воронежа сохраняют все номера по отдельности', () => {
  const { catalog, editions } = pilot.history;
  const pages = json('tests/voronezh-pages.json');
  for (const { src, revision, count, idsSha256, title } of pages) {
    assert.equal(editions[src][1], 'https://ru.wikivoyage.org/w/index.php?oldid=' + revision);
    const ids = catalog.filter(o => o.src === src).map(o => o.id).sort();
    assert.equal(ids.length, count, title);
    assert.equal(createHash('sha256').update(ids.join('\n')).digest('hex'), idsSha256, title);
  }
  assert.equal(pages.reduce((n, p) => n + p.count, 0), 801);
});

test('Акатово — отдельная редакция Викигида, уникальные объекты и проверенные фото', () => {
  const { catalog, editions } = pilot.history;
  assert.equal(editions['7'][1], 'https://ru.wikivoyage.org/w/index.php?oldid=759169');
  const area = catalog.filter(o => o.src === '7');
  assert.equal(area.length, 114);
  assert.equal(area.filter(o => Number.isFinite(o.lat) && Number.isFinite(o.lon)).length, 108);
  const points = json('data/research.json').coordinates;
  assert.equal(area.filter(o => Number.isFinite(o.lat ?? points[o.id]?.lat) &&
    Number.isFinite(o.lon ?? points[o.id]?.lon)).length, 113);
  const other = [...catalog.filter(o => o.src !== '7'), ...pilot.region.catalog];
  for (const key of ['id', 'reg', 'wd']) {
    const seen = new Set(other.map(o => o[key]).filter(Boolean));
    for (const o of area) if (o[key]) {
      assert.ok(!seen.has(o[key]), o.id + ' · ' + key);
      seen.add(o[key]);
    }
  }
  const evidence = new Map(json('data/source-audit.json').evidence.map(e => [e.file, e]));
  const photos = area.flatMap(o => pilot.collection[o.id] || []);
  assert.equal(photos.length, 130);
  assert.equal(new Set(photos.map(v => v.file)).size, photos.length);
  for (const v of photos) {
    const proof = evidence.get(v.src);
    assert.equal(proof.artist, v.author);
    assert.equal(proof.license, v.license);
    const meta = pilot.cardNotes[v.url] || shell.cardNotes[v.url];
    assert.equal(meta.revision, proof.revision);
    assert.ok(proof.sourceTitle.trim());
    assert.equal(meta.sourceTitle, proof.sourceTitle);
    assert.equal(meta.reencoded, v.file === '21739416' ? 'same-size' : 'scaled');
    assert.equal(v.terms, 'https://creativecommons.org/licenses/by-sa/' + v.license.slice(-3));
  }
  assert.equal(pilot.collection['3600080000'].length, 3);
  assert.equal(pilot.collection['3600334000'], undefined);
  assert.equal(pilot.collection['3600334001'][0].file, '43771690');
});

test('Училище на Цюрупы, 11а и 11б не получает обложку соседнего дома № 11', () => {
  const school = pilot.history.catalog.find(o => o.id === '3630139000');
  assert.equal(school.address, 'улица Цюрупы, 11а, 11б');
  const photos = pilot.collection[school.id];
  assert.equal(photos.length, 2);
  assert.ok(photos.every(v => v.context && v.title.includes('дом № 11 ')));
  const { coordinates } = json('data/research.json');
  for (const id of [school.id, '3630139001', '3630139002', '3630327001', '3630327002']) {
    assert.equal(coordinates[id].precise, 'no');
    assert.ok(coordinates[id].note && coordinates[id].url.startsWith('https://'));
  }
});

test('Для каждого файла нужна ровно одна сверка источника и совпадающая лицензия', () => {
  const { evidence } = json('data/source-audit.json');
  const item = evidence[0];
  const photo = { mode: 'В атласе', license: item.license, url: 'https://commons.wikimedia.org/wiki/File:Test.jpg' };
  const photos = new Map([[item.file, photo]]);
  assert.equal(checkedSources(photos, [item]).get(photo.url), item);
  for (const list of [[], [item, item], [{ ...item, revision: 'javascript:1' }],
    [{ ...item, license: 'CC BY-NC' }], [{ ...item, responseSha256: '' }], [{ ...item, objectWarning: true }]])
    assert.throws(() => checkedSources(photos, list));
  for (const item of Object.values(pd).filter((v) => v.basis === 'nikitin-1913')) {
    const meta = pilot.cardNotes[item.source] || shell.cardNotes[item.source];
    assert.equal(meta.revision, item.revision);
    assert.equal(meta.url, item.book);
    assert.ok(meta.originalSize && meta.note.includes('1913'));
  }
});

test('Проверка общественного достояния привязана к редакции и обеим контрольным суммам', () => {
  const { evidence } = json('data/source-audit.json');
  const ledger = new Map(evidence.map((x) => [x.file, x]));
  const live = evidence.filter((x) => x.license === 'Public domain');
  assert.equal(Object.keys(pd).length, 101);
  assert.equal(live.length, 82);
  for (const [key, r] of Object.entries(pd)) {
    if (r.basis === 'link-only') {
      assert.equal(r.source, blocked[key].url);
      assert.ok(!ledger.has(key));
      continue;
    }
    const record = ledger.get(key);
    const rows = new Map([
      [key, { mode: 'В атласе', url: r.source, hash: r.copySha256, license: 'Public domain', author: pdCredits[key].author }],
    ]);
    assert.doesNotThrow(() => checkPublicDomain(rows, [record]));
    assert.throws(() => checkPublicDomain(rows, [{ ...record, artist: 'Другой автор' }]));
    assert.throws(() => checkPublicDomain(new Map([[key, { ...rows.get(key), author: 'Другой автор' }]]), [record]));
    if (key === '37.jpg') {
      const basis = r.basis;
      try {
        r.basis = 'mey';
        assert.throws(() => checkPublicDomain(rows, [record]));
      } finally {
        r.basis = basis;
      }
    }
    for (const field of ['originalSha1', 'revision', 'pd'])
      assert.throws(() => checkPublicDomain(rows, [{ ...record, [field]: null }]));
    rows.get(key).hash = 'f'.repeat(64);
    assert.throws(() => checkPublicDomain(rows, [record]));
  }
});

test('Уточнения дат постройки привязаны к исходной записи и странице инспекции', () => {
  const places = new Map([...json('data/history.json').catalog, ...json('data/region.json').catalog]
    .map((o) => [o.id, o]));
  const stories = json('data/stories.json');
  for (const [id, { construction, text, url }] of Object.entries(stories)) {
    if (!construction) continue;
    assert.ok(construction.note && construction.catalogYear);
    assert.equal(construction.catalogYear, places.get(id).year);
    assert.equal(new URL(url).hostname, 'vrn-heritage.ru');
    const normalized = text.replace(/концом XIX века/g, 'кон. XIX в.').replace(/1880-м годам/g, '1880-е гг.');
    if (construction.year.startsWith('кон. XIX – нач. XX вв.')) {
      const limit = construction.year.match(/не позднее (\d{4})/);
      if (limit) assert.ok(text.includes(limit[1]), id);
      else assert.ok(text.includes('концом XIX века') && text.includes('началом XX века'), id);
    } else if (['кон. XIX в.', '1880-е гг.'].includes(construction.year))
      assert.ok(normalized.includes(construction.year), id);
    else assert.ok(text.includes(construction.year.split(' ')[0]), id);
  }
  assert.equal(stories['3630067000'].construction.year, '1907–1908 гг.');
  assert.equal(stories['3632735000'].construction.year, '1883–1884 гг.');
  assert.equal(stories['3631447000'].construction.year, '1886 г.');
});

test('Репное и Таврово — фасады относятся только к проверенным зданиям', () => {
  const place = pilot.history.catalog.find((o) => o.id === '3630029001');
  assert.deepEqual([place.lat, place.lon], [51.701502, 39.337031]);
  const rows = new Map(pilot.history.catalog.map((o) => [o.id, o]));
  for (const [id, file] of [['3630029000', '208654'], ['3630029001', '208654'], ['3640088000', '173787']]) {
    const views = rows.get(id).licensedViews;
    assert.deepEqual(views.map(v => v.image), ['domophoto/' + file + '.jpg']);
    assert.equal(views[0].url, 'https://domophoto.ru/photo/' + file + '/');
    assert.equal(views[0].author, 'Valery');
    assert.equal(views[0].terms, 'https://creativecommons.org/licenses/by/4.0/');
  }
  assert.ok(!rows.get('3630029003').licensedViews?.some(v => v.image.endsWith('208654.jpg')));
  assert.ok(!JSON.stringify(pilot).includes('/208769.jpg'));
  const stories = json('data/stories.json');
  assert.equal(stories[place.id].photoReport.url, 'https://repnoe.info/restoral/');
  assert.match(stories['3640088000'].text, /ДомоФото — 8/);
});

test('Борисоглебск — дата проекта не подменяет дату съёмки вокзала', () => {
  const view = pilot.collection['3600000706'].find(v => v.file === '138918076');
  assert.equal(view.date, 'вторая половина XIX века');
  const views = pilot.collection['3600000706'];
  const facade = views.find(v => v.file === '197522841');
  const yard = views.find(v => v.file === '138918078');
  assert.equal(facade.date, 'не позднее 1899 года');
  assert.equal(facade.author, 'В. Чеховский');
  assert.ok(!facade.context && pilot.cardNotes[facade.url].originalSize);
  assert.match(pilot.cardNotes[facade.url].label, /217/);
  assert.equal(yard.context, true);
  assert.match(pilot.cardNotes[yard.url].label, /лист 11/);
  assert.match(pilot.cardNotes[view.url].note, /проект вокзала/);
  assert.equal(pilot.cardNotes[view.url].url, 'https://dzv.rzdsupport.ru/stations/borisoglebsk');
});

test('На Графской два ракурса вокзала с отдельными источниками, башня их не наследует', () => {
  const rows = new Map(pilot.history.catalog.map((o) => [o.id, o]));
  const station = rows.get('3630012000');
  for (const id of ['218257', '218258']) {
    const url = 'https://domophoto.ru/photo/' + id + '/';
    const photo = station.licensedViews.find((x) => x.url === url);
    assert.equal(photo.author, 'Valery');
    assert.equal(photo.date, '2021');
    assert.equal(photo.terms, 'https://creativecommons.org/licenses/by/4.0/');
    assert.ok(!rows.get('3640092000').licensedViews?.some((x) => x.url === url));
    assert.match(pilot.cardNotes[url].note, /без кадрирования/);
  }
});

test('Фотография Бехтерева, 6 не попадает в карточку дома Каргашина под № 16', () => {
  const reg = '361410324500005';
  const places = json('data/history.json').catalog;
  assert.equal(places.find((o) => o.id === '3600306000').reg, '');
  assert.equal(places.find((o) => o.id === '3630049000').reg, reg);
  assert.equal(shell.empireMedia[reg], undefined);
  const row = uncompressed('empire/36.gz').find((v) => v[0] === reg);
  assert.equal(row[9].voyageId, '3630049000');
  assert.equal(row[9].qid, 'Q138799274');
  assert.ok(!row[8] && !row[9].photoSource);
  assert.ok(!shell.bridge.some((v) => v.reg === reg && v.id === '3600306000'));
});

test('Для адресных галерей ДомоФото храним номера зданий отдельно от фотографий', () => {
  const dirs = json('data/research.json').domophotoBuildings;
  const places = new Set([...pilot.history.catalog, ...pilot.region.catalog].map((o) => o.id));
  assert.equal(dirs['3640036000'], 119567);
  assert.equal(dirs['3630107007'], 124083);
  assert.equal(dirs['3632094000'], 166979);
  assert.equal(dirs['3632095000'], 166978);
  for (const [id, building] of Object.entries(dirs)) {
    assert.ok(places.has(id), id);
    assert.ok(Number.isSafeInteger(building) && building > 0);
  }
});

test('Снимки заводов со спорными правами ведут только на страницы источников', () => {
  const stories = json('data/stories.json');
  for (const id of ['3640012000', '3640009000', '3640009001']) {
    const report = stories[id].photoReport;
    const link = new URL(report.url);
    assert.ok(report.label && link.protocol === 'https:');
    assert.ok(['vadim-galkin.ru', 'bvf.ru'].includes(link.hostname));
    assert.ok(!/\.(jpe?g|png|webp)$/i.test(link.pathname));
    assert.equal(stories[id].photoLink, undefined);
  }
});

test('Исключённые сетевые фото доступны только по ссылке, в том числе в прогулках', () => {
  const { withheld, extra } = regionalMedia(index, blocked);
  const all = new Map(uncompressed('empire/all.gz').map((row) => [row[0], row]));
  const walks = new Map(shell.walkPreview.map(([id, , meta]) => [id, meta]));
  for (const [id, r] of Object.entries(secondary.records)) {
    if (r.status === 'verified') {
      assert.equal(extra.get(id)[1], r.credit);
      assert.equal(all.get(id)[8][1], r.credit);
    } else assert.equal(withheld.get(id), r.source);
  }
  assert.equal(
    withheld.size,
    json('data/empire/photo-holds.json').length +
      json('data/empire/rights-review.json').summary.withheld +
      secondary.summary.withheld +
      bulk.summary.withheld +
      Object.values(subjects.records).filter((s) => s.status === 'link-only').length
  );
  assert.equal(bulk.summary.checked, 21465);
  assert.equal(Object.keys(bulk.records).length, bulk.summary.checked);
  for (const [id, r] of Object.entries(bulk.records)) {
    const row = all.get(id);
    assert.ok(row, id);
    if (subjects.records[id]?.status === 'link-only') {
      assert.equal(withheld.get(id), r.source, id);
      assert.equal(row[8], null, id);
    } else if (r.status === 'verified') {
      assert.deepEqual(row[8].slice(0, 4), [r.file, r.credit, r.license, r.terms], id);
      assert.equal(row[8][5], r.checked.slice(0, 10), id);
      assert.ok(!withheld.has(id));
    } else {
      assert.ok(r.reasons.length > 0, id);
      assert.equal(withheld.get(id), r.source, id);
    }
  }
  for (const [id, url] of withheld) {
    const row = all.get(id);
    assert.equal(row[9].photoSource, url);
    if (replacements[id]) {
      assert.notEqual(replacements[id].source, url);
      assert.notEqual(replacements[id].originalSha1, bulk.records[id].originalSha1);
      assert.equal(row[8][0], replacements[id].file);
      assert.equal(row[8][6], replacements[id].linkedBy);
      if (walks.has(id)) assert.deepEqual(walks.get(id), row[8]);
    } else {
      assert.equal(row[8], null);
      assert.ok(!walks.get(id));
    }
    assert.ok(!shell.empireMedia[id]);
    assert.ok(!shell.bridge.find((x) => x.reg === id)?.items?.some((item) => item.url === url));
  }
  for (const [key] of Object.entries(blocked)) {
    if (/^\d+\.jpg$/.test(key)) assert.ok(!pilot.pictures[key.slice(0, -4)]);
  }
  for (const f of pilot.supplement.extra) assert.ok(pilot.pictures[f[0]]);
  for (const place of pilot.photos.places) for (const f of place.frames) assert.ok(pilot.pictures[f[0]]);
});

test('Пары из Воронежа ссылаются только на оставшиеся публичные файлы и исходные карточки', () => {
  const rows = json('data/source-audit.json').evidence.map((v) => v.file);
  const all = new Set(
    uncompressed('empire/36.gz')
      .filter((row) => row[4].length)
      .map((row) => row[0])
  );
  assert.equal(shell.cityPairs.length, 11);
  assert.equal(new Set(shell.cityPairs.map((x) => x.id)).size, shell.cityPairs.length);
  for (const p of shell.cityPairs) {
    if (p.reg) assert.ok(all.has(p.reg));
    for (const f of [p.before, p.after]) {
      assert.ok(f.license && f.author && f.year && f.url);
      assert.ok(rows.includes(f.src) && !blocked[f.src]);
      const match = f.collection
        ? pilot.collection[p.pilot].find((x) => x.file === f.collection)
        : pilot.pictures[f.pic];
      assert.equal(f.src, match.src || match.url);
      assert.equal(f.url, match.source || match.url);
    }
  }
});

test('Борисоглебск — банк и гимназия сверены по разным листам издания 1899 года', () => {
  for (const [id, file, page, scan] of [
    ['3630713000', '197522836', 231, 251],
    ['3600535000', '197522837', 235, 255],
  ]) {
    const view = pilot.collection[id].find(x => x.file === file);
    const note = pilot.cardNotes[view.url];
    assert.equal(view.date, 'не позднее 1899 года');
    assert.equal(view.author, 'В. Чеховский');
    assert.ok(note.label.endsWith('с. ' + page) && note.note.includes('лист ' + scan + '.'));
    assert.equal(pd['collection/' + file + '.jpg'].folio, scan);
  }
});

test('Библиотека отделена от карточек, номера листов обоих путеводителей сохранены', () => {
  for (const [file, folio] of [['197522846', 245], ['197522844', 243]]) {
    const item = pilot.region.library.find(x => x.sheet?.file === file);
    assert.equal(item.sheet.src, 'collection/' + file + '.jpg');
    assert.equal(pd[item.sheet.src].folio, folio);
    assert.ok(!pilot.cardNotes[item.url].label.includes('null'));
    assert.ok(!Object.values(pilot.collection).flat().some(v => v.file === file));
  }
  for (const [id, file, folio] of [
    ['3600198000', '197513288', 147], ['3632370000', '197513293', 159], ['3630290000', '197513307', 195],
  ]) {
    const view = pilot.collection[id].find(x => x.file === file);
    assert.equal(view.date, 'не позднее 1900 года');
    assert.match(pilot.cardNotes[view.url].note, /Выпуск 2.*1900/);
    assert.equal(pd[view.src].folio, folio);
  }
});
