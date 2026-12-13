import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

test('Областной каталог отделяет текст и подписи от внешнего HTML', async (t) => {
  const b = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => b.close());
  const p = await b.newPage();
  const result = await build({
    stdin: {
      contents: "export { readArticle } from './Regional.jsx'",
      resolveDir: fileURLToPath(new URL('../src/', import.meta.url)),
    },
    plugins: [
      {
        name: 'mock-ui',
        setup(ctx) {
          ctx.onResolve({ filter: /^\.\/ui$/ }, () => ({ path: 'ui', namespace: 'mock' }));
          ctx.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
            contents: 'export const Link=null',
          }));
        },
      },
    ],
    bundle: true,
    format: 'iife',
    globalName: 'catalog',
    write: false,
  });
  await p.addScriptTag({ content: result.outputFiles[0].text });
  const data = await p.evaluate(() => {
    const src = 'https://vrn-heritage.ru/wp-content/uploads/2022/09/test.jpg';
    const rendered =
      '<figure><img onerror="window.bad=true" src="' +
      src +
      '"><figcaption>Фото 2020 года</figcaption></figure><p>Храм на окраине.</p><img src="' +
      src +
      '"><img src="https://example.com/x.jpg"><script>window.bad=true</script>';
    const article = window.catalog.readArticle(
      { id: 42, content: { rendered } },
      { id: 42, title: 'Храм' }
    );
    return { ...article, bad: !!window.bad };
  });
  assert.equal(data.bad, false);
  assert.deepEqual(data.paragraphs, ['Храм на окраине.']);
  assert.equal(data.pictures.length, 1);
  assert.equal(data.pictures[0].title, 'Фото 2020 года');
});
