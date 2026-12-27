import { archiveData, city, fmt, idMap } from './data';
import { Icon, useApp } from './ui';
import { collections } from './discoveries.mjs';
import './discover.css';

export function Discover({ count, random }) {
  const { go, show } = useApp();
  const lost = archiveData.catalog.filter((o) => o.lost && o.pos);
  const groups = [
    ['Архитекторы', collections.slice(0, 2)],
    ['Усадьбы и их владельцы', collections.slice(2)],
  ];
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
      {lost.length > 0 && (
        <button className="discoverItem" onClick={() => open({ t: 'Утраченные' })}>
          <strong>Утраченный Воронеж</strong>
          <small>На карте · {fmt(lost.length)}</small>
          <Icon name="chevron-right" />
        </button>
      )}
      <button className="discoverItem" onClick={() => show('oldCity')}>
        <strong>Исторические улицы</strong>
        <small>Прежние названия, дома и фотографии</small>
        <Icon name="chevron-right" />
      </button>
      {groups.map(([label, items]) => {
        const visible = items.map((item) => ({
          ...item,
          size: item.ids.filter((id) => idMap.get(id)?.pos).length,
        })).filter((item) => item.size);
        return visible.length > 0 && (
          <div key={label}>
            <h3>{label}</h3>
            {visible.map(({ id, title, ids, note, size }) => (
              <button key={id} className="discoverItem" data-collection={id} onClick={() => open({ collection: id })}>
                <strong>{title} · {size}</strong>
                {size === ids.length && <small>{note}</small>}
                <Icon name="chevron-right" />
              </button>
            ))}
          </div>
        );
      })}
    </section>
  );
}
