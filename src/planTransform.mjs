// Fit scan pixels to the same planar Web Mercator coordinates as catalogue
// markers. Centre both sets before solving to avoid losing small distances.
export function fitPlan(points, project) {
  if (points.length < 3) throw Error('Недостаточно опорных точек');
  const rows = points.map(([u, v, lon, lat]) => [u, v, ...project({ lon, lat })]);
  const [u0, v0, x0, y0] = [0, 1, 2, 3].map((i) => rows.reduce((s, p) => s + p[i], 0) / rows.length);
  let uu = 0,
    vv = 0,
    uv = 0,
    ux = 0,
    vx = 0,
    uy = 0,
    vy = 0;
  for (const [u, v, x, y] of rows) {
    const i = u - u0,
      j = v - v0;
    uu += i * i;
    vv += j * j;
    uv += i * j;
    ux += i * (x - x0);
    vx += j * (x - x0);
    uy += i * (y - y0);
    vy += j * (y - y0);
  }
  const det = uu * vv - uv * uv;
  if (!(det > 1e-10 * uu * vv)) throw Error('Опорные точки лежат на одной прямой');
  const a = (ux * vv - vx * uv) / det,
    b = (uy * vv - vy * uv) / det,
    c = (vx * uu - ux * uv) / det,
    d = (vy * uu - uy * uv) / det;
  const e = x0 - a * u0 - c * v0,
    f = y0 - b * u0 - d * v0;
  return { a, b, c, d, e, f, at: (u, v) => [a * u + c * v + e, b * u + d * v + f] };
}

export function insidePlan(plan, [x, y]) {
  const { a, b, c, d, e, f } = plan.transform,
    det = a * d - b * c;
  function contains(frame) {
    const u = ((x - e) * d - (y - f) * c) / det,
      v = ((y - f) * a - (x - e) * b) / det;
    if (!frame) return u >= 0 && u <= plan.width && v >= 0 && v <= plan.height;
    let inside = false;
    for (let i = 0, j = frame.length - 1; i < frame.length; j = i++) {
      const [x0, y0] = frame[j],
        [x1, y1] = frame[i];
      if (y0 > v !== y1 > v && u < x0 + ((x1 - x0) * (v - y0)) / (y1 - y0)) inside = !inside;
    }
    return inside;
  }
  return contains(plan.frame);
}
export function paintPlan(ctx, plan, px, py, scale, width, height) {
  const { image, transform: t, mode, amount } = plan;
  if (!image) return;
  ctx.save();
  if (mode === 'split') {
    ctx.beginPath();
    ctx.rect(0, 0, (width * amount) / 100, height);
    ctx.clip();
  } else ctx.globalAlpha = amount / 100;
  function draw(part, frame) {
    ctx.save();
    ctx.transform(
      part.a * scale,
      part.b * scale,
      part.c * scale,
      part.d * scale,
      px(part.e),
      py(part.f)
    );
    if (frame) {
      ctx.beginPath();
      for (const [u, v] of frame) ctx.lineTo(u, v);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(image, 0, 0, plan.width, plan.height);
    ctx.restore();
  }
  // Exclude the inset footprint before compositing. Otherwise opacity gets
  // applied twice and two different drawings are visible through each other.
  const detail = plan.inset && plan.detail && scale * Math.hypot(t.a, t.b) > 1.4;
  if (detail) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    const [[u0, v0], ...tail] = plan.detail;
    const [x0, y0] = plan.inset.at(u0, v0);
    ctx.moveTo(px(x0), py(y0));
    for (const [u, v] of tail) {
      const [x, y] = plan.inset.at(u, v);
      ctx.lineTo(px(x), py(y));
    }
    ctx.closePath();
    ctx.clip('evenodd');
  }
  draw(t, plan.frame);
  if (detail) {
    ctx.restore();
    draw(plan.inset, plan.detail);
  }
  ctx.restore();
}
