// Only applies to the Voronezh place directory. Keep all reasons so a record
// missing several fields can be fixed in one pass without changing source data.
export function publicationGaps(o) {
  const gaps = [];
  if (!Number.isFinite(o.lat) || !Number.isFinite(o.lon) ||
      Math.abs(o.lat) > 90 || Math.abs(o.lon) > 180 || (o.lat === 0 && o.lon === 0)) {
    gaps.push('coordinates');
  } else if (o.precise !== 'yes') {
    gaps.push(o.precise === 'no' ? 'approximate' : 'precision');
  }
  if (!o.year?.trim() || o.year.trim() === 'Датировка под вопросом') gaps.push('date');
  else if (!o.dates?.length || o.dates.some((d) => !d.date?.trim()))
    gaps.push('period');
  // indexEvidence excludes nearby views, unpublished copies and external photo links.
  if (!o.hasPicture || !o.preview?.src || !o.pictureCount) gaps.push('photo');
  else if (!/^https?:\/\//.test(o.preview.url) ||
           !o.preview.credit?.[0]?.trim() || !o.preview.credit?.[1]?.trim())
    gaps.push('credit');
  if (!o.story?.text?.trim() || !o.story.source?.trim() || !/^https?:\/\//.test(o.story.url))
    gaps.push('story');
  return gaps;
}
