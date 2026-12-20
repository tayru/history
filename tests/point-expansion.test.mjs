import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';

function read(path) {
  const data = readFileSync(new URL('../data/' + path, import.meta.url));
  return JSON.parse(path.endsWith('.gz') ? gunzipSync(data) : data);
}

test('Планы Иркутской области различают мастерские, депо и постройки одной усадьбы', () => {
  const points = read('empire/point-expansion.json');
  // Точки на схемах и методика измерения приведены в docs/PLANS24.md.
  const expected = [
    ['382411407880005', 23, 63, 99.024037, 54.895774],
    ['382411407980005', 27, 72, 99.02228, 54.898272],
    ['382411408000005', 29, 74, 99.024742, 54.895873],
    ['382411408070005', 36, 81, 99.02274, 54.897797],
    ['382411409620005', 53, 199, 103.08691, 52.878014],
    ['382411409650005', 54, 202, 103.084183, 52.873365],
    ['382411409570015', 55, 203, 103.082482, 52.871071],
    ['382411409570025', 55, 203, 103.082345, 52.870902],
    ['382411409640005', 49, 201, 103.079799, 52.868303],
    ['382411409580015', 50, 204, 103.085378, 52.876357],
    ['382411409580035', 50, 204, 103.085631, 52.876329],
    ['382411409580055', 50, 204, 103.085452, 52.876163],
  ];
  for (const [id, page, order, lon, lat] of expected) {
    const point = points[id];
    assert.equal(point.source, 'decree', id);
    assert.equal(point.approx, true, id);
    assert.equal(point.match, 'building-plan', id);
    const pdf = page < 40
      ? '05/oblast_53_2695.pdf'
      : page <= 50 ? '11/oblast_129_2771.pdf' : '11/oblast_127_2769.pdf';
    assert.ok(point.revision.endsWith('/2024/' + pdf + '#page=' + page), id);
    assert.ok(point.order.endsWith('№ 76-' + order + '-спр'), id);
    assert.deepEqual(point.pt, [lon, lat], id);
  }
});

