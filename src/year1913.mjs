// An upper bound for a single, unambiguous register date. Reject vague
// ranges crossing the cutoff and compound dates (e.g. a later reconstruction).
export function datedBy1913(value, cutoff = 1913) {
  const s = String(value || '')
    .trim()
    .replace(/Х/g, 'X')
    .replace(/[–—−]/g, '-');
  const years = /^([12]\d{3})(?:\s*-\s*([12]\d{3}))?\s*(?:гг?\.?|год[аы]?)?$/i.exec(s);
  if (years) {
    const end = Number(years[2] || years[1]);
    return Number(years[1]) <= end && end <= cutoff;
  }
  const decade = /^([12]\d{2}0)-[ех](?:\s+(?:гг?\.?|год[аы]?))?$/i.exec(s);
  if (decade) return Number(decade[1]) + 9 <= cutoff;
  const century =
    /^(?:(?:нач\.|начало|кон\.|конец|сер\.|середина|(?:[12](?:-я)?|первая|вторая)\s+(?:пол\.|половина))\s*)?(XVI|XVII|XVIII|XIX)\s*(?:в\.?|век[а]?)$/i.exec(
      s
    );
  return (
    !!century && { XVI: 1600, XVII: 1700, XVIII: 1800, XIX: 1900 }[century[1].toUpperCase()] <= cutoff
  );
}

export function in1913(o, cutoff = 1913) {
  if (o.facts.lostYear && Number(o.facts.lostYear) <= cutoff) return false;
  if (
    o.episode &&
    (cutoff === 1913 || (Number.isInteger(o.episode.existsBy) && o.episode.existsBy <= cutoff))
  )
    return true;
  return (
    !o.facts.dateInfo &&
    o.facts.types?.includes('Памятник градостроительства и архитектуры') &&
    !/^(?:могил|памятник |место |памятное место|бюст |обелиск |захоронение|мемориал)/i.test(o.title) &&
    datedBy1913(o.year, cutoff)
  );
}
export function places1913(rows, storiesOnly = false, cutoff = 1913) {
  const stories = [],
    registry = [];
  for (const o of rows) {
    if (storiesOnly && !o.episode) continue;
    if (!in1913(o, cutoff)) continue;
    (o.episode ? stories : registry).push(o);
  }
  return stories.concat(registry);
}
