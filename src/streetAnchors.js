// One layout per map. Keep anchors in world coordinates, even when a toolbar
// briefly covers a label. Zooming in leaves more room on the same road.
export function streetAnchors() {
  const historic = new Map(),
    modern = new Map();
  let previous, scale;
  return (x, y, s, width, height, mode) => {
    const key = [width, height, mode].join('/');
    const zoomingIn = previous === key && s > scale;
    if (previous !== key || s < scale) {
      historic.clear();
      modern.clear();
      previous = key;
    }
    if (zoomingIn) {
      // Re-evaluate short lanes and standalone labels after the paired names.
      for (const [name, r] of historic) if (r.callout) historic.delete(name);
      if (mode) modern.clear();
    }
    scale = s;
    for (const anchors of [historic, modern]) {
      for (const [name, r] of anchors) {
        const cx = x + r.x * s,
          cy = y + r.y * s;
        if (cx < 0 || cy < 0 || cx > width || cy > height) anchors.delete(name);
      }
    }
    return { historic, modern, zoomingIn };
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
