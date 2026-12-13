import { build, context } from 'esbuild';
import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const json = (name) => JSON.parse(read('data/' + name + '.json', 'utf8'));
const data = Object.fromEntries(
  [
    'photos',
    'history',
    'region',
    'geo',
    'reg_base',
    'icons',
    'relations',
    'descriptions',
    'supplement',
  ].map((k) => [k, json(k)])
);
const index = json('image-index'),
  names = json('names');
const catalog = [...data.history.catalog, ...data.region.catalog];
if (new Set(catalog.map((o) => o.id)).size !== catalog.length) throw Error('Duplicate id');
for (const o of catalog)
  if (!data.descriptions[o.id] || (o.image && !index[o.image])) throw Error('Missing data for ' + o.id);
const web = process.argv.includes('--web');
if (web) mkdirSync('dist/web/images', { recursive: true });
function image(path) {
  const png = existsSync('data/' + path + '.png');
  const file = read('data/' + path + (png ? '.png' : '.jpg'));
  if (web) {
    const url = path + (png ? '.png' : '.jpg');
    write('dist/web/' + url, file);
    return url;
  }
  return 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + file.toString('base64');
}
data.licenses =
  read('data/LICENSES.txt', 'utf8') +
  '\n\n' +
  ['react', 'react-dom', 'scheduler']
    .map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE', 'utf8'))
    .join('\n\n');
data.images = Object.fromEntries(
  Object.entries(index).map(([name, id]) => [name, image('images/' + id)])
);
const ids = new Set([
  1871,
  1910,
  1989,
  ...data.photos.places.flatMap((p) => p.frames.map((f) => f[0])),
  ...data.supplement.extra.map((f) => f[0]),
]);
data.pictures = Object.fromEntries(
  [...ids].map((id) => [
    id,
    {
      url: image(id),
      source:
        'https://commons.wikimedia.org/wiki/File:' +
        encodeURIComponent(names[id].slice(5).replaceAll(' ', '_')),
    },
  ])
);
const dev = process.argv.includes('--dev');
const opts = {
  absWorkingDir: process.cwd(),
  entryPoints: ['src/main.jsx'],
  bundle: true,
  jsx: 'automatic',
  outfile: 'dist/app.js',
  minify: !dev,
  define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
};
mkdirSync('dist', { recursive: true });
const head =
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#fcfaf4"><title>Воронеж и область · Город сквозь десятилетия</title>';
const payload =
  '</head><body><div id="root"></div><script type="application/json" id="data">' +
  JSON.stringify(data).replaceAll('<', '\\u003c') +
  '</script>';
if (dev) {
  write(
    'dist/index.html',
    head +
      '<link rel="stylesheet" href="app.css">' +
      payload +
      '<script src="app.js"></script></body></html>'
  );
  const ctx = await context(opts);
  await ctx.watch();
  const server = await ctx.serve({ servedir: 'dist', host: '127.0.0.1', port: 5173 });
  console.log('http://127.0.0.1:' + server.port);
} else {
  const { outputFiles } = await build({ ...opts, write: false });
  const get = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
  write(
    web ? 'dist/web/index.html' : 'dist/Voronezh.html',
    head +
      '<style>' +
      get('.css') +
      '</style>' +
      payload +
      '<script>' +
      get('.js').replace(/<\/script/gi, '<\\/script') +
      '</script></body></html>'
  );
  console.log(web ? 'dist/web/index.html' : 'dist/Voronezh.html', catalog.length, Object.keys(index).length, ids.size);
}

