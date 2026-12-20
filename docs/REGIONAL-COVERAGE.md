# Проверка оставшихся регионов и сельских адресов

После первых 20 регионов проверены оставшиеся 69 подборок на 19 декабря 2026 года. В 14 из них карточек без точки уже не было. В девяти не нашлось пригодных адресов зданий. Для 46 регионов обработаны контуры OpenStreetMap. Результат с учётом повторной проверки Брянской области и Дагестана — **100 новых ориентиров в 28 регионах**. Из них 94 сопоставлены по адресу, шесть по названию и местоположению.

- [Центральный и Северо-Западный округа](ADDRESSES-NW.md) дали 53 точки. Для дворца Белосельских-Белозерских учтены внутренние дворы составного контура.
- В таблице ниже приведены ещё 45 подборок, в которых добавлено 45 точек. В Томске удалось разобрать запись с названием района между городом и улицей. В Севастополе для [дома с ядрами](https://vesti92.ru/2023/09/10/ulica-scherbaka-chast-pervaja-dom-s-jadrami-i-grecheskaja-cerkov.html) проверен вариант названия «Дом Савина». Для Елизарова адрес Советская, 25 подтверждён [актом экспертизы](https://hmrn.ru/upload/iblock/260/%D0%90%D0%9A%D0%A2%20%D0%93%D0%98%D0%9A%D0%AD%20%D0%A5-%D0%9C%20%D0%90%D0%9E%20%D0%BF.%20%D0%95%D0%BB%D0%B8%D0%B7%D0%B0%D1%80%D0%BE%D0%B2%D0%BE.pdf#page=4).
- В Сачковичах Брянской области выделена церковь Покрова, запись 321620499580015. Метка здания в 6,8 м от ранее размещённой точки всего храмового комплекса. Две записи имеют разные номера и описывают часть и целое.
- [Дом Темирханова в Буйнакске](DAGESTAN-SOURCES.md) проверен по плану квартала и адресу.

## Воспроизведение

Для адресов применяется [скрипт сверки](../audit-building-matches.py). Для сельских храмов [отдельный скрипт](../audit-village-temples.py) ищет в радиусе 1,5 км по ближайшему населённому пункту. Требуется проверять посвящение, период постройки, назначение и местоположение. Например, для мечети в Бугарое подтверждения исторической датировки современного здания недостаточно. Дополнительная [сверка по идентификатору Викиданных](../audit-building-identifiers.py) помогает обнаружить несколько зданий с одним кодом. В список пар для неё передают JSON-словарь из регистрационных номеров и QID. Идентификатор сам по себе не подтверждает совпадение.

```sh
python audit-building-matches.py 70 tomsk_oblast-latest.osm.pbf tomsk.json
python audit-village-temples.py 32 bryansk_oblast-latest.osm.pbf churches.json
```

Скрипты выдают кандидатов для ручной проверки. Все принятые точки помечены как приблизительные. Они не участвуют в автоматической подборке прогулок. Историческое здание по современному адресу могло измениться. Центры сёл и охранных зон не использовались.

[Отдельный слой координат](../data/empire/osm-points.json) © [Участники OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Ссылки ведут на обновляемые выгрузки OpenStreetMap France. Для воспроизведения приведены SHA-256 исходных файлов. Пропуски указаны до прохода.

| Код и регион | Пропуски | Добавлено | Источник и SHA-256 или причина пропуска |
|---|---:|---:|---|
| 01 · Республика Адыгея (Адыгея) | 1 | 0 | Нет пригодного адреса здания |
| 03 · Республика Бурятия | 25 | 1 | [PBF](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/buryatia_republic-latest.osm.pbf) `3595b49ebcffbce2f9b0814ee27edad152924c72263acd45a2aa4e1f5f1ab13d` |
| 04 · Республика Алтай | 0 | 0 | Все карточки с точкой |
| 06 · Республика Ингушетия | 0 | 0 | Все карточки с точкой |
| 07 · Кабардино-Балкарская Республика | 1 | 0 | Нет пригодного адреса здания |
| 08 · Республика Калмыкия | 5 | 0 | Нет пригодного адреса здания |
| 09 · Карачаево-Черкесская Республика | 1 | 0 | Нет пригодного адреса здания |
| 12 · Республика Марий Эл | 119 | 2 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/mari_el_republic-latest.osm.pbf) `bf83f5ed10960354bd98614cc69388905b66aa0d8d69b730efbc469f40722421` |
| 13 · Республика Мордовия | 27 | 2 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/mordovia_republic-latest.osm.pbf) `d0f34c207db843c0a4a2b0b412f6fd2cb5824c772655c40c50a59690f9e8fd31` |
| 14 · Республика Саха (Якутия) | 27 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/far_eastern_federal_district/sakha_republic-latest.osm.pbf) `7368daf58b91d3750bab600db4a5a1e732bcc236a662b0613809601f146aaa2c` |
| 15 · Республика Северная Осетия - Алания | 6 | 1 | [PBF](https://download.openstreetmap.fr/extracts/russia/north_caucasian_federal_district/north_ossetia_alania_republic-latest.osm.pbf) `bf87946a6cb7f4d4a372178a829d453b6cbb43252b069862b50faca1b242cb19` |
| 17 · Республика Тыва | 0 | 0 | Все карточки с точкой |
| 18 · Удмуртская Республика | 3 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/udmurt_republic-latest.osm.pbf) `5b234ea869d60b7b7a7c9d662255d0c973694b0ff83e4438489abccf4f9e595a` |
| 19 · Республика Хакасия | 0 | 0 | Все карточки с точкой |
| 20 · Чеченская Республика | 26 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/north_caucasian_federal_district/chechen_republic-latest.osm.pbf) `8bbb7e7ee17624e48c1d9b0ec291547197064d960ea5c0ec1bd202b3d0601b9f` |
| 21 · Чувашская Республика - Чувашия | 3 | 2 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/chuvash_republic-latest.osm.pbf) `3e90032cc07d941d38ccf732535c2d77131219bc6fd32123a998a7b23182be66` |
| 26 · Ставропольский край | 40 | 7 | [PBF](https://download.openstreetmap.fr/extracts/russia/north_caucasian_federal_district/stavropol_krai-latest.osm.pbf) `26f79ea266a79803b9a7d6259cb87f877dc8185c612c4e857e259a26e0451303` |
| 27 · Хабаровский край | 5 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/far_eastern_federal_district/khabarovsk_krai-latest.osm.pbf) `c0e55eed2ea1944b282796c2975be1711cc35b49abd581da3cb60b002b67481e` |
| 28 · Амурская область | 6 | 4 | [PBF](https://download.openstreetmap.fr/extracts/russia/far_eastern_federal_district/amur_oblast-latest.osm.pbf) `59c83e968336ff1685ae573b11436872f37a72a1b765be7b500392d32f906a25` |
| 30 · Астраханская область | 7 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/southern_federal_district/astrakhan_oblast-latest.osm.pbf) `0c6b0fcee6ba92542f3cb80d3036c450c77702e6e3b36f86763493f4b8a397a9` |
| 34 · Волгоградская область | 1 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/southern_federal_district/volgograd_oblast-latest.osm.pbf) `e65182fd98ed0d61351cae502fe57b89eb84a7762921cbabd05e91a8b43f834e` |
| 41 · Камчатский край | 0 | 0 | Все карточки с точкой |
| 42 · Кемеровская область – Кузбасс | 1 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/kemerovo_oblast-latest.osm.pbf) `45b8950f09e2c7c9f11ad48fa0a2f7a127f5128f71c8931bff2c41050d03cc84` |
| 43 · Кировская область | 29 | 3 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/kirov_oblast-latest.osm.pbf) `09147eae598a565c04e413099c223f2e5e483f54f05835b7768173ac1e199def` |
| 45 · Курганская область | 1 | 0 | Нет пригодного адреса здания |
| 49 · Магаданская область | 1 | 0 | Нет пригодного адреса здания |
| 52 · Нижегородская область | 40 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/nizhny_novgorod_oblast-latest.osm.pbf) `1402eb229587c0887697c8ab9a1d671a1ff863909eb3e46afad82c9d6a0682b1` |
| 54 · Новосибирская область | 13 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/novosibirsk_oblast-latest.osm.pbf) `e11f96284c63f317822b2d8495c33f891b426cac1a14ecc4cb9da324c4198dc0` |
| 55 · Омская область | 2 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/omsk_oblast-latest.osm.pbf) `5c942a49fa5f8da0a71c82f954982f02585b35c0668403440aec2ff0ee46f9d3` |
| 58 · Пензенская область | 11 | 1 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/penza_oblast-latest.osm.pbf) `aa3426ca4433ca3b791e268e04c59c1e22ed6db59db578e3616f4cea00f4b685` |
| 59 · Пермский край | 0 | 0 | Все карточки с точкой |
| 65 · Сахалинская область | 2 | 0 | Нет пригодного адреса здания |
| 70 · Томская область | 4 | 1 | [PBF](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/tomsk_oblast-latest.osm.pbf) `540cda97ba09953a7db59bec8ae27c4b66ddf790122ada937f1d3c755382ba15` |
| 72 · Тюменская область | 18 | 7 | [PBF](https://download.openstreetmap.fr/extracts/russia/ural_federal_district/tyumen_oblast-latest.osm.pbf) `cbb8363cedaf00717b9662118c29d3a602c2254538db9adb5563b7cbee7af0ea` |
| 73 · Ульяновская область | 22 | 0 | [PBF](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/ulyanovsk_oblast-latest.osm.pbf) `a5e2b28ed0e39dfed752fe3bfd6deac8c0f3ccb0acef40f2db608d7e6a99022d` |
| 79 · Еврейская автономная область | 0 | 0 | Все карточки с точкой |
| 86 · Ханты-Мансийский автономный округ - Югра | 7 | 1 | [PBF](https://download.openstreetmap.fr/extracts/russia/ural_federal_district/khanty_mansi_autonomous_okrug-latest.osm.pbf) `9053421d33e6ba37b9fc8216fbe1cd287bce464fd02d5eb1cfe52fe39535e83c` |
| 87 · Чукотский автономный округ | 0 | 0 | Все карточки с точкой |
| 89 · Ямало-Ненецкий автономный округ | 5 | 0 | Нет пригодного адреса здания |
| 90 · Запорожская область | 0 | 0 | Все карточки с точкой |
| 91 · Республика Крым | 160 | 0 | [PBF](https://download.openstreetmap.fr/extracts/europe/ukraine/crimea-latest.osm.pbf) `e0680e820c747819147eaf8088e019e1b7c4317cf0ed85fa510bd1cacd5dc2fb` |
| 92 · г. Севастополь | 89 | 13 | [PBF](https://download.openstreetmap.fr/extracts/europe/ukraine/sevastopol-latest.osm.pbf) `0c8bf5090ebfd073b6cfc6a9bb56ac839e2b252decc14e22f7beb1f3ab34aa15` |
| 93 · Донецкая Народная Республика | 0 | 0 | Все карточки с точкой |
| 94 · Луганская Народная Республика | 5 | 0 | Нет пригодного адреса здания |
| 95 · Херсонская область | 0 | 0 | Все карточки с точкой |
