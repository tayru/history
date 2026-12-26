import register from './data/empire/towiki-review.json' with { type: 'json' };

// Only reviewed versions of a specific dual-published file. Never infer
// permission from a ToWiki link in arbitrary Commons wikitext.
export function originalFor(id, row) {
  const proof = register.records[id];
  if (!proof || !row || row.subjectReview ||
      proof.commonsRevision !== row.revision || proof.originalSha1 !== row.originalSha1 ||
      proof.file !== row.file || proof.author !== row.author || row.author !== row.credit ||
      proof.license !== 'CC BY-SA 3.0' || row.license !== proof.license ||
      proof.terms !== 'https://creativecommons.org/licenses/by-sa/3.0' || proof.terms !== row.terms ||
      !/^https:\/\/towiki\.ru\/index\.php\?oldid=\d+$/.test(proof.originRevision) ||
      !/^[0-9a-f]{64}$/.test(proof.sha256) || !proof.title || !proof.address ||
      !Number.isFinite(Date.parse(proof.checkedAt))) return null;
  return proof;
}

export function confirmOrigin(id, row) {
  if (row.basis !== 'unconfirmed' || row.status !== 'link-only' ||
      row.reasons.length !== 1 || row.reasons[0] !== 'unconfirmed-source' ||
      !originalFor(id, row)) return row;
  return { ...row, status: 'verified', reasons: [], basis: 'towiki' };
}
