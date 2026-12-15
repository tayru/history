// Approximate control points: 694 x 830 scheme preview -> z14 city coordinates
// rendered at .014 px/unit with origin (350,460). Correct local distortion
// relative to the least-squares affine transform used in planSheets.
export const anchors = [
  [302, 387, 311, 421],
  [309, 427, 314, 455],
  [433, 301, 423, 365],
  [564, 344, 519, 405],
  [428, 448, 410, 480],
  [521, 461, 476, 493],
  [403, 621, 377, 611],
  [477, 635, 434, 630],
  [315, 514, 315, 523],
  [358, 488, 355, 501],
  [330, 455, 331, 477],
  [377, 393, 355, 436],
  [154, 540, 171, 548],
  [211, 598, 218, 588],
  [275, 632, 279, 615],
  [535, 132, 529, 178],
  [182.898, 233.889, 227.0, 295.5],
  [215.429, 228.828, 253.25, 293.25],
  [253.021, 222.321, 282.5, 291.0],
  [170.608, 267.509, 216.25, 321.5],
  [220.128, 261.725, 255.0, 318.5],
  [257.358, 252.326, 284.75, 316.25],
  [174.584, 289.922, 217.75, 339.25],
  [223.381, 283.053, 256.5, 336.25],
  [260.611, 276.185, 286.0, 334.5],
  [285.552, 272.931, 304.25, 333.0],
  [331.457, 266.063, 341.75, 330.5],
  [226.273, 307.274, 258.5, 368.0],
  [288.444, 297.152, 306.25, 352.25],
  [335.433, 290.645, 343.0, 349.5],
  [290.251, 311.973, 307.25, 364.25],
  [336.518, 305.828, 343.75, 361.5],
  [296.757, 358.245, 309.25, 395.75],
  [210.369, 191.594, 251.0, 274.25],
  [177.838, 315.588, 217.75, 370.75],
  [-120, -120, 8.48, 0.46],
  [810, -120, 763.64, 5.39],
  [810, 970, 678.62, 906.82],
  [-120, 970, -76.54, 901.89],
];
// Delaunay triangles in destination space. Four outer corners cover the raster.
export const triangles = [
  [11, 10, 1],
  [10, 11, 9],
  [1, 12, 34],
  [12, 1, 8],
  [16, 20, 19],
  [20, 16, 17],
  [2, 4, 11],
  [4, 2, 3],
  [34, 0, 1],
  [0, 34, 27],
  [1, 0, 11],
  [3, 15, 36],
  [15, 3, 2],
  [30, 31, 32],
  [31, 30, 28],
  [20, 17, 18],
  [37, 5, 3],
  [5, 37, 7],
  [37, 3, 36],
  [4, 3, 5],
  [4, 7, 6],
  [7, 4, 5],
  [4, 6, 9],
  [14, 8, 6],
  [8, 14, 13],
  [9, 6, 8],
  [6, 7, 14],
  [14, 37, 38],
  [37, 14, 7],
  [8, 1, 10],
  [8, 13, 12],
  [4, 9, 11],
  [9, 8, 10],
  [11, 0, 32],
  [2, 11, 31],
  [12, 38, 35],
  [38, 12, 13],
  [38, 13, 14],
  [15, 2, 26],
  [17, 33, 18],
  [33, 17, 16],
  [20, 22, 19],
  [22, 20, 23],
  [35, 19, 12],
  [19, 35, 16],
  [18, 25, 21],
  [25, 18, 26],
  [18, 33, 15],
  [15, 26, 18],
  [12, 19, 34],
  [23, 21, 24],
  [21, 23, 20],
  [20, 18, 21],
  [28, 27, 24],
  [27, 28, 30],
  [19, 22, 34],
  [22, 23, 27],
  [24, 27, 23],
  [28, 24, 25],
  [24, 21, 25],
  [29, 2, 31],
  [2, 29, 26],
  [25, 26, 28],
  [0, 27, 32],
  [22, 27, 34],
  [27, 30, 32],
  [28, 26, 29],
  [28, 29, 31],
  [32, 31, 11],
  [15, 33, 35],
  [33, 16, 35],
  [15, 35, 36],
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
  // Linear interpolation inside each triangle keeps straight streets straight.
  function offset(x, y) {
    for (const [i, j, k] of triangles) {
      const A = corrections[i],
        B = corrections[j],
        C = corrections[k];
      const bx = B[0] - A[0],
        by = B[1] - A[1],
        cx = C[0] - A[0],
        cy = C[1] - A[1];
      const det = bx * cy - cx * by;
      const u = ((x - A[0]) * cy - (y - A[1]) * cx) / det;
      const v = ((y - A[1]) * bx - (x - A[0]) * by) / det;
      if (u < -1e-8 || v < -1e-8 || u + v > 1.00000001) continue;
      return [(1 - u - v) * A[2] + u * B[2] + v * C[2], (1 - u - v) * A[3] + u * B[3] + v * C[3]];
    }
    return [0, 0];
  }
  const step = 8;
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
