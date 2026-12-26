import corrections from './data/empire/coordinate-corrections.json' with { type: 'json' };

export function applyCorrections(details) {
  for (const [id, record] of Object.entries(corrections)) {
    const d = details[id];
    const { previous, pt, revision, check } = record;
    if (!d || d.ref !== record.ref || d.qid !== record.qid || d.source || d.pt ||
        (record.complex !== undefined &&
          (!/^\d{10}$/.test(record.complex) || !record.checkUrl?.startsWith('https://'))) ||
        revision !== 'https://ru.wikivoyage.org/w/index.php?oldid=' + d.rev + '#' + d.voyageId ||
        ![previous, pt, check].every(p => p.length === 2 && p.every(Number.isFinite) &&
          Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90) ||
        111000 * Math.hypot((pt[0] - check[0]) * Math.cos(pt[1] * Math.PI / 180), pt[1] - check[1]) > 50)
      throw Error('Проверить исправление координат ' + id);
    d.correction = record;
  }
}
