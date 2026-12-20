# Адреса Центрального и Северо-Западного округов

Проверка 19 декабря 2026 года охватывает 24 региона из 29. Белгородскую, Брянскую, Воронежскую, Курскую и Смоленскую области проверяли отдельно. В Липецкой и Мурманской областях и Ненецком округе в этой выборке уже не было пропусков. Для остальных 21 региона обработаны контуры OpenStreetMap.

Найдено **53 ориентира в 33 населённых пунктах**. По адресу сопоставлено 48, по подтверждённому названию и месту ещё 5. Каждая отметка приблизительная. В таблице приведён результат этого прохода, без последующих дополнений из других источников.

| Код | Регион | Без точки до | Добавлено | Без точки после |
|---|---|---:|---:|---:|
| 10 | Республика Карелия | 31 | 0 | 31 |
| 11 | Республика Коми | 26 | 14 | 12 |
| 29 | Архангельская область | 233 | 7 | 226 |
| 33 | Владимирская область | 31 | 2 | 29 |
| 35 | Вологодская область | 37 | 3 | 34 |
| 37 | Ивановская область | 6 | 1 | 5 |
| 39 | Калининградская область | 41 | 1 | 40 |
| 40 | Калужская область | 1 | 0 | 1 |
| 44 | Костромская область | 209 | 0 | 209 |
| 47 | Ленинградская область | 38 | 1 | 37 |
| 48 | Липецкая область | 0 | 0 | 0 |
| 50 | Московская область | 6 | 0 | 6 |
| 51 | Мурманская область | 0 | 0 | 0 |
| 53 | Новгородская область | 228 | 15 | 213 |
| 57 | Орловская область | 19 | 0 | 19 |
| 60 | Псковская область | 65 | 3 | 62 |
| 62 | Рязанская область | 19 | 0 | 19 |
| 68 | Тамбовская область | 4 | 0 | 4 |
| 69 | Тверская область | 119 | 2 | 117 |
| 71 | Тульская область | 44 | 1 | 43 |
| 76 | Ярославская область | 12 | 0 | 12 |
| 77 | г. Москва | 202 | 2 | 200 |
| 78 | г. Санкт-Петербург | 29 | 1 | 28 |
| 83 | Ненецкий автономный округ | 0 | 0 | 0 |
| | Всего | 1 400 | 53 | 1 347 |

## Отбор и ограничения

