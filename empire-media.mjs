import { createHash } from 'node:crypto';
const prefix = 'https://commons.wikimedia.org/wiki/File:';
const filename = (url) => decodeURIComponent(url.slice(prefix.length)).replaceAll(' ', '_');
export function empireMedia(links, index, blocked) {
  const excluded = new Set(
    Object.values(blocked).map((x) => decodeURIComponent(x.url).replaceAll(' ', '_'))
  );
  const names = new Map(Object.keys(index).map((name) => [name.replaceAll(' ', '_'), name]));
  const media = {};
  for (const [id, [url, author, license, terms]] of Object.entries(links)) {
    if (
      !url.startsWith(prefix) ||
      !author?.trim() ||
      !license ||
      !terms ||
      excluded.has(decodeURIComponent(url).replaceAll(' ', '_'))
    )
      continue;
    const expected =
      license === 'FAL'
        ? 'https://artlibre.org/licence/lal/en'
        : license === 'CC0'
          ? 'https://creativecommons.org/publicdomain/zero/1.0'
          : /^CC BY(-SA)? [234]\.0$/.test(license)
            ? 'https://creativecommons.org/licenses/' +
              license.split(' ')[1].toLowerCase() +
              '/' +
              license.split(' ')[2]
            : null;
    if (terms.replace(/\/$/, '') !== expected) continue;
    const file = filename(url);
    if (names.has(file)) {
      media[id] = { image: names.get(file) };
      continue;
    }
    if (!/^[^/]+\.(jpg|jpeg|png)$/i.test(file)) continue;
    const hash = createHash('md5').update(file).digest('hex');
    const encoded = encodeURIComponent(file);
    const suffix =
      Buffer.byteLength(file) > 160
        ? /\.png$/i.test(file)
          ? 'thumbnail.png'
          : 'thumbnail.jpg'
        : encoded;
    const path =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/' +
      hash[0] +
      '/' +
      hash.slice(0, 2) +
      '/' +
      encoded +
      '/';
    media[id] = { remote: path + '960px-' + suffix, thumb: path + '250px-' + suffix };
  }
  return media;
}
