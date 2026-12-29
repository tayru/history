import { stories } from './storyAlbum';
import { atlasYear } from './period.mjs';
import {
  lite,
  renames,
  events,
  onPilot,
  credits,
  periods,
  material,
  districts,
  areaLabel,
  local,
  clarify,
  regionData,
  cat,
  library,
  extraFrames,
  dataIndex,
  addressMatches,
  photoObjects,
} from './data';
const labels = {
  photos: 'Фотоархив',
  renames: 'Старые названия',
  districts: 'Районы и округа',
  local: 'Города и сёла',
  events: 'Хроника',
  catalog: 'Объекты',
  library: 'Библиотека',
};
const entries = [];
function add(m, x, title, sub, extra = '', alias = '') {
  const index = lite([title, sub, dataIndex.get(x) || '', extra].join(' '));
  entries.push({ m, x, title, sub, index, head: lite(title), alias: lite(alias), id: entries.length });
}
onPilot(() => {
for (const p of stories)
  add(
    'photos',
    p,
    p.title,
    p.address,
    [
      p.lead,
      p.p1,
      p.p2,
      ...p.frames.flatMap((f) => [f[2], f[3], material(f), p.record ? f[4].author : credits[f[0]]?.[0], periods[f[1]]]),
    ].join(' '),
    (p.record || photoObjects.get(p.id))?.streetAliases || ''
  );
for (const { f } of extraFrames) add('photos', f, f[3], f[2], [f[4], f[6], material(f)].join(' '));
// For equal search ranks, show the whole street before individual house numbers.
for (const x of [...renames].sort((a, b) => Number(!!a.byObject) - Number(!!b.byObject)))
  add(
    'renames',
    x,
    x.before + (x.after ? ' → ' + x.after : ''),
    [x.date, x.kind, x.scope === 'locality' ? areaLabel(x.area) : x.place || areaLabel(x.area)].filter(Boolean).join(' · ')
  );
for (const x of districts)
  add('districts', x, areaLabel(x.name), x.center === x.name ? x.title : x.center + ' · ' + x.title);
for (const x of local)
  add(
    'local',
    x,
    x[1],
    [
      x[2],
      x.names?.map((row) => row.before).join(', '),
      x[0] === x[1] ? '' : areaLabel(x[0]),
      clarify(x[3]),
      regionData.localNotes[x[3]] ? 'Упразднение в 2026 г.' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  );
for (const x of events)
  add(
    'events',
    x,
    x.title,
    [x.date, x.place, x.topic].join(' · '),
    [x.flag, ...x.sources.map((s) => s[0])].join(' ')
  );
for (const x of cat)
  add(
    'catalog',
    x,
    x.title,
    [x.town || areaLabel(x.area), x.address, atlasYear(x)].filter(Boolean).join(' · '),
    x.note || '',
    x.streetAliases || ''
  );
for (const x of library)
  add('library', x, x.title, [x.period, x.org].filter(Boolean).join(' · '), x.access);

});
export { labels, entries };
import { historicAddress } from './address.mjs';
export function search(query) {
  const key = lite(query),
    words = key.split(' ');
  if (!key) return [];
  const exact = addressMatches(query);
  if (exact)
    return entries
      .filter((e) => e.m === 'catalog' && exact.has(e.x))
      .map((e) => ({ e, rank: 0, indirect: historicAddress(query, e.x) }));
  const found = [];
  const match = (s) => words.every((w) => s.includes(w));
  for (const e of entries) {
    const indirect = !match(e.index);
    if (indirect && (!e.alias || !match(e.index + ' ' + e.alias))) continue;
    const rank = indirect
      ? 7
      : e.head === key
        ? 0
        : e.head.startsWith(key + ' ')
          ? 1
          : e.head.includes(key)
            ? 2
            : match(e.head)
              ? 3
              : lite(e.sub).includes(key)
                ? 4
                : 5;
    found.push({ e, rank, indirect });
  }
  return found.sort((a, b) => a.rank - b.rank);
}
