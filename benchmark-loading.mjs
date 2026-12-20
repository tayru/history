// Run after npm run preview. Compare local cold starts without third-party media traffic.
import { chromium } from 'playwright-core';
const base = 'http://127.0.0.1:4173/',
  rounds = 3;

const dec = (n) => Math.round(n * 10) / 10;
const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
const runs = [];
function save() {
  const summary = [];
  for (const key of new Set(runs.map((r) => r.key))) {
    const subset = runs.filter((r) => r.key === key);
    const x = { key, n: subset.length };
    for (const field of [
      'html',
      'htmlRaw',
      'totalBytes',
      'totalBody',
      'images',
      'req',
      'data',
      'fcp',
      'rows',
      'ready',
      'dcl',
      'clickMs',
    ])
      x[field] = median(subset.map((r) => r[field]));
    x.range = subset.map((r) => r.ready);
    summary.push(x);
  }

  if (summary.length === 6 && summary.every((s) => s.n === rounds)) console.table(summary);
}

async function trial(browser, route, mob, i) {
  const ctx = await browser.newContext(
    mob
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 800 } }
  );
  try {
    const p = await ctx.newPage();
    const errors = [],
      failed = [];
    p.setDefaultTimeout(13000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)));
    p.on('requestfailed', (r) => {
      if (r.url().startsWith(base)) failed.push(r.url().slice(0, 120));
    });
    const c = await ctx.newCDPSession(p);
    await c.send('Network.enable');
    await c.send('Network.setBlockedURLs', {
      urls: ['https://*', 'http://*.org/*', 'http://*.ru/*', 'http://*.com/*'],
    });
    await c.send('Network.setCacheDisabled', { cacheDisabled: true });
    await p.addInitScript(() => {
      performance.setResourceTimingBufferSize(1500);
      const v = (window.__times = {});
      const obs = new MutationObserver(() => {
        const row = document.querySelector('#rgRows .placeDetails:not([disabled])'),
          legend = document.querySelector('#rgLegend');
        if (!row || !row.getClientRects().length) return;
        if (v.rows === undefined) v.rows = performance.now();
        if (!legend || !/[0-9]/.test(legend.textContent)) return;
        obs.disconnect();
        v.legend = legend.textContent;
        requestAnimationFrame(() => requestAnimationFrame(() => (v.ready = performance.now())));
      });
      obs.observe(document, { subtree: true, childList: true, characterData: true });
    });
    const doc = await p.goto(base + route, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__times?.ready > 0);
    await p.waitForTimeout(500);
    const result = await p.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const resources = [nav, ...performance.getEntriesByType('resource')]
        .filter((e) => e.name.startsWith(location.origin))
        .map((e) => ({
          path: new URL(e.name).pathname,
          type: e.initiatorType,
          transfer: e.transferSize,
          body: e.encodedBodySize,
          raw: e.decodedBodySize,
          start: Math.round(e.startTime),
          end: Math.round(e.responseEnd),
        }));
      return {
        ...window.__times,
        count: document.querySelector('#placeCount')?.innerText,
        dcl: nav.domContentLoadedEventEnd,
        fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        resources,
      };
    });
    const { resources: a } = result;
    const first = a[0];
    const clickMs = await p.evaluate(async () => {
      const now = performance.now();
      document.querySelector('#rgRows .placeDetails').click();
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        if (document.querySelector('dialog #recordIntro h2')) return performance.now() - now;
      }
      return -1;
    });
    const x = {
      key: (mob ? 'mobile' : 'desktop') + (route || '#all'),
      i,
      html: first.body,
      htmlRaw: first.raw,
      encoding: doc.headers()['content-encoding'],
      etag: doc.headers().etag,
      totalBytes: a.reduce((n, r) => n + r.transfer, 0),
      totalBody: a.reduce((n, r) => n + r.body, 0),
      images: a.filter((r) => r.type === 'img').reduce((n, r) => n + r.body, 0),
      req: a.length,
      data: a.filter((r) => r.path.endsWith('.gz')).reduce((n, r) => n + r.body, 0),
      ...result,
      clickMs: dec(clickMs),
      errors,
      failed,
      duplicates: a.filter((r, i) => a.findIndex((v) => v.path === r.path) !== i).map((r) => r.path),
    };
    for (const type of ['rows', 'ready', 'dcl', 'fcp']) x[type] = dec(x[type]);
    console.log(
      x.key,
      i,
      x.html,
      x.totalBytes,
      x.ready,
      x.clickMs,
      x.legend,
      x.errors.length,
      x.failed.length,
      x.duplicates.length
    );
    runs.push(x);
    save();
  } finally {
    await ctx.close();
  }
}
(async () => {
  const b = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  console.log('Chrome', b.version());
  try {
    for (let i = 1; i <= rounds; i++)
      for (const mob of [false, true])
        for (const route of ['', '#region=78', '#voronezh']) {
          try {
            await trial(b, route, mob, i);
          } catch (err) {
            console.error(route, mob, err.message.slice(0, 240));
            throw err;
          }
        }
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err.message.slice(0, 250));
  process.exitCode = 1;
});
