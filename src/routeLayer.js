// Approximate control points: 694 x 830 scheme preview -> z14 city coordinates
// rendered at .014 px/unit with origin (350,460). Correct local distortion
// relative to the least-squares affine transform used in planSheets.
const anchors = [
  // Moskovsky Prospekt: Kholzunova, 45th Division, Truda, Zastava
  [223, 283, 304, 334],
  [290, 312, 307, 365],
  [302, 387, 311, 421],
  [309, 427, 314, 455],
  // Severny, Chernavsky and Vogresovsky bridge approaches
  [433, 301, 423, 365],
  [564, 344, 519, 405],
  [428, 448, 410, 480],
  [521, 461, 476, 493],
  [403, 621, 377, 611],
  [477, 635, 434, 630],
  // Central junctions, rail station and western approaches
  [315, 514, 315, 523],
  [358, 488, 355, 501],
  [330, 455, 331, 477],
  [377, 393, 355, 436],
  [154, 540, 171, 548],
  [211, 598, 218, 588],
  [275, 632, 279, 615],
  [217, 227, 252, 293],
  [225, 308, 257, 369],
  [535, 132, 529, 178],
];

export function routeLayer(image, matrix) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const input = ctx.getImageData(0, 0, w, h).data;
  const out = ctx.createImageData(w, h);
  const [a, b, c, d, e, f] = matrix,
    det = a * d - b * c;
  const corrections = anchors.map(([u, v, m, n]) => {
    const x = ((m - 350) * 0.12) / 0.014 + 420 - e,
      y = ((n - 460) * 0.12) / 0.014 + 420 - f;
    const i = ((x * d - y * c) * w) / (1000 * det),
      j = ((a * y - b * x) * w) / (1000 * det);
    return [i, j, (u * w) / 694 - i, (v * h) / 830 - j];
  });
  // Inverse distance interpolation on a coarse grid; rasterise once per session.
  function offset(x, y) {
    let dx = 0,
      dy = 0,
      total = 0;
    for (const [i, j, u, v] of corrections) {
      const weight = 1 / (16 + (x - i) ** 2 + (y - j) ** 2) ** 1.5;
      total += weight;
      dx += weight * u;
      dy += weight * v;
    }
    return [dx / total, dy / total];
  }
  const step = 16;
  const grid = Array.from({ length: Math.ceil(h / step) + 1 }, (_, j) =>
    Array.from({ length: Math.ceil(w / step) + 1 }, (_, i) => offset(i * step, j * step))
  );
  for (let y = 0; y < h; y++) {
    const j = Math.floor(y / step),
      t = (y % step) / step;
    const row = grid[j].map(([x, y], i) => [
      x * (1 - t) + grid[j + 1][i][0] * t,
      y * (1 - t) + grid[j + 1][i][1] * t,
    ]);
    for (let x = 0; x < w; x++) {
      const i = Math.floor(x / step),
        r = (x % step) / step;
      const u = Math.round(x + row[i][0] * (1 - r) + row[i + 1][0] * r);
      const v = Math.round(y + row[i][1] * (1 - r) + row[i + 1][1] * r);
      if (u < 0 || u >= w || v < h * 0.079 || v >= h) continue;
      const k = (v * w + u) * 4,
        p = (y * w + x) * 4;
      const red = input[k],
        green = input[k + 1],
        blue = input[k + 2];
      const chroma = Math.max(red, green) - Math.min(red, green, blue);
      out.data[p] = red;
      out.data[p + 1] = green;
      out.data[p + 2] = blue;
      out.data[p + 3] = chroma > 32 ? 255 : Math.max(0, 210 - green) * 0.82;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
