import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPhoto } from '../photo-policy.mjs';
const o = {
  title: 'Дом купца',
  address: 'улица Кирова, 30',
  town: 'Бобров',
  kind: 'Архитектура',
  reg: '361410064300005',
};
const fields = {
  LicenseShortName: 'CC BY-SA 4.0',
  LicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  Artist: 'Фотограф',
  ImageDescription: 'Дом купца, Бобров, улица Кирова, 30. 361410064300005',
};
function check(changes = {}, object = o) {
  const extmetadata = Object.fromEntries(
    Object.entries({ ...fields, ...changes }).map(([k, value]) => [k, { value }])
  );
  return inspectPhoto(
    object,
    { sources: ['geo'] },
    {
      pageid: 123,
      imageinfo: [
        {
          extmetadata,
          mime: 'image/jpeg',
          thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a.jpg',
          descriptionurl: 'https://commons.wikimedia.org/wiki/File:a.jpg',
        },
      ],
    }
  );
}
test('Точная привязка фото сохраняет авторство и ссылку на лицензию', () => {
  assert.equal(check().item.author, fields.Artist);
  assert.equal(check().item.terms, fields.LicenseUrl.slice(0, -1));
});
test('Совпадение координат не отменяет проверку здания и лицензии', () => {
  for (const patch of [
    { ImageDescription: '' },
    { ImageDescription: fields.ImageDescription.replace('30.', '31.') },
    { Restrictions: 'personality rights' },
    { Artist: '' },
    { LicenseUrl: 'https://example.com' },
    { LicenseShortName: 'Public domain' },
  ])
    assert.ok(check(patch).skip);
  for (const patch of [{ lost: true }, { kind: 'Монументы' }, { reg: '' }])
    assert.ok(check({}, { ...o, ...patch }).skip);
});
