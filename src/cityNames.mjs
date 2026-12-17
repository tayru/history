const first = 'https://www.heraldicum.ru/russia/rename.htm';
const second = 'https://www.heraldicum.ru/russia/rename1.htm';
const dictionary =
  'https://vtoraya-literatura.com/pdf/kazak_entsiklopedichesky_slovar_russkoj_literatury_s_1917_goda_1988__ocr.pdf#page=18';
// Names of settlements, never a claim about a building's address at construction.
const rows = [
  [
    '66',
    'Первоуральск',
    'Васильево-Шайтанский',
    'посёлок в начале XX века',
    'https://prvduma.ru/history.html',
  ],
  [
    '26',
    'Невинномысск',
    'Невинномысская',
    'станица до 1939 года',
    'https://www.nevchronograph.ru/history/brief_historical_sketch/4',
  ],
  [
    '18',
    'Воткинск',
    'Воткинский завод',
    'посёлок до 1926 года',
    'https://unatlib.ru/images/izdania/nauchnye_trudy/NBUR-95_SM_2013.pdf#page=31',
  ],
  [
    '03',
    'Кяхта',
    'Троицкосавск',
    'исторический городской центр до 1934 года',
    'https://docs.historyrussia.org/ru/nodes/353322',
  ],
  [
    '61',
    'Аксай',
    'Аксайская',
    'станица до 1957 года',
    'https://gorod-aksay.ru/tinybrowser/2025/18/2025_04_13_ngp_aksayskogo_gorodskogo_poseleniya.pdf#page=63',
  ],
  ['66', 'Нижний Тагил', 'Нижнетагильский завод', 'начало XX века', 'https://ntgia.ru/post/587/'],
  [
    '33',
    'Гусь-Хрустальный',
    'Гусь',
    'фабричный посёлок до 1900 года',
    'https://gusadmin.ru/city/history.php?special_version=Y',
  ],
  [
    '37',
    'Фурманов',
    'Середа',
    'до 1941 года',
    'https://www.furmanov.su/furmanovskiy-rayon/kratkiy-istoricheskiy-ocherk.php',
  ],
  [
    '40',
    'Киров',
    'Песочня',
    'начало XX века',
    'https://eparhia-kaluga.ru/kaluzhskaja-eparhija/prihody/kirovskiy/1736-kaluzhskaja-eparhija-kirovskij-rajon-svedenija.html',
  ],
  [
    '43',
    'Советск',
    'Кукарка',
    'начало XX века',
    'https://komanda-k.ru/россия/советский-район-кировской-области',
  ],
  [
    '66',
    'Краснотурьинск',
    'Турьинские Рудники',
    'начало XX века',
    'https://xn--80aah0car.xn--p1ai/wp-content/uploads/2023/12/KZD2023_.pdf#page=135',
  ],
  [
    '39',
    'Багратионовск',
    'Прёйсиш-Эйлау',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Балтийск',
    'Пиллау',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Гвардейск',
    'Тапиау',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Гурьевск',
    'Нойхаузен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Краснознаменск',
    'Лазденен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Ладушкин',
    'Людвигсорт',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Мамоново',
    'Хайлигенбайль',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Нестеров',
    'Шталлупёнен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Озёрск',
    'Даркемен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Пионерский',
    'Нойкурен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Полесск',
    'Лабиау',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Правдинск',
    'Фридланд',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Приморск',
    'Фишхаузен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Светлый',
    'Циммербуде',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '39',
    'Славск',
    'Хайнрихсвальде',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Топонимия_Калининградской_области',
  ],
  [
    '63',
    'Тольятти',
    'Ставрополь',
    'до 1964 года',
    'https://tlt.ru/city/istoricheskaya-spravka-tolyatti-nikogda-ne-byl-stavropolem-na-volge/1958443/',
  ],
  ['67', 'Гагарин', 'Гжатск', 'до 1968 года', 'https://ru.wikipedia.org/wiki/Гагарин_(город)'],
  ['37', 'Иваново', 'Иваново-Вознесенск', 'до 1932 года', 'https://ru.wikipedia.org/wiki/Иваново'],
  ['47', 'Кингисепп', 'Ямбург', 'до 1922 года', 'https://ru.wikipedia.org/wiki/Кингисепп'],
  [
    '73',
    'Димитровград',
    'Мелекесс',
    'до 1972 года',
    'https://ru.wikipedia.org/wiki/Димитровград_(Россия)',
  ],
  [
    '34',
    'Серафимович',
    'Усть-Медведицкая',
    'до 1933 года',
    'https://ru.wikipedia.org/wiki/Серафимович_(город)',
  ],
  ['71', 'Плавск', 'Сергиевское', 'до 1926 года', 'https://ru.wikipedia.org/wiki/Плавск'],
  [
    '75',
    'Петровск-Забайкальский',
    'Петровский Завод',
    'до 1926 года',
    'https://ru.wikipedia.org/wiki/Петровск-Забайкальский',
  ],
  [
    '53',
    'Великий Новгород',
    'Новгород',
    'до 1999 года',
    'https://ru.wikipedia.org/wiki/Великий_Новгород',
  ],
  ['64', 'Маркс', 'Екатериненштадт', 'до 1915 года', 'https://ru.wikipedia.org/wiki/Маркс_(город)'],
  ['10', 'Сортавала', 'Сердоболь', 'начало XX века', 'https://ru.wikipedia.org/wiki/Сортавала'],
  [
    '66',
    'Каменск-Уральский',
    'Каменский Завод',
    'до 1935 года',
    'https://ru.wikipedia.org/wiki/Каменск-Уральский',
  ],
  [
    '64',
    'Красноармейск',
    'Бальцер',
    'до 1942 года',
    'https://ru.wikipedia.org/wiki/Красноармейск_(Саратовская_область)',
  ],
  ['18', 'Ижевск', 'Ижевский завод', 'до 1918 года', 'https://ru.wikipedia.org/wiki/Ижевск'],
  [
    '26',
    'Новоалександровск',
    'Новоалександровская',
    'до 1971 года',
    'https://ru.wikipedia.org/wiki/Новоалександровск',
  ],
  [
    '34',
    'Краснослободск',
    'Букатин',
    'до 1923 года',
    'https://ru.wikipedia.org/wiki/Краснослободск_(Волгоградская_область)',
  ],
  [
    '39',
    'Калининград',
    'Кёнигсберг',
    'Восточная Пруссия · до 1946 года',
    'https://ru.wikipedia.org/wiki/Калининград',
  ],
  [
    '39',
    'Гусев',
    'Гумбиннен',
    'Восточная Пруссия · до 1946 года',
    'https://ru.wikipedia.org/wiki/Гусев_(город)',
  ],
  [
    '39',
    'Черняховск',
    'Инстербург',
    'Восточная Пруссия · до 1946 года',
    'https://ru.wikipedia.org/wiki/Черняховск',
  ],
  [
    '39',
    'Советск',
    'Тильзит',
    'Восточная Пруссия · до 1946 года',
    'https://ru.wikipedia.org/wiki/Советск_(Калининградская_область)',
  ],
  [
    '39',
    'Светлогорск',
    'Раушен',
    'Восточная Пруссия · начало XX века',
    'https://ru.wikipedia.org/wiki/Светлогорск_(Калининградская_область)',
  ],
  [
    '39',
    'Зеленоградск',
    'Кранц',
    'Восточная Пруссия · до 1947 года',
    'https://ru.wikipedia.org/wiki/Зеленоградск',
  ],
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
// The registry sometimes omits the federal city. Only infer it for
// unambiguous inner districts, never the municipal towns on the outskirts.
export function cityAddress(region, address) {
  if (
    region === '78' &&
    /^\s*(?:Центральный|Адмиралтейский|Петроградский|Василеостровский|Калининский|Выборгский|Московский|Невский|Фрунзенский|Красногвардейский|Кировский)\s+район\s*[,;]/i.test(
      address
    ) &&
    !/санкт[- ]петербург/i.test(address)
  )
    return 'Санкт-Петербург, ' + address;
  return address || '';
}
const settlements = new Map([
  [
    '33/мстера',
    {
      district: 'вязниковский район',
      kind: 'поселок',
      city: 'Мстёра',
      former: 'Богоявленская слобода',
      period: 'историческое название слободы',
      url: 'https://www.pravenc.ru/text/2564270.html?mode=reader&reader=1',
    },
  ],
  [
    '72/ембаево',
    {
      district: 'тюменский район',
      kind: 'село',
      city: 'Ембаево',
      former: 'Ембаевские Юрты',
      period: 'историческое название села',
      url: 'https://www.yurga72.ru/279209.html',
    },
  ],
]);
export function cityName(region, address, pt) {
  let result;
  for (const raw of cityAddress(region, address).split(/[,;]/)) {
    const part = key(raw).replace(/ г\.о\.$/, '');
    if (region === '33' || region === '72') {
      const match = part.match(/^(поселок |пос\.\s*|п\.\s*|село |с\.\s*)(.+)$/);
      if (match) {
        const place = settlements.get(region + '/' + match[2]);
        if (
          place &&
          place.kind === (match[1].startsWith('п') ? 'поселок' : 'село') &&
          address.split(/[,;]/).some((fragment) => key(fragment) === place.district)
        )
          result = place;
        else return;
        continue;
      }
    }
    if (/^(?:ул\.|улица |проспект |площадь |пер\.|переулок |дом |д\.\s*\d)/.test(part)) break;
    if (
      /^(?:пос\.|поселок |пгт\.? |село |с\.\s*[^0-9]|деревня |дер\. |д\.\s*[а-я]|станица |хутор )/.test(
        part
      )
    )
      return;
    const city = part.replace(/^(?:г\.\s*|город |г )/, '').replace(/ г\.?$/, '');
    const entry = index.get(region + '/' + city);
    if (entry) result = entry;
    else if (
      city !== part ||
      (result?.city === 'Санкт-Петербург' &&
        /^(?:петергоф|павловск|кронштадт|сестрорецк|колпино|красное село)$/.test(city))
    )
      result = undefined;
  }
  // Кяхта includes both the trading settlement and the former town of Троицкосавск.
  // Limit the name to the northern historic centre. https://www.consultant.ru/document/cons_doc_LAW_422997/d6aa86838d3e698cac332ff3bfe9cb80522530bd/
  if (
    result?.city === 'Кяхта' &&
    !(pt?.[1] >= 50.35 && pt[1] <= 50.365 && pt[0] >= 106.44 && pt[0] <= 106.46)
  )
    return;

  return result;
}
