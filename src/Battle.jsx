import { sources, records } from '../docs/voronezh-front-1942-43.json';
import { useEffect, useState, useLayoutEffect, useRef } from 'react';
import { Icon, useApp } from './ui';
import { idMap, renames } from './data';
import './battle.css';
import { formerKey } from './voronezhView.mjs';

// Modern landmarks from data/history.json. They identify areas, never unit positions.
const otr = ['Отрожка', 51.7000791, 39.2690849]; // 3600083000
const mon = ['Монастырщенка', 51.6464857, 39.2372525]; // 3630014000
const shil = ['Шиловский плацдарм', 51.5579947, 39.1542408]; // 3630141000
const village = ['Старое Шилово', ...shil.slice(1)];
const tavrovo = ['Таврово', 51.5546527, 39.1917273]; // 3640088000
const maslovka = ['Масловка', 51.5569724, 39.2390764]; // 3630192000
const chiz = ['Чижовка', 51.6419918, 39.178791]; // 3630234000
const cher = ['Чернавский мост', 51.66778, 39.225];
const dam = ['Вогрэсовская дамба', 51.634, 39.22256];
const pridacha = ['Придача', 51.67376, 39.25126, true]; // 3632373000
const podgornoe = ['Подгорное ≈', 51.7327629, 39.1503274, true]; // 3630247000
const malyshevo = ['Малышево', 51.56, 39.06, true];
const north = {
  shi: ['СХИ', 51.7136288, 39.2261159], // 3610013000
  bridges: ['Отроженские мосты', 51.7239611, 39.252702], // 3630183000
  park: ['Городской парк', 51.6987293, 39.2179942], // 3600019000
  hospital: ['Ротонда', 51.6937218, 39.2089498], // 3600529000
  station: ['Воронеж-1', 51.68009, 39.20605],
};
// Gazetteer reference, not a reconstruction of the village footprint.
const trush = ['Трушкино ≈', 51.554444, 39.137222, true];
// OSM node 2912553415, neighbourhood only. Not a wartime landing site.
const peschanka = ['Песчанка ≈', 51.61152, 39.22791, true];
const landmarks = {
  // Modern reference points for the 232nd division diary. The source gives
  // relative positions only. Stublische is a former village on AMS NM 37-2.
  stublische: ['Стублище ≈', 51.825, 39.209, true],
  aidarovo: ['Айдарово ≈', 51.906525, 39.291, true], // OSM 667327412
  khvoshchevatka: ['Хвощеватка ≈', 51.8715419, 39.1276051, true], // OSM 1349401674
  mokhovatka: ['Моховатка ≈', 51.870213, 39.176521, true], // OSM 1412094919
  medovka: ['Медовка ≈', 51.843913, 39.1430979, true], // OSM 1349401657
  kuleshovka: ['Кулешовка ≈', 51.928261, 39.177219, true], // OSM 1349401653
  // Modern settlements on the regional overview, not the extent of wartime positions.
  golyDon: ['хутор Голый ≈', 49.99528, 40.32694, true], // GeoNames 808960, CC BY 4.0
  dubovikovka: ['Дубовиковка ≈', 50.018517, 40.304897, true], // OSM 1377098411
  verkhnyMamon: ['Верхний Мамон ≈', 50.1677646, 40.3966104, true], // OSM 336141049
  krasnoOre: ['Красно-Ореховое ≈', 50.057, 40.415, true], // AMS NM 37-6
  derezovka: ['Дерезовка ≈', 50.0803546, 40.3027148, true], // OSM 356772184
  khlebny: ['Хлебный ≈', 49.675, 40.7025, true], // GeoNames 809254
  krinitsa: ['Криница ≈', 49.714333, 40.609505, true], // OSM 1375079856
  krasnogorovka: ['Красногоровка ≈', 49.923687, 40.762043, true], // OSM 1375079853
  abrosimovo: ['Абросимово ≈', 49.890598, 40.895569, true], // OSM 1375079804
  monastyrshchina: ['Монастырщина ≈', 49.8349521, 40.9216303, true], // OSM 356772361
  medovo: ['Мёдово ≈', 49.74725, 40.706364, true], // OSM 1375079879
  karazeevo: ['Каразеево ≈', 49.703617, 40.778351, true], // OSM 1375079847
  osetrovka: ['Осетровка ≈', 50.1470135, 40.4698162, true], // OSM 332366806
  gaduchye: ['Гадючье ≈', 50.025242, 40.453739, true], // OSM 1377098495, сейчас Свобода
  filonovo: ['Филоново ≈', 50.038231, 40.483757, true], // OSM 1377098506
  pisarevka: ['Писаревка ≈', 49.882465, 40.180565, true], // OSM 356772357
  tverdo: ['Твердохлебовка ≈', 49.938656, 40.343704, true], // OSM 1376415785
  taly: ['Талы ≈', 49.859657, 40.084141, true], // OSM 1279311192
  boguchar: ['Богучар ≈', 49.9324498, 40.5544754, true], // OSM 392895245
  dyadin: ['Дядин ≈', 49.82975, 40.5259832, true], // OSM 392895196
  dyachenkovo: ['Дьяченково ≈', 49.906155, 40.602116, true], // OSM 1103543746
  shurinovka: ['Шуриновка ≈', 49.7349192, 40.3924623, true], // OSM 1103543744
  radchenskoe: ['Радченское ≈', 49.806732, 40.5053896, true], // OSM 332369110
  rudaevka: ['Рудаевка ≈', 49.77174, 40.102249, true], // OSM 1279268076
  novayaKalitva: ['Новая Калитва ≈', 50.0783046, 40.0124974, true], // OSM 928039671
  titchikha: ['Титчиха ≈', 51.17417, 39.26389, true],
  storozhevoe: ['Сторожевое Первое ≈', 51.211334, 39.176373, true], // OSM 336140821
  selyavnoe: ['Селявное ≈', 51.145397, 39.229824, true], // OSM 766911861, not the village by Liski
  uryv: ['Урыв-Покровка ≈', 51.111645, 39.159122, true], // OSM 336140730
  boldyrevka: ['Болдыревка ≈', 51.128941, 39.053635, true], // OSM 706794509
  devitsaDon: ['Девица ≈', 51.078678, 39.118038, true], // OSM 336140740, Острогожский район
  mastyugino: ['Мастюгино ≈', 51.197311, 39.039089, true], // OSM 706794507
  soldatskoe: ['Солдатское ≈', 51.045818, 38.97086, true], // OSM 703601859
  maslovLog: ['Маслов Лог ≈', 51.3088792, 39.1185779, true], // OSM 1102289304
  yablochnoe: ['Яблочное ≈', 51.298431, 39.006821, true], // OSM 336140684
  skoritskoe: ['Скорицкое ≈', 51.144951, 38.809788, true], // OSM 1580986369
  fabritskoe: ['Фабрицкое ≈', 51.097939, 38.789494, true], // OSM 1580986384
  komsomolets: ['Комсомолец ≈', 51.059082, 38.674664, true], // OSM 1459066057
  kostenki: ['Костёнки ≈', 51.3944754, 39.0469482, true], // OSM 336140638
  rossoshka: ['Россошка ≈', 51.3329608, 38.9100278, true], // OSM 1149603339
  korotoyak: ['Коротояк ≈', 50.9882268, 39.1887106, true], // OSM 336140843
  petropavlovkaOst: ['Петропавловка ≈', 51.006504, 39.199032, true], // OSM 683782684, Острогожский район
  arkhangelskoeDon: ['Архангельское ≈', 51.2685323, 39.1433705, true], // OSM 1102289303
  parnichny: ['Парничный ≈', 51.387099, 38.8096123, true], // OSM 1161435984
  pereryvny: ['Перерывный ≈', 51.3881226, 38.8535004, true], // OSM 1584906422
  prokudino: ['Прокудино ≈', 51.378, 38.9, true], // GeoNames 504862, former hamlet
  kochetovka: ['Кочетовка ≈', 51.3516679, 38.7956136, true], // OSM 336140621
  semidesyatnoe: ['Семидесятное ≈', 51.3435174, 38.7329499, true], // OSM 336140683
  nizhnyayaVeduga: ['Нижняя Ведуга ≈', 51.7403444, 38.657369, true], // OSM 336140510
  gremyache: ['Гремячье ≈', 51.465691, 39.00668, true], // OSM 1161435466
  istobnoe: ['Истобное ≈', 51.262657, 38.66032, true], // OSM 336140721
  bobrov: ['Бобров ≈', 51.0968, 40.03078, true], // OSM 336140738
  novopostoyalovka: ['Новопостояловка ≈', 50.335276, 39.4641291, true], // OSM 1354632941
  evdakovoStation: ['Евдаково ≈', 50.7095328, 39.432558, true], // OSM 1468409456, station in Kamenka
  davydovka: ['Давыдовка ≈', 51.159374, 39.422359, true], // OSM 336140771
  korshevo: ['Коршево ≈', 51.186672, 40.113739, true], // OSM 336140775
  upperIkorets: ['Верхний Икорец ≈', 51.184303, 39.796062, true], // OSM 332360131
  pochepskoe: ['Почепское ≈', 51.194241, 39.487, true], // OSM 336140712
  dmitrievkaLiski: ['Дмитриевка ≈', 51.198452, 39.466885, true], // OSM 881229358
  tresorukovo: ['Тресоруково ≈', 51.212605, 39.510715, true], // OSM 881232663
  dobrino: ['Добрино ≈', 51.228863, 39.527287, true], // OSM 881231972
  kantemirovka: ['Кантемировка ≈', 49.702282, 39.854115, true], // OSM 356772395
  pukhovo: ['Пухово ≈', 50.857166, 39.425659, true], // OSM 489795975
  rossosh: ['Россошь ≈', 50.198344, 39.563048, true], // OSM 4697594038
  shramovka: ['Шрамовка ≈', 49.9214, 39.5647, true], // https://vor.2rus.org/shramovka/karta/
  kopyonkina: ['пос. Копёнкина ≈', 50.0517, 39.5531, true], // https://vor.2rus.org/kopenkina/karta/
  rossoshKalitva: ['Чёрная Калитва ≈', 50.185974, 39.547917, true], // Stop 1, modern memorial route
  rossoshCamp: ['Братская могила № 552', 50.211733, 39.559685], // 3632666000, not the camp perimeter
  krasnyPakhar: ['Красный Пахарь ≈', 50.154, 39.666, true], // AMS NM 37-5, former hamlet
  rossoshSchool: ['Школа № 3 ≈', 50.199035, 39.543625, true], // OSM 2016355522
  rossoshDriving: ['Автошкола ≈', 50.1944202, 39.5451084, true], // OSM 1775778582
  rossoshSquare: ['Октябрьская площадь ≈', 50.199413, 39.538634, true], // OSM 51837357
  rossoshHQ: ['Октябрьская площадь, 20', 50.200321, 39.538763], // 3600000688, OSM 189482354
  rossoshBell: ['Колокольня', 50.19845, 39.5386], // 3600399000
  rossoshRail: ['Вокзал', 50.183871, 39.60238], // 3600000568
  rossoshRiver: ['Сухая Россошь ≈', 50.1988054, 39.5507103, true], // OSM 303978516, river only
  rossoshFebruary: ['Февральская улица ≈', 50.190273, 39.563149, true], // OSM 51573600
  ostrogozhsk: ['Острогожск ≈', 50.864902, 39.077244, true], // OSM 336140811
  zhivotinnoe: ['Новоживотинное ≈', 51.8882025, 39.1700668, true], // 476588321
  chertovitsy: ['Чертовицы ≈', 51.816055, 39.268291, true], // 531712870
  novopodkletnoe: ['Новоподклетное ≈', 51.774387, 39.12788, true], // 764753190
  yamnoe: ['Ямное ≈', 51.7910458, 39.144724, true], // 476874270
  gubarevo: ['Губарёво ≈', 51.7645251, 39.0361541, true], // 336140497
  gvozdevka: ['Русская Гвоздёвка ≈', 51.810932, 39.073257, true], // 336140481
  // Distinct settlements on AMS NM 37-2, approximate centres only.
  blagoveshchenka: ['Благовещенка ≈', 51.807, 39.086, true],
  panskaya: ['Панская Гвоздёвка ≈', 51.830, 39.096, true],
  veduga: ['Устье Ведуги ≈', 51.7817759, 39.0788161, true], // OSM ways 314463090 / 188188227
  ...north, peschanka, village, tavrovo, trush, chiz, dam, cher, maslovka, pridacha, podgornoe, malyshevo,
  // The village on the Don and the railway stop are distinct from the lost settlement.
  oldSemiluki: ['Старые Семилуки ≈', 51.7325, 39.055, true],
  semilukiStation: ['Ст. Семилуки ≈', 51.6814, 39.03399, true],
  // Settlement markers on AMS NM 37-2, not landing points or defensive lines.
  semilukiMouth: ['Семилуки ≈', 51.5338836, 39.1171016, true],
  yakovlevka: ['Яковлевка ≈', 51.5381, 39.15845, true],
  kremenchug: ['Кременчуг ≈', 51.472, 39.109, true],
  // Modern bus stop (sources.grovePoint) and memorial 3630195000 in the village.
  figurnaya: ['Роща Фигурная ≈', 51.68959, 39.122814, true],
  podkletnoe: ['Подклетное ≈', 51.7085298, 39.0744987, true],
};
// Match the historical settlement, not a town with the same name or an exact
// coordinate. Gazetteers differ slightly in where they place Trushkino.
const formerAnchors = new Map([
  [landmarks.golyDon, ['Богучарский', 'хутор Голый']],
  [landmarks.krasnoOre, ['Верхнемамонский', 'хутор Красно-Ореховое']],
  [landmarks.prokudino, ['Хохольский', 'хутор Прокудино']],
  [landmarks.khlebny, ['Богучарский', 'хутор Хлебный']],
  [landmarks.krasnyPakhar, ['Россошанский', 'хутор Красный Пахарь']],
  [landmarks.stublische, ['Семилукский', 'деревня Стублище']],
  [landmarks.semilukiMouth, ['Воронеж', 'посёлок Семилуки']],
  [landmarks.yakovlevka, ['Воронеж', 'Яковлевка']],
  [landmarks.kremenchug, ['Новоусманский', 'село Кременчуг']],
  [trush, ['Воронеж', 'деревня Трушкино']],
]);
const months = {
  '07': ['июл', 'июля'], '08': ['авг', 'августа'], '09': ['сен', 'сентября'],
  '10': ['окт', 'октября'], '11': ['ноя', 'ноября'], '12': ['дек', 'декабря'],
  '01': ['янв', 'января'],
};
function reportLink(r) {
  const date = r.reportDate || r.date;
  const month = months[date.slice(5, 7)][1];
  // The published heading for 26 July omits the year.
  const suffix = date === '1942-07-26' ? '' : ' ' + date.slice(0, 4) + ' г';
  return sources[r.source] + '#:~:text=' + encodeURIComponent('На 08 ч 00 мин ' + Number(date.slice(-2)) + ' ' + month + suffix);
}
const episodes = records.filter(r => r.landmarks).map(r => {
  const day = Number(r.date.slice(-2));
  const [short, month] = months[r.date.slice(5, 7)];
  const report = r.source.endsWith('Reports') && !r.reportDate;
  return {
    key: r.key || r.date,
    day: day + ' ' + short,
    time: r.time || (report ? 'Сводка' : undefined),
    hour: report ? 8 : r.hour ?? (Number(r.time?.split(':')[0]) || 0),
    date: r.dateLabel || day + ' ' + month + ' ' + r.date.slice(0, 4) + (report ? ' · сводка к 08:00' : '') + (r.time ? ' · ' + r.time : ''),
    regional: r.regional,
    closeUp: r.closeUp,
    town: r.town,
    highlight: r.highlight,
    title: r.type,
    text: r.note,
    points: r.landmarks.map(name => landmarks[name]),
    legend: r.legend,
    frame: r.frame ?? (r.landmarks.length === 1 && r.landmarks[0] === 'figurnaya'
      ? [-20100, -8400, -10400, 200] : undefined),
    streets: r.streets,
    uncertain: r.uncertain,
    river: r.river || r.date === '1942-08-18',
    eastward: r.eastward,
    related: r.key === '1942-12-17-pisar' ? [sources.division195, 'Другая дата в истории 195-й дивизии']
      : r.landmarks.includes('dubovikovka') ? [sources.saturnPod, 'Другая датировка · «Подъём»']
      : r.landmarks.includes('krasnoOre') ? [sources.divisionHill, 'Поиски высоты · с. 47']
      : r.source === 'sharipov21' ? [sources.moskalenko13, 'К. С. Москаленко · глава 13']
      : r.landmarks.includes('titchikha') ? ['https://ru.wikipedia.org/wiki/Титчиха_(хутор)', 'Ориентир · хутор Титчиха']
      : r.landmarks.includes('rossoshBell') ? [sources.rossoshBell, 'История колокольни']
      : r.landmarks.includes('gaduchye') ? [sources.gaduchye, 'Гадючье и Свобода']
      : r.landmarks.includes('derezovka') ? [sources.prokatov, 'Областной каталог · другая датировка']
      : r.landmarks.includes('rossoshCamp') ? [sources.rossoshGraves, 'Захоронение № 552']
      : r.landmarks.includes('krasnyPakhar') ? [sources.rossoshMemoir, '«Подъём», № 6, 2015']
      : r.landmarks.includes('oldSemiluki') ? [sources.oldSemiluki, 'Село Семилуки']
      : r.landmarks.includes('semilukiStation') ? [sources.semilukiStation, 'Современная платформа']
      : r.key === '1942-08-12' ? [sources.army60, 'Е. А. Шендриков · 60-я армия']
      : r.landmarks.includes('figurnaya') ? [sources.grovePoint, 'Современный ориентир']
      : r.landmarks.some(k => ['semilukiMouth', 'kremenchug', 'blagoveshchenka', 'panskaya'].includes(k))
        ? [sources.estuarySheet, 'Ориентиры на карте 1953 года']
      : r.landmarks.includes('peschanka') ? ['https://www.openstreetmap.org/node/2912553415', 'Ориентир Песчанка']
      : r.river ? [sources.river, 'План 1910 года']
      : r.landmarks.includes('trush') ? [sources.trushkino, 'Ориентир Трушкино'] : undefined,
    source: report || r.reportDate
      ? reportLink(r)
      : sources[r.source] + (r.anchor ? '#:~:text=' + encodeURIComponent(r.anchor) : r.source === 'july6' ? '#page=63' : ''),
    citation: r.locator,
    place: r.landmarks.includes('shi') && !r.landmarks.includes('hospital') ? ['3610013000', 'Здания СХИ'] : undefined,
  };
});
const centreFrame = [-2200, 3400, -1200, 3900];
// Point indices follow each episode's landmarks. Rings mark events, never areas of control.
const distanceNote = 'Дуга показывает примерное расстояние от колокольни старого Шилова. Её ширина условна. Это не линия фронта.';
const winterStudy = 'https://history.milportal.ru/wp-content/uploads/2024/03/ВИЖ-№-4-2024.pdf#page=34';
const daily = id => 'https://moe-online.ru/pro/pomnim/article/' + id;
const islandView = { island: true, river: true, frame: [2600, 4150, 3850, 5400], related: [sources.river, 'План 1910 года'] };
const januaryWest = 'https://hisnet.ru/PressRelease/PressReleaseShow?id=768023';
// Modern reference points only. Station 59630 and the settlement memorial (3630198000).
const westApproaches = [['Станция Подклетное', 51.685627, 39.05967, true], ['Посёлок 1 Мая', 51.6548666, 39.0865982, true]];
// Modern industrial and railway landmarks. Neither is a gun position.
const armoredTrains = {
  source: 'https://www.litres.ru/book/maksim-kolomiec/bronepoezda-v-bou-1941-1945-stalnye-kreposti-krasnoy-armii-5009759/',
  citation: 'М. Коломиец · Бронепоезда в бою, раздел о 44-м дивизионе',
};
const januaryChronicle = day => 'https://proza.ru/2025/05/05/467#:~:text=' + encodeURIComponent(day + ' января 1943 г.,');
const januaryDiary = day => ({ source: januaryChronicle(day), citation: 'Дневник А. П. Ламаша · ' + day + ' января в хронике' });
const cityAssault = {
  source: januaryChronicle(24), citation: 'В. Антонов · хроника 24 января',
  day: '24 янв', hour: 23, legend: 'Пунктиром показаны современные улицы, упомянутые в хронике. Точный путь подразделений неизвестен.',
};
const chronicle1942 = date => 'https://proza.ru/2025/05/05/467#:~:text=' + encodeURIComponent(date + ' 1942 г.');
const winterChronicle = date => chronicle1942(date + ' декабря');
const somovoStation = ['Станция Сомово', 51.736827, 39.348788, true]; // Справочник станций, ЕСР 59020.
const petrovsky = ['Петровский сквер', 51.6738293, 39.2117125];
const otrozhkaStation = ['Станция Отрожка', 51.728042, 39.266665, true]; // Справочник станций, ЕСР 59000.
const trainMemoirs = 'https://militera.lib.ru/memo/0/pdf/russian/sb_kreposti-na-kolyosah.pdf';
const repairPlant = ['Завод имени Тельмана', 51.7231, 39.2745, true]; // ВГТУ, ЖКХ № 4 (19), 2021.
const plantLocation = ['https://zhkh.cchgeu.ru/wp-content/uploads/2021/12/ВГТУ-ЖКХ-419-2021.pdf#page=61', 'Координаты завода · ВГТУ'];
const actions = {
  '1942-07-19-korotoyak': { link: [0,1], counterattack: true, note: 'Синяя стрелка показывает переброску подкреплений к Петропавловке. Где переправлялись через Дон, неизвестно.' },
  '1942-08-08-storozhevoe': { link: [1,0], counterattack: true, note: 'Синяя стрелка показывает направление контратак от южной окраины Архангельского. Точный путь не установлен.' },
  '1942-09-11-storozhevoe-don': { link: [0,2], counterattack: true, note: 'Синяя стрелка показывает направление атаки к Титчихе. Точный маршрут и рубеж остановки неизвестны.' },
  '1942-09-12-storozhevoe-don': { link: [0,2], counterattack: true, note: 'Синяя стрелка показывает направление атаки к Титчихе. Точный маршрут и рубеж остановки неизвестны.' },
  '1942-09-14-storozhevoe-don': { link: [0,1], counterattack: true, note: 'Синяя стрелка показывает направление атаки к Титчихе. Точный маршрут и рубеж остановки неизвестны.' },
  '1942-07-10-korotoyak': { clash: [1], note: 'Район боя у Петропавловки Острогожского района. Границы леса 1942 года не восстановлены.' },
  '1943-01-19-rossoshka': { link: [0,1], secondaryLink: [0,2], note: 'Красные стрелки показывают направления к Кочетовке и Прокудину. Рубеж остановки неизвестен.' },
  '1943-01-20-counter': { link: [1,0], counterattack: true, note: 'Синяя стрелка обозначает контратаки со стороны Прокудина. Точный путь не установлен.' },
  '1943-01-23-flanks': { clash: [0], note: 'Показан район боя за Кочетовку. Линия обороны неизвестна.' },
  '1943-01-25-prokudino': { clash: [0], note: 'Кольцо обозначает район боя у исчезнувшего хутора. Прокудино тогда ещё не взяли.' },
  '1943-01-25-two': { clash: [0,1], note: 'Кольца обозначают районы боёв. Место мельницы неизвестно.' },
  '1943-01-25-tanks': { clash: [0,1], note: 'Показаны районы двух боёв. Точные маршруты танков неизвестны.' },
  '1942-09-19-don': { blue: [0], note: 'Синий круг обозначает один из исходных районов контратаки. Точное направление на местности неизвестно.' },
  '1942-10-11': { red: [0, 1], note: 'Красным показаны два села первого района обороны по плану. Места орудий неизвестны.' },
  '1942-10-11-south': { red: [0, 1], note: 'Красным отмечены сёла третьего района по плану. Данных о готовности укреплений нет.' },
  '1942-10-11-centre': { red: [0], note: 'Красным отмечена Медовка в плане обороны. Второй ориентир пока не установлен.' },
  '1942-12-16-positions': { blue: [0, 1, 2], note: 'Синим отмечены три района немецкой обороны по журналу 232-й дивизии. Границы позиций неизвестны.' },
  '1942-11-15': { blue: [0, 1], note: 'Синим показаны два из названных в журнале районов обстрела. Позиции батарей неизвестны.' },
  '1942-07-14-podgornoe': { red: [0], note: 'Красным отмечено занятое утром Подгорное. Подклетное служит ориентиром.' },
  '1942-07-28-north': { clash: [0,1], note: 'Два цвета обозначают районы боёв. Роща показана по современной остановке.' },
  '1942-08-11-park': { clash: [0,1], note: 'Два цвета обозначают районы боёв. Больничный городок отмечен по Ротонде.' },
  '1942-08-21': { clash: [0], note: 'Бой в районе Чижовки. Точный участок атаки неизвестен.' },
  '1942-07-07-grove': { blue: [0], note: 'Синий круг — район, занятый немецкими частями. Ориентир — современная остановка.' },
  '1942-08-12': { red: [0,1], note: 'Красным отмечены занятые советскими частями районы. Село показано по мемориалу на Арбатской, роща — по остановке.' },
  '1942-08-14': { clash: [0,1], note: 'Два цвета обозначают районы боёв. Время смены позиций в роще неизвестно.' },
  '1942-08-15-grove': { blue: [0], clash: [1], note: 'Синим показано оставленное советскими войсками село. Два цвета — район атаки на рощу.' },
  '1942-12-10': { blue: [0], note: 'Синий круг обозначает район обстрела. Расположение командного пункта и миномётов неизвестно.' },
  '1943-01-25-may': { clash: [1], note: 'Кольцо обозначает район боя. Мемориал в центре посёлка служит ориентиром, положение траншей неизвестно.' },
  '1942-11-20': { blue: [0], note: 'Синий круг обозначает исход боя. Место склада и границы позиций неизвестны.' },
  '1942-11-21': { clash: [0], note: 'Два цвета обозначают бой за остров. После контратаки он остался у немецких войск.' },
  '1942-11-22': { red: [0], link: [0,1], note: 'Стрелка показывает направление с острова на склон. Точное место переправы и границы плацдарма неизвестны.' },
  '1942-10-17': { clash: [0], note: 'На Чижовке показан район боя. Точное положение укреплений неизвестно.' },
  '1942-07-13-forest': { range: [0, 1, 45], note: distanceNote },
  '1942-07-29': { range: [0, 2, 0], note: distanceNote },
  '1942-07-30': { range: [1, 2, 45], note: distanceNote },
  '1942-07-12-order': { link: [0,1], note: 'Стрелка показывает замысел командования. Кольца — примерные ориентиры, не позиции войск.' },
  '1942-08-10': { blue: [0,1,2], note: 'Синим отмечены ориентиры немецкой обороны. Положение Трушкина приблизительное.' },
  '1942-08-18': { clash: [1], note: 'Кольцо обозначает район боя на Чижовке. Дамба показана для ориентира.' },
  '1942-08-25': { clash: [0] },
  '1942-08-28': { clash: [0] },
  '1942-08-29': { clash: [0] },
  '1942-09-01': { clash: [0] },
  '1942-09-04': { clash: [0], blue: [1], note: 'У Чижовки шёл бой. Синим отмечено Шилово, откуда противник атаковал на другом участке.' },
  '1942-09-22': { clash: [0] },
  '1942-09-22-school': { clash: [0], note: 'Показан район боя на Чижовке. Какая школа упомянута в хронике, установить не удалось.' },
  '1942-09-27': { blue: [0], red: [1], note: 'Синий круг относится только к южной части Подклетного, красный — к переправе у Малышева. Границы позиций неизвестны.' },
  '1942-07-08': { blue: [0,1], red: [2], note: 'Синим отмечены районы сосредоточения немецких частей, красным — защищённая переправа.' },
  '1942-07-10': { red: [0,1], note: 'Красным отмечены занятые советскими войсками ориентиры.' },
  '1942-07-11': { crossing: 'west', note: 'Направление переправы условное. Таврово — ориентир. Время начала в источниках различается.' },
  '1942-07-13': { crossing: 'east', note: 'Пунктир — отход к восточному берегу. Место переправы неизвестно.' },
  '1942-07-14': { crossing: 'west', note: 'Направление к западному берегу условное. Точное место высадки неизвестно.' },
  '1942-07-15-shilovo': { crossing: 'east', note: 'Пунктир — направление отхода. Трушкино показано приблизительно.' },
  '1942-07-15': { red: [0], note: 'Красное кольцо — прорыв в больничный комплекс. Ротонда служит ориентиром.' },
  '1942-07-17': { clash: [0] },
  '1942-07-18': { red: [0,1] },
  '1942-07-19': { blue: [0,1] },
  '1942-07-20': { clash: [0,1] },
  '1942-07-21': { clash: [0,1] },
  '1943-01-25-station': { link: [0,1] },
  '1943-01-25-square': { link: [0,2], clash: [1] },
  '1943-01-25-theatre': { clash: [0] },
};
// Relative positions read from the museum sheets. Never project these onto map coordinates.
const division195 = [
  ['1942-07-12', '12 июл', '12 июля', 'К исходу дня у северной окраины',
    'На схеме к приказу № 02 различаются донесения на 20 часов и положение к концу дня. Итоговые отметки находятся южнее учхоза, севернее больницы.',
    'https://museum-vrn.ru/files/tild3834-3735-4363-b065-303032346334_11453-1-11-01.jpg', 'M30 58l30 -7 M100 49h47 M158 47h38 M218 52h24'],
  ['1942-07-14-north', '14 июл', '14 июля · к вечеру', '195-я дивизия выходит к городу',
    'Впереди показаны 604-й и 573-й стрелковые полки. Стрелки на юг к железной дороге обозначают направление удара. Достижение станций этим листом не подтверждается.',
    'https://museum-vrn.ru/files/tild3834-3262-4134-b861-656431376464_11453-1-11-03.jpg', 'M62 65q17 8 37 4 M108 74q23 5 64 2'],
  ['1942-08-07-north', '7 авг', '7 августа · север города', 'Оборона северной окраины',
    'На схеме обороны 604-й полк расположен западнее 573-го. Передовые позиции идут вдоль городской застройки, южнее учхоза. Больница и станция Воронеж-1 показаны южнее позиций.',
    'https://museum-vrn.ru/files/tild3635-3436-4035-b062-373837636336_11453-1-11-07.jpg', 'M28 56Q48 68 90 61L116 78Q140 85 174 76'],
].map(([key, day, date, title, text, source, sketch]) => ({
  key, day, date: date.replace(' ·', ' 1942 ·') + (date.includes(' ·') ? '' : ' 1942'),
  time: '195-я сд', title, text, source, sketch,
  points: [north.hospital, north.station],
  legend: 'На карте — современные ориентиры. Красным на схеме — позиции 195-й дивизии без масштаба.',
  citation: 'Штабная схема',
  related: ['https://museum-vrn.ru/muzej/novosti/rassekrechennye-dokumenty-minoborony-rf-shemy-boevyh-dejstvij-195-j-strelkovoj-divizii-za-iyul-avgust-1942-goda/', 'Краеведческий музей'],
}));

