export const streetName = 'проспект Революции';
export const streetHash = '#street=prospekt-revolyutsii';
export const streetPath = 'streets/bolshaya-dvoryanskaya/';
export const streetNumber = (o) => o.address.split(',')[1].trim();
const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

// Different parts of one road can have different names, and vice versa.
export function oldStreetId(row) {
  const slug = (s) => s.toLowerCase().replace(/[^а-яёa-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug(row.before) + '--' + slug(row.after);
}

export function streetPlaces(row, records) {
  return [...records]
    .filter((o) => o.former?.includes(row))
    .sort((a, b) => collator.compare(a.address, b.address) || collator.compare(a.title, b.title));
}
export function streetRecords(cityCatalog) {
  return cityCatalog
    .filter((o) => o.address?.startsWith(streetName + ','))
    .sort(
      (a, b) => collator.compare(streetNumber(a), streetNumber(b)) || collator.compare(a.title, b.title)
    );
}
export function streetQuery(query) {
  return /^(?:воронеж )?(?:(?:проспект |пр т |пр кт |просп |пр )?революции(?: проспект)?|большая дворянская(?: улица)?|улица большая дворянская)$/.test(
    query
  );
}
