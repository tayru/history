import { city, fmt, idMap } from './data';
import { Icon, useApp } from './ui';
import { collections } from './discoveries.mjs';
import './discover.css';

const sections = [
  ['architect', 'Архитекторы', 'Проекты и места жизни'],
  ['family', 'Семьи Воронежа', 'Дома, усадьбы и предприятия'],
];

export function Discover({ count, random }) {
  const { go, show } = useApp();
  const available = collections.map((item) => ({
    ...item,
    size: item.ids.filter((id) => idMap.get(id)?.pos).length,
  })).filter((item) => item.size);
  return (
    <section className="placeList discoverList">
      <div className="etop">Воронеж</div>
      <h2>Архитекторы и семьи</h2>
      {sections.map(([group, title, caption]) => {
        const items = available.filter((item) => item.group === group);
        return items.length > 0 && (
          <section key={group} className="peopleGroup" aria-label={title}>
            <h3>{title}</h3>
            <p>{caption}</p>
            <div className="peopleGrid">
              {items.map(({ id, title, size }) => (
                <button key={id} data-collection={id}
                  onClick={() => go('atlas', { section: 'catalog', a: city, collection: id })}>
                  <strong>{title}</strong>
                  <span>{fmt(size)}</span>
                  <Icon name="chevron-right" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <div className="discoverLinks">
        <button onClick={() => show('oldCity')}>Исторические улицы</button>
        <button onClick={random} disabled={!count} className="randomPlace"
          title={count ? 'Из текущего списка · ' + fmt(count) : 'Список пуст'}>
          Случайное место
        </button>
      </div>
    </section>
  );
}