1. Выбраны записи без точки в региональных архивах и дополнениях. Для принятых записей сверены номер ЕГРОКН, учётный номер, регион, актуальность и публичность по [открытым данным Минкультуры, версия 70](https://opendata.mkrf.ru/opendata/7705851331-egrkn/data-70-structure-16.csv.zip). Археологические объекты исключены.
2. Из PBF извлечены замкнутые контуры зданий. Для адресов сопоставлены населённый пункт, тип улицы, название, номер дома, буква, дробь или строение. В деревнях без улиц проверялись название деревни и номер дома. Для форм «1 линия» и «1-я линия» использовано единое написание. В Коми на карте встречаются два написания названия Кажым и Кажим. Для производственного корпуса на Советской, 31а проверено также назначение промышленной постройки. Историю предприятия отражает [постановление по делу о Кажимском заводе](https://base.garant.ru/65159829/).
3. Для части зданий поле населённого пункта на контуре отсутствует. В таких случаях сопоставление проверялось по ближайшему узлу населённого пункта, с риском ошибки для одноимённых деревень. Координаты этих узлов в результат не переносились. Примеры адресов в малых населённых пунктах включают два крестьянских дома в Диюре, три здания земской больницы в Усть-Выми и семь жилых домов на двух линиях в Опеченском Посаде.
4. Для каждой привязки геометрия проверена через Shapely. Внутренняя точка получена методом `representative_point()`. После округления до пяти знаков проверено её попадание в полигон. Все 53 точки и версии контуров различны. Дополнительно проверено отсутствие совпадений ближе 15 м с нанесёнными объектами региона. Этот отступ введён для поиска возможных дублей. Он не определяет точность привязки.
5. Все записи имеют `approx: true`, ссылку на версию геометрии, источник и лицензию. Даже полное совпадение адреса не подтверждает сохранность исторического здания, границы территории или расположение входа.

## Пять проверок по названию

| ЕГРОКН | Объект | Основание |
|---|---|---|
| 291711167790006 | Богоявленская церковь в Погосте | Уточнены Ошевенск и Каргопольский район, [описание деревянного храма](https://sobory.ru/article/?object=07398) и [контур](https://www.openstreetmap.org/way/381686824/history/2) |
| 601610483490005 | Церковь Святого Духа в Великом Поле | [Псковская епархия](https://pskov-eparhia.ru/archives/84046) и [контур Духовской церкви](https://www.openstreetmap.org/way/570346123/history/25) |
| 601610648200005 | Никольская церковь в Гавриловой Горе | [Псковская епархия](https://pskov-eparhia.ru/archives/category/monblaghram/page/9), [каталог храмов](https://sobory.ru/article/?object=08150) и [контур](https://www.openstreetmap.org/way/624248535/history/23) |
| 771410477340005 | Дом С. В. Спиридонова в Москве | [Документ на сайте Москвы](https://www.mos.ru/upload/documents/files/2564/GIKE-SOKN-Eidos%282022-02-16%29.pdf#page=8) указывает дом 9, строение 2, а [OSM](https://www.openstreetmap.org/way/257524763/history/7) — 9/8, строение 2 и имя владельца |
| 781610553410006 | Дворец Белосельских-Белозерских в Петербурге | [Сайт дворца](https://beloselskiy-palace.ru/) подтверждает Невский проспект, 41. [Составной контур](https://www.openstreetmap.org/relation/1588865/history/32) собран из трёх внешних и двух внутренних линий. Дворы исключены. Летний дворец на Крестовском проспекте — отдельное здание |

Из этих источников взяты сведения для сверки. Все координаты рассчитаны по контурам OpenStreetMap.

## Что осталось на сверку

* По Москве и Петербургу многие карточки относятся к надгробиям. Общий адрес кладбища не позволяет определить положение каждого из них. Московский служебный флигель удалось сопоставить по [отдельному строению 2 на Спасопесковском переулке, 10](https://www.openstreetmap.org/way/343180310/history/5).
* В Костромской области у магазина и склада в Палкине один адрес. В Нерехте для дома Цветкова есть два контура с тем же номером. В сёлах с одинаковым названием Троица возможна путаница между районами.
* У зданий на Ломоносова, 65 и 68 в Холмогорах OSM указывает годы 1984 и 2015. У дома в Заручевской указан 2025 год, а у дома на Интернациональной, 69 в Моршанске — 1994 год. До сверки с региональными документами они исключены.
* Флигели, отдельно стоящие хозяйственные постройки, ограды и колодцы, для которых нашёлся лишь основной корпус по адресу, остались без новых координат. В Залазах по часовне расходятся сведения о районе, поэтому её также исключили.

## Снимки и условия использования

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Производный адресный слой включает отбор контуров, сопоставление с реестром и вычисление внутренних точек. При распространении производной базы сохраните атрибуцию и условия ODbL 1.0. Ссылки ниже ведут на обновляемые выгрузки OSM France. Проверены контрольные суммы поставщика. Для повторения нужны снимки с указанными SHA-256, время репликации приведено за 19 декабря 2026 года по UTC.

| Код и PBF | Время | SHA-256 |
|---|---|---|
| [10](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/karelia_republic-latest.osm.pbf) | 00:05:06 | 26df4c596bb3505ff3d5fd4a356a6819e5fd19537601ad7d5a3b1637bc3c1fe5 |
| [11](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/komi_republic-latest.osm.pbf) | 00:05:06 | c4c79dac96ee5a1637b3de65ccb669c8069762d299b0810dc7045274df880fb2 |
| [29](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/arkhangelsk_oblast-latest.osm.pbf) | 00:03:35 | d41d0520caafdba971ec437c468128d5dcf79ba6c658fe8fbb7cc22e9e3fee7a |
| [33](https://download.openstreetmap.fr/extracts/russia/central_federal_district/vladimir_oblast-latest.osm.pbf) | 00:10:38 | 4c6068353d0a80a6ad3e6a5216fa2bb131582e9061167640dcd38f9d83426638 |
| [35](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/vologda_oblast-latest.osm.pbf) | 00:04:03 | 9cdc2cde2fafb2d74b962eef4c58c46855a72634e28af443abd0ed31bf430143 |
| [37](https://download.openstreetmap.fr/extracts/russia/central_federal_district/ivanovo_oblast-latest.osm.pbf) | 00:11:02 | 8e9f34a46df1379b5d6f85200aebcce9712f37cd8b2b9587fdf1a61666e67efe |
| [39](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/kaliningrad_oblast-latest.osm.pbf) | 00:05:06 | 3ba695e0ddfa6867b08af4ec0b228f3a83f7fed6325aebffe0bac08561c084f6 |
| [40](https://download.openstreetmap.fr/extracts/russia/central_federal_district/kaluga_oblast-latest.osm.pbf) | 00:10:04 | 61744e98cb5019b9d3a674e7c87d609c599f5d3bd30211b9beb070a4aaee53c3 |
| [44](https://download.openstreetmap.fr/extracts/russia/central_federal_district/kostroma_oblast-latest.osm.pbf) | 00:10:38 | 497d9899f061f21dae4dcdae4cea294d8e6ae2feb0f59872fa8206822362d6f9 |
| [47](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/leningrad_oblast-latest.osm.pbf) | 00:05:06 | 79266645ecf0154231829018b1b076d2140c6b9ad7d1e9aa8092ef6832b0326e |
| [50](https://download.openstreetmap.fr/extracts/russia/central_federal_district/moscow_oblast-latest.osm.pbf) | 00:09:06 | 96937d57e0174d06bd16d7de35d369cac1be199b69334b1a7004179306977818 |
| [53](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/novgorod_oblast-latest.osm.pbf) | 00:03:35 | faf70f3615797c5e229d167b403d77d162a49a22d89ea27a9a3c2734d5c1b80f |
| [57](https://download.openstreetmap.fr/extracts/russia/central_federal_district/oryol_oblast-latest.osm.pbf) | 00:10:04 | 80d0493c5adb58adda7710b9dea11e885ea89a3d944ef4d34fcd45702d2df9ae |
| [60](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/pskov_oblast-latest.osm.pbf) | 00:05:06 | 460f10325673c443b2c2bf8a7a663642a8c55458231b01229b2f936ebb52d67f |
| [62](https://download.openstreetmap.fr/extracts/russia/central_federal_district/ryazan_oblast-latest.osm.pbf) | 00:09:06 | 1d1ae1c1abad4e9c459a9933f6a680182bdcdb4ca1df77129287fe80af8f1ec7 |
| [68](https://download.openstreetmap.fr/extracts/russia/central_federal_district/tambov_oblast-latest.osm.pbf) | 00:10:04 | 1a44865c5008f5131cb8c149a56affa9d36de1535c3d1584eb1e85555df7fe27 |
| [69](https://download.openstreetmap.fr/extracts/russia/central_federal_district/tver_oblast-latest.osm.pbf) | 00:10:04 | 5162e76309ce3f2b8a6f7e3ba62d39e13d8043cea8d86678ec485beed574990c |
| [71](https://download.openstreetmap.fr/extracts/russia/central_federal_district/tula_oblast-latest.osm.pbf) | 00:11:02 | 42ed2c835e4621b2a79ca885f5c523945b545f5e2dd7fd37c340b9f6b420592e |
| [76](https://download.openstreetmap.fr/extracts/russia/central_federal_district/yaroslavl_oblast-latest.osm.pbf) | 00:11:02 | 013ff885abfdf665a9cb43574c990e0f369ad06b5f34a8a074da6ebbd6593565 |
| [77](https://download.openstreetmap.fr/extracts/russia/central_federal_district/moscow-latest.osm.pbf) | 00:10:38 | c8dbad872b850e25eec77418fc410fb2c105e55c64e2faddf40df2045405126d |
| [78](https://download.openstreetmap.fr/extracts/russia/northwestern_federal_district/saint_petersburg-latest.osm.pbf) | 00:04:03 | 7a33d6edb2f8295eb75a24200869e5bf3c256c8c97859a262769c909be14247c |

