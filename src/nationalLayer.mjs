// Only request visible OSM tiles. Reuse earlier levels while the new level loads.
const ready = new Map();
const limit = 128;
const world = 1048576;
export function nationalLayer(redraw, status, overview, cache = ready) {
  const pending = new Map(),
    failed = new Set();
  let capacity = limit,
    wake,
    disposed = false,
    lastZoom,
    queue = [],
    settled = true;
  function online() {
    if (!disposed && failed.size) {
      failed.clear();
      redraw();
    }
  }
  globalThis.addEventListener?.('online', online);
  function stop(key) {
    const item = pending.get(key);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(key);
    item.img.onload = item.img.onerror = null;
    item.img.removeAttribute('src');
  }
  function request(key) {
    const img = new Image();
    const finish = (ok) => {
      if (disposed || pending.get(key)?.img !== img) return;
      if (ok) {
        clearTimeout(pending.get(key).timer);
        pending.delete(key);
        img.onload = img.onerror = null;
        cache.set(key, img);
        while (cache.size > capacity) cache.delete(cache.keys().next().value);
      } else {
        stop(key);
        failed.add(key);
      }
      pump();
      redraw();
    };
    pending.set(key, { img, timer: setTimeout(() => finish(false), 12000) });
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = 'https://tile.openstreetmap.org/' + key + '.png';
  }
  // Fill freed slots without waiting for the next canvas frame.
  function pump() {
    while (!disposed && settled && pending.size < 6 && queue.length) {
      const { key } = queue.shift();
      if (!cache.has(key) && !pending.has(key) && !failed.has(key)) request(key);
    }
  }
  function paint(ctx, w, h, x, y, scale, jump = false) {
    const z = Math.max(2, Math.min(19, Math.round(Math.log2(scale * 4096))));
    const left = (x + 155 * 4096) * scale - w / 2,
      top = (y + 83 * 4096) * scale - h / 2;
    function visible(level) {
      const n = 2 ** level,
        size = (world * scale) / n,
        items = [];
      for (let i = Math.floor(left / size); i < (left + w) / size; i++)
        for (let j = Math.max(0, Math.floor(top / size)); j < Math.min(n, (top + h) / size); j++) {
          const key = level + '/' + (((i % n) + n) % n) + '/' + j;
          items.push({ key, a: i * size - left, b: j * size - top, size });
        }
      return items;
    }
    const exact = visible(z),
      keys = new Set(exact.map((t) => t.key));
    capacity = Math.max(limit, keys.size + 12);
    // Keep at most two in-flight ancestors covering the current view.
    const parents = new Set();
    if (pending.size) {
      for (let level = z - 1; level >= Math.max(2, z - 6); level--) {
        for (const { key } of visible(level)) {
          if (parents.size < 2 && pending.has(key)) parents.add(key);
        }
      }
    }
    for (const key of pending.keys()) if (!keys.has(key) && !parents.has(key)) stop(key);
    for (const key of failed) if (!keys.has(key)) failed.delete(key);
    if (jump) {
      // No intermediate zoom levels on a direct jump to a search result.
      clearTimeout(wake);
      settled = true;
    } else if (lastZoom !== undefined && lastZoom !== z) {
      clearTimeout(wake);
      settled = false;
      wake = setTimeout(() => {
        settled = true;
        redraw();
      }, 55);
    }
    lastZoom = z;
    queue = [];
    const missing = exact.filter((t) => !cache.has(t.key));
    function draw(items) {
      for (const { key, a, b, size } of items) {
        const img = cache.get(key);
        if (!img) continue;
        ctx.drawImage(img, a, b, size + 0.5, size + 0.5);
      }
    }
    if (missing.length) {
      // A complete cached parent already covers every pixel. Avoid rasterising
      // the world and coarser levels beneath it on every animation frame.
      const parentsToDraw = [];
      let covered = false;
      for (let level = z - 1; level >= Math.max(2, z - 6); level--) {
        const tiles = visible(level);
        parentsToDraw.push(tiles);
        if (top >= 0 && top + h <= world * scale && tiles.every((t) => cache.has(t.key))) {
          covered = true;
          break;
        }
      }
      if (!covered) overview(ctx, w, h, scale, left, top);
      for (let i = parentsToDraw.length - 1; i >= 0; i--) draw(parentsToDraw[i]);
      for (let level = Math.min(19, z + 2); level > z; level--) draw(visible(level));
    }
    draw(exact);
    for (const { key } of exact) {
      const img = cache.get(key);
      if (img) {
        cache.delete(key);
        cache.set(key, img);
      }
    }
    if (settled) {
      const distance = (t) => Math.hypot(t.a + t.size / 2 - w / 2, t.b + t.size / 2 - h / 2);
      missing.sort((a, b) => distance(a) - distance(b));
      queue = missing.slice();
      pump();
    }
    status({
      loading: missing.some(({ key }) => !failed.has(key)),
      failed: missing.some(({ key }) => failed.has(key)),
    });
  }
  return {
    paint,
    retry() {
      failed.clear();
      redraw();
    },
    destroy() {
      disposed = true;
      globalThis.removeEventListener?.('online', online);
      queue = [];
      clearTimeout(wake);
      for (const key of pending.keys()) stop(key);
    },
  };
}
