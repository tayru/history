import { applyCorrections } from './coordinate-corrections.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import references from './data/empire/guide-references.json' with { type: 'json' };
import guideNumbers from './data/empire/guide-numbers.json' with { type: 'json' };
import historical from './data/empire/history-notes.json' with { type: 'json' };
import notes from './data/empire/dagestan-notes.json' with { type: 'json' };
import fields from './data/empire/registry-fields.json' with { type: 'json' };
import osm from './data/empire/osm-points.json' with { type: 'json' };
import points from './data/empire/point-expansion.json' with { type: 'json' };

// Shared by the build, static pages and audits. The raw archives remain reproducible.
export function readDetails() {
  const details = JSON.parse(
    gunzipSync(readFileSync(new URL('./data/empire/details.json.gz', import.meta.url)))
  );
  const numbers = new Set(Object.values(details).map(d => d.voyageId).filter(Boolean));
  for (const [id, [number, rev]] of Object.entries(guideNumbers)) {
    const d = details[id];
    if (!d || d.voyageId || Number(d.rev) !== rev || !/^\d{10}$/.test(number) || numbers.has(number))
      throw Error('Проверить номер Викигида ' + id);
    d.voyageId = number;
    numbers.add(number);
  }
  for (const [id, { ref, number, rev, article, qid, page, author }] of Object.entries(references)) {
    const d = details[id];
    if (!d || d.ref !== ref || d.voyageId !== number || Number(d.rev) !== rev ||
        (article && (d.article || !qid || d.qid !== qid || !Number.isInteger(page) || /[<>|{}#]/.test(article))) ||
        (author && (d.author || /[<>|{}]/.test(author))))
      throw Error('Проверить источники карточки ' + id);
    if (article) d.article = article;
    if (author) d.author = author;
  }
  for (const [id, point] of Object.entries({ ...points, ...osm.records })) {
    const { pt, ref, region, source, revision, voyageId, match } = point;
    const d = details[id];
    const valid =
      source === 'osm'
        ? osm.records[id] === point &&
          !points[id] &&
          point.approx === true &&
          ['building-address', 'building-name'].includes(match) &&
          /^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/[1-9]\d*\/history\/[1-9]\d*$/.test(revision) &&
          point.attribution === '© OpenStreetMap contributors' &&
          point.licence === 'https://www.openstreetmap.org/copyright'
        : source === 'decree'
          ? point.approx === true && match === 'building-plan' && region === '38' &&
            Boolean(point.order) && /^https:\/\/www\.ogirk\.ru\/[^?#]+\.pdf#page=\d+$/i.test(revision)
        : source === 'registry'
          ? revision === 'https://opendata.mkrf.ru/opendata/7705851331-egrkn/' &&
            ['На карте', 'описание предмета охраны', 'Полный адрес'].includes(point.field)
          : source === 'voyage' &&
            /^https:\/\/ru\.wikivoyage\.org\/w\/index\.php\?oldid=\d+#\d+$/.test(revision) &&
            revision.endsWith('#' + voyageId) &&
            ['reg', 'name-address'].includes(match);
    if (
      !valid ||
      !d ||
      d.ref !== ref ||
      d.pt ||
      d.source ||
      d.approx ||
      !Array.isArray(pt) ||
      pt.length !== 2 ||
      !pt.every(Number.isFinite) ||
      Math.abs(pt[0]) > 180 ||
      Math.abs(pt[1]) > 90
    )
      throw Error('Проверить привязку координат ' + id);
    Object.assign(d, { pt, source, pointRevision: revision, pointRegion: region });
    if (point.approx === true) d.approx = true;
    if (match === 'building-name') d.pointByName = true;
    if (match === 'name-address') d.pointByAddress = true;
  }
  for (const [id, fieldsRow] of Object.entries(fields.records)) {
    const d = details[id];
    if (!d || d.ref !== fieldsRow.ref) throw Error('Проверить поля реестра ' + id);
    d.registryFields = fieldsRow;
  }
  for (const [id, record] of [...Object.entries(notes), ...Object.entries(historical)]) {
    const { ref, note, noteUrl, qid, wdRevision, previousNote } = record;
    const d = details[id];
    const matches = d && (id.startsWith('Q')
      ? d.source === 'wd' && !ref && id === qid && qid === d.qid && d.wdRevision === wdRevision &&
        Boolean(previousNote) && previousNote === d.note
      : Boolean(ref) && d.ref === ref && !d.note);
    if (!matches || d.noteUrl || !note?.trim() || !noteUrl?.startsWith('https://'))
      throw Error('Проверить историческую справку ' + id);
    Object.assign(d, { note, noteUrl });
  }
  applyCorrections(details);
  return details;
}
