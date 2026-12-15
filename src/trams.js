// Hand-drawn adaptation of A. Buslov's Voronezh-old.jpg, CC BY-SA 3.0.
// https://commons.wikimedia.org/wiki/File:Voronezh-old.jpg
// Registration grid on the atlas basemap: z14 coordinates * .028 + [700,920].
// Passenger network only. Vertices represent bends, not individual stops.
export const paths = [
  // Северный район, Московский проспект и Плехановская
  [
    603, 390, 569, 389, 554, 394, 547, 407, 537, 446, 527, 460, 497, 475, 506, 587, 513, 673, 516, 711,
    612, 704, 614, 728, 622, 843, 628, 911, 663, 956,
  ],
  [614, 728, 688, 723, 704, 734, 748, 756, 759, 755, 762, 776, 797, 804],
  [516, 711, 478, 714, 436, 718, 418, 713, 389, 712, 375, 716, 340, 740, 344, 773],
  [478, 714, 483, 775, 519, 773, 527, 849, 544, 891],
  [622, 843, 581, 856, 544, 891, 502, 937],
  // 9 Января, Кольцовская, вокзал, СХИ
  [389, 883, 467, 921, 502, 937, 554, 955, 569, 963, 607, 983, 642, 1002],
  [
    626, 1038, 642, 1002, 663, 956, 702, 922, 725, 873, 741, 866, 771, 879, 786, 838, 784, 823, 797, 804,
    818, 777, 833, 768, 848, 730, 870, 704, 874, 686, 853, 652, 830, 606, 797, 553,
  ],
  [741, 866, 739, 858],
  // Северный мост, Остужева, Отрожка
  [848, 730, 962, 779, 1040, 810],
  [
    1015, 470, 1040, 496, 1052, 506, 1098, 580, 1104, 620, 1096, 665, 1078, 710, 1040, 810, 1013, 876,
    979, 919, 958, 984, 892, 1192, 873, 1251, 867, 1268,
  ],
  [979, 919, 1055, 976],
  // Ворошилова, Юго-Западный район и Острогожская
  [
    626, 1038, 629, 1049, 588, 1068, 519, 1106, 473, 1131, 451, 1143, 435, 1170, 470, 1194, 506, 1200,
    557, 1231, 572, 1268, 579, 1340, 571, 1341,
  ],
  [
    435, 1170, 413, 1163, 388, 1158, 374, 1150, 367, 1138, 363, 1069, 328, 1077, 275, 1076, 240, 1072,
    196, 1067,
  ],
  [557, 1231, 590, 1177, 620, 1140, 639, 1069, 633, 1060, 640, 1057],
  // Цирк, ВОГРЭС, Циолковского и Машмет
  [
    629, 1049, 640, 1057, 695, 1134, 748, 1218, 854, 1257, 867, 1268, 862, 1290, 878, 1327, 897, 1337,
    967, 1369, 932, 1497, 931, 1526, 953, 1534,
  ],
  [873, 1251, 956, 1221],
];
export const inset = [603, 390, 621, 309, 642, 210];
export const terminals = [
  [739, 858, 'Вокзал', '2, 4, 9, 10, 12, 20'],
  [497, 475, '60-й Армии', '21'],
  [797, 553, 'СХИ', '3, 6'],
  [1015, 470, 'Отрожка', '15'],
  [344, 773, 'ВРТТЗ', '6, 12'],
  [389, 883, 'Газовая', '3, 14, 18'],
  [196, 1067, 'Перхоровича', '2, 8, 18, 19'],
  [571, 1341, 'Острогожская', '1, 14, 21'],
  [953, 1534, 'Машмет', '10, 11, 13'],
  [956, 1221, 'Циолковского', '7, 9, 11, 15'],
  [1055, 976, 'пер. Усманский', '5, 7'],
  [642, 210, 'ВПИ', '20'],
  [436, 718, 'Новгородская', '4, 5, 8'],
  [1078, 710, 'Северо-Восточный район', '13, 16'],
  [614, 728, '45-й Стрелковой Дивизии', '1'],
  [502, 937, '9 Января', '16'],
  [640, 1057, 'Цирк', '19'],
];
// Fit and bounds use the same normalized frame as the raster plans.
const k = 0.12 / 0.028;
export const tramSheet = {
  m: [1.1 * k, 0, 0, 1.1 * k, 420 - 550 * k, 420 - 750 * k],
  im: { naturalWidth: 1000, naturalHeight: 1273 },
};
// The same vertices are reused on shared streets. Only the screen symbol
// is offset so that the two colours remain distinct at every zoom.
export const wires = [
  [433, 643, 432, 623, 446, 606, 454, 591, 506, 587, 565, 582, 572, 669],
  [433, 643, 436, 679, 513, 673, 572, 669, 609, 666, 683, 661, 686, 699, 612, 704, 609, 666],
  [612, 704, 614, 728, 622, 843, 628, 911, 663, 956, 704, 1011, 729, 1049],
  [628, 911, 608, 917, 557, 959, 476, 1008, 363, 1069, 328, 1077, 275, 1076, 240, 1072, 196, 1067],
  [
    260, 1100, 364, 1095, 437, 1077, 479, 1049, 519, 1106, 588, 1068, 629, 1049, 640, 1057, 695, 1134,
    748, 1218, 854, 1257, 867, 1268,
  ],
  [476, 1008, 479, 1049, 519, 1106],
  [628, 911, 647, 905, 695, 963, 709, 993, 729, 1049, 662, 1020, 640, 1057],
  [662, 1020, 693, 998, 709, 993, 720, 1001, 733, 988, 718, 981, 709, 993, 693, 998, 663, 956],
  [709, 993, 737, 943, 759, 916, 771, 879, 741, 866, 728, 872, 735, 884, 748, 879, 741, 866],
  [735, 884, 759, 916, 782, 922, 816, 958, 958, 984],
  [
    1208, 465, 1190, 580, 1158, 670, 1096, 665, 1078, 710, 1040, 810, 1013, 876, 979, 919, 958, 984, 892,
    1192, 873, 1251, 867, 1268, 862, 1290, 878, 1327, 897, 1375, 897, 1497, 898, 1511, 953, 1534,
  ],
  [892, 1192, 951, 1211, 956, 1221, 873, 1251],
];
export const trolleyStops = [
  [433, 643, 'Северный район', '2, 5, 6, 12, 16'],
  [565, 582, 'Бульвар Победы', '17'],
  [1078, 710, 'Северо-Восточный район', '8, 9, 10, 11'],
  [1208, 465, 'ВЗСАК', '10'],
  [728, 872, 'Вокзал', '1, 2, 3, 9'],
  [709, 993, 'Пушкинская', '6, 13'],
  [720, 1001, 'Кольцовский сквер', '15'],
  [729, 1049, 'ВГУ', '4, 7, 8, 12, 14'],
  [196, 1067, 'Перхоровича', '3, 17'],
  [260, 1100, 'Комарова', '1, 13'],
  [363, 1069, 'Южноморавская', '5'],
  [628, 911, 'Застава', '16'],
  [956, 1221, 'Циолковского', '4, 15'],
  [953, 1534, 'Машмет', '11'],
];
const rail = '#c01922',
  wire = '#076837';
