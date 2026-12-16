export function clusters(nodes, focus, W, H, X, Y, S, gap) {
  const px = (x) => W / 2 + (x - X) * S,
    py = (y) => H / 2 + (y - Y) * S;
  const bubbles = [];
  for (const o of nodes) {
    if (o === focus) continue;
    const x = px(o.pos[0]),
      y = py(o.pos[1]);
    // Include neighbours beyond the edge so groups do not split on every pan.
    const margin = gap * 2;
    if (x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
    let b;
    for (const candidate of bubbles) {
      const dx = candidate.x - x,
        dy = candidate.y - y;
      if (dx * dx + dy * dy < gap * gap) {
        b = candidate;
        break;
      }
    }
    if (!b) {
      b = { x, y, items: [] };
      bubbles.push(b);
    }
    b.items.push(o);
    b.x += (x - b.x) / b.items.length;
    b.y += (y - b.y) / b.items.length;
  }
  for (let i = 0; i < bubbles.length; i++) {
    const a = bubbles[i];
    for (let j = bubbles.length - 1; j > i; j--) {
      const b = bubbles[j];
      const dx = a.x - b.x,
        dy = a.y - b.y;
      if (dx * dx + dy * dy > (gap * 0.91) ** 2) continue;
      const w = b.items.length / (a.items.length + b.items.length);
      a.x += (b.x - a.x) * w;
      a.y += (b.y - a.y) * w;
      a.items.push(...b.items);
      bubbles.splice(j, 1);
    }
  }
  return bubbles;
}
// Keep a small overscan area for dragging dense maps. Translation never mutates
// the anchor, so returning to it does not accumulate rounding errors.
export function clusterCache() {
  let anchor, last;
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
      const result = clusters(nodes, focus, w + 2 * pad, h + 2 * pad, x, y, scale, gap);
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
