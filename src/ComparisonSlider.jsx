import { useState } from 'react';
import './comparison-slider.css';

// Keep the full native range for keyboard and touch. Only the strip along the
// divider receives pointer events on the map, so both sides remain pannable.
export function ComparisonSlider({ value, onChange, left, right, map = false }) {
  return (
    <div
      className={map ? 'comparisonSlider mapSlider' : 'comparisonSlider'}
      style={{ '--cut': value + '%' }}
    >
      <input
        type="range"
        min="0"
        max="100"
        aria-label={map ? 'Шторка исторической карты' : 'Граница между снимками'}
        aria-valuetext={`Слева ${left} · ${value}%, справа ${right} · ${100 - value}%`}
        value={value}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        onDoubleClick={() => onChange(50)}
      />
      <div className="curtain" aria-hidden="true">
        <span>
          <svg
            width="26"
            height="22"
            viewBox="0 0 26 22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m9 5-6 6 6 6m8-12 6 6-6 6" />
          </svg>
        </span>
      </div>
    </div>
  );
}

// Reviewed pairs only. Dates alone cannot distinguish a street panorama from
// a view of one building, or an interior from its facade.
const albumPairs = new Set(['37/42', '31/42', '52/51', '102/49']);
const recordPairs = new Map([
  ['3600350000', ['Grand_Hotel_in_Voronezh_(begining_of_the_XX_century).jpg', 'Гранд-Отель.JPG']],
  [
    '3600075000',
    [
      'Большая_Дворянская,_д._Самофалов,_Центральная_гостиница.jpg',
      'Здание_гостиницы_Самофалова,_Воронеж.jpg',
    ],
  ],
  ['3610026000', ['Гостиница_Бристоль.jpg', 'Здание_гостиницы_«Бристоль».JPG']],
  ['3610027000', ['Воронежский_городской_зимний_театр.jpg', 'Театр_драмы_им._Кольцова.jpg']],
  [
    '3600000706',
    [
      'Album_of_views_of_the_Gryaze-Tsaritsyn_railway._Part_1._10_Borisoglebsk_Station.jpg',
      'Борисоглебск_Вокзал.jpg',
    ],
  ],
]);

export function PhotoComparison({ items, record }) {
  const key = record || items.map((item) => item.pic).join('/');
  if (record) {
    const files = recordPairs.get(String(record));
    if (!files) return null;
    try {
      if (
        !files.every(
          (file, i) =>
            decodeURIComponent(items[i]?.url) === 'https://commons.wikimedia.org/wiki/File:' + file
        )
      )
        return null;
    } catch {
      return null;
    }
  } else if (!albumPairs.has(key)) return null;
  return <PhotoWipe key={key} items={items} record={record} />;
}

function PhotoWipe({ items, record }) {
  const [active, setActive] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(50);
  if (failed) return <small role="status">Для сравнения нужно загрузить оба снимка.</small>;
  return (
    <aside className="photoWipe">
      <button type="button" aria-expanded={active} onClick={() => setActive(!active)}>
        {active ? 'Показать рядом' : 'Сравнить шторкой'}
      </button>
      {active && (
        <>
          <div className="wipeStage" data-record={record} style={{ '--position': position + '%' }}>
            {items.map(({ src, date, title }) => (
              <img
                key={date}
                src={src}
                alt={title + ' · ' + date}
                draggable={false}
                onError={() => setFailed(true)}
              />
            ))}
            {position > 35 && <b>{items[0].date}</b>}
            {position < 80 && <b className="wipeRight">{items[1].date}</b>}
            <ComparisonSlider
              value={position}
              onChange={setPosition}
              left={items[0].date}
              right={items[1].date}
            />
          </div>
          <small>Ракурсы различаются. Полные снимки и подписи — под сравнением.</small>
        </>
      )}
    </aside>
  );
}