// A card describes a landmark, not evidence that a specific unit fought inside it.
function landmarkCard(item) {
  if (item.place) return item.place;
  if (item.key === '1942-12-19-rail') return ['3600000584', 'Танк у станции Кантемировка'];
  const points = item.points || [];
  if (points.includes(landmarks.soldatskoe)) return ['3600389000', 'Церковь в Солдатском'];
  if (points.includes(landmarks.fabritskoe)) return ['3632107000', 'Казанская церковь в Фабрицком'];
  if (points.includes(landmarks.rossoshBell)) return ['3600399000', 'Церковь-колокольня'];
  if (points.includes(landmarks.rossoshRail)) return ['3600000568', 'Вокзал Россоши'];
  if (points.includes(landmarks.zhivotinnoe)) return ['3610053002', 'Усадьба Веневитиновых'];
  if (points.includes(landmarks.gubarevo)) return ['3631170000', 'Братская могила в Губарёве'];
  if (points.includes(north.hospital)) return ['3600529000', 'Ротонда'];
  if (points.includes(village) || points.includes(shil)) return ['3630141000', 'Колокольня в Шилове'];
}

export const battleDays = [
  ...division195,
  {
    key: '1942-07-12-order', day: '12 июл', time: 'План',
    date: '12 июля 1942 · план операции',
    title: 'Задача левого фланга 60-й армии',
    text: '10 июля командующий отдал приказ № 03. Утром 12 июля левый фланг должен был ударить на юг через Подгорное к Малышеву и к вечеру 13 июля выйти на восточный берег Дона.',
    points: [podgornoe, malyshevo],
    source: 'https://www.gramota.net/article/hss20141357/pdf#page=4',
    citation: 'Е. А. Шендриков, с. 208',
  },
  ...episodes,
  {
    key: '1942-08-22', day: '22 авг', date: '22 августа 1942',
    title: 'Командный пункт у СХИ',
    text: 'Капитан В. В. Семенников отметил в дневнике два командных пункта 121-й стрелковой дивизии. Основной находился у сельскохозяйственного института, запасной — в посёлке Рыбачьем.',
    points: [north.shi], place: ['3610013000', 'Здания СХИ'],
    legend: 'Метка обозначает институт. В каком корпусе размещался штаб, неизвестно.',
    source: 'https://proza.ru/2025/05/05/467#:~:text=' + encodeURIComponent('22 августа — КП дивизии'),
    citation: 'Дневник В. В. Семенникова · 22 августа',
  },
  {
    key: '1942-08-30-plant', day: '30 авг', time: 'Завод', date: '30 августа 1942 · заводы',
    title: 'Под огнём на левом берегу',
    text: 'В сводке Сохина среди целей регулярных обстрелов названы завод синтетического каучука СК-2, электростанция ВОГРЭС и вагоноремонтный завод имени Тельмана.',
    points: [repairPlant], related: plantLocation,
    legend: 'На карте отмечен завод имени Тельмана. Дата относится к сводке.',
    source: chronicle1942('30 августа'), citation: 'Сводка Сохина в хронике · 30 августа',
  },
  {
    key: '1942-08-31-rail', day: '31 авг', time: 'Пути', date: '31 августа 1942 · Отрожка',
    title: 'Станция и дорога на Рамонь',
    text: 'По записи капитана Семенникова, немецкие войска обстреляли район станции Отрожка и дорогу из Отрожки в Рамонь.',
    points: [otrozhkaStation], legend: 'Метка обозначает станцию. Участок дороги в дневнике не назван.',
    source: 'https://proza.ru/2025/05/05/467#:~:text=' + encodeURIComponent('31 августа — Противник обстрелял дорогу'),
    citation: 'Дневник В. В. Семенникова · 31 августа',
    related: ['https://www.alta.ru/railway/station/59000/', 'Станция Отрожка'],
  },
  {
    key: '1942-09-22-school', day: '22 сен', time: 'Школа', date: '22 сентября 1942 · школа',
    title: 'Оборона школы на Чижовке',
    text: 'По хронике В. Антонова, танкисты 111-й танковой бригады обороняли школу на Чижовском плацдарме. За три часа немецкие части атаковали её четыре раза.',
    points: [chiz],
    source: chronicle1942('22 сентября'), citation: 'Хроника В. Антонова · 22 сентября',
  },
  {
    key: '1942-09-27', day: '27 сен', date: '27 сентября 1942',
    title: 'Подклетное и переправа у Малышева',
    text: 'По сообщению секретаря горкома Сохина, немецкие войска заняли южную часть Подклетного. Переправу у Малышева удерживали советские части.',
    points: [landmarks.podkletnoe, malyshevo],
    legend: 'Отмечены сёла. Граница в Подклетном и место переправы не установлены.',
    source: chronicle1942('27 сентября'), citation: 'Хроника В. Антонова · 27 сентября',
  },
  {
    key: '1942-12-17', day: '17 дек', date: '17 декабря 1942',
    title: 'Эшелон у станции Воронеж-II',
    text: 'Капитан Сидякин записал, что разведчики 121-й дивизии заметили приближение немецкого эшелона. По нему открыла огонь артиллерия. В тот же день в сторону СХИ имитировали движение транспорта.',
    points: [['Воронеж-II', 51.671906, 39.176219, true], north.shi],
    legend: 'Ориентиры — станция Воронеж-Курский и институт. Позиции батарей неизвестны.',
    source: winterChronicle(17), citation: 'Запись капитана Сидякина · 17 декабря',
    related: ['https://railwayz.info/photolines/station/11724', 'Станция Воронеж-Курский'],
  },
  {
    key: '1943-01-02', day: '2 янв', date: '2 января 1943',
    title: 'Что удалось спасти в цехах',
    text: 'Ещё до освобождения города рабочие завода имени Тельмана обходили цеха. Всё, что могло пригодиться для восстановления предприятия, собирали в кладовых.',
    points: [repairPlant], ...januaryDiary(2), related: plantLocation,
  },
  {
    key: '1942-07-06',
    day: '6 июл',
    time: 'Вечер',
    hour: 19,
    date: '6 июля 1942 · вечер',
    title: 'Обстрел Чернавского моста',
    text: 'Вечером немецкие миномёты открыли огонь с Вогрэсовской дамбы. Защитники моста ответили огнём. В тот же вечер мост взорвали.',
    points: [dam, cher],
    fire: true,
    river: true,
    legend: 'Стрелка показывает общее направление обстрела между современными ориентирами.',
    source: sources.july6 + '#page=62',
    citation: 'Воронежский вестник архивиста, с. 62',
    related: [sources.bridgePhoto, 'Фото моста, 1943'],
  },
  {
    key: '1942-07-07',
    day: '7 июл',
    date: '7 июля 1942',
    title: 'Старое Шилово',
    text: 'Немецкие части заняли село Шилово. С высокого берега им открывался обзор на левобережье от Масловки до Таврова.',
    points: [village, tavrovo, maslovka],
    legend: 'Село отмечено по колокольне Митрофановской церкви. Водохранилища в 1942 году ещё не было.',
    source: sources.shilovo,
    citation: 'TV Губерния',
  },
  {
    key: '1942-07-08',
    day: '8 июл',
    date: '8 июля 1942',
    title: 'Бои за переправы',
    river: true,
    text: 'Немецкие части сосредоточились у Вогрэсовского моста и станции Воронеж-1. Бойцы 125-го полка НКВД не дали им выйти к железнодорожным мостам у Отрожки.',
    points: [dam, north.station, north.bridges],
    source: sources.july8,
    citation: 'Областной краеведческий музей',
  },
  {
    key: '1942-07-11',
    day: '11 июл',
    date: '11 июля 1942',
    title: 'Переправа у Шилова',
    text: 'Полки 206-й стрелковой дивизии начали переправляться через Воронеж. Их целью были Шилово и Трушкино. Под огнём на западном берегу удалось закрепиться лишь небольшой группе.',
    points: [village, tavrovo],
    legend: 'Таврово показано для ориентира. Источники расходятся во времени начала переправы.',
    source: sources.division206,
    citation: 'История 206-й стрелковой дивизии',
    related: [sources.shilovo, 'Другая датировка'],
  },
  {
    key: '1942-07-13',
    day: '13 июл',
    date: '13 июля 1942',
    title: 'Бой за западный берег',
    text: 'Утром уцелевшие бойцы батальона 737-го полка вернулись на восточный берег. Батальон 748-го полка переправился на западный берег, но после тяжёлых потерь тоже отступил.',
    points: [village, tavrovo],
    legend: 'Таврово показано для ориентира. Места высадки батальонов неизвестны.',
    source: sources.division206,
    citation: 'История 206-й стрелковой дивизии',
  },
  {
    key: '1942-08-07',
    day: '7 авг',
    date: '7 августа 1942',
    title: 'Оборона левого берега',
    text: '6-я стрелковая дивизия держала восточный берег от Отрожки до моста у Монастырщенки. Южнее оборону занимали 100-я и 206-я дивизии.',
    points: [otr, cher, mon],
    sector: true,
    legend:
      'Красным отмечен участок обороны 6-й дивизии.',
    related: [sources.river, 'План 1910 года'],
    source: sources.aug + '#page=166',
    citation: 'Вестник архивиста, табл. 1',
  },
  {
    key: '1942-08-10',
    day: '10 авг',
    date: '10 августа 1942',
    title: 'Участки немецкой обороны',
    river: true,
    text: '57-я пехотная дивизия обороняла северо-восточную окраину города и дамбу. Южнее стояла 323-я дивизия. В её полосе находились Шилово, Трушкино и Малышево.',
    points: [trush, village, dam],
    legend: 'Пунктирное кольцо — примерное положение деревни Трушкино.',
    related: ['https://wwii.germandocsinrussia.org/ru/nodes/13335-akte-231-unterlagen-der-ia-abteilung-der-2-ungarischen-armee-karte-der-lage-der-verb-nde-und-einheiten-der-2-ungarischen-armee-im-raum-voronesch-stand-19-8-1942-m-1-300-000', 'Карта 2-й венгерской армии · 1:300 000'],
    source: sources.aug + '#page=167',
    citation: 'Воронежский вестник архивиста, табл. 2',
  },
  {
    key: '1942-09-15-start',
    day: '15 сен',
    time: 'Утро',
    date: '15 сентября 1942 · до атаки',
    title: 'Плацдарм у дамбы',
    front: 'start',
    streets: [['Вогрэсовская дамба', 2250, 10880]],
    text: 'Перед наступлением советские части удерживали небольшой участок правого берега у Вогрэсовской дамбы и восточной окраины Чижовки.',
    legend: 'Цвет показывает сторону фронта. Границы занятой территории неизвестны.',
    source: sources.bridgehead,
    citation: 'Д. А. Панин · исходный плацдарм',
  },
  {
    key: '1942-09-15',
    front: 'advance', previous: 'start', previousTime: '15 сен · утро',
    time: 'Вечер',
    day: '15 сен',
    date: '15 сентября 1942 · к вечеру',
    title: 'Штурм Чижовки',
    text: 'В 06:35 войска перешли в атаку. К вечеру 6-я стрелковая дивизия вышла к улице Льва Толстого и Сажневу переулку. Сегодня это Гродненская улица.',
    streets: [
      ['ул. Льва Толстого', 848, 6768],
      ['Гродненская улица', -2214, 7216],
    ],
    legend: 'Стрелка — направление наступления. Синяя линия условно показывает противостоящую сторону.',
    related: [sources.gro, 'История переулка'],
    source: sources.chiz,
    citation: 'Чижовская операция, с. 171',
  },
  {
    key: '1942-09-16',
    front: 'counter', previous: 'advance', previousTime: '15 сен · вечер',
    time: 'Утро',
    legend: 'Синяя стрелка — контратака. Красная пунктирная — отход 6-й дивизии. Точные позиции неизвестны.',
    day: '16 сен',
    date: '16 сентября 1942 · утро',
    title: 'Контратаки на Чижовке',
    text: 'Утром немецкие части перешли в контратаку. 6-я дивизия отступила к южным участкам улиц Веры Фигнер и Одоевского.',
    streets: [
      ['ул. Веры Фигнер', 1379, 9390],
      ['ул. Одоевского', -1010, 10735],
    ],
    source: sources.chiz,
    citation: 'Чижовская операция, с. 171',
  },
  {
    key: '1942-09-16-evening', hour: 19, day: '16 сен', time: 'Вечер',
    date: '16 сентября 1942 · к вечеру',
    title: 'Бой за пятиэтажную школу',
    text: 'К вечеру советские части заняли школу на северо-западной окраине Чижовки и вышли к юго-западной окраине посёлка при психиатрической больнице.',
    points: [chiz], frame: [-5500, 3500, 6000, 11900],
    legend: 'Отмечен район Чижовки. Точное место школы не установлено.',
    source: sources.bridgehead, citation: 'Д. А. Панин · 16 сентября',
  },
  {
    key: '1942-09-17',
    day: '17 сен',
    date: '17 сентября 1942',
    title: 'В бой вступает ополчение',
    text: 'На Чижовке вступил в бой сводный отряд воронежских ополченцев. На пересечении улицы Веры Фигнер и Невского переулка погиб комиссар отряда Даниил Куцыгин.',
    streets: [
      ['ул. Веры Фигнер', 910, 7457],
      ['Невский переулок', 1379, 9390],
    ],
    legend: 'Кольцом отмечено современное пересечение улиц.',
    crossing: [1379, 9390],
    source: sources.militia,
    citation: '«МОЁ!» · Хроника 17 сентября',
  },
  {
    key: '1942-09-18',
    day: '18 сен',
    date: '18 сентября 1942',
    title: 'К северу от школы',
    uncertain: true,
    text: 'Части 40-й армии вышли к Чеховской и Чапаевской улицам севернее пятиэтажной школы. В тот же день они перерезали дорогу из Воронежа в Малышево.',
    streets: [
      ['ул. Чехова', -1721, 11198],
      ['ул. Чапаева', -2740, 8064],
    ],
    legend: 'Современные улицы выделены предположительно. Место школы уточняется.',
    source: sources.chiz,
    citation: 'Чижовская операция, с. 171',
  },
  {
    key: '1942-09-21', day: '21 сен', date: '21 сентября 1942',
    title: 'Немецкие подкрепления',
    text: 'К Чижовскому плацдарму перебросили части 22-й танковой дивизии. Из района Малышева прибыли батальон 591-го пехотного полка и сапёры.',
    points: [malyshevo, chiz],
    legend: 'Отмечены районы отправления и боёв. Путь подразделений неизвестен.',
    source: sources.bridgehead, citation: 'Д. А. Панин · 21 сентября',
  },
  {
    key: '1942-09-30',
    day: '30 сен',
    date: '30 сентября 1942',
    title: 'Итоги сентябрьских боёв',
    text: 'К концу сентября Чижовский плацдарм расширился и соединился с Шиловским. Бои за отдельные позиции продолжались. Точный день соединения неизвестен.',
    points: [chiz, shil],
    source: sources.sep + '#page=6',
    citation: 'Е. А. Шендриков, с. 198',
  },
  {
    key: '1942-10-03',
    day: '3–4 окт',
    date: '3–4 октября 1942',
    title: 'Рубеж на улице Некрасова',
    text: '6-я стрелковая дивизия вышла к перекрёсткам Некрасова с Клубной и Веры Фигнер. Рубеж продолжался на восток.',
    section: true,
    legend: 'Пунктир проходит по современной улице между двумя ориентирами. Положение окопов неизвестно.',
    source: sources.october,
    citation: 'Д. А. Панин, с. 172',
  },
  {
    key: '1942-10-05', day: '5 окт', date: '5 октября 1942',
    title: '40-я армия переходит к обороне',
    text: 'В боях 3–4 октября 206-я дивизия продвинулась до ста метров и заняла несколько домов южнее посёлка при психиатрической больнице. На следующий день соединения 40-й армии перешли к обороне. В тот же день Гитлер приказал готовить Воронеж к зимней обороне.',
    related: [winterStudy, 'Военно-исторический журнал · № 4, 2024'],
    points: [chiz], frame: [-5500, 3500, 6000, 11900],
    legend: 'Показан район плацдарма. Адреса занятых домов неизвестны.',
    source: sources.bridgehead, citation: 'Д. А. Панин · итоги операции',
  },
  {
    key: '1942-10-16', day: '16 окт', date: '16 октября 1942',
    title: 'Единое командование обороной города',
    text: 'Оборону Воронежа возглавил командующий 60-й армией Иван Черняховский. Ему подчинили части 40-й армии на левом берегу и на Чижовке, в том числе 100-ю и 206-ю стрелковые дивизии.',
    points: [chiz, mon], legend: 'Монастырщенка обозначает левый берег. Границы участков дивизий не установлены.',
    source: daily(213), citation: '«МОЁ!» · 16 октября',
  },
  {
    key: '1942-10-17', day: '17 окт', date: '17 октября 1942',
    title: 'Бои за Чижовские высоты',
    text: 'На Чижовке советские части пытались расширить плацдарм. Комиссар батальона 14-й танковой бригады вспоминал, как бойцы отвоёвывали отдельные дома и уничтожали немецкие дзоты и блиндажи.',
    points: [chiz], frame: [-5500, 3500, 6000, 11900],
    legend: 'Воспоминания относятся к периоду боёв. Положение укреплений неизвестно.',
    source: daily(214), citation: '«МОЁ!» · 17 октября',
  },
  {
    key: '1942-10-28', day: '28 окт', date: '28 октября 1942',
    title: 'Слёт снайперов на Лысой горе',
    text: 'На Лысой горе собрались снайперы Воронежского фронта. Начальник политотдела К. П. Исаев подвёл итоги боёв. О своём опыте рассказал Иван Абдулов из 849-го стрелкового полка.',
    points: [['Лысая гора', 51.7392011, 39.2217064, true]], // 3610003000
    legend: 'Показан район Лысой горы. Где именно проходил слёт, неизвестно.',
    source: daily(227), citation: '«МОЁ!» · 28 октября',
  },
  {
    key: '1942-11-02', day: '2 ноя', date: '2 ноября 1942',
    title: 'Оборона у городского парка',
    text: 'В конце октября и начале ноября снайпер Шевцов действовал у улицы Ленина и в парке имени Кагановича. 2 ноября генерал Зыков вручил ему орден Красной Звезды.',
    points: [north.park], legend: 'Метка обозначает парк. Место награждения неизвестно.',
    source: daily(232), citation: '«МОЁ!» · 2 ноября',
    related: ['https://riavrn.ru/upload/iblock/8f1/8f1debab6931ef047647b8669196c8bd.pdf#page=36', 'История парка'],
  },
  {
    key: '1942-11-07', day: '7 ноя', date: '7–15 ноября 1942',
    title: 'Бронепоезда против дзотов',
    text: '7, 11, 13 и 15 ноября бронепоезда 44-го отдельного дивизиона шесть раз обстреляли немецкие позиции в Воронеже. По данным Максима Коломийца, дивизион разрушил два дзота и подавил огонь четырёх батарей.',
    points: [], frame: [-5500, 11500, -13800, 11900],
    legend: 'Обзор города. Участки обстрела в источнике не названы.',
    ...armoredTrains,
  },
  {
    key: '1942-11-19', day: '19 ноя', date: '19 ноября 1942',
    title: 'Патрулирование от Отрожки',
    text: '44-й дивизион бронепоездов перешёл в подчинение 60-й армии. На участке между Отрожкой и посёлком Молотов бронепоезд подавил огонь миномётной батареи и разрушил дзот.',
    points: [otrozhkaStation], legend: 'Дата относится к смене командования. Показана станция, точное место и день боя неизвестны.',
    ...armoredTrains, related: ['https://www.alta.ru/railway/station/59000/', 'Станция Отрожка'],
  },
  {
    key: '1942-11-20', day: '20 ноя', date: '20 ноября 1942',
    title: 'Бой за Петровский остров',
    text: 'В старом адмиралтейском складе на острове держало оборону боевое охранение 454-го стрелкового полка. Под натиском немецких войск бойцы отступили на левый берег Воронежа.',
    ...islandView,
    source: daily(251), citation: '«МОЁ!» · 20 ноября',
  },
  {
    ...islandView,
    key: '1942-11-21', day: '21 ноя', date: '21 ноября 1942',
    title: 'Ночной бой за цейхгауз',
    text: 'Ночью автоматчики 454-го полка выбили немецких солдат из здания бывшего склада и вернули остров. Вскоре немецкие части контратаковали и снова заняли его.',
    source: daily(252), citation: '«МОЁ!» · 21 ноября',
  },
  {
    ...islandView, rightBank: true,
    key: '1942-11-22', day: '22 ноя', date: '22 ноября 1942',
    title: 'Плацдарм напротив острова',
    text: 'Утром бойцы учебного батальона и 3-го батальона 472-го полка отбили остров. Преследуя противника, они перешли реку и заняли траншеи на правобережном склоне. Здесь появился ещё один плацдарм 100-й стрелковой дивизии.',
    source: daily(253), citation: '«МОЁ!» · 22 ноября',
  },
  {
    key: '1942-12-10', day: '10 дек', date: '10 декабря 1942',
    title: 'Миномётный обстрел у СХИ',
    text: 'По хронике В. Антонова, днём на северном участке обороны немецкие тяжёлые миномёты обстреляли корпуса сельскохозяйственного института, рощу «Звезда» и командный пункт 121-й стрелковой дивизии.',
    points: [north.shi], place: ['3610013000', 'Здания СХИ'],
    source: winterChronicle(10), citation: 'Хроника Воронежского фронта · 10 декабря',
  },
  {
    key: '1942-12-14', day: '14 дек', date: '14 декабря 1942',
    place: ['3610013000', 'Здания СХИ'],
    title: 'Лыжники между Отрожкой и СХИ',
    text: 'Сто лыжников 177-го запасного учебного батальона прошли из Отрожки к сельскохозяйственному институту. Командование хотело создать у противника впечатление переброски войск.',
    points: [otr, north.shi], legend: 'Известны только начало и конец перехода.',
    source: daily(276), citation: '«МОЁ!» · 14 декабря',
  },
  {
    key: '1942-12-25', day: '25 дек', date: '25 декабря 1942',
    title: 'Бронепоезд в Отрожке',
    text: 'В записи за 25 декабря описано, как бронепоезд днём подходил к ограде вагоноремонтного завода имени Тельмана. Экипаж ждал темноты, а ночью открывал огонь по немецким позициям.',
    points: [repairPlant], legend: 'Метка обозначает завод. На каком пути стоял бронепоезд, неизвестно.',
    source: winterChronicle(25), citation: 'Хроника Воронежского фронта · 25 декабря',
    related: plantLocation,
  },
  {
    key: '1942-12-26', day: '26 дек', date: '26 декабря 1942',
    title: 'Танки из ремонтных цехов',
    text: 'На левом берегу рабочие завода имени Тельмана ремонтировали повреждённые танки. По сообщению хроники за 26 декабря, машины из цехов сразу отправляли на передовую.',
    points: [repairPlant], legend: 'Показан завод. Конкретный цех и маршрут машин неизвестны.',
    source: winterChronicle(26), citation: 'Хроника Воронежского фронта · 26 декабря',
    related: ['https://orioncentr.ru/wp-content/uploads/documents/met/Maloizvestnye_stranicy_izvestno_voiny.pdf#page=25', 'О работе заводчан'],
  },
  {
    key: '1942-12-31', day: '31 дек', date: '31 декабря 1942 · новогодняя ночь',
    title: 'Полночь у станционных путей',
    text: 'Парторг завода имени Тельмана А. П. Ламаш записал в дневнике, что Новый год встретили под залп бронепоезда «Котовский». К тому времени, когда немецкие орудия открыли ответный огонь, состав уже ушёл.',
    points: [repairPlant], legend: 'Метка обозначает завод, где работал автор дневника. Место стоянки бронепоезда неизвестно.',
    source: winterChronicle(31), citation: 'Дневник А. П. Ламаша · запись в хронике',
  },
  {
    key: '1943-01-01', day: '1 янв', date: '1 января 1943',
    title: 'Новый год на Чижовке',
    text: 'На Чижовском плацдарме оставались части 100-й стрелковой дивизии. По хронике В. Антонова, 1 января здесь вёл огонь снайпер дивизии, младший сержант Семён Ролдугин.',
    points: [chiz], frame: [-5500, 3500, 6000, 11900],
    legend: 'Метка обозначает район боёв. Позиция снайпера неизвестна.',
    source: 'https://proza.ru/2025/05/05/467#:~:text=' + encodeURIComponent('Первый день Нового 1943 года'),
    citation: 'В. Антонов · хроника 1 января',
  },
  {
    key: '1943-01-03', day: '3 янв', date: '3 января 1943',
    title: 'Поезд под обстрелом',
    text: 'А. П. Ламаш описал, как поезд, не успевший пройти Воронеж ночью, попал под огонь. Немецкая артиллерия перенесла огонь вперёд по ходу состава. Несмотря на попадания в вагоны, машинист продолжал вести поезд.',
    points: [repairPlant], legend: 'Отмечен завод, где работал автор дневника. Место обстрела поезда неизвестно.',
    ...januaryDiary(3), related: plantLocation,
  },
  {
    key: '1943-01-04', day: '4 янв', date: '4 января 1943',
    title: 'Две станции для бронепоездов',
    text: 'По воспоминаниям участника боёв, «Котовский» занял позицию на станции Сомово, а «Щорс» — в Отрожке. Экипажи переселились из вагонов в соседние дома. Составы стали чаще выходить на огневые налёты.',
    points: [otrozhkaStation, somovoStation],
    legend: 'Отмечены современные станции. Номера путей и позиции орудий неизвестны.',
    source: trainMemoirs + '#page=98', citation: '«Крепости на колёсах», с. 97',
    related: ['https://www.alta.ru/railway/station/59020/', 'Станция Сомово'],
  },
  {
    key: '1943-01-04-plant', day: '4 янв', time: 'Завод', date: '4 января 1943 · завод',
    title: 'План восстановления завода',
    text: 'На завод имени Тельмана приехала комиссия Наркомата путей сообщения. После осмотра предприятия её участники наметили работы, к которым можно было приступить после освобождения города.',
    points: [repairPlant], related: plantLocation,
    source: januaryChronicle(4), citation: 'Хроника В. Антонова · 4 января',
  },
  {
    key: '1943-01-08', day: '8 янв', date: '8 января 1943',
    title: 'Обстрел Сомовской ветки',
    text: 'В дневнике А. П. Ламаша за этот день упомянут немецкий самолёт-корректировщик над железной дорогой у Сомова. Артиллерия обстреливала пути, по которым Воронеж поддерживал связь с Москвой.',
    points: [somovoStation], legend: 'Станция служит ориентиром. Участок пути под обстрелом неизвестен.',
    ...januaryDiary(8), related: ['https://www.alta.ru/railway/station/59020/', 'Станция Сомово'],
  },
  {
    key: '1943-01-11', day: '11 янв', time: 'Дон', date: '11 января 1943',
    title: 'Перед наступлением на Дону',
    text: 'Южнее Воронежа сапёры 40-й армии готовили переправы и проходы в заграждениях. По воспоминаниям К. С. Москаленко, на Сторожевском плацдарме они обнаружили до 34 тысяч мин.',
    regional: true, points: [landmarks.storozhevoe],
    legend: 'Сторожевое Первое показано для ориентира. Точные места переправ и минных полей неизвестны.',
    source: daily(305), citation: '«МОЁ!» · 11 января',
  },
  {
    key: '1943-01-11-plant', day: '11 янв', time: 'Завод', date: '11 января 1943 · Отрожка',
    title: 'Под огнём на левом берегу',
    text: 'А. П. Ламаш, работавший на заводе имени Тельмана, записал, что немецкие войска обстреливали предприятие. Над крышами цехов он видел советские самолёты.',
    points: [repairPlant], legend: 'Отмечен завод. Какие именно корпуса попали под огонь, неизвестно.',
    ...januaryDiary(11), related: plantLocation,
  },
  {
    key: '1943-01-13', day: '13 янв', date: '13 января 1943',
    title: 'Канонада у Чижовки и Подгорного',
    text: 'С левого берега А. П. Ламаш слышал артиллерийскую подготовку за Чижовкой и стрельбу у села Подгорного. В дневнике он связывал её с наступлением на флангах города.',
    points: [chiz, ['Подгорное', 51.73078, 39.14519, true]], // 3630194000
    legend: 'Метки обозначают районы, названные очевидцем. Позиции батарей неизвестны.',
    ...januaryDiary(13),
  },
  {
    key: '1943-01-17', day: '17 янв', date: '17 января 1943',
    title: 'Эшелоны через Отрожку',
    text: 'Через Отрожку шли поезда с военнопленными. По записи А. П. Ламаша, немецкие войска обстреливали эти составы.',
    points: [otrozhkaStation], legend: 'Метка обозначает станцию. Точное место обстрела на линии неизвестно.',
    ...januaryDiary(17), related: ['https://www.alta.ru/railway/station/59000/', 'Станция Отрожка'],
  },
  {
    key: '1943-01-18', day: '18 янв', date: '18 января 1943',
    title: 'Перестрелка через реку',
    text: 'В хронике Воронежского фронта за 18 января отмечена сильная артиллерийская перестрелка между берегами реки Воронеж.',
    points: [], frame: [-1000, 11500, -7000, 10300], river: true,
    legend: 'Показано старое русло по плану 1910 года. Места стрельбы и цели не указаны.',
    source: januaryChronicle(18), citation: 'В. Антонов · 18 января',
    related: [sources.river, 'План 1910 года'],
  },
  {
    key: '1943-01-22', day: '22 янв', date: '22 января 1943',
    title: 'Задачи 60-й армии',
    text: 'К утру соединения заняли исходные позиции. Главный удар 60-й армии планировали в обход Воронежа с юго-запада. В городских кварталах и на плацдарме предстояло действовать 121-й и 100-й стрелковым дивизиям, 8-й истребительной и 104-й стрелковой бригадам.',
    points: [north.shi, chiz], legend: 'Показаны ориентиры северного и южного участков. Исходные позиции частей не нанесены.',
    source: januaryChronicle(22), citation: 'В. Антонов · 22 января',
  },
  {
    key: '1943-01-23', day: '23 янв', date: '23 января 1943',
    title: 'Взрывы на правом берегу',
    text: 'Ночью советские наблюдатели видели пожары и слышали взрывы. При отходе немецкие части уничтожили склады, здание обкома и бывший Михайловский кадетский корпус, где размещался университет.',
    points: [north.shi, chiz], legend: 'Для ориентира показаны два плацдарма. Точки наблюдения неизвестны.',
    source: winterStudy, citation: 'Военно-исторический журнал · № 4, 2024',
  },
  {
    key: '1943-01-23-shi', hour: 19, day: '23 янв', time: 'Вечер', date: '23 января 1943 · вечер',
    title: 'Пожары в стороне от СХИ',
    text: 'По дневнику А. П. Ламаша, бои на улицах продолжались и вечером. С левого берега он видел несколько пожаров правее зданий сельскохозяйственного института.',
    points: [north.shi], place: ['3610013000', 'Здания СХИ'],
    legend: 'Институт служил ориентиром для наблюдателя. Какие здания горели, неизвестно.',
    ...januaryDiary(23),
  },
  {
    key: '1943-01-24-plan', day: '24 янв', date: '24 января 1943 · 14:15',
    time: '14:15', hour: 14, title: 'План обхода Воронежа',
    text: '100-я и 121-я стрелковые дивизии должны были обойти город с двух сторон и перекрыть отход за Дон. По данным хроники, метель задержала артподготовку до 14:15. К этому времени немецкие части уже уходили.',
    points: [north.shi, chiz], legend: 'Метки показывают районы плацдармов. Маршруты обхода не установлены.',
    source: daily(318), citation: '«МОЁ!» · 24 января',
  },
  {
    key: '1943-01-24', hour: 19,
    day: '24 янв',
    date: '24 января 1943 · вечер',
    time: 'Вечер',
    title: 'Отход немецкого гарнизона',
    text: 'С 19 часов разведка 60-й армии отмечала усиление отвода немецких частей. Ночью советские войска начали наступление с северного и южного плацдармов и с левого берега.',
    points: [['Район СХИ', 51.7129574, 39.2265987], chiz],
    legend: 'Метки обозначают районы плацдармов. Пути отхода не установлены.',
    source: sources.jan24,
    citation: 'Сражение за Воронеж, с. 150',
    related: [sources.jan24Chronicle, 'Хроника 24 января'],
  },
  {
    key: '1943-01-24-east', day: '24 янв', date: '24 января 1943 · левый берег',
    time: 'Обстрел', hour: 19, title: 'Обстрел левого берега',
    text: 'Прикрывая отход из Воронежа, немецкая артиллерия открыла огонь. Снаряды разрывались далеко за передним краем советской обороны, в том числе в Отрожке, Придаче и Масловке.',
    points: [otr, pridacha, maslovka],
    legend: 'Метки обозначают районы. Точные места попаданий и время обстрела неизвестны.',
    source: januaryWest, citation: 'Воронежско-Касторненская операция',
    related: [trainMemoirs + '#page=103', 'Обстрел у Отрожки · воспоминания, с. 102'],
  },
  {
    key: '1943-01-24-order', day: '24 янв', date: '24 января 1943 · 23:00',
    time: '23:00', hour: 23, title: 'Приказ о преследовании',
    text: 'К вечеру командование 60-й армии получило сведения об отходе противника. В 23 часа частям армии приказали начать преследование по всему фронту.',
    points: [north.shi, chiz], legend: 'Показаны плацдармы. Время относится к приказу, у каждого подразделения был свой срок выхода.',
    source: winterStudy, citation: 'Военно-исторический журнал · № 4, 2024',
  },
  {
    ...cityAssault, key: '1943-01-24-north', date: 'Ночь на 25 января 1943 · от областной больницы', time: 'Север',
    title: 'От областной больницы к городу',
    text: 'После приказа от 23 часов 121-я стрелковая дивизия наступала со стороны областной больницы. В хронике названы улицы Громова (сейчас Шишкова), Клиническая (часть нынешней улицы 45-й Стрелковой Дивизии), Плехановская и Ленина.',
    points: [north.hospital], frame: [-3400, 6100, -7800, 5500],
    highlight: ['Плехановская улица', 'ул. Ленина'],
    legend: 'Ротонда отмечает бывшую больницу. Пунктиром показаны современные Плехановская и Ленина. Точный маршрут неизвестен.',
    related: ['https://vrnplus.ru/street254', 'О Клинической улице'],
  },
  {
    ...cityAssault, key: '1943-01-24-river', date: 'Ночь на 25 января 1943 · со стороны Придачи', time: 'Река',
    title: 'По льду к правому берегу',
    text: 'В описании действий 8-й истребительной бригады упомянуты Монастырщенка и Придача. Бойцы шли по льду и поднимались по улицам Степана Разина, Помяловского, Карла Маркса, Сакко и Ванцетти и Большой Чернавской.',
    points: [mon, pridacha], river: true, frame: [-2200, 10900, -5200, 9000],
    highlight: ['ул. Степана Разина', 'ул. Помяловского', 'ул. Карла Маркса', 'ул. Сакко и Ванцетти', 'Большая Чернавская улица'],
    legend: 'Пунктиром показаны современные улицы из хроники. Русло дано по плану 1910 года. Точное место перехода неизвестно.',
    related: [sources.river, 'План 1910 года'],
  },
  {
    ...cityAssault, key: '1943-01-24-south', date: 'Ночь на 25 января 1943 · с Чижовки', time: 'Юг',
    title: 'Наступление с Чижовки',
    text: '100-я стрелковая дивизия двигалась на запад с Чижовского плацдарма. Основные направления проходили по улицам 20-летия Октября и Чапаева. Среди целей были военный городок, маслозавод, мясокомбинат и механический завод.',
    points: [chiz], frame: [-5000, 3400, 3400, 13400],
    highlight: ['ул. 20-летия Октября', 'ул. Чапаева'],
  },
  {
    key: '1943-01-25-west', day: '25 янв', date: '25 января 1943 · ночь',
    time: 'Ночь', title: 'Перехват колонн на западе',
    text: 'В ночь на 25 января передовые советские батальоны вышли к железнодорожному разъезду Подклетное и посёлку 1 Мая. Здесь они перехватили немецкие колонны, отходившие к Дону.',
    points: westApproaches, legend: 'Показаны современная станция и посёлок. Точные места перехвата неизвестны.',
    source: januaryWest, citation: 'Воронежско-Касторненская операция',
    related: ['https://www.alta.ru/railway/station/59630/', 'Станция Подклетное'],
  },
  {
    key: '1943-01-25-station',
    day: '25 янв',
    date: '25 января 1943 · около 05:00',
    time: '≈05:00',
    title: 'Выход к вокзалу',
    text: 'По воспоминаниям М. М. Джабраилова, командный пункт находился в Лесотехническом институте. Около трёх утра его подразделение направилось к вокзалу и к пяти вышло к нему.',
    points: [
      ['Лесотехнический институт', 51.7187072, 39.2209607],
      ['Воронеж-1', 51.68009, 39.20605],
    ],
    legend: 'Время указано для одного подразделения.',
    source: sources.memoir + '#page=121',
    citation: 'Воспоминания, с. 121',
    place: ['3600351000', 'Лесотехнический институт'],
  },
  {
    key: '1943-01-25-square',
    day: '25 янв',
    date: '25 января 1943 · около 5–6 утра',
    time: '5–6 ч',
    title: 'Бой у Петровского сквера',
    text: 'Пройдя Первомайский сад, бойцы вышли к Петровскому скверу. Напротив, у управления Юго-Восточной железной дороги, они встретили сопротивление.',
    points: [
      ['Первомайский сад', 51.676003, 39.211427],
      ['Управление ЮВЖД', 51.6741852, 39.2108944],
      petrovsky,
    ],
    nearbyPair: [1, 2, 'Петровский сквер и ЮВЖД'],
    highlight: ['ул. Ленина', 'ул. Коммунаров'],
    frame: [900, 4800, -3500, 300],
    legend: 'Пунктиром показаны улицы Ленина и Коммунаров, упомянутые в воспоминаниях. Точный путь неизвестен.',
    source: sources.memoir + '#page=122',
    citation: 'Воспоминания, с. 121–122',
    place: ['3630023000', 'Управление ЮВЖД'],
  },
  {
    key: '1943-01-25-may', day: '25 янв', date: '25 января 1943 · посёлок 1 Мая',
    time: '1 Мая', title: 'Бой у посёлка 1 Мая',
    text: 'К шести утра основные силы 121-й дивизии вышли к дороге на Семилуки и железной дороге на Курск. У посёлка 1 Мая бойцы 383-го полка ворвались в немецкие траншеи. С флангов их поддержали другие подразделения.',
    points: westApproaches, source: januaryWest, citation: 'Воронежско-Касторненская операция',
    related: ['https://kudab.ru/events/844988', 'Музей «Арсенал» о братской могиле № 343'],
    place: ['3630198000', 'Братская могила № 343'],
  },
  {
    key: '1943-01-25-theatre',
    day: '25 янв',
    date: '25 января 1943 · Комиссаржевская',
    time: 'Улица',
    title: 'Бой на Комиссаржевской',
    text: 'После боя у Петровского сквера подразделение Джабраилова встретило немецких солдат на Комиссаржевской. Вспоминая место стычки, он указал на кинотеатр «Юность», который построили здесь в 1963 году.',
    points: [['Сегодня — «Юность»', 51.670278, 39.205, true]],
    highlight: ['ул. Комиссаржевской'],
    frame: centreFrame,
    legend: 'Кольцо обозначает современный ориентир. Точное место боя неизвестно.',
    source: sources.memoir + '#page=122',
    citation: 'Воспоминания, с. 122',
    related: [sources.cinema, 'История кинотеатра'],
  },
  {
    key: '1943-01-25-centre',
    day: '25 янв',
    date: '25 января 1943 · центр города',
    time: 'Центр',
    title: 'От дома Никитина к площади',
    text: 'Джабраилов вспоминал, как бойцы шли по Никитинской и проспекту Революции к площади ХХ-летия Октября. У дома поэта один из солдат собирал разбросанные рукописи.',
    points: [
      ['Дом Никитина', 51.6669226, 39.2001173],
      ['Площадь Ленина', 51.6606288, 39.2000127],
    ],
    highlight: ['Никитинская улица', 'просп. Революции'],
    frame: centreFrame,
    legend: 'Пунктиром показаны современные улицы из рассказа. Точный маршрут и время неизвестны.',
    source: sources.memoir + '#page=122',
    citation: 'Воспоминания, с. 122',
    place: ['3610017000', 'Дом Никитина'],
  },
  {
    key: '1943-01-25-trenches', day: '25 янв', time: 'Окопы', date: '25 января 1943 · улица Ленина',
    title: 'Между двумя передовыми',
    text: 'Утром А. П. Ламаш прошёл от СХИ мимо городского парка. За железной дорогой он увидел окопы обеих сторон. Расстояние между ними он оценил в 70–90 метров. Выше по улице Ленина тянулось ещё несколько рядов окопов.',
    points: [north.park], frame: [1200, 6900, -8900, -1900], highlight: ['ул. Ленина'],
    legend: 'Пунктир обозначает улицу Ленина. Оценка расстояния относится к одному участку, его границы неизвестны.',
    ...januaryDiary(25),
  },
  {
    key: '1943-01-25-garden', day: '25 янв', time: 'Сквер', date: '25 января 1943 · укрепления в Петровском сквере',
    title: 'Блиндажи в Петровском сквере',
    text: 'Ламаш описал окопы и блиндажи в Петровском сквере. Памятника Петру I на месте уже не было. Поперёк проспекта Революции лежали деревья и мебель.',
    points: [petrovsky], frame: [200, 4700, -2200, 1200], highlight: ['просп. Революции'],
    legend: 'Метка обозначает сквер. Положение отдельных укреплений неизвестно.',
    ...januaryDiary(25),
  },
  {
    key: '1943-01-25-key', day: '25 янв', date: '25–27 января 1943 · улица 8 Марта',
    time: 'Ключ', title: 'Символический ключ от города',
    text: 'В одном из уцелевших домов на улице 8 Марта командир 121-й стрелковой дивизии Михаил Бушин передал символический ключ от Воронежа председателю городского комитета обороны Владимиру Тищенко.',
    // The source identifies the street but no individual house.
    points: [], highlight: ['ул. 8 Марта'], frame: [4120, 5300, -5590, -4430],
    legend: 'Номер дома неизвестен. В описании института встреча связана с днём освобождения, а в хронике В. Антонова она отнесена к 27 января.',
    related: [januaryChronicle(27), 'Версия хроники · 27 января'],
    source: 'https://voronezharts.ru/news/2025/01/25/den-osvobozhdeniya-voronezha', citation: 'Воронежский институт искусств',
  },
  {
    key: '1943-01-25-flag', hour: 12, // После полудня, только для сортировки.
    day: '25 янв',
    date: '25 января 1943 · после полудня',
    time: 'День',
    title: 'Флаг над гостиницей',
    text: 'Бойцы 121-й стрелковой дивизии подняли красный флаг на балконе гостиницы «Воронеж». В этот день Совинформбюро сообщило об освобождении Воронежа.',
    points: [['Площадь Ленина', 51.6606288, 39.2000127]],
    legend: 'Точное время окончания боёв спорно. Метка обозначает площадь.',
    source: sources.flag,
    citation: '«Коммуна»',
    related: [sources.end, 'История освобождения'],
  },
].map(episode => {
  const item = { ...episode, place: landmarkCard(episode) };
  const action = actions[item.key];
  if (!action?.range) return { ...item, action };
  return { ...item, action, frame: [-12400, -700, 27700, 36600],
    related: ['https://retromap.ru/1419648_51.557994,39.154241', 'Шилово на снимке 1964 года'] };
}).sort((a, b) => a.key.slice(0, 10).localeCompare(b.key.slice(0, 10)) || (a.hour || 0) - (b.hour || 0));

