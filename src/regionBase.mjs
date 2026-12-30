// Both the region browser and the January campaign use this z8 base.
const cache = new WeakMap();
export function paintRegionBase(ctx, data, x, y, scale) {
  let layers = cache.get(data);
  if (!layers) {
    layers = Array.from({ length: 5 }, () => new Path2D());
    for (const [id, x, y, ...p] of data) {
      const path = layers[id];
      path.moveTo(x, y);
      for (let i = 0; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
      if (id <= 2) path.closePath();
    }
    cache.set(data, layers);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  const fill = (i, c) => {
    ctx.fillStyle = c;
    ctx.fill(layers[i]);
  };
  const line = (i, c, w) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w / scale;
    ctx.stroke(layers[i]);
  };
  fill(0, '#fbf8eb');
  ctx.save();
  ctx.clip(layers[0]);
  fill(1, '#d7dfc4');
  fill(2, '#95bdc6');
  line(3, '#8fbac6', 1.45);
  line(4, '#e1c8a4', 1.3);
  ctx.restore();
  line(0, '#aa987b', 1.4);
  ctx.restore();
}