test('Дополнительные координаты относятся только к пустым карточкам того же региона и номера учёта', () => {
  const layer = read('empire/osm-points.json');
  assert.equal(layer.license, 'https://opendatacommons.org/licenses/odbl/1-0/');
  const points = { ...read('empire/point-expansion.json'), ...layer.records };
  const facts = read('empire/details.json.gz');
  const reviewed = new Set(read('coordinate-review.json').map((r) => r.reg));
  const pending = new Set(Object.keys(points));
  const coords = new Set();
  const monuments = new Set();
  const occupied = new Set();
  assert.ok(pending.size >= 84);
  for (const [region] of read('empire/index.json')) {
    for (const [reg, , , , pt] of read('empire/' + region + '.gz')) {
      if (!points[reg]) {
        const existing = pt?.length ? pt : facts[reg]?.pt;
        if (existing?.length) occupied.add(existing.join());
        continue;
      }
      const p = points[reg];
      assert.ok(pending.delete(reg), reg);
      assert.equal(p.region, region, reg);
      assert.equal(p.ref, facts[reg].ref, reg);
      assert.ok(!pt.length && !facts[reg].pt?.length && !facts[reg].approx, reg);
      assert.ok(!reviewed.has(reg), reg);
      assert.equal(p.pt.length, 2);
      assert.ok(
        p.pt.every(Number.isFinite) && Math.abs(p.pt[0]) <= 180 && p.pt[1] > 40 && p.pt[1] < 85,
        reg
      );
      assert.ok(!coords.has(p.pt.join()), reg);
      coords.add(p.pt.join());
      assert.match(p.checked, /^\d{4}-\d{2}-\d{2}$/);
      if (p.source === 'osm') {
        assert.equal(p.approx, true);
        assert.ok(['building-address', 'building-name'].includes(p.match));
        assert.equal(p.attribution, '© OpenStreetMap contributors');
        assert.match(p.revision, /^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/\d+\/history\/\d+$/);
        assert.ok(!monuments.has(p.revision), reg);
        monuments.add(p.revision);
      } else if (p.source === 'decree') {
        assert.equal(region, '38');
        assert.equal(p.approx, true);
        assert.equal(p.match, 'building-plan');
        assert.ok(p.order);
        assert.match(p.revision, /^https:\/\/www\.ogirk\.ru\/[^?#]+\.pdf#page=\d+$/i);
      } else if (p.source === 'registry') {
        assert.equal(p.revision, 'https://opendata.mkrf.ru/opendata/7705851331-egrkn/');
        assert.equal(p.dataset, p.revision + 'data-70-structure-16.csv.zip');
        assert.ok(['На карте', 'описание предмета охраны', 'Полный адрес'].includes(p.field));
      } else {
        assert.equal(p.source, 'voyage');
        assert.match(p.voyageId, /^\d{10}$/);
        assert.ok(!monuments.has(p.voyageId), reg);
        monuments.add(p.voyageId);
        assert.match(p.revision, /^https:\/\/ru\.wikivoyage\.org\/w\/index\.php\?oldid=\d+#\d{10}$/);
        assert.ok(p.revision.endsWith('#' + p.voyageId));
        assert.ok(['reg', 'name-address'].includes(p.match));
      }
    }
  }
  assert.deepEqual([...pending], []);
  for (const pt of coords) assert.ok(!occupied.has(pt), pt);
});

test('Оренбургские привязки различают службы и главный дом, адресные расхождения оставлены на сверку', () => {
  const points = read('empire/point-expansion.json');
  const oren = Object.values(points).filter((p) => p.region === '56');
  assert.ok(oren.length >= 17);
  for (const {
    pt: [lon, lat],
    revision,
  } of oren) {
    if (!/oldid=(748767|770731)#/.test(revision)) continue;
    assert.ok(lon > 55.07 && lon < 55.13 && lat > 51.74 && lat < 51.8, revision);
  }
  assert.equal(points['562111416320005'].voyageId, '5600313002');
  assert.equal(points['562311390140005'], undefined);
  assert.equal(points['231610566360005'].voyageId, '2304567000');
  assert.equal(points['382311395250005'].voyageId, '3800001002');
});

test('Адресные ориентиры не участвуют в точных привязках', () => {
  const { records } = read('empire/osm-points.json');
  for (const [region, min] of [['05', 9], ['38', 56]]) {
    const group = Object.values(records).filter(p => p.region === region);
    assert.ok(group.length >= min);
    assert.ok(group.every(p => p.approx && p.source === 'osm'));
  }
  const points = read('empire/point-expansion.json');
  for (const id of ['052211350760005', '052211350800005']) {
    assert.equal(points[id].approx, true);
    assert.equal(points[id].source, 'voyage');
  }
});

test('Массовое сопоставление сохраняет авторство и отклоняет неоднозначные адреса', () => {
  const { records } = read('empire/osm-points.json');
  for (const id of ['361610520300005', '361610520310005', '361610520190005']) {
    assert.equal(records[id].region, '36');
    assert.match(records[id].address, /Новохоперск/);
  }
  assert.equal(records['361610520360005'], undefined);
  assert.equal(records['562111416320005'], undefined);
  for (const row of Object.values(records)) {
    assert.equal(row.licence, 'https://www.openstreetmap.org/copyright');
    assert.equal(row.approx, true);
  }
});

test('Именные ориентиры, составной контур дворца и адрес дома Темирханова', () => {
  const { records } = read('empire/osm-points.json');
  const palace = records['781610553410006'];
  assert.equal(palace.region, '78');
  assert.equal(palace.match, 'building-name');
  assert.match(palace.revision, /\/relation\/1588865\/history\//);
  assert.equal(records['321620499580015'].match, 'building-name');
  assert.match(records['051710851500005'].address, /Шихсаидова, 43/);
  for (const id of ['121711308990005', '722110673640026', '721610614520005', '431630613170005'])
    assert.equal(records[id], undefined);
});
