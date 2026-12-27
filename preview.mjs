import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream';

const reviewing = process.argv.includes('--regional-review');
const root = fileURLToPath(new URL(reviewing ? './dist/voronezh/' : './dist/web/', import.meta.url));
const review = reviewing ? (await import('./regional-preview.mjs')).regionalPreview(root) : null;
if (review) console.log('Локальный просмотр ·', review.count, 'мест ·', review.files.size, 'фотографий');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.gz': 'application/gzip',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const local = '127.0.0.1';
const port = Number(process.env.PORT || (review ? 5198 : 4173));
const home = 'http://' + local + ':' + port;
const server = createServer((req, res) => {
  try {
    if (!['HEAD', 'GET'].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    const url = new URL(req.url, home);
    const path = decodeURIComponent(url.pathname);
    if (url.origin !== home || path.includes('\\') || path.includes(':')) throw Error('Invalid path');
    if (review) {
      if (req.headers.host !== local + ':' + port || req.headers['sec-fetch-site'] === 'cross-site')
        return res.writeHead(403).end();
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('X-Robots-Tag', 'noindex');
      if (path === '/' || path === '/index.html' || path === '/voronezh.gz') {
        const archive = path === '/voronezh.gz';
        res.setHeader('Content-Type', archive ? types['.gz'] : types['.html']);
        return res.end(req.method === 'HEAD' ? undefined : archive ? review.bytes : review.page);
      }
      if (review.files.has(path)) {
        res.setHeader('Content-Type', types['.jpg']);
        if (req.method === 'HEAD') return res.end();
        return pipeline(createReadStream(review.files.get(path)), res, err => { if (err) res.destroy(); });
      }
    }
    const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(resolve(root) + sep)) throw Error('Invalid path');
    const stat = statSync(file);
    if (stat.isDirectory()) {
      res.writeHead(308, { Location: url.pathname + '/' + url.search }).end();
      return;
    }
    if (!stat.isFile()) throw Error('Missing file');
    const ext = extname(file);
    const zip =
      stat.size > 4096 &&
      ['.html', '.js', '.json', '.csv', '.txt'].includes(ext) &&
      /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Accept-Encoding');
    const etag = 'W/"' + stat.size + '-' + Math.round(stat.mtimeMs) + '"';
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304).end();
      return;
    }
    if (zip) res.setHeader('Content-Encoding', 'gzip');
    else res.setHeader('Content-Length', stat.size);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    pipeline([createReadStream(file), ...(zip ? [createGzip({ level: 3 })] : []), res], (err) => {
      if (err) res.destroy();
    });
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.listen(port, local, () => console.log(home + '/'));