const byMonth = new Map();
const monthFormat = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' });
for (const day of battleDays) {
  const month = monthFormat.format(new Date(day.key.slice(0, 10)));
  if (!byMonth.has(month)) byMonth.set(month, []);
  byMonth.get(month).push(day);
}
const episodeOptions = [...byMonth].map(([month, days]) => (
  <optgroup key={month} label={month}>
    {days.map(day => <option key={day.key} value={day.key}>{day.day} · {day.title}</option>)}
  </optgroup>
));

export function BattleBar({ index, compare, setCompare, choose, diagram, toggleDiagram, water, setWater }) {
  const item = battleDays[index];
  const { show, go } = useApp();
  const former = (item.points || []).map(p => formerAnchors.get(p)).filter(Boolean).map(([area, name]) =>
    renames?.find(row => row.area === area && row.before === name && row.locationHint)
  ).filter(Boolean);
  const rail = useRef(null);
  const article = useRef(null);
  const [playing, setPlaying] = useState(false);
  function select(i) {
    setPlaying(false);
    choose(i);
  }
  useEffect(() => {
    if (!playing) return;
    if (index === battleDays.length - 1) {
      setPlaying(false);
      return;
    }
    const pause = () => setPlaying(false);
    const timer = setTimeout(() => choose(index + 1), 8000);
    document.addEventListener('visibilitychange', pause);
    document.addEventListener('pointerdown', pauseMap);
    document.addEventListener('wheel', pauseMap, { passive: true });
    function pauseMap(e) {
      if (e.target.closest('#mapView, .battleBar article')) pause();
    }
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', pause);
      document.removeEventListener('pointerdown', pauseMap);
      document.removeEventListener('wheel', pauseMap);
    };
  }, [playing, index, choose]);
  useLayoutEffect(() => {
    const row = rail.current;
    article.current.scrollTop = 0;
    const center = () => {
      // Allow the second line (e.g. «Петропавловка») to fit at full font size.
      const count = Math.max(1, Math.min(battleDays.length, Math.floor(row.clientWidth / 88)));
      row.style.setProperty('--visible-dates', count);
      row.scrollLeft = row.children[index].offsetLeft - (row.clientWidth - row.children[index].offsetWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(row);
    return () => observer.disconnect();
  }, [index]);
  return (
    <section id="timebar" className="battleBar" aria-label="Битва за Воронеж">
      <div className="battleDates">
        <button
          className="battlePlay"
          aria-label={playing ? 'Пауза' : 'Воспроизвести хронику'}
          title={playing ? 'Пауза' : 'Воспроизвести хронику'}
          onClick={() => {
            if (!playing && index === battleDays.length - 1) choose(0);
            setPlaying(!playing);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path fill="currentColor" d={playing ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M3 1L15 8L3 15Z'} />
          </svg>
        </button>
        <button aria-label="Предыдущая дата" disabled={!index} onClick={() => select(index - 1)}>
          <Icon name="chevron-left" />
        </button>
        <div className="battleRail" ref={rail} role="group" aria-label="Даты хроники" onKeyDown={e => {
          const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: battleDays.length - 1 }[e.key];
          if (next == null || e.altKey || e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          if (next < 0 || next >= battleDays.length) return;
          select(next);
          rail.current.children[next].focus({ preventScroll: true });
        }}>
          {battleDays.map(({ key, day, date, time, title }, i) => (
            <button key={key} tabIndex={i === index ? 0 : -1} aria-label={date} title={title} aria-pressed={i === index} onClick={() => select(i)}>
              {day}
              {time && <span>{time}</span>}
            </button>
          ))}
        </div>
        <button
          aria-label="Следующая дата"
          disabled={index === battleDays.length - 1}
          onClick={() => select(index + 1)}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
      {(item.front || item.action) && (
        <button type="button" className="frontKey" aria-label="Схема рубежей" aria-pressed={diagram}
          onClick={() => { setPlaying(false); toggleDiagram(); }}>
          <span>{diagram ? 'Скрыть' : 'Показать схему'}</span>
          {diagram && item.action && <b>{item.action.range ? '≈ ' + item.action.range[1] + ' км от Шилова' : item.key === '1942-07-12-order' ? 'План наступления' : item.action.link || item.action.crossing ? 'Направление условно' : 'Районы боёв'}</b>}
          {diagram && !item.action && <><b>Условно</b><span className="frontRed">РККА</span><span className="frontBlue">Вермахт</span></>}
        </button>
      )}
      <article ref={article}>
        <label className="battleJump" title="Выбрать эпизод по месяцу и названию">
          <strong>{item.date}</strong>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <select aria-label="Выбрать эпизод хроники" value={item.key}
            onFocus={() => setPlaying(false)}
            onChange={e => select(e.target.selectedIndex)}>
            {episodeOptions}
          </select>
        </label>
        {(item.river || item.sector) && (
          <label className="battleWater">
            <input type="checkbox" checked={water} onChange={event => {
              setPlaying(false);
              setWater(event.target.checked);
            }} />
            Русло по плану 1910 года
          </label>
        )}
        {item.previous && diagram && (
          <label className="battleWater battlePrevious">
            <input type="checkbox" checked={compare} onChange={event => {
              setPlaying(false);
              setCompare(event.target.checked);
            }} />
            Рубеж · {item.previousTime}
          </label>
        )}
        <h3 aria-live="polite">{item.title}</h3>
        {item.eastward && <strong>6-я дивизия · запад → восток</strong>}
        <p>{item.text}</p>
        <small>
          {(item.front || item.action) && !diagram ? 'Схема скрыта.' : item.action?.note ||
            (item.action?.link && 'Стрелка связывает ориентиры по воспоминаниям бойца. Точный путь неизвестен.') ||
            (item.action && (item.action.clash ? 'Два цвета — район столкновения.' : item.action.blue ? 'Синим отмечен немецкий натиск.' : 'Красным отмечены советские атаки.') + ' Границы позиций неизвестны.') ||
            item.legend ||
            (item.streets
              ? 'Выделены современные улицы, упомянутые в описании боя. Точный рубеж неизвестен.'
              : 'Метки показывают современные ориентиры, точные позиции неизвестны.')}
        </small>
        <br />
        {item.sketch && (
          <svg viewBox="0 0 280 132" width="100%" style={{display:'block',maxWidth:360,margin:'6px auto',background:'#f4eddd'}}
            role="img" aria-label="Схема без масштаба. Север сверху. Позиции между учхозом и больницей.">
            <path d="M92 0V132 M92 27H235 M15 132L251 112" fill="none" stroke="#ad9d7f" strokeWidth="2"/>
            <g fontSize="12" fill="#42392e">
              <text x="10" y="18">С ↑</text><text x="108" y="21">Учхоз</text>
              <text x="191" y="99">Больница</text><text x="198" y="128">Воронеж-1</text>
            </g>
            <path d={item.sketch} stroke="#af3025" strokeWidth="4" strokeLinecap="round" fill="none"/>
          </svg>
        )}
        <a href={item.source} rel="noopener noreferrer" target="_blank">
          {item.citation} ↗
        </a>
        {item.place && idMap.has(item.place[0]) && (
          <>
            {' '}
            ·{' '}
            <button
              className="battlePlace"
              onClick={() => {
                setPlaying(false);
                show('record', { id: item.place[0] });
              }}
            >
              {item.place[1]} →
            </button>
          </>
        )}
        {item.related && (
          <>
            {' '}
            ·{' '}
            <a href={item.related[0]} rel="noopener noreferrer" target="_blank">
              {item.related[1]} ↗
            </a>
          </>
        )}
        {former.map(row => (
          <span key={formerKey(row)}> · <button className="battlePlace" onClick={() => {
            setPlaying(false);
            show('former', { title: row.before, rows: [row],
              onMap: anchor => go('atlas', { section: 'catalog', former: 'all', anchor }) });
          }}>{row.before} →</button></span>
        ))}
      </article>
    </section>
  );
}
