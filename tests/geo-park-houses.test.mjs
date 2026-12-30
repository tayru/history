import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url)));
const { coordinates, landmarks } = read('research');
const catalog = new Map(read('region').catalog.map((site) => [site.id, site]));

test('Адресные метки Борисоглебска и Калача сверены с контурами домов', () => {
  for (const [id, address, way] of [
    ['3630725000', 'Народная улица, 58', 95292923],
    ['3632464000', 'Народная улица, 60', 619348857],
    ['3632447000', 'Ленинская улица, 66', 789341681],
    ['3632452000', 'Ленинская улица, 77', 696227000],
    ['3632454000', 'Ленинская улица, 79', 696227001],
    ['3632459000', 'Ленинская улица, 110', 696226963],
    ['3632460000', 'Ленинская улица, 112', 696226961],
    ['3632481000', 'улица Свободы, 175', 789341601],
    ['3632482000', 'улица Свободы, 179', 789341596],
    ['3600182000', 'Красноармейская улица, 3', 209992423],
  ]) {
    const place = catalog.get(id);
    const point = coordinates[id];
    assert.equal(place.town, id === '3600182000' ? 'Калач' : 'Борисоглебск', id);
    assert.equal(place.address, address, id);
    assert.equal(point.url, 'https://www.openstreetmap.org/way/' + way, id);
    assert.equal(point.precise, 'no', id);
    assert.equal(landmarks[id], undefined, id);
  }
  assert.ok(coordinates['3630725000'].lon < coordinates['3632464000'].lon);
  assert.ok(coordinates['3632452000'].lat < coordinates['3632454000'].lat);
  assert.ok(coordinates['3632459000'].lat < coordinates['3632460000'].lat);
  assert.ok(coordinates['3632454000'].lon < coordinates['3632459000'].lon);
  const house177 = coordinates['3600000685'] || catalog.get('3600000685');
  assert.ok(coordinates['3632481000'].lat < house177.lat && house177.lat < coordinates['3632482000'].lat);
});

test('Парк усадьбы отличен от больничного, в Троицком показано место утраченной церкви', () => {
  const park = coordinates['3630369004'];
  const hospitalPark = coordinates['3630367008'] || catalog.get('3630367008');
  assert.equal(park.url, 'https://www.openstreetmap.org/way/948651922');
  const reviewed = read('research').reviewedCoordinates['3630369004'];
  assert.equal(reviewed.reg, '361620568990055');
  assert.equal(catalog.get('3630369004').title, 'Парк');
  assert.equal(reviewed.url, park.url + '/history/10');
  assert.deepEqual([reviewed.lat, reviewed.lon], [park.lat, park.lon]);
  assert.match(reviewed.note, /внутри парка/);
  assert.ok(park.lat - hospitalPark.lat > 0.003 && park.lat - hospitalPark.lat < 0.006);
  const site = coordinates['3600000656'];
  assert.equal(catalog.get('3600000656').lost, true);
  assert.equal(site.precise, 'no');
  assert.equal(site.url, 'https://www.openstreetmap.org/way/323772750');
  assert.match(site.note, /утраченной.*1866.*23582.*1987/);
  assert.ok(Math.hypot((site.lat - 51.267479) * 111000, (site.lon - 41.475374) * 70000) < 20);
});

test('Рогачёвка — школа и больница на разных участках улицы Спартака по перечню области, с. 54', () => {
  const entries = read('region').catalog;
  for (const [id, reg, title, number, way, position] of [
    ['3631458000', '361710909740005', 'Школа земская', '100А', 238511809, '1653'],
    ['3631457000', '361710909730005', 'Больница земская', '102Б', 387175377, '1652'],
  ]) {
    const place = catalog.get(id);
    assert.equal(entries.filter((o) => o.id === id || o.reg === reg).length, 1);
    assert.equal(place.reg, reg);
    assert.equal(place.title, title);
    assert.equal(place.town, 'Рогачёвка');
    assert.equal(place.address, 'улица Спартака, ' + number);
    assert.equal(place.locationSource.url, 'https://www.openstreetmap.org/way/' + way);
    assert.ok(place.locationSource.note.includes(position));
    assert.equal(place.locationSource.lat, place.lat);
    assert.equal(place.locationSource.lon, place.lon);
    assert.equal(coordinates[id], undefined);
  }
  const school = catalog.get('3631458000');
  const hospital = catalog.get('3631457000');
  assert.ok(school.lat > hospital.lat && school.lon < hospital.lon);
  const distance = Math.hypot((school.lat - hospital.lat) * 111000, (school.lon - hospital.lon) * 69500);
  assert.ok(distance > 70 && distance < 100);
});
