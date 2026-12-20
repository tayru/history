import { cityNames, epochs } from './cityEpochs.mjs';
import { planYear } from './planRegistry.mjs';
import { mapLink, readRoute } from './mapRoute.mjs';
import './city-epochs.css';

const cities = Object.keys(cityNames).sort((a, b) => cityNames[a].localeCompare(cityNames[b], 'ru'));
export function CityEpochs({ id, year, added, samples, filter, route, change }) {
  const previous = epochs[epochs.indexOf(year) - 1];
  const plan = planYear(id);
  function choose(next) {
    const patch = { collection: (added && next !== epochs[0] ? 'new' : 'city') + next };
    filter(patch);
  }
  return (
    <section className="epochPanel" aria-label="Как менялся город">
      <div className="epochHead">
        <strong>Как менялся город</strong>
        <select
          aria-label="Город для сравнения"
          value={id}
          onChange={(e) =>
            change(readRoute(mapLink({ id: e.target.value, view: 'map', collection: route.collection })))
          }
        >
          {cities.map((k) => (
            <option key={k} value={k}>
              {cityNames[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="epochYears" role="group" aria-label="Год сравнения">
        {samples.map((s) => (
          <button
            key={s.year}
            aria-label={'К ' + s.year + ' году, объектов ' + s.all.length}
            onClick={() => choose(s.year)}
            aria-pressed={year === s.year}
          >
            {s.year}
            <small>{s.all.length}</small>
          </button>
        ))}
      </div>
      <div className="epochOptions">
        {previous && (
          <button
            aria-pressed={added}
            onClick={() => filter({ collection: (added ? 'city' : 'new') + year })}
          >
            {added ? 'Показать все к ' + year + ' году' : 'Только за ' + (previous + 1) + '–' + year}
          </button>
        )}
        {plan && !route.sheet && (
          <a href={mapLink({ ...route, view: 'map', sheet: 'split', amount: 50 })}>План {plan} года</a>
        )}
        {id === '36' && <a href="?plans=1910&blend=split&amount=50">План 1910 года</a>}
      </div>
      <details>
        <summary>Как считали объекты</summary>
        <p>
          Под каждым годом указано число объектов до применения фильтров. Берём адреса в радиусе 5 км от
          точки с медианными координатами городских объектов. Учтены только места с координатами и
          подходящей датировкой. Ноль означает, что таких записей нет.
        </p>
        <p>
          Отбор за период показывает, какие места добавились с предыдущего среза. Год может относиться к
          перестройке. Состав реестра неполный. Год архивного плана при переключении остаётся прежним.
        </p>
      </details>
    </section>
  );
}
