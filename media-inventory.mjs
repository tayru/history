import { correctShopPhoto, recordPhotos } from './src/sharedHouses.mjs';
import { archiveCredit } from './src/photoCredits.mjs';
import { checkCredit } from './public-rights.mjs';
import { municipalPhotos } from './municipal-photos.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

export function inventory(load) {
  const data = (k) => load('data/' + k);
  const linked = data('links-only');
  const { catalog: region, library } = data('region');
  const regionalIds = new Set(region.map((o) => o.id));
  const items = [...data('history').catalog, ...region].map(o => ({ ...o }));
  const catalog = new Map(items.map((o) => [o.id, o]));
  correctShopPhoto(catalog);
  const credits = data('photos'),
    sup = data('supplement'),
    index = data('image-index'),
    names = data('names');
  const collection = data('collection'),
    research = data('research'),
    parts = research.ensembles;
  const photos = new Map(),
    local = new Set(),
    commons = new Set(),
    additions = load('src/additions');
  const wiki = 'https://commons.wikimedia.org/wiki/File:';
  const fileUrl = (name, base = wiki) => base + encodeURIComponent(name.replaceAll(' ', '_'));
  function add(
    file,
    id,
    url,
    author = '',
    license = '',
    terms = '',
    mode = 'В атласе',
    caption = '',
    direct = true
  ) {
    assert.ok(!id || catalog.has(id), String(id));
    assert.ok(url.startsWith('https://'), file);
    if (
      file.startsWith('images/') &&
      file.endsWith('.jpg') &&
      existsSync('data/' + file.slice(0, -4) + '.png')
    )
      file = file.slice(0, -4) + '.png';
    if (linked[file]) {
      assert.equal(url, linked[file].url, file);
      mode = 'Ссылка и закрытая копия';
    } else if (mode === 'В атласе') checkCredit({ file, author, license, terms, url });
    const record = photos.get(file) || {
      file,
      ids: new Set(),
      directIds: new Set(),
      url,
      author,
      license,
      terms,
      mode,
      caption,
    };
    assert.equal(record.url, url, file);
    assert.deepEqual([record.author, record.license, record.terms], [author, license, terms], file);
    if (id) record.ids.add(id);
    if (direct && id) record.directIds.add(id);
    if (direct && id && mode === 'В атласе') {
      local.add(id);
      if (url.startsWith(wiki)) commons.add(id);
    }
    photos.set(file, record);
  }
  for (const o of items) {
    for (const part of parts[o.id] || []) {
      if (part.image) assert.equal(catalog.get(part.id)?.image, part.image, o.id);
    }
    for (const obj of [o, ...(parts[o.id] || []).map((x) => catalog.get(x.id))]) {
      if (!obj.image) continue;
      const n = obj.image,
        [author, license, terms, title] = sup.meta[n];
      add(
        'images/' + index[n] + '.jpg',
        o.id,
        fileUrl(n, sup.localFiles.includes(n) ? 'https://ru.wikivoyage.org/wiki/Файл:' : wiki),
        author,
        license,
        terms,
        undefined,
        title,
        research.contextImages?.[obj.id]?.image !== n && research.rejectedPhotoMatches?.[obj.id]?.image !== n
      );
    }
    for (const v of recordPhotos(collection, o.id))
      add(
        'collection/' + v.file + '.jpg',
        o.id,
        v.url,
        v.author,
        v.license,
        v.terms,
        undefined,
        v.title,
        !v.context && !research.rejectedPhotoMatches?.[o.id]?.files.includes(v.file)
      );
  }
  for (const [id, list] of Object.entries(additions))
    for (const [i, v] of list.entries()) {
      const file = 'embedded/' + id + '-' + i;
      add(file, id, v.url, v.author, v.license, v.terms, undefined, v.title);
      assert.match(v.src, /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/);
      photos.get(file).hash = digest(Buffer.from(v.src.split(',')[1], 'base64'));
    }
  function frame(id, key, title, override) {
    const info = override || archiveCredit([id], credits.credits);
    assert.ok(info[0] && info[1], String(id));
    add(id + '.jpg', key, fileUrl(names[id].slice(5)), ...info, undefined, title);
  }
  credits.places.forEach((p, i) => {
    const ids = items.filter((o) => o.photo === i).map((o) => o.id);
    for (const f of p.frames) for (const id of ids.length ? ids : ['']) frame(f[0], id, f[3]);
  });
  for (const f of sup.extra) frame(f[0], f[5], f[3], f.slice(6, 9));
  for (const id of [1694, 1760, 1773, 1774, 1866, 1871, 1910, 1989]) {
    const a =
      { 1760: 'М. Еремковский', 1871: 'А. А. Ильин', 1989: 'Антон Буслов' }[id] || 'Автор неизвестен';
    frame(id, '', names[id].slice(5), [
      a,
      id === 1989 ? 'CC BY-SA 3.0' : 'Public domain',
      id === 1989 ? 'https://creativecommons.org/licenses/by-sa/3.0/' : '',
    ]);
  }

  // A city view belongs to the library, never to a place's photo count.
  for (const { sheet, title, url } of library || []) {
    if (!sheet) continue;
    assert.ok(/^\d+$/.test(sheet.file));
    add('collection/' + sheet.file + '.jpg', null, url, sheet.author, sheet.license, sheet.terms, undefined, title);
  }
  for (const file in linked) assert.ok(photos.has(file) && linked[file].reason, file);
  // These sources have their own rights ledger, separate from the Commons CSV.
  const pilotPhotos = new Map();
  const attach = (place, record, { caption, year }) => {
    assert.ok(catalog.has(place) && caption && /^\d{4}$/.test(year), place);
    const group = pilotPhotos.get(place) || [];
    group.push({ ...record, caption, year });
    pilotPhotos.set(place, group);
    local.add(place);
  };
  const reused = new Map(municipalPhotos().map((entry) => [entry.id, entry]));
  const originals = new Set([...reused.values()].map(({ p }) => p.sha256));
  let national;
  for (const entry of municipalPhotos(data('pilot-domophoto'), 'domophoto')) {
    const { p } = entry;
    const place = catalog.get(p.place);
    assert.ok(place, p.source);
    assert.equal(place.address, p.address, p.source);
    // Rural entries often have no house number. A village name alone is not unique.
    if (regionalIds.has(p.place) || !p.address || p.location) {
      const { reg, title, district, town, lat, lon } = place;
      assert.ok(town && district, p.source);
      if (lat === null && lon === null) {
        assert.match(reg, /^36\d{13}$/, p.source);
        if (p.registryPoint) {
          // A verified registry address and point can supplement an empty source card.
          assert.equal(p.address, '', p.source);
          const point = research.coordinates[p.place];
          assert.deepEqual(p.registryPoint, {
            address: research.addresses[reg], lat: point.lat, lon: point.lon,
          }, p.source);
          assert.ok(Number.isFinite(point.lat) && Number.isFinite(point.lon), p.source);
          const address = p.registryPoint.address.replace(/^ул\. (.+), /, '$1 улица, ');
          assert.match(address, /, \d+[а-я]?$/iu, p.source);
          const expected = district + ', прочие н.п., С. ' + town + ', ' + address;
          assert.ok(p.title === expected || p.title.startsWith(expected + '. '), p.source);
        } else {
          assert.match(p.address, /, \d+[а-я]?$/iu, p.source);
          assert.equal(p.title.toLowerCase(), (town + ', ' + p.address).toLowerCase(), p.source);
        }
      } else {
        assert.ok(Number.isFinite(lat) && Number.isFinite(lon), p.source);
      }
      assert.deepEqual(p.location, { reg, title, district, town, lat, lon }, p.source);
    }
    // A matching registry number can still point to a neighbouring church.
    // Only share explicitly reviewed records with unchanged national coordinates.
    if (p.national) {
      national ??= new Map(
        JSON.parse(gunzipSync(readFileSync(new URL('./data/empire/36.gz', import.meta.url))))
          .map(([reg, title, , , pt]) => [reg, { reg, title, pt }])
      );
      assert.ok(p.location?.reg && p.national.reg === place.reg && Number.isFinite(place.lat), p.source);
      assert.deepEqual(p.national, national.get(place.reg), p.source);
      const [lon, lat] = p.national.pt;
      const metres = 111000 * Math.hypot(lat - place.lat, (lon - place.lon) * Math.cos(lat * Math.PI / 180));
      assert.ok(metres <= 30, p.source);
    }
    assert.ok(!originals.has(p.sha256), p.source);
    originals.add(p.sha256);
    attach(p.place, entry, p);
    // Two churches named in the description of the same ensemble (inspection 4548).
    // Reuse only the verified exterior views, retaining each building's credit.
    if (entry.id === '224977' || entry.id === '224975') {
      const old = entry.id === '224977';
      const ensemble = catalog.get('3630574000');
      assert.deepEqual([ensemble.reg, ensemble.town, ensemble.address],
        ['361520333440005', 'Переволочное', 'улица Калинина, 1а']);
      assert.equal(p.place, old ? '3600000487' : '3600000488');
      assert.equal(p.sha256, old
        ? 'd752e1a4fc50643b4be03fca231b2c81d82ba348c23bd908a0f37d5814be006f'
        : 'ab14834d5a703ed77a6a08e8fdfffbba977f453cd70f02382d39a2efd3df4d83');
      attach(ensemble.id, entry, p);
    }
    // Both facades are in one photograph. The corner bank and the house across the
    // gateway share a registry number, so it cannot identify either on its own.
    // https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=4092
    if (entry.id === '216207') {
      assert.equal(p.place, '3630714000');
      assert.equal(p.sha256, 'ffda85564dcb00dfb73916b29556093075a4474cbfec3da67997e3e401ce9801');
      for (const [id, title, address, caption] of [
        ['3600000560', 'Банк коммерческий', 'Ленинская улица, 84 / Советская улица, 12',
          'Борисоглебск. Угловой корпус коммерческого банка слева от ворот'],
        ['3600000682', 'Жилой дом (при банке)', 'Ленинская улица, 84 (84а)',
          'Борисоглебск. Жилой дом при банке справа от ворот, за фонарным столбом'],
      ]) {
        const part = catalog.get(id);
        assert.deepEqual([part.town, part.reg, part.title, part.address],
          ['Борисоглебск', '361410131700005', title, address]);
        attach(id, entry, { caption, year: p.year });
      }
    }
    // The eastern facade identifies the main house within the Repnoye estate.
    if (entry.id === '208654') {
      const house = catalog.get('3630029001');
      assert.deepEqual([p.place, place.reg, house.reg], ['3630029000', '361521410230005', '361511410230015']);
      assert.equal(p.sha256, 'cba9dda43ab40d0dd9a47d7672b83ac40a82ba8cec9396c33bcf901b640ef25e');
      attach(house.id, entry, p);
    }
  }
  // Reuse only independently reviewed photographs, never infer a match from proximity.
  for (const [place, link] of Object.entries(data('pilot-photo-links'))) {
    const entry = reused.get(link.reg);
    const record = catalog.get(place);
    // Both buildings are visible in this frame. The city warehouse has no registry number.
    if (place === '3640008002') {
      assert.deepEqual([record.reg, record.title, record.address, record.lat, record.lon],
        ['', 'Склад', 'Свечной переулок, 1', 51.6519944, 39.195807]);
      assert.equal(link.reg, '361410050170005');
      assert.equal(link.source, 'https://domophoto.ru/photo/179346/');
      assert.equal(link.localSha256, 'f86a91faa758b44e48c7fb592a99cf5e84eb2a1a087d84f156a2ae65acc481c3');
    } else {
      assert.equal(record?.reg, link.reg, place);
    }
    assert.ok(entry && entry.p.source === link.source && entry.p.localSha256 === link.localSha256, place);
    attach(place, entry, link);
  }
  return { catalog, photos, local, commons, additions, add, linked, pilotPhotos };
}

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

// This table is public. Do not copy private notes or the private collection here.
export function publicCredits(photos) {
  const rows = [['Файл', 'Автор по источнику', 'Лицензия или статус', 'Источник', 'Условия', 'SHA-256']];
  for (const file of [...photos.keys()].sort()) {
    const v = photos.get(file);
    if (v.mode !== 'В атласе') continue;
    assert.match(v.hash, /^[a-f0-9]{64}$/, file);
    rows.push([file, v.author, v.license, v.url, v.terms || v.url, v.hash]);
  }
  const cell = (s) =>
    '"' +
    s
      .replace(/\s+/g, ' ')
      .replace(/^\s*([=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\n') + '\n';
}
