import { build } from 'esbuild';

import fs from 'node:fs';
const base = '../../dist/web';
const original = fs.readFileSync(base + '/index.html', 'utf8');
for (const f of fs.readdirSync(base))
  if (f !== 'index.html') fs.cpSync(base + '/' + f, 'dist/' + f, { recursive: true });
for (const gl of [true, false]) {
  const { outputFiles } = await build({
    entryPoints: ['../../src/main.jsx'],
    bundle: true,
    loader: { '.png': 'dataurl' },
    jsx: 'automatic',
    outfile: 'dist/atlas.js',
    minify: true,
    write: false,
    define: {
      __YA_KEY__: JSON.stringify(
        fs.existsSync('../../.env.yandex.local')
          ? fs.readFileSync('../../.env.yandex.local', 'utf8').trim()
          : ''
      ),
    },
  });
  const get = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
  const head = original.slice(0, original.indexOf('<style>'));
  const data = original.slice(
    original.indexOf('</style>'),
    original.lastIndexOf('</script><script>') + 9
  );
  if (!data.includes('id="data"')) throw Error('Missing atlas data');
  fs.writeFileSync(
    gl ? 'dist/maplibre.html' : 'dist/index.html',
    head +
      '<link rel="icon" href="data:,">' +
      '<style>' +
      get('.css') +
      data +
      '<script>' +
      get('.js').replace(/<\/script/gi, '<\\/script') +
      '</script></body></html>'
  );
}
