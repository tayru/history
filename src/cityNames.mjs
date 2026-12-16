const first = 'https://www.heraldicum.ru/russia/rename.htm';
const second = 'https://www.heraldicum.ru/russia/rename1.htm';
const dictionary =
  'https://vtoraya-literatura.com/pdf/kazak_entsiklopedichesky_slovar_russkoj_literatury_s_1917_goda_1988__ocr.pdf#page=18';
// Names of settlements, never a claim about a building's address at construction.
const rows = [
  ['43', 'Киров', 'Вятка', '1780–1934', first],
  ['73', 'Ульяновск', 'Симбирск', 'до 1924 года', second],
  ['34', 'Волгоград', 'Царицын', 'до 1925 года', second],
  ['23', 'Краснодар', 'Екатеринодар', 'до 1920 года', dictionary],
  ['78', 'Санкт-Петербург', 'Петроград', '1914–1924', second],
  ['78', 'Пушкин', 'Царское Село', 'до революции', second],
  ['78', 'Ломоносов', 'Ораниенбаум', '1780–1948', second],
  ['78', 'Зеленогорск', 'Терийоки', 'до 1948 года', second],
  [
    '54',
    'Новосибирск',
    'Ново-Николаевск',
    'до 1926 года',
    'https://novo-sibirsk.ru/dep/info/news/42388/',
  ],
  ['54', 'Куйбышев', 'Каинск', 'до 1935 года', first],
  ['50', 'Истра', 'Воскресенск', 'до 1930 года', first],
  ['50', 'Ногинск', 'Богородск', 'до 1930 года', first],
  ['61', 'Шахты', 'Александровск-Грушевский', '1881–1920', first],
  ['68', 'Мичуринск', 'Козлов', 'до 1932 года', first],
  ['12', 'Йошкар-Ола', 'Царевококшайск', 'до 1919 года', second],
  [
    '03',
    'Улан-Удэ',
    'Верхнеудинск',
    'до 1934 года',
    'https://gbu-garb.ru/assets/files/Ветер%20истории.pdf#page=59',
  ],
  ['05', 'Махачкала', 'Петровск-Порт', 'до революции', second],
  ['05', 'Буйнакск', 'Темир-Хан-Шура', 'до 1922 года', second],
  ['11', 'Сыктывкар', 'Усть-Сысольск', 'до 1930 года', second],
  ['25', 'Уссурийск', 'Никольск-Уссурийский', 'до 1935 года', second],
  ['58', 'Белинский', 'Чембар', 'до 1948 года', second],
  ['67', 'Демидов', 'Поречье', 'до 1918 года', second],
  ['89', 'Салехард', 'Обдорск', 'до 1933 года', second],
  ['66', 'Серов', 'Надеждинск', 'до 1939 года', second],
  ['64', 'Пугачёв', 'Николаевск', 'до 1918 года', second],
  [
    '64',
    'Энгельс',
    'Покровск',
    '1914–1931',
    'https://gorod-engels.ru/images/priloj_sovet/2023/pasp_2022.pdf#page=3',
  ],
  [
    '76',
    'Тутаев',
    'Романов-Борисоглебск',
    'до 1918 года',
    'https://tutaev.city/pages/history-city.html',
  ],
  ['48', 'Чаплыгин', 'Раненбург', 'до 1948 года', 'https://geo.1sept.ru/view_article.php?ID=200103404'],
  ['42', 'Новокузнецк', 'Кузнецк', 'до революции', first],
  ['26', 'Будённовск', 'Святой Крест', 'до революции', second],
];
const key = (s) =>
  s.toLowerCase().replaceAll('ё', 'е').replace(/[–‑—]/g, '-').replace(/\s+/g, ' ').trim();
const index = new Map(
  rows.map(([region, city, former, period, url]) => [
    region + '/' + key(city),
    { city, former, period, url },
  ])
);
export function cityName(region, address) {
  let result;
  for (const raw of (address || '').split(/[,;]/)) {
    const part = key(raw);
    if (/^(?:ул\.|улица |проспект |площадь |пер\.|переулок |дом |д\.\s*\d)/.test(part)) break;
    if (
      /^(?:пос\.|поселок |пгт\.? |село |с\.\s*[^0-9]|деревня |дер\. |д\.\s*[а-я]|станица |хутор )/.test(
        part
      )
    )
      return;
    const city = part.replace(/^(?:г\.\s*|город |г )/, '');
    const entry = index.get(region + '/' + city);
    if (entry) result = entry;
    else if (
      city !== part ||
      (result?.city === 'Санкт-Петербург' &&
        /^(?:петергоф|павловск|кронштадт|сестрорецк|колпино|красное село)$/.test(city))
    )
      result = undefined;
  }
  return result;
}
