// Read cached ru.wikivoyage.org API replies (query, revisions, rvslots=main,
// rvprop=ids|content) from command-line arguments. Emit only unambiguous number pairs.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const details = JSON.parse(gunzipSync(readFileSync('data/empire/details.json.gz')));
const byReg = new Map(), byNumber = new Map();
function pair(reg, number) {
  if (!byReg.has(reg)) byReg.set(reg, new Set());
  if (!byNumber.has(number)) byNumber.set(number, new Set());
  byReg.get(reg).add(number);
  byNumber.get(number).add(reg);
}
for (const [reg, row] of Object.entries(details)) {
  if (row.voyageId) pair(reg, row.voyageId);
}
const rows = new Map();
for (const path of process.argv.slice(2)) {
  for (const page of JSON.parse(readFileSync(path)).query.pages) {
    if (!page.title.startsWith('Культурное наследие России/')) continue;
    for (const rev of page.revisions || []) {
      const text = rev.slots.main.content.replace(/<!--[\s\S]*?-->/g, '');
      for (const part of text.split(/\{\{\s*monument\s*\|/i).slice(1)) {
        const fields = part.split('}}')[0].split('|');
        const get = key => {
          const values = fields.map(x => x.trim().split(/\s*=\s*/)).filter(a => a[0] === key);
          return values.length === 1 && values[0].length === 2 ? values[0][1] : '';
        };
        const reg = get('knid-new'), number = get('knid');
        if (!/^\d{15}$/.test(reg) || !/^\d{10}$/.test(number) || /^0+$/.test(number)) continue;
        pair(reg, number);
        const row = details[reg];
        if (!row || row.voyageId || String(rev.revid) !== String(row.rev)) continue;
        rows.set(reg, [number, rev.revid]);
      }
    }
  }
}
const stable = [...rows].filter(([reg, [number]]) =>
  byReg.get(reg).size === 1 && byNumber.get(number).size === 1
).sort(([a],[b]) => a.localeCompare(b));
console.log(JSON.stringify(Object.fromEntries(stable)));
