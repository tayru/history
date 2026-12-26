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
const own = '|source={{own}}\n{{self|cc-by-sa-4.0}}';
function check(
  changes = {},
  object = o,
  text = '',
  rights = own,
  host = 'upload.wikimedia.org',
  title = 'File:a.jpg'
) {
  const extmetadata = Object.fromEntries(
    Object.entries({ ...fields, ...changes }).map(([k, value]) => [k, { value }])
  );
  return inspectPhoto(
    object,
    { sources: ['geo'] },
    {
      pageid: 123,
      title,
      revisions: [{ slots: { main: { '*': text + '\n' + rights } } }],
      imageinfo: [
        {
          extmetadata,
          mime: 'image/jpeg',
          thumburl: 'https://' + host + '/wikipedia/commons/thumb/a.jpg',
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
test('Лицензия на фото здания не подтверждает права на другие произведения в кадре', () => {
  for (const label of [
    'Мемориальная доска',
    'Скульптура',
    'Памятная доска',
    'Бюст',
    'Мозаика',
    'Барельеф',
    'Мурал',
  ]) {
    assert.ok(check({ ImageDescription: label + ' на фасаде. ' + fields.ImageDescription }).skip, label);
    assert.ok(check({}, o, '', own, undefined, 'File:' + label + '.jpg').skip, label);
  }
  for (const category of ['Memorial_plaques_in_Voronezh', 'Sculptures in Russia', 'Murals', 'Statues'])
    assert.ok(check({}, o, '[[Category:' + category + ']]').skip, category);
  assert.ok(check({}, o, '[[Category:Cultural heritage monuments in Voronezh]]').item);
});
test('Дом 30 не равнозначен корпусу 3 или строению 2 этого дома', () => {
  for (const suffix of [' корпус 3', ', к. 3', ' стр. 2', ' строение 2', ' лит. А'])
    assert.ok(
      check({ ImageDescription: fields.ImageDescription.replace('30.', '30' + suffix + '.') }).skip,
      suffix
    );
});
test('Для уменьшенной копии допустимы только серверы изображений Wikimedia', () => {
  const cc0 = {
    LicenseShortName: 'CC0',
    LicenseUrl: 'http://creativecommons.org/publicdomain/zero/1.0/deed.en',
  };
  const result = check(cc0, o, '', '|source={{own}}\n{{self|cc-zero}}', 'thumb.wikimedia.org');
  assert.equal(result.item.terms, 'https://creativecommons.org/publicdomain/zero/1.0');
  assert.match(result.src, /^https:\/\/thumb\.wikimedia\.org\//);
  for (const host of [
    'thumb.wikimedia.org.example.org',
    'thumb.wikimedia.org@example.org',
    'example.org',
  ])
    assert.ok(check({}, o, '', own, host).skip);
});
test('Автоподбор не импортирует копии из стороннего архива и спорные лицензии', () => {
  for (const rights of [
    '',
    own.replace('{{own}}', 'https://example.org/'),
    own.replace('4.0', '3.0'),
    '<!--' + own + '-->',
    own + '\n|source=архив',
  ])
    assert.ok(check({}, o, '', rights).skip, rights);
});
test('Совпадение координат не отменяет проверку здания и лицензии', () => {
  for (const patch of [
    { ImageDescription: '' },
    { ImageDescription: fields.ImageDescription.replace('30.', '31.') },
    { Restrictions: 'personality rights' },
    { Attribution: 'Особое указание авторства' },
    { Permission: 'Только по запросу' },
    { Artist: '' },
    { LicenseUrl: 'https://example.com' },
    { LicenseShortName: 'Public domain' },
  ])
    assert.ok(check(patch).skip);
  for (const patch of [{ lost: true }, { kind: 'Монументы' }, { reg: '' }])
    assert.ok(check({}, { ...o, ...patch }).skip);
});
test('Предупреждения на странице файла блокируют автоматическую загрузку', () => {
  for (const tag of [
    'NoFoP-Russia',
    'non-free content',
    'No permission since',
    'Copyvio',
    'Delete',
    'Disputed',
  ])
    assert.ok(check({}, o, '{{' + tag + '}}').skip, tag);
});
test('Старый номер из шаблона и название из связанной статьи подтверждают объект', () => {
  const object = {
    ...o,
    id: '3600106000',
    title: 'Купеческий дом с лавкой',
    wiki: 'Дом купца (Бобров)',
  };
  const description = 'Дом купца, Бобров, ул. Кирова, 30';
  const template = '{{Cultural Heritage Russia|3600106000}}';
  const run = (text, desc = description, extra = {}) =>
    check({ ImageDescription: desc, ...extra }, object, text);
  assert.ok(run(template).item);
  assert.ok(run('{{Cultural_heritage_Russia|1=361410064300005}}').item);
  assert.ok(run(template, description, { Restrictions: 'restricted' }).skip);
  assert.ok(run(template, description.replace('30', '31')).skip);
  assert.ok(run(template, description.replace('30', '30/1')).skip);
  assert.ok(run(template, description.replace('Дом купца', 'Дом соседей')).skip);
  assert.ok(run('<!--' + template + '-->').skip);
  assert.ok(run(template + '{{Cultural Heritage Russia|3600107000}}').skip);
  assert.ok(run('{{Cultural Heritage Russia|3600090000}}', description + ' ' + object.reg).skip);
});