const vertexSet = (lines) =>
  new Set(
    lines.flatMap((line) =>
      Array.from({ length: line.length / 2 }, (_, i) => line[2 * i] * 10000 + line[2 * i + 1])
    )
  );
const rails = vertexSet(paths);
export function drawTrams(ctx, sx, sy, scale, width, height, network) {
  const size = Math.max(1.7, Math.min(4, scale * 86));
  const both = network === 'both';
  function point(u, v, color) {
    const d = both && color === wire && rails.has(u * 10000 + v) ? size + 1.6 : 0;
    // On the left bank the north-south line slopes to the west.
    return [sx((u - 700) / 0.028) + d, sy((v - 920) / 0.028) + (u > 970 && v < 1200 ? d : -d)];
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  function stroke(lines, color) {
    ctx.beginPath();
    for (const line of lines) {
      ctx.moveTo(...point(line[0], line[1], color));
      for (let i = 2; i < line.length; i += 2) ctx.lineTo(...point(line[i], line[i + 1], color));
    }
    ctx.lineWidth = size + 2;
    ctx.strokeStyle = '#fffcf0';
    ctx.stroke();
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  if (network !== 'tram') stroke(wires, wire);
  if (network !== 'trolley') {
    stroke(paths, rail);
    ctx.setLineDash([6 + size, 5 + size]);
    stroke([inset], rail);
    ctx.setLineDash([]);
  }
  const boxes = [];
  ctx.textBaseline = 'middle';
  function disc(a, b, r, color) {
    ctx.beginPath();
    ctx.arc(a, b, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fffef5';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = r >= 8 ? 1.5 : 2;
    ctx.stroke();
  }
  const layers = [];
  if (network !== 'trolley') layers.push([terminals, rail]);
  if (network !== 'tram') layers.push([trolleyStops, wire]);
  const stops = [];
  for (const [list, color] of layers)
    for (const [u, v, name, numbers] of list) {
      let [a, b] = point(u, v, color);
      if (a < 0 || b < 0 || a > width || b > height) continue;
      if (color === wire && both && terminals.some((t) => t[0] === u && t[1] === v)) {
        const dx = size + 3;
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(a + dx, b - dx);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        a += dx;
        b -= dx;
      }
      disc(a, b, size + 1, color);
      stops.push({ a, b, name, numbers, color });
    }
  if (scale < 0.012) return;
  for (const { a, b, name, numbers, color } of stops) {
    const badges = scale >= 0.044 ? numbers.split(', ') : [];
    ctx.font = 'bold 12px Arial';
    const w = Math.max(ctx.measureText(name).width, badges.length * 20);
    const h = badges.length ? 38 : 16;
    for (const left of [a + 11, a - w - 11]) {
      const top = b - 8;
      if (
        left < 5 ||
        left + w > width - 5 ||
        top < 0 ||
        top + h > height ||
        boxes.some(
          ([l, r, t, bt]) => top < bt + 3 && top + h > t - 3 && left < r + 5 && left + w > l - 5
        ) ||
        stops.some((p) => p.a >= left - 6 && p.a <= left + w + 6 && p.b >= top - 6 && p.b <= top + h + 6)
      )
        continue;
      ctx.textAlign = 'left';
      ctx.strokeStyle = '#fffcf0';
      ctx.lineWidth = 4;
      ctx.strokeText(name, left, b);
      ctx.fillStyle = color === rail ? '#80151b' : '#004621';
      ctx.fillText(name, left, b);
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px Arial';
      badges.forEach((num, i) => {
        const cx = left + 9 + i * 20;
        disc(cx, b + 19, 8.5, color);
        ctx.fillStyle = color;
        ctx.fillText(num, cx, b + 19.5);
      });
      boxes.push([left, left + w, top, top + h]);
      break;
    }
  }
}
