// Each grant covers one source URL. Store only an internal reference to
// evidence here. Never publish correspondence or other private details.
const grants = [];

export function permissionsFor(id, entries = grants) {
  if (!Number.isSafeInteger(id)) return [];
  return entries
    .filter((g) => g.id === id)
    .map(({ src, author, proof }) => {
      const url = new URL(src);
      if (
        !/^https:\/\/vrn-heritage\.ru\/wp-content\/uploads\/[^?#]+[.](?:jpe?g|png)$/i.test(src) ||
        url.href !== src ||
        !author?.trim() ||
        !proof?.trim()
      )
        throw Error('Проверить разрешение на фото в статье ' + id);
      return { src, author };
    });
}
