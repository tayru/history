// On the national overview, thousands of places can form only a few groups.
// Start with a short linear lookup and switch to a grid once it pays off.
function seedGroups(bubbles, nodes, focus, W, H, X, Y, S, gap) {
  const margin = 2 * gap;
  let index = 0;
  while (index < nodes.length && bubbles.length < 80) {
    const o = nodes[index++];
    if (o === focus) continue;
    const x = W / 2 + (o.pos[0] - X) * S;
    if (x < -margin || x > W + margin) continue;
    const y = H / 2 + (o.pos[1] - Y) * S;
    if (y < -margin || y > H + margin) continue;
    let group;
    for (const b of bubbles) {
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < gap * gap) {
        group = b;
        break;
      }
    }
    if (!group) bubbles.push({ x, y, items: [o] });
    else add(group, o, x, y);
  }
  return index;
}

function add(b, o, x, y) {
  b.items.push(o);
  b.x += (x - b.x) / b.items.length;
  b.y += (y - b.y) / b.items.length;
}

export function clusters(nodes, focus, W, H, X, Y, S, gap) {
  // A centroid can only match its own cell or one of its eight neighbours.
  // Cell membership changes as the centre moves. Keep creation order as the
  // tie-breaker, including the original reverse order in the merge pass.
  const margin = 2 * gap;
  const stride = Math.ceil(W / gap) + 8;
  const grid = new Array(Math.min(65536, stride * (Math.ceil(H / gap) + 8)));
  const offsets = [-stride - 1, -stride, -stride + 1, -1, 0, 1, stride - 1, stride, stride + 1];
  const cell = (x, y) => (Math.floor(y / gap) + 3) * stride + Math.floor(x / gap) + 3;
  const bubbles = [];
  function move(i, from, to) {
    if (from === to) return;
    if (from !== null) {
      const bucket = grid[from];
      bucket.splice(bucket.indexOf(i), 1);
    }
    if (to !== null) (grid[to] ??= []).push(i);
  }
  const threshold = gap * gap;
  const merge = (gap * 0.91) ** 2;
  const first = seedGroups(bubbles, nodes, focus, W, H, X, Y, S, gap);
  for (let i = 0; i < bubbles.length; i++) move(i, null, cell(bubbles[i].x, bubbles[i].y));
  for (let n = first; n < nodes.length; n++) {
    const o = nodes[n];
    if (o === focus) continue;
    const x = W / 2 + (o.pos[0] - X) * S;
    if (x < -margin || x > W + margin) continue;
    const y = H / 2 + (o.pos[1] - Y) * S;
    if (y < -margin || y > H + margin) continue;
    const key = cell(x, y);
    let match = bubbles.length;
    for (let k = 0; k < offsets.length; k++) {
      const bucket = grid[key + offsets[k]];
      if (!bucket) continue;
      for (let j = 0; j < bucket.length; j++) {
        const i = bucket[j];
        if (i >= match) continue;
        const b = bubbles[i];
        const dx = b.x - x;
        const dy = b.y - y;
        if (dx * dx + dy * dy < threshold) match = i;
      }
    }
    if (match === bubbles.length) {
      move(match, null, key);
      bubbles.push({ x, y, items: [o] });
    } else {
      const b = bubbles[match];
      const prev = cell(b.x, b.y);
      add(b, o, x, y);
      move(match, prev, cell(b.x, b.y));
    }
  }
  for (let i = 0; i < bubbles.length; i++) {
    const a = bubbles[i];
    if (!a) continue;
    move(i, cell(a.x, a.y), null);
    let end = bubbles.length;
    while (true) {
      const key = cell(a.x, a.y);
      let match = i;
      for (const offset of offsets) {
        const bucket = grid[key + offset];
        if (!bucket) continue;
        for (const j of bucket) {
          if (j <= match || j >= end) continue;
          const b = bubbles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (dx * dx + dy * dy <= merge) match = j;
        }
      }
      if (match === i) break;
      const b = bubbles[match];
      const w = b.items.length / (a.items.length + b.items.length);
      a.x += (b.x - a.x) * w;
      a.y += (b.y - a.y) * w;
      for (const item of b.items) a.items.push(item);
      move(match, cell(b.x, b.y), null);
      bubbles[match] = null;
      end = match;
    }
  }
  return bubbles.filter(Boolean);
}
// Keep a small overscan area for dragging dense maps. Translation never mutates
// the anchor, so returning to it does not accumulate rounding errors.
export function clusterCache() {
  let anchor, last, bounds;
  // Keep the original iteration order when narrowing a country-wide list for
  // successive zoom frames. Bounds include both pan overscan and edge groups.
  function candidates(nodes, x, y, dx, dy) {
    if (nodes.length < 2000 || anchor?.nodes !== nodes) {
      bounds = null;
      return nodes;
    }
    let rows = nodes;
    if (
      bounds &&
      Math.abs(x - bounds.x) + 2 * dx <= bounds.dx &&
      Math.abs(y - bounds.y) + 2 * dy <= bounds.dy
    ) {
      rows = bounds.rows;
      if (rows.length < 2000 || dx * 6 > bounds.dx || dy * 6 > bounds.dy) return rows;
    }
    dx *= 2;
    dy *= 2;
    const subset = [];
    for (const item of rows) {
      if (Math.abs(item.pos[0] - x) <= dx && Math.abs(item.pos[1] - y) <= dy) subset.push(item);
    }
    bounds = { x, y, dx, dy, rows: subset };
    return subset;
  }
  return (nodes, focus, w, h, x, y, scale, gap) => {
    const pad = nodes.length > 1000 ? 128 : 0;
    if (
      !anchor ||
      anchor.nodes !== nodes ||
      anchor.focus !== focus ||
      anchor.w !== w ||
      anchor.h !== h ||
      anchor.scale !== scale ||
      anchor.gap !== gap ||
      Math.abs(anchor.x - x) * scale > pad ||
      Math.abs(anchor.y - y) * scale > pad
    ) {
      const margin = pad + 2 * gap + 1;
      const visible = candidates(nodes, x, y, (w / 2 + margin) / scale, (h / 2 + margin) / scale);
      const result = clusters(visible, focus, w + 2 * pad, h + 2 * pad, x, y, scale, gap);
      if (pad)
        for (const b of result) {
          b.x -= pad;
          b.y -= pad;
        }
      anchor = { nodes, focus, w, h, x, y, scale, gap, result };
      last = anchor;
    }
    if (last.x === x && last.y === y) return last.result;
    if (x === anchor.x && y === anchor.y) return (last = anchor).result;
    const dx = (anchor.x - x) * scale,
      dy = (anchor.y - y) * scale;
    last = { x, y, result: anchor.result.map((b) => ({ x: b.x + dx, y: b.y + dy, items: b.items })) };
    return last.result;
  };
}
