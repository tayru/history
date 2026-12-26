import { archiveData, city, fmt } from './data';
import { Icon, useApp } from './ui';
import { collections } from './discoveries.mjs';
import './discover.css';

export function Discover({ count, random }) {
  const { go, show } = useApp();
  const lost = archiveData.catalog.filter((o) => o.lost);
  const open = (params) => go('atlas', { section: 'catalog', a: city, ...params });
  return (
    <section className="placeList discoverList">
      <div className="etop">Воронеж и область</div>
      <h2>Подборки</h2>
      <button onClick={random} disabled={!count} className="randomPlace">
        <Icon name="map-pin" />
        <span>Случайное место</span>
        <small>{count ? 'Из текущего списка · ' + fmt(count) : 'Список пуст'}</small>
      </button>
      <button className="discoverItem" onClick={() => open({ t: 'Утраченные' })}>
        <strong>Утраченный Воронеж</strong>
        <small>
          {lost.length} в каталоге · {lost.filter((o) => o.pos).length} на карте
        </small>
        <Icon name="chevron-right" />
      </button>
      <button className="discoverItem" onClick={() => show('oldCity')}>
        <strong>Исторические улицы</strong>
        <small>Прежние названия, дома и фотографии</small>
        <Icon name="chevron-right" />
      </button>
      {collections.map(({ id, title, ids, note }, i) => (
        <div key={id}>
          {i === 0 && <h3>Архитекторы</h3>}
          {i === 2 && <h3>Усадьбы и их владельцы</h3>}
          <button className="discoverItem" data-collection={id} onClick={() => open({ collection: id })}>
            <strong>
              {title} · {ids.length}
            </strong>
            <small>{note}</small>
            <Icon name="chevron-right" />
          </button>
        </div>
      ))}
    </section>
  );
}
