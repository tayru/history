import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep reviewed permissions outside the public tree. Only the SHA-256 of
// the supporting document goes in the grant. Missing evidence stops the build.
const grants = [];

function loadProof(digest) {
  const dir = process.env.ATLAS_PERMISSION_DIR;
  if (!dir) throw Error('Не указан архив разрешений ATLAS_PERMISSION_DIR');
  return readFileSync(join(dir, digest));
}

export function permissionsFor(id, entries = grants, readProof = loadProof) {
  if (!Number.isSafeInteger(id)) return [];
  const seen = new Set();
  return entries
    .filter((g) => g.id === id)
    .map(({ src, author, proof }) => {
      const url = new URL(src);
      if (
        !/^https:\/\/vrn-heritage\.ru\/wp-content\/uploads\/[^?#]+[.](?:jpe?g|png)$/i.test(src) ||
        url.href !== src ||
        typeof author !== 'string' || !author.trim() ||
        typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof) ||
        seen.has(src)
      )
        throw Error('Проверить разрешение на фото в статье ' + id);
      const document = readProof(proof);
      if (!document?.length || createHash('sha256').update(document).digest('hex') !== proof)
        throw Error('Не совпадает подтверждение разрешения в статье ' + id);
      seen.add(src);
      return { src, author };
    });
}
