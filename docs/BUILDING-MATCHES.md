# Сверка адресов с контурами зданий

В 18 регионах проверили 344 совпадения. На карту добавили 228 ориентиров в 17 регионах. В [первых пяти регионах](REGIONAL-ADDRESSES.md) приняли 127 из 217 совпадений, в следующих тринадцати — 101 из 127.

Метка указывает на современное здание по адресу. Его тождество исторической постройке требует отдельной проверки. Все эти точки отмечены как приблизительные и исключены из автоматического подбора прогулок. Координаты центров населённых пунктов в карточки не переносили.

## Как повторить вторую сверку

Из корня проекта с установленными osmium и shapely выполните команду для соответствующего кода и выгрузки.

```sh
python audit-building-matches.py 36 voronezh_oblast-latest.osm.pbf candidates.json
```

[Скрипт](../audit-building-matches.py) ищет уникальные совпадения по улице и дому и проверяет населённый пункт. У 62 из 101 принятого здания не заполнен addr:city. В таких случаях ближайший населённый пункт должен совпадать по названию и находиться в пределах 3 км. После округления точка должна оставаться внутри здания.

Перед переносом в [слой ориентиров](../data/empire/osm-points.json) сверяйте поле review с карточкой, включая назначение, этажность, дату постройки при наличии, соседние метки и границы региона. Исключены, например, неоднозначное совпадение на территории завода в Ярцеве и точка вне контура региона в Великовечном. Для контроля можно открыть [пример в Воронежской области](http://127.0.0.1:4173/#region=36&object=361610520300005) и перейти к версии контура в источниках.

© [Участники OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. [Скачать слой](http://127.0.0.1:4173/osm-points.json). Ссылки ниже ведут на обновляемые выгрузки OpenStreetMap France. Для точного повтора нужен снимок с указанной контрольной суммой от 19 декабря 2026 года.

| Регион и выгрузка PBF | Кандидаты | Добавлено | SHA-256 |
|---|---:|---:|---|
| [02 · Республика Башкортостан](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/bashkortostan_republic-latest.osm.pbf) | 10 | 8 | `9fde0ab5ea38417c4b6ac39d7095d3b38ec0fe5f68bdbed7d90df67bd9a9992f` |
| [22 · Алтайский край](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/altai_krai-latest.osm.pbf) | 4 | 3 | `d56cc2ee0860d30df7090082f75db2161abe3d4b78f4a67823cbdf1957bba2ac` |
| [23 · Краснодарский край](https://download.openstreetmap.fr/extracts/russia/southern_federal_district/krasnodar_krai-latest.osm.pbf) | 37 | 30 | `9bad46493c3a46f39a31eb2bd80b1b0777f9c977fea5ccf2995e407387e5534c` |
| [24 · Красноярский край](https://download.openstreetmap.fr/extracts/russia/siberian_federal_district/krasnoyarsk_krai-latest.osm.pbf) | 9 | 8 | `8c713b19d8bc1354c54618999f20af24062859a7d2263f9d6da5fbfdf461f523` |
| [25 · Приморский край](https://download.openstreetmap.fr/extracts/russia/far_eastern_federal_district/primorsky_krai-latest.osm.pbf) | 13 | 12 | `9e04e0e38030218987680d456e78b7147f6709712dda33a1845c279fa1b25f02` |
| [31 · Белгородская область](https://download.openstreetmap.fr/extracts/russia/central_federal_district/belgorod_oblast-latest.osm.pbf) | 3 | 1 | `4d215ed95f2a48f59b360ca995a0e571d9d74dbb6455ecd89d2be7deba35e1fc` |
| [36 · Воронежская область](https://download.openstreetmap.fr/extracts/russia/central_federal_district/voronezh_oblast-latest.osm.pbf) | 10 | 8 | `df1d598668473d4300b9f4b32a76828caed38e96aecfd17e9dd16f3aa628c65e` |
| [56 · Оренбургская область](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/orenburg_oblast-latest.osm.pbf) | 7 | 3 | `25f1649bf5de3a025dfa958998469de248ffd3bc694cd71bcb304130be85a795` |
| [63 · Самарская область](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/samara_oblast-latest.osm.pbf) | 9 | 7 | `94fb3a49753346f5a81e5fbe35771b992c94c7ed5997b4ae4c0af252b04b8ec2` |
| [64 · Саратовская область](https://download.openstreetmap.fr/extracts/russia/volga_federal_district/saratov_oblast-latest.osm.pbf) | 14 | 13 | `c3860363bc434d255af976e5836d16836f0ece4280d899d588d9d6aea0df5ab5` |
| [66 · Свердловская область](https://download.openstreetmap.fr/extracts/russia/ural_federal_district/sverdlovsk_oblast-latest.osm.pbf) | 9 | 7 | `8296d9b04669c6d527421d256e5dbccf5030834890a55963605de24bacd44190` |
| [67 · Смоленская область](https://download.openstreetmap.fr/extracts/russia/central_federal_district/smolensk_oblast-latest.osm.pbf) | 1 | 0 | `87f3277e39ff8a9c80b7df375338d452b1efb751c871f6c234819f16b925b0d0` |
| [74 · Челябинская область](https://download.openstreetmap.fr/extracts/russia/ural_federal_district/chelyabinsk_oblast-latest.osm.pbf) | 1 | 1 | `236150ba016b6915c715a38e43d1e91f58ca5b833545c1dcbd391f48d0acd56f` |
