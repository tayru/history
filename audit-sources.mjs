import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
const out = 'dist/rights/sources/';
mkdirSync(out, { recursive: true });
const rows = readFileSync('data/CREDITS.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) =>
    l
      .slice(1, -1)
      .split('","')
      .map((s) => s.replaceAll('""', '"'))
  );
const groups = [];
for (const [file, author, license, url, terms, hash] of rows.sort(
  (a, b) => Number(b[2] === 'Public domain') - Number(a[2] === 'Public domain')
)) {
  const u = new URL(url),
    title = decodeURIComponent(u.pathname.slice(6)).replaceAll('_', ' ').normalize();
  if (!['ru.wikivoyage.org', 'commons.wikimedia.org'].includes(u.hostname)) throw Error(url);
  const item = { file, author, license, url, hash, title };
  const key = out + hash + '.json';
  if (
    !process.argv.includes('--refresh') &&
    existsSync(key) &&
    JSON.parse(readFileSync(key)).url === url
  )
    continue;
  let g = groups.at(-1),
    n = encodeURIComponent(title).length + 3;
  if (!g || g.host !== u.hostname || g.size + n > 6200 || g.items.length >= 40) {
    g = { host: u.hostname, size: 0, items: [] };
    groups.push(g);
  }
  g.items.push(item);
  g.size += n;
}
async function request(host, items) {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: 2,
    curtimestamp: 1,
    redirects: 1,
    prop: 'imageinfo|revisions',
    rvslots: 'main',
    rvprop: 'ids|timestamp|content',
    iiprop: 'timestamp|sha1|extmetadata',
    titles: [...new Set(items.map((x) => x.title))].join('|'),
    maxlag: 5,
  });
  for (let i = 0; i < 4; i++) {
    await wait(450);
    const r = await fetch('https://' + host + '/w/api.php?' + q, {
      headers: { 'User-Agent': 'VoronezhAtlas/1.5 (https://github.com/tayru/history)' },
      signal: AbortSignal.timeout(30000),
    });
    if (r.status === 429) {
      await wait(Math.max(10, Number(r.headers.get('Retry-After')) || 10) * 1000);
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status);
    const v = await r.json();
    if (v.error?.code === 'maxlag') {
      await wait(6000);
      continue;
    }
    if (!v.query || v.continue) throw Error(JSON.stringify(v.error || v.continue));
    const aliases = new Map(
      [...(v.query.normalized || []), ...(v.query.redirects || [])].map((x) => [x.from, x.to])
    );
    for (const item of items) {
      let t = item.title;
      for (let j = 0; j < 5 && aliases.has(t); j++) t = aliases.get(t);
      const page = v.query.pages.find((p) => p.title === t);
      if (!page) {
        throw Error('unmatched ' + item.file);
      }
      writeFileSync(
        out + item.hash + '.json',
        JSON.stringify({ url: item.url, checked: v.curtimestamp, page })
      );
    }
    return;
  }
  throw Error('rate limit');
}
let failures = 0;
for (const [i, g] of groups.entries()) {
  try {
    await request(g.host, g.items);
  } catch (e) {
    failures++;
    console.log(i, e.message);
    if (/rate limit|403/.test(e.message)) throw e;
  }
  if (i % 10 === 0) console.log(i, groups.length);
}

if (failures) process.exitCode = 1;
