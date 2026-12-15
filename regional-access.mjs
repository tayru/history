// Numeric article IDs only. A catalogue-wide grant covers the approved snapshot,
// never automatically added articles. Permission documents stay outside the repo.
const approvedArticles = new Set([]);

export function canEmbedArticle(id) {
  return Number.isSafeInteger(id) && approvedArticles.has(id);
}
