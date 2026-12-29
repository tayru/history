const fs = require('fs'),
  z = require('zlib'),
  assert = require('node:assert');
const data = JSON.parse(
  fs.readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]
);
const rows = JSON.parse(z.gunzipSync(fs.readFileSync('dist/web/empire/all.gz')));
const input = fs
  .readFileSync('src/EmpireGallery.jsx', 'utf8')
  .replace("from './commonsThumbs.mjs'", "from '../src/commonsThumbs.mjs'")
  .replace("import { Link } from './ui';", 'const Link=({url,children})=><a href={url}>{children}</a>;')
  .replace(
    "import { empireMedia, catalogueImages, bridge } from './data';",
    'const {empireMedia,images:catalogueImages,bridge}=data;'
  );
const api = {};
const js = require('esbuild').transformSync(input, {
  jsx: 'automatic',
  loader: 'jsx',
  format: 'cjs',
}).code;
new Function('data', 'module', 'require', js)(data, api, require);
const { recordPhotos, picturesFor, riskLabel, registerPictures } = api.exports;
registerPictures(rows);
registerPictures(rows);

const render = require('react-dom/server').renderToStaticMarkup,
  el = require('react').createElement;
let cards = 0,
  total = 0,
  risk = 0,
  local = 0;
const unique = new Set();
const originals = require('../data/empire/towiki-review.json').records;
const checkedOrigins = new Set();
for (const [reg, title, , , , , , , , facts] of rows) {
  const pictures = picturesFor(reg);
  if (!pictures) continue;
  cards++;
  const o = { reg, title, facts };
  if (riskLabel(o)) risk++;
  for (const p of recordPhotos(o)) {
    total++;
    unique.add(p.url);
    if (p.remote) {
      const file = decodeURIComponent(p.url.split('/wiki/File:')[1]);
      const hash = require('node:crypto').createHash('md5').update(file).digest('hex');
      const audit = require('../data/empire/photo-expansion.json')[reg];
      const proof = originals[reg];
      if (proof) {
        assert.equal(file, proof.file);
        assert.equal(p.author, proof.author);
        assert.equal(p.license, proof.license);
        assert.equal(p.terms, proof.terms);
        assert(render(p.provenance).includes(proof.originRevision));
        assert(render(p.provenance).includes(proof.title));
        checkedOrigins.add(reg);
      }
      if (proof && proof.width < 960) {
        assert(proof.width >= 400 && /\.jpe?g$/i.test(file));
        assert.equal(p.src, 'https://upload.wikimedia.org/wikipedia/commons/' +
          hash[0] + '/' + hash.slice(0, 2) + '/' + encodeURIComponent(file));
      } else if (audit?.smallOriginal) {
        assert.equal(decodeURIComponent(p.src), decodeURIComponent(audit.preview));
        assert.match(p.src, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//);
      } else {
        assert(p.src.includes('/thumb/' + hash[0] + '/' + hash.slice(0, 2) + '/'));
        if (Buffer.byteLength(file) > 160) assert.match(p.src, /960px-thumbnail\.(jpg|png)$/);
      }
      if (p.verified) assert(p.source && p.verified);
    }
    if (!p.remote) {
      assert(fs.existsSync('dist/web/' + p.src));
      local++;
    }
    assert(p.src && p.url && p.author && p.license && p.terms);
    if (p.remote) assert(p.warning);
    if (p.verified) assert(render(p.provenance).includes('Викисклада'));
    if (p.verified && facts?.depictedPart) assert.equal(p.title, facts.depictedPart);
  }
}
console.log({ cards, total, unique: unique.size, risk, local });
assert.deepStrictEqual(checkedOrigins, new Set(Object.keys(originals)));
assert(cards >= 620 && total >= cards && unique.size > 620 && risk > 0 && local > 0);

// Render the production record and national adapter together with isolated map and archive services.
const readSource = (file) => fs.readFileSync('src/' + file + '.jsx', 'utf8');
const sheet = readSource('Empire').split('function Sheet(')[1].split('export function Empire(')[0];
const source = readSource('Records') + '\nexport function Sheet(' + sheet;
const code = require('esbuild').transformSync(source, {
  jsx: 'automatic',
  loader: 'jsx',
  format: 'cjs',
}).code;
const empty = () => null;
const services = {
  useApp: () => ({}),
  useArticle: () => [],
  satellite1964: empty,
  hasPhotoSource: require('../src/photoSources.mjs').hasPhotoSource,
  covered: () => false,
  archiveData: { editions: {} },
  regionData: { editions: {} },
  avenue: [],
  places: {},
  supplement: { meta: {}, extra: [] },
  catalogueImages: {},
  related: {},
  events: [],
  Icon: empty,
  dateLabel: require('../src/dateMeaning.mjs').dateLabel,
  selectedEpoch: require('../src/period.mjs').selectedEpoch,
  recordPeriods: (o) => [{ era: o.era, date: o.year }],
  RecordDates: empty,
  ProjectAuthor: empty,
  SupportFooter: empty,
  PhotoCredit: ({ credit, url }) => el('a', { href: url }, credit.join(' ')),
  Link: ({ url, children }) => el('a', { href: url }, children),
  arms: 'eagle.svg',
  Dialog: ({ children }) => children,
  Button: empty,
  usePhotoSwipe: () => ({}),
};
const mod = {};
const history = { state: {} };
const routes = [];
new Function(
  'module',
  'require',
  'history',
  'recordPhotos',
  'stories',
  'describe',
  'coordinateSource',
  'routes',
  'pairFor',
  'nearby',
  'mapLink',
  code
)(
  mod,
  (k) => (k.startsWith('.') ? services : require(k)),
  history,
  recordPhotos,
  new Map(),
  () => 'Справка\nУчётный номер — 12-345.',
  () => 'Каталог',
  routes,
  empty,
  () => [],
  require('../src/mapRoute.mjs').mapLink
);
for (const withMedia of [false, true])
  for (const located of [false, true]) {
    const [reg, title] = rows.find(([key]) => Boolean(picturesFor(key)) === withMedia);
    const o = {
      id: 'ru-' + reg,
      code: '36',
      reg,
      title,
      area: 'Регион',
      era: 'Имперский',
      epochs: ['Имперский'],
      facts: {},
      pt: located ? [39, 51] : [],
      pos: located ? [1, 2] : null,
    };
    const card = () => render(el(mod.exports.Sheet, { o }));
    const html = card();
    assert(html.includes('recordArms') && html.includes('recordRefs') && html.includes('Справка'));
    assert(html.includes('class="description">Справка</p>'));
    assert(html.indexOf('Учётный номер — 12-345.') > html.indexOf('id="recordRefs"'));
    routes.push({ id: 'walk-test', title: 'Пробный маршрут', stops: [{ reg: 'start' }, { reg }] });
    assert(card().includes('href="#region=36&amp;view=walks&amp;tour=walk-test&amp;step=2"'));
    routes.pop();
    assert.equal(html.includes('data-showpoint'), located);
    assert.equal(html.includes('class="recordCover"'), withMedia);
    assert.equal(html.includes('data-section="photos"'), withMedia);
    assert(!html.includes('id="recordMedia"'));
    assert(html.includes('data-has-media="' + withMedia + '"'));
    const photoTab = render(
      el(mod.exports.Record, {
        id: o.id,
        national: mod.exports.Sheet({ o }).props.national,
        snapshot: { section: 'photos' },
      })
    );
    assert.equal(photoTab.includes('id="recordMedia"'), withMedia);
    assert(photoTab.includes('data-has-media="' + withMedia + '"'));
    if (withMedia) {
      const p = picturesFor(reg)[0];
      assert(html.includes(p.license) && html.includes(p.url.replaceAll('&', '&amp;')));
      history.state = { atlasPhoto: { id: o.id, ...(p.remote ? { remote: p.src } : { local: 0 }) } };
      assert(card().includes('viewerStage'));
      history.state = {};
      assert(!card().includes('viewerStage'));
    }
  }
