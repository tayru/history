const thumbs = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
const legacy = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';
const encoder = new TextEncoder();

// Both photo catalogues use the same Commons storage path and long-name convention.
// An optional variant selects a reviewed small JPEG original or a lossless TIFF preview.
export function commonsThumbs(file, hash, variant) {
  const encoded = encodeURIComponent(file);
  const pngPage = variant === 'png' && /\.tiff?$/i.test(file);
  const tiff = /\.tiff?$/i.test(file);
  const suffix =
    encoded.length > 160 && encoder.encode(file).length > 160
      ? pngPage || /\.png$/i.test(file)
        ? 'thumbnail.png'
        : 'thumbnail.jpg'
      : encoded + (pngPage ? '.png' : tiff ? '.jpg' : '');
  const path =
    thumbs + hash[0] + '/' + hash.slice(0, 2) + '/' + encoded + '/' + (pngPage ? 'lossless-page1-' : tiff ? 'lossy-page1-' : '');
  const small = Number.isInteger(variant) && variant >= 400 && variant < 960 && /\.jpe?g$/i.test(file);
  const remote = small
    ? 'https://upload.wikimedia.org/wikipedia/commons/' + hash[0] + '/' + hash.slice(0, 2) + '/' + encoded
    : path + '960px-' + suffix;
  return { remote, thumb: path + '250px-' + suffix };
}

// Try the same thumbnail on the previous host once. A cover can also use its small preview.
export function tryNextImage(img, source, alternate) {
  const current = img.getAttribute('src');
  if (current === source && source.startsWith(thumbs)) {
    img.src = legacy + source.slice(thumbs.length);
    return true;
  }
  if (alternate && current !== alternate && alternate !== source) {
    img.src = alternate;
    return true;
  }
  return false;
}
