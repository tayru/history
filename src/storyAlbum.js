import { cat, city, onPilot, photos, periods, places } from './data';

// Keep the curated album and its numeric IDs intact for routes and comparisons.
export let stories, counts, storyFrames;
onPilot(() => {
  stories = [...places];
  for (const o of cat) {
    if (o.area !== city || o.photo != null || o.precise !== 'yes' || !o.pos) continue;
    const frames = [];
    const seen = new Set();
    for (const photo of o.views) {
      if (!photo.url || !photo.src || seen.has(photo.src)) continue;
      if (!photo.regional && (!photo.author || !photo.license)) continue;
      if (!/^\d{4}$/.test(photo.date)) continue;
      const year = Number(photo.date);
      const label = year >= 1900 && year < 1920 ? 'Начало XX в.' : Math.floor(year / 10) * 10 + '-е';
      const period = periods.indexOf(label);
      if (period < 1) continue;
      seen.add(photo.src);
      frames.push([photo.src, period, photo.date, photo.title, photo]);
    }
    frames.sort((a, b) => a[2] - b[2]);
    if (!frames.length || Number(frames[0][2]) >= 1990) continue;
    const [x, y] = o.pos;
    stories.push({
      id: 'record-' + o.id, record: o, frames, title: o.title, address: o.address,
      lead: o.story?.text || frames[0][3],
      x: x * 64 - (9976 - 155 * 64) * 4096,
      y: y * 64 - (5436 - 83 * 64) * 4096,
    });
  }
  storyFrames = stories.flatMap(p => p.frames.map((f, i) => ({ p, f, i })));
  counts = periods.map(() => 0);
  for (const { f } of storyFrames) counts[f[1]]++;
});

export function storyView(p, index) {
  const frame = p.frames[index];
  return {
    key: p.id + ':' + index,
    title: frame[3],
    ...(p.record ? { photo: frame[4], src: frame[0] } : { f: frame, src: photos[frame[0]].url }),
  };
}
