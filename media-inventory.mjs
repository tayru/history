import { recordPhotos } from './src/sharedHouses.mjs';
import { archiveCredit } from './src/photoCredits.mjs';
import { checkCredit } from './public-rights.mjs';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

export function inventory(load) {
  const data = (k) => load('data/' + k);
  const linked = data('links-only');
  const items = [...data('history').catalog, ...data('region').catalog];
  const catalog = new Map(items.map((o) => [o.id, o]));
  const credits = data('photos'),
    sup = data('supplement'),
    index = data('image-index'),
    names = data('names');
  const collection = data('collection'),
    parts = data('research').ensembles;
  const photos = new Map(),
    local = new Set(),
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
    if (direct && id && mode === 'В атласе') local.add(id);
    photos.set(file, record);
  }
  for (const o of items) {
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
        title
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
        !v.context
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

  for (const file in linked) assert.ok(photos.has(file) && linked[file].reason, file);
  return { catalog, photos, local, additions, add, linked };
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
