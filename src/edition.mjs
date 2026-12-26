// Set only for the public regional build. The full atlas remains available in development.
export const voronezhOnly = typeof __VORONEZH_ONLY__ !== 'undefined' && __VORONEZH_ONLY__;
export function normalizeRegionalRoute(location, history) {
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.has('region') || (!location.hash && !new URLSearchParams(location.search).has('plans'))) {
    history.replaceState(null, '', '#voronezh');
  }
}
