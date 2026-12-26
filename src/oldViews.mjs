// Reviewed scene IDs. An upload date, building date or licence alone is not a capture date.
export const collectionViews = new Set([
  '63808419', '63808420', '63808871', '63808872', '63808876',
  '39289648', '39289649', '39289650', '39289651', '39289652',
  '11669211', '11669220', '11669233', '11669237', '15924456',
]);

export function oldViews(frames, photos, collection) {
  const views = [];
  const sources = new Set();
  for (const { f } of frames) {
    if (f[1] !== 1 && f[1] !== 2) continue;
    const photo = photos[f[0]];
    if (!photo?.url || sources.has(photo.source)) continue;
    sources.add(photo.source);
    views.push({ key: 'album-' + f[0], src: photo.url, title: f[3], f });
  }
  for (const group of Object.values(collection)) {
    for (const v of group) {
      if (!collectionViews.has(v.file) || !v.src || !v.url || sources.has(v.url)) continue;
      sources.add(v.url);
      views.push({ key: 'collection-' + v.file, src: v.src, title: v.title, photo: v });
    }
  }
  return views;
}
