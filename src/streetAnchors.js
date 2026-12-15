// One layout per map. Keep anchors in world coordinates, even when a toolbar
// briefly covers a label. Reconsider them after zoom, resize or a layer change.
export function streetAnchors() {
  const historic = new Map(),
    modern = new Map();
  let previous;
  return (x, y, s, width, height, mode) => {
    const key = [s, width, height, mode].join('/');
    if (previous !== key) {
      historic.clear();
      modern.clear();
      previous = key;
    }
    for (const anchors of [historic, modern]) {
      for (const [name, r] of anchors) {
        const cx = x + r.x * s,
          cy = y + r.y * s;
        if (cx < 0 || cy < 0 || cx > width || cy > height) anchors.delete(name);
      }
    }
    return { historic, modern };
  };
}

// Tile order can change as new tiles arrive. Give visible segments priority.
export function anchoredStreets(streets, anchors) {
  if (!anchors.size) return streets;
  // A coarse road can be replaced by a differently shaped detail road on load.
  const available = new Set(streets);
  for (const [name, r] of anchors) if (!available.has(r)) anchors.delete(name);
  const pinned = [],
    fresh = [];
  for (const r of streets) {
    const anchor = anchors.get(r.name);
    if (!anchor) fresh.push(r);
    else if (anchor === r) pinned.push(r);
  }
  return pinned.concat(fresh);
}
