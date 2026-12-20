# Новые виды зданий и ансамблей

19 декабря 2026 года добавлены 106 фотографий из 41 региона. Впервые проиллюстрированы 105 карточек. У объекта `361510334380005` уже была иллюстрация из воронежского пилота. После обновления аудит насчитал 23 223 карточки с фотографиями из 39 941. В [журнале](../data/empire/photo-expansion.json) записи этой партии отмечены полем `sourceMatch`.

## Привязка

Проверили ещё 298 категорий Викисклада из региональных списков Викигида и сопоставили результаты с более ранними ответами API. Для просмотра в три этапа отбирали прямые привязки и альтернативные виды одних и тех же объектов. При расхождении адресов, несовпадении корпуса или неоднозначной идентификации изображение откладывали. Например, для вокзала Биробиджана у источника и каталога разные номера домов на улице Калинина.

| Основание | Снимков |
| --- | ---: |
| `P18` — снимок и номер объекта (P5381) в одной редакции Викиданных | 41 |
| `number` — старый номер в описании файла и подтверждённая связь с реестром | 36 |
| `guideImage` — имя файла в отдельной записи Викигида | 11 |
| `category` — категория из Викигида и проверка конкретной постройки по описанию и виду | 18 |

## Права и формат

В группе 50 снимков под [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), 12 под [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), девять под [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), один под [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) и пять под [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Сохранены имя автора и запрошенная им подпись, когда она отличается. При переработке учитывайте условия ShareAlike, указывайте источник и отмечайте изменения.

Ещё 29 фотографий проверены по [заявлению PD-self](https://commons.wikimedia.org/wiki/Template:PD-self). Для каждого снимка установлены собственная работа, учётная запись автора, загрузчик конкретной версии и отсутствие предупреждений о правах. Проверены миниатюры и содержание кадра. Для старого имени Sk учтено [перенаправление на Sasha Krotov](https://commons.wikimedia.org/w/index.php?oldid=46670611). В журнале сохранены время загрузки, SHA-1 оригинала, редакция описания с заявлением и контрольная сумма ответа API. Одной отметки Public domain для добавления недостаточно.

Для 19 исходников TIFF проверены JPEG-миниатюры первой страницы на 250 и 960 пикселей. Страница загружает только миниатюры. Размер полученных JPEG на 960 пикселей от 118 935 до 557 297 байт. Оригиналы не изменялись. Для сетевых TIFF и PD-self импорт требует совпадения карточки, файла, автора, условий и SHA-1 с журналом. Проверку можно повторить командой `node --test tests/photo-expansion.test.mjs`.

## Доказательства

Ссылки на коде привязки открывают редакцию Викиданных или Викигида. Ссылка на имени автора открывает редакцию Викисклада с условиями для данного файла.

| Регион | Номер | Привязка | Автор | Условия | Исходник |
| --- | --- | --- | --- | --- | --- |
| 02 | 021410065520005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=726534) | [Kulagiha](https://commons.wikimedia.org/w/index.php?oldid=1231158029) | CC BY-SA 4.0 | JPEG |
| 03 | 031510347350005 | [P18](https://www.wikidata.org/w/index.php?oldid=2408199565) | [Кузнецов](https://commons.wikimedia.org/w/index.php?oldid=1254044893) | PD-self | JPEG |
| 08 | 081710824710004 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=746020) | [Rartat](https://commons.wikimedia.org/w/index.php?oldid=1121247652) | PD-self | JPEG |
| 18 | 182111349340005 | [P18](https://www.wikidata.org/w/index.php?oldid=2493624347) | [Zac allan](https://commons.wikimedia.org/w/index.php?oldid=1250029260) | PD-self | JPEG |
| 20 | 201410107280005 | [P18](https://www.wikidata.org/w/index.php?oldid=2498882604) | [Станислав Гайдук](https://commons.wikimedia.org/w/index.php?oldid=670734905) | CC0 | JPEG |
| 22 | 021410014380005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=777894) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1092596251) | CC BY 4.0 | TIFF |
| 22 | 221610411390005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=777894) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1092595889) | CC BY 4.0 | TIFF |
| 24 | 241410116100005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=774841) | [Nastena789](https://commons.wikimedia.org/w/index.php?oldid=1294765306) | CC BY-SA 3.0 | JPEG |
| 24 | 241410220270005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=774888) | [Pavel Elizaryev](https://commons.wikimedia.org/w/index.php?oldid=1218124512) | CC BY-SA 3.0 | JPEG |
| 28 | 281510199940005 | [P18](https://www.wikidata.org/w/index.php?oldid=2408914454) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1092740079) | CC BY 4.0 | TIFF |
| 28 | 281510202300005 | [number](https://www.wikidata.org/w/index.php?oldid=2408914948) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1092739842) | CC BY 4.0 | TIFF |
| 28 | 281510408020005 | [P18](https://www.wikidata.org/w/index.php?oldid=2361104881) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1212187668) | CC BY 4.0 | TIFF |
| 28 | 281610474660005 | [P18](https://www.wikidata.org/w/index.php?oldid=2361105038) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1211738191) | CC BY 4.0 | TIFF |
| 28 | 281711044340005 | [P18](https://www.wikidata.org/w/index.php?oldid=2361105044) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1092738510) | CC BY 4.0 | TIFF |
| 29 | 291711080190025 | [P18](https://www.wikidata.org/w/index.php?oldid=2122570638) | [Sk](https://commons.wikimedia.org/w/index.php?oldid=1065315608) | PD-self | JPEG |
| 29 | 291711128980005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=783770) | [sk](https://commons.wikimedia.org/w/index.php?oldid=1039600435) | PD-self | JPEG |
| 29 | 321310008880005 | [P18](https://www.wikidata.org/w/index.php?oldid=2284038764) | [sk](https://commons.wikimedia.org/w/index.php?oldid=1065315647) | PD-self | JPEG |
| 29 | 321310008890005 | [P18](https://www.wikidata.org/w/index.php?oldid=2399973174) | [Sk](https://commons.wikimedia.org/w/index.php?oldid=937384134) | PD-self | JPEG |
| 29 | 321310009030005 | [P18](https://www.wikidata.org/w/index.php?oldid=2399973541) | [Sasha Krotov](https://commons.wikimedia.org/w/index.php?oldid=801532568) | PD-self | JPEG |
| 29 | 321310009520005 | [P18](https://www.wikidata.org/w/index.php?oldid=2399973107) | [sk](https://commons.wikimedia.org/w/index.php?oldid=1065315841) | PD-self | JPEG |
| 29 | 321310009820005 | [P18](https://www.wikidata.org/w/index.php?oldid=2122321593) | [sk](https://commons.wikimedia.org/w/index.php?oldid=925246491) | PD-self | JPEG |
| 29 | 321310009940005 | [P18](https://www.wikidata.org/w/index.php?oldid=2007803666) | [sk](https://commons.wikimedia.org/w/index.php?oldid=801532322) | PD-self | JPEG |
| 30 | 301410577380005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=776304) | [Rartat](https://commons.wikimedia.org/w/index.php?oldid=1088562346) | PD-self | JPEG |
| 32 | 321620504520005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=564212) | [Nartin r](https://commons.wikimedia.org/w/index.php?oldid=1295145624) | CC BY-SA 4.0 | JPEG |
| 33 | 331410135070005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=717708) | [Михаил Ковров](https://commons.wikimedia.org/w/index.php?oldid=990766465) | CC BY-SA 4.0 | JPEG |
| 33 | 331410136640006 | [P18](https://www.wikidata.org/w/index.php?oldid=2453988088) | [Zightsev](https://commons.wikimedia.org/w/index.php?oldid=712458504) | CC BY-SA 4.0 | TIFF |
| 33 | 331410145770005 | [P18](https://www.wikidata.org/w/index.php?oldid=2542662446) | [Zightsev](https://commons.wikimedia.org/w/index.php?oldid=1273504807) | CC BY-SA 4.0 | TIFF |
| 34 | 342511444440005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=775178) | [Беляев Павел Федорович](https://commons.wikimedia.org/w/index.php?oldid=673935739) | CC BY-SA 4.0 | JPEG |
| 35 | 351711269580005 | [P18](https://www.wikidata.org/w/index.php?oldid=2426778340) | [Sergeev Pavel](https://commons.wikimedia.org/w/index.php?oldid=1133756948) | PD-self | JPEG |
| 36 | 361510334380005 | [P18](https://www.wikidata.org/w/index.php?oldid=2475414752) | [Leokand](https://commons.wikimedia.org/w/index.php?oldid=1252679774) | PD-self | JPEG |
| 38 | 381610691870005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=784537) | [Vtimv](https://commons.wikimedia.org/w/index.php?oldid=974738958) | CC BY-SA 4.0 | TIFF |
| 38 | 382321380100006 | [category](https://ru.wikivoyage.org/w/index.php?oldid=785468) | [Михаил Бабтракинов](https://commons.wikimedia.org/w/index.php?oldid=949098936) | CC BY-SA 4.0 | JPEG |
| 38 | 421410026950005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=785468) | [Shmatkov dmitriy](https://commons.wikimedia.org/w/index.php?oldid=1232941793) | CC BY-SA 3.0 | JPEG |
| 40 | 401610470180005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=753778) | [Печкина](https://commons.wikimedia.org/w/index.php?oldid=1246852993) | CC BY-SA 4.0 | JPEG |
| 40 | 401610727720005 | [P18](https://www.wikidata.org/w/index.php?oldid=2411282960) | [Kaluga.2012](https://commons.wikimedia.org/w/index.php?oldid=1269169091) | CC BY-SA 3.0 | JPEG |
| 43 | 431410178770016 | [P18](https://www.wikidata.org/w/index.php?oldid=2390487760) | [Kei](https://commons.wikimedia.org/w/index.php?oldid=1318945533) | PD-self | JPEG |
| 44 | 441610476330015 | [category](https://ru.wikivoyage.org/w/index.php?oldid=676930) | [Михаил Семёнов](https://commons.wikimedia.org/w/index.php?oldid=1302153071) | CC BY-SA 4.0 | JPEG |
| 47 | 472411427000015 | [category](https://ru.wikivoyage.org/w/index.php?oldid=770380) | [Nikolai Bulykin](https://commons.wikimedia.org/w/index.php?oldid=985214264) | CC BY-SA 4.0 | JPEG |
| 48 | 481510342970005 | [P18](https://www.wikidata.org/w/index.php?oldid=2581191293) | [dmitroff](https://commons.wikimedia.org/w/index.php?oldid=1070697224) | PD-self | JPEG |
| 50 | 501410059760005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=779599) | [Alexpush](https://commons.wikimedia.org/w/index.php?oldid=1246628853) | CC BY-SA 4.0 | JPEG |
| 50 | 501410354720005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=756734) | [Troobkozub](https://commons.wikimedia.org/w/index.php?oldid=1227725623) | CC BY-SA 4.0 | TIFF |
| 50 | 501410354810005 | [P18](https://www.wikidata.org/w/index.php?oldid=2405763343) | [Zightsev](https://commons.wikimedia.org/w/index.php?oldid=935545197) | CC BY-SA 4.0 | TIFF |
| 50 | 501410380450005 | [P18](https://www.wikidata.org/w/index.php?oldid=2440341805) | [Fry-09](https://commons.wikimedia.org/w/index.php?oldid=1124895571) | PD-self | JPEG |
| 50 | 501410416950006 | [P18](https://www.wikidata.org/w/index.php?oldid=2348512721) | [Виктор В](https://commons.wikimedia.org/w/index.php?oldid=1117690123) | PD-self | JPEG |
| 50 | 501410421210005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=744507) | [Vitaliy VK](https://commons.wikimedia.org/w/index.php?oldid=1246840980) | CC BY-SA 4.0 | JPEG |
| 50 | 501410759030036 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=754519) | [Burger](https://commons.wikimedia.org/w/index.php?oldid=1211422717) | PD-self | JPEG |
| 50 | 501420366320006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=763805) | [Zightsev](https://commons.wikimedia.org/w/index.php?oldid=492767304) | CC BY-SA 4.0 | TIFF |
| 50 | 501420432890005 | [P18](https://www.wikidata.org/w/index.php?oldid=2232654693) | [Fry-09](https://commons.wikimedia.org/w/index.php?oldid=1156703552) | PD-self | JPEG |
| 50 | 501421230270005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=754519) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1211725060) | CC BY-SA 4.0 | TIFF |
| 50 | 501610471920025 | [number](https://ru.wikivoyage.org/w/index.php?oldid=779599) | [Alserton](https://commons.wikimedia.org/w/index.php?oldid=988310333) | CC BY-SA 4.0 | JPEG |
| 50 | 501811312250015 | [P18](https://www.wikidata.org/w/index.php?oldid=2122526824) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1153113280) | CC BY-SA 4.0 | TIFF |
| 52 | 521410061720035 | [number](https://ru.wikivoyage.org/w/index.php?oldid=776570) | [Andry Melnikov](https://commons.wikimedia.org/w/index.php?oldid=936088548) | CC BY-SA 4.0 | JPEG |
| 52 | 521410250080006 | [category](https://ru.wikivoyage.org/w/index.php?oldid=777199) | [Alexxx1979](https://commons.wikimedia.org/w/index.php?oldid=1207016598) | CC BY-SA 3.0 | JPEG |
| 52 | 521610435990005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=776570) | [Olga-lisenkova](https://commons.wikimedia.org/w/index.php?oldid=1105797002) | CC BY-SA 4.0 | JPEG |
| 52 | 521610502190005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=783835) | [Александр Антонов гугл-картовский](https://commons.wikimedia.org/w/index.php?oldid=1295708168) | CC BY-SA 4.0 | JPEG |
| 54 | 541510204510004 | [category](https://ru.wikivoyage.org/w/index.php?oldid=767891) | [Boltenko Sergey](https://commons.wikimedia.org/w/index.php?oldid=1246489344) | CC BY-SA 4.0 | JPEG |
| 56 | 561510223720005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=770731) | [Козлов Михаил](https://commons.wikimedia.org/w/index.php?oldid=1151166063) | CC0 | JPEG |
| 56 | 562311379250006 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=770731) | [Козлов Михаил](https://commons.wikimedia.org/w/index.php?oldid=1161870009) | CC0 | JPEG |
| 57 | 571411306220005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=755225) | [Brattarb](https://commons.wikimedia.org/w/index.php?oldid=1267347600) | CC BY-SA 3.0 | JPEG |
| 59 | 591410309730005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=711637) | [IAGSoft](https://commons.wikimedia.org/w/index.php?oldid=775894545) | CC BY-SA 4.0 | JPEG |
| 60 | 601410223020005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=774909) | [GAlexandrova](https://commons.wikimedia.org/w/index.php?oldid=974650676) | CC BY-SA 4.0 | JPEG |
| 61 | 611510259310005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=762903) | [Rost.galis](https://commons.wikimedia.org/w/index.php?oldid=950738623) | CC BY-SA 4.0 | JPEG |
| 61 | 611610445940005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=768476) | [Rost.galis](https://commons.wikimedia.org/w/index.php?oldid=1246697212) | CC BY-SA 4.0 | JPEG |
| 62 | 621410161950006 | [P18](https://www.wikidata.org/w/index.php?oldid=2581168037) | [Dr Jorgen](https://commons.wikimedia.org/w/index.php?oldid=1124967328) | PD-self | JPEG |
| 62 | 621410485970005 | [P18](https://www.wikidata.org/w/index.php?oldid=2298694043) | [Dr Jorgen](https://commons.wikimedia.org/w/index.php?oldid=1123320442) | PD-self | JPEG |
| 62 | 621911340390005 | [P18](https://www.wikidata.org/w/index.php?oldid=2361131206) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1213332542) | CC BY 4.0 | TIFF |
| 63 | 631510266570005 | [P18](https://www.wikidata.org/w/index.php?oldid=2467125738) | [Виктор Андреев](https://commons.wikimedia.org/w/index.php?oldid=1174352471) | PD-self | JPEG |
| 66 | 661720943840025 | [number](https://ru.wikivoyage.org/w/index.php?oldid=769971) | [Митрохина Марина](https://commons.wikimedia.org/w/index.php?oldid=1093448217) | CC BY-SA 4.0 | JPEG |
| 67 | 671510317790005 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=785456) | [Burov.yl](https://commons.wikimedia.org/w/index.php?oldid=1245929432) | CC BY-SA 4.0 | JPEG |
| 68 | 681410453440005 | [P18](https://www.wikidata.org/w/index.php?oldid=2570275059) | [Bailamos](https://commons.wikimedia.org/w/index.php?oldid=1107687298) | PD-self | JPEG |
| 69 | 691510194890005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=782776) | [Slkozhin](https://commons.wikimedia.org/w/index.php?oldid=925926380) | CC BY-SA 4.0 | JPEG |
| 69 | 691510195940006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=782776) | [Артем Родионов 74](https://commons.wikimedia.org/w/index.php?oldid=1201623753) | CC BY-SA 4.0 | JPEG |
| 69 | 691510255470515 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=776054) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=994497709) | CC BY-SA 4.0 | TIFF |
| 70 | 701520386890005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=781802) | [Figure19](https://commons.wikimedia.org/w/index.php?oldid=1116179475) | CC BY-SA 4.0 | JPEG |
| 70 | 701831310850005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=780722) | [Figure19](https://commons.wikimedia.org/w/index.php?oldid=1295005289) | CC BY-SA 4.0 | JPEG |
| 71 | 711710860260006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=758315) | [Olga Shuklina](https://commons.wikimedia.org/w/index.php?oldid=988777993) | CC BY-SA 4.0 | JPEG |
| 71 | 711721066450005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=755314) | [Котельников](https://commons.wikimedia.org/w/index.php?oldid=1294903130) | CC BY-SA 4.0 | JPEG |
| 74 | 741711285970005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=451634) | [Andrew user](https://commons.wikimedia.org/w/index.php?oldid=1302318970) | CC BY-SA 4.0 | JPEG |
| 77 | 771410280560025 | [P18](https://www.wikidata.org/w/index.php?oldid=2122506944) | [6speeddiesel](https://commons.wikimedia.org/w/index.php?oldid=1112096759) | PD-self | JPEG |
| 77 | 771410426730006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=783876) | [WM wm WM](https://commons.wikimedia.org/w/index.php?oldid=1246606352) | CC BY-SA 4.0 | JPEG |
| 77 | 771410968360026 | [P18](https://www.wikidata.org/w/index.php?oldid=1893516288) | [Дубопробка](https://commons.wikimedia.org/w/index.php?oldid=1265867069) | PD-self | JPEG |
| 77 | 771411198160006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=784118) | [Александр Сигачёв](https://commons.wikimedia.org/w/index.php?oldid=1137349999) | CC BY-SA 4.0 | JPEG |
| 77 | 771411305850036 | [category](https://ru.wikivoyage.org/w/index.php?oldid=783601) | [Chanticco](https://commons.wikimedia.org/w/index.php?oldid=1109088320) | CC BY-SA 4.0 | JPEG |
| 77 | 771420332030006 | [guideImage](https://ru.wikivoyage.org/w/index.php?oldid=780008) | [Retired electrician (aka user:NVO)](https://commons.wikimedia.org/w/index.php?oldid=1211530579) | CC0 | JPEG |
| 77 | 771420757110005 | [P18](https://www.wikidata.org/w/index.php?oldid=2480182929) | [Vladimir OKC](https://commons.wikimedia.org/w/index.php?oldid=1171277440) | PD-self | JPEG |
| 77 | 771420972360006 | [P18](https://www.wikidata.org/w/index.php?oldid=2402624051) | [NVO](https://commons.wikimedia.org/w/index.php?oldid=1250162777) | CC BY 3.0 | JPEG |
| 77 | 771510281390015 | [category](https://ru.wikivoyage.org/w/index.php?oldid=780570) | [Shesmax](https://commons.wikimedia.org/w/index.php?oldid=948822674) | CC BY-SA 4.0 | JPEG |
| 77 | 771520316310005 | [P18](https://www.wikidata.org/w/index.php?oldid=2405767383) | [Rakoon](https://commons.wikimedia.org/w/index.php?oldid=922548675) | CC0 | JPEG |
| 77 | 771710890330075 | [P18](https://www.wikidata.org/w/index.php?oldid=2316027144) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1212507120) | CC BY 4.0 | TIFF |
| 77 | 771711196990005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=784607) | [GAlexandrova](https://commons.wikimedia.org/w/index.php?oldid=973982637) | CC BY-SA 4.0 | JPEG |
| 77 | 771720976840006 | [category](https://ru.wikivoyage.org/w/index.php?oldid=777816) | [Svetlov Artem](https://commons.wikimedia.org/w/index.php?oldid=1245794420) | CC BY-SA 4.0 | JPEG |
| 77 | 772111342990025 | [number](https://ru.wikivoyage.org/w/index.php?oldid=777816) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1309708671) | CC BY 4.0 | JPEG |
| 77 | 772210976940035 | [P18](https://www.wikidata.org/w/index.php?oldid=2420670148) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1212493465) | CC BY 4.0 | TIFF |
| 77 | 772511441260005 | [P18](https://www.wikidata.org/w/index.php?oldid=2521925032) | [Stanislav Kozlovskiy](https://commons.wikimedia.org/w/index.php?oldid=1116066924) | PD-self | JPEG |
| 78 | 781510196970136 | [number](https://ru.wikivoyage.org/w/index.php?oldid=723324) | [GAlexandrova](https://commons.wikimedia.org/w/index.php?oldid=990311859) | CC BY-SA 4.0 | JPEG |
| 78 | 781510273600016 | [category](https://ru.wikivoyage.org/w/index.php?oldid=779583) | [Екатерина Борисова](https://commons.wikimedia.org/w/index.php?oldid=1108070789) | CC BY-SA 4.0 | JPEG |
| 78 | 781510364010006 | [number](https://ru.wikivoyage.org/w/index.php?oldid=776051) | [Екатерина Борисова](https://commons.wikimedia.org/w/index.php?oldid=1249497568) | CC BY-SA 4.0 | JPEG |
| 78 | 781510408720026 | [number](https://ru.wikivoyage.org/w/index.php?oldid=784017) | [Lion10~commonswiki](https://commons.wikimedia.org/w/index.php?oldid=549519959) | CC BY-SA 4.0 | JPEG |
| 78 | 781710803800016 | [category](https://ru.wikivoyage.org/w/index.php?oldid=779583) | [Надежда Пивоварова](https://commons.wikimedia.org/w/index.php?oldid=1243429271) | CC BY-SA 3.0 | JPEG |
| 78 | 781710992760005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=774997) | [Константин Смирнов](https://commons.wikimedia.org/w/index.php?oldid=1296532169) | CC BY-SA 3.0 | JPEG |
| 78 | 781711203460005 | [category](https://ru.wikivoyage.org/w/index.php?oldid=762149) | [Пётр Иванов](https://commons.wikimedia.org/w/index.php?oldid=1278894244) | PD-self | JPEG |
| 78 | 781711205070005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=779687) | [Екатерина Борисова](https://commons.wikimedia.org/w/index.php?oldid=1206610416) | CC BY-SA 4.0 | JPEG |
| 78 | 781720803800036 | [number](https://ru.wikivoyage.org/w/index.php?oldid=779583) | [Екатерина Борисова](https://commons.wikimedia.org/w/index.php?oldid=1285806661) | CC BY-SA 4.0 | JPEG |
| 78 | 782511452430005 | [number](https://ru.wikivoyage.org/w/index.php?oldid=783811) | [Artem Svetlov](https://commons.wikimedia.org/w/index.php?oldid=1307263006) | CC BY 4.0 | JPEG |
| 91 | 911510368740116 | [P18](https://www.wikidata.org/w/index.php?oldid=2499931268) | [Natalja WK](https://commons.wikimedia.org/w/index.php?oldid=1078401757) | CC BY-SA 4.0 | JPEG |
| 91 | 911520368740006 | [P18](https://www.wikidata.org/w/index.php?oldid=2499931233) | [Vlad2003](https://commons.wikimedia.org/w/index.php?oldid=1221078915) | CC BY-SA 3.0 | JPEG |
