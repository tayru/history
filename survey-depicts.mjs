// Reverse search. P180 is a discovery hint, never permission or a verified match.
// Run after node build.mjs --web --voronezh. Use --refresh to repeat past searches.
import { readFileSync, existsSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { setTimeout as pause } from 'node:timers/promises';
import { prepareCatalogue } from './src/catalogue.mjs';
import { publicationGaps } from './src/catalogVisibility.mjs';

const file = 'docs/voronezh-depicts25.json';
const output = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) :
  { method: 'Commons P180, namespace 6. Search candidates only. Check subject, credit, license and depicted work before use.', checks: {} };
const archive = JSON.parse(gunzipSync(readFileSync('dist/voronezh/voronezh.gz')));
const shell = JSON.parse(readFileSync('dist/voronezh/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]);
const { fullCatalog } = prepareCatalogue(archive, shell.images);
const ids = new Map();
for (const o of fullCatalog) {
  if (!/^Q[1-9]\d*$/.test(o.wd) || o.burialAt || o.exhibitAt || !publicationGaps(o).includes('photo')) continue;
  if (!ids.has(o.wd)) ids.set(o.wd, []);
  ids.get(o.wd).push(o.id);
}

let requests = 0;
async function search(items, offset=0, attempt=0) {
  if (requests++) await pause(900);
  const params = new URLSearchParams({
    action: 'query', list: 'search', srnamespace: 6, format: 'json', maxlag: 5, srprop: '',
    srsearch: 'haswbstatement:' + items.map(q => 'P180=' + q).join('|'), srlimit: 50, sroffset: offset,
  });
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + params, {
    headers: { 'User-Agent': 'VoronezhAtlas/1.4 (https://github.com/tayru/history)' },
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw Error('Commons ' + r.status);
  const data = await r.json();
  if (attempt < 2 && ['cirrussearch-too-busy-error', 'maxlag'].includes(data.error?.code)) {
    await pause(12000 * (attempt + 1));
    return search(items, offset, attempt + 1);
  }
  const total = data.query?.searchinfo?.totalhits;
  if (data.error || data.warnings || !Number.isInteger(total) || !Array.isArray(data.query?.search) ||
    (total > offset && !data.query.search.length) || data.query.searchinfo.suggestion)
    throw Error(JSON.stringify(data).slice(0, 300));
  return { hits: data.query.search.map(({pageid, title}) => [pageid, title]), next: data.continue?.sroffset, total };
}

function save() {
  const temp = file + '.' + process.pid + '.tmp';
  try {
    writeFileSync(temp, JSON.stringify(output, null, 2) + '\n');
    renameSync(temp, file);
  } finally { rmSync(temp, { force: true }); }
}

async function check(group) {
  const { hits, next, total } = await search(group);
  if (total && group.length > 1) {
    const mid = Math.ceil(group.length / 2);
    await check(group.slice(0, mid));
    await check(group.slice(mid));
    return;
  }
  let offset = next;
  while (offset != null && hits.length < 500) {
    const page = await search(group, offset);
    hits.push(...page.hits);
    offset = page.next;
  }
  if (offset == null && hits.length !== total) throw Error('Inconsistent total for ' + group);
  for (const q of group) {
    output.checks[q] = { ids: ids.get(q), date: new Date().toISOString().slice(0, 10), total, hits };
    if (total) console.log(q, ids.get(q), total, hits[0][1].slice(0, 80));
  }
  save();
}

const todo = [...ids.keys()].filter(q => process.argv.includes('--refresh') ||
  JSON.stringify(output.checks[q]?.ids) !== JSON.stringify(ids.get(q)));
console.log(ids.size, 'Wikidata IDs, pending', todo.length);
if (todo.length) {
  // Ensure an OR in the last position works before accepting empty batches.
  if (!(await search([...todo.slice(0, 19), 'Q243'])).total) throw Error('Positive control failed');
  for (let i=0; i<todo.length; i+=20) await check(todo.slice(i, i+20));
}
console.log('Searches', requests, 'with matches', [...ids.keys()].filter(q => output.checks[q].total).length);
