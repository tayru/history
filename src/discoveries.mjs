// Curated from the individual catalogue titles and cited notes in stories.json.
// A person mentioned in passing is not sufficient to establish authorship.
export const collections = [
  {
    id: 'zamyatnin',
    group: 'architect',
    title: 'Михаил Замятнин',
    note: 'Два банка, музыкальное училище, казармы и дом архитектора на Алексеевского.',
    ids: [
      '3600043000',
      '3630087000',
      '3630094000',
      '3600027000',
      '3630050000',
      '3600530000',
      '3600018000',
      '3600340000',
      '3600089000',
      '3640011001',
    ],
  },
  {
    id: 'baranov',
    group: 'architect',
    title: 'Александр Баранов',
    note: 'От купеческих домов и прогимназии до винного склада и городских боен.',
    ids: [
      '3630130000',
      '3600314000',
      '3630174000',
      '3600077000',
      '3600091000',
      '3600315000',
      '3640065000',
      '3600039000',
      '3640079000',
    ],
  },
  {
    id: 'gardeniny',
    group: 'family',
    title: 'Гарденины',
    note: 'Дома суконных фабрикантов, усадебная церковь и бывший фабричный корпус «Арсенал».',
    ids: [
      '3610030000',
      '3610030001',
      '3610030005',
      '3610030006',
      '3600352000',
      '3600352001',
      '3600347000',
      '3640029000',
    ],
  },
  {
    id: 'tulinovy',
    group: 'family',
    title: 'Тулиновы',
    note: 'Дом на Большой Дворянской и разные годы жизни усадьбы Тулиновых-Вигеля.',
    ids: ['3600320000', '3610025000', '3610002000', '3610002001', '3610002002', '3610002003', '3610002005'],
  },
  {
    id: 'yakovlevy',
    group: 'family',
    title: 'Яковлевы',
    note: 'Дом Алексея Яковлева и три флигеля у железной дороги на улице Швейников.',
    ids: ['3630140000', '3630140001', '3630140002', '3630140003', '3630140004'],
  },
  {
    id: 'samofalovy',
    group: 'family',
    title: 'Самофаловы',
    note: 'Колокольный завод, приют, доходный дом и гостиница «Центральная».',
    ids: ['vrn-gymnasium-2', '3600317000', '3600320000', '3600075000', '3600076000', '3640132000'],
  },
];

export const byCollection = new Map(collections.map((group) => [group.id, group]));

export function pickPlace(items, previous, draw = Math.random) {
  const pool = items.length > 1 ? items.filter((o) => o.id !== previous) : items;
  return pool[Math.floor(draw() * pool.length)];
}
