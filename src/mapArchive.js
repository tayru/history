import { planSheets } from './data';
// Dates describe the source sheets, not necessarily the year of the survey.
const online = [
  ['14186023', '1846–1863 · Карта Шуберта, M-37'],
  ['14191920', '1919–1921 · Шуберт, переиздание'],
  ['14192824', '1928 · Воронежская губерния'],
  ['14193712', '1937 · План Воронежа'],
  ['14194210', '1942 · Немецкая карта окрестностей Воронежа'],
  ['141950', '1950 · Схема города на июль 1949 года'],
  ['1419648', '1964 · Спутниковый снимок'],
  ['14198217', '1982 · Спутниковый снимок, 6 июня'],
];

export const mapArchive = [
  ...Object.entries(planSheets).map(([year, plan]) => ({
    year: Number(year),
    title: plan.src ? year + ' · План Воронежа' : plan.name,
    overlay: !!plan.m,
  })),
  ...online.map(([code, title]) => ({ code, title, year: Number(title.slice(0, 4)) })),
].sort((a, b) => a.year - b.year);

const layerNames = {
  1760: 'Проект улиц М. Еремковского',
  1773: 'Город после пожара',
  1774: 'Проект планировки',
  1866: 'План губернского правления',
  1871: 'План А. А. Ильина',
  1910: 'План Воронежа',
  1989: 'Электротранспорт',
};
export const overlayPlans = mapArchive.filter((m) => m.overlay).map(({ year }) => ({
  year, title: layerNames[year],
}));
export const overlayYears = overlayPlans.map((m) => m.year);
export const planChoices = [...overlayYears, 0];
export const yearLabel = (y) => (y === 1760 ? '1760-е' : y || 'Сегодня');
export function planNote(year) {
  if (year === 1760) return 'Проект улиц · дата и привязка приблизительные';
  if (year === 1774) return 'Проект планировки · привязка приблизительная';
  if (year === 1773) return 'После пожара · привязка приблизительная';
  if (year === 1989) return 'Маршруты · привязка приблизительная';
  return 'Центр Воронежа · привязка приблизительная';
}
