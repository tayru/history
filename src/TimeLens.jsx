import { useId, useState } from 'react';
import { commonsThumbs, tryNextImage } from './commonsThumbs.mjs';
import { displayAuthor, editionNote, licenseName } from './photoCredits.mjs';
import { cardNotes } from './data';
import './time-lens.css';

const sides = ['before', 'after'];

function Reference({ href, children }) {
  return /^https?:\/\//i.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
    </a>
  ) : null;
}

function Attribution({ frame }) {
  const license = licenseName(frame.license);
  const card = cardNotes[frame.url];
  const revision = frame.revision || card?.revision;
  return (
    <div className="tlCredit">
      <p>
        <b>{frame.year}</b> · {card?.attributed && 'По данным Викисклада · '}{displayAuthor(frame.author)}
      </p>
      <div>
        <Reference href={frame.url}>Источник</Reference>
        {frame.terms ? <Reference href={frame.terms}>{license}</Reference> : license}
        {revision && <Reference href={revision}>Версия описания</Reference>}
      </div>
      {editionNote(card) && <p className="cardNote">{editionNote(card)}</p>}
      {card?.note && (
        <p className="cardNote">
          {card.note}
          {card.url && (
            <>
              {' '}
              <Reference href={card.url}>{card.label}</Reference>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function Photograph({ title, frame, failed, setFailed }) {
  const [loaded, setLoaded] = useState(false);
  if (failed)
    return (
      <div className="tlFallback">
        <span role="status">Снимок {frame.year} недоступен</span>
        <button type="button" onClick={() => setFailed(false)}>
          Загрузить снова
        </button>
      </div>
    );
  const { remote, thumb } = frame.src ? { remote: frame.src } : commonsThumbs(frame.file, frame.hash);
  return (
    <>
      {!loaded && <span className="tlLoading">Загрузка…</span>}
      <img
        alt={title + ' · ' + frame.year}
        src={frame.original || remote}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={(e) => {
          if (frame.src || !tryNextImage(e.currentTarget, frame.original || remote, thumb))
            setFailed(true);
        }}
      />
    </>
  );
}

function Comparison({ pair }) {
  const [alongside, setAlongside] = useState(!!pair.adjacent);
  const heading = useId();
  const guide = useId();
  const [position, setPosition] = useState(50);
  const [failed, setFailed] = useState(() => {
    const offline =
      typeof location !== 'undefined' && (location.protocol === 'file:' || !navigator.onLine);
    return { before: offline && !pair.before.src, after: offline && !pair.after.src };
  });
  const missing = failed.before || failed.after;
  const adjacent = alongside || missing;
  return (
    <section className="timeLens" aria-labelledby={heading}>
      <div className="tlHead">
        <h2 id={heading}>{pair.title}</h2>
        <div className="tlModes" role="group" aria-label="Сравнить снимки">
          <button
            type="button"
            aria-pressed={!adjacent}
            disabled={missing}
            onClick={() => setAlongside(false)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M12 2v20M5 9h4M5 12h4M5 15h4" />
            </svg>
            Шторка
          </button>
          <button type="button" aria-pressed={adjacent} onClick={() => setAlongside(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
              <rect x="2" y="5" width="8" height="14" rx="1.5" />
              <rect x="14" y="5" width="8" height="14" rx="1.5" />
            </svg>
            Рядом
          </button>
        </div>
      </div>
      <div className={'tlStage' + (adjacent ? ' tlAdjacent' : '')} style={{ '--split': position + '%' }}>
        {sides.map((side) => (
          <div className="tlFrame" key={side} data-side={side}>
            <Photograph
              title={pair.title}
              frame={pair[side]}
              failed={failed[side]}
              setFailed={(value) => setFailed((current) => ({ ...current, [side]: value }))}
            />
            {!failed[side] &&
              (adjacent ||
                (side === 'before' ? position : 100 - position) >
                  (String(pair[side].year).length > 5 ? 43 : 30)) && (
                <span className="tlYear" aria-hidden="true">
                  {pair[side].year}
                </span>
              )}
          </div>
        ))}
        {!adjacent && (
          <>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              aria-label="Граница между снимками"
              aria-describedby={guide}
              aria-valuetext={
                pair.before.year +
                ' · ' +
                position +
                '%, ' +
                pair.after.year +
                ' · ' +
                (100 - position) +
                '%'
              }
              value={position}
              onChange={(e) => setPosition(e.currentTarget.valueAsNumber)}
            />
            <div className="tlDivider" aria-hidden="true">
              <span>
                <svg
                  viewBox="0 0 28 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                >
                  <path d="m9 7-5 5 5 5m10-10 5 5-5 5" />
                </svg>
              </span>
            </div>
          </>
        )}
      </div>
      {pair.note && <p className="tlNote">{pair.note}</p>}
      <div className="tlCredits">
        {sides.map((side) => (
          <Attribution key={side} frame={pair[side]} />
        ))}
      </div>
      <p id={guide} className="tlGuide">
        {missing
          ? 'Для сравнения нужны оба снимка. Ссылки на источники сохранены.'
          : adjacent
            ? 'Оба снимка показаны целиком, в уменьшенном размере.'
            : 'Двигайте границу пальцем или стрелками. Края снимков обрезаны. В режиме «Рядом» видны полные кадры.'}
      </p>
    </section>
  );
}

export function TimeLens({ pair }) {
  return pair ? <Comparison key={pair.id} pair={pair} /> : null;
}
