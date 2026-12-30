// Main channel near Chernavsky bridge. Pixel pairs [west, east, y]
// sampled on the 951 x 1239 preview of data/1910.jpg. Ignore side channels.
// This is a proxy for the bank, not a survey of 1942 fortifications.
const banks = [
  [672, 694, 130],
  [685, 709, 168],
  [701, 727, 204],
  [714, 744, 242],
  [725, 766, 265],
  [721, 759, 295],
  [722, 758, 342],
  [726, 761, 383],
  [731, 771, 428],
  [733, 774, 474],
  [736, 790, 491],
  [737, 794, 552],
  [738, 794, 576],
  [737, 799, 607],
  [735, 788, 628],
  [740, 786, 675],
  [750, 788, 739],
  [757, 789, 787],
  [759, 793, 835],
  [756, 788, 865],
];

// Continue past the yacht club to the southern sheet margin. The old
// defence segment stops before these samples. Omit oxbows and side arms.
const downstream = [
  [755,788,880], [761,789,900], [770,789,929], [767,786,960],
  [759,780,995], [751,777,1023], [753,781,1045], [759,797,1068],
  [770,819,1083], [790,860,1102], [812,856,1121], [831,861,1140],
  [847,871,1162], [857,884,1187], [870,898,1207], [886,911,1228],
];

export function bankPaths([a, b, c, d, e, f]) {
  const convert = (x, y) => ({
    x: ((a * x + c * y) / 0.951 + e - 420) / 0.12,
    y: ((b * x + d * y) / 0.951 + f - 420) / 0.12,
  });
  const samples = banks.concat(downstream);
  const right = samples.map(([, x, y]) => convert(x, y));
  const left = samples.map(([x, , y]) => convert(x, y));
  // Inside Petrovsky Island, south of the yacht club on the same 1910 sheet.
  return { island: convert(816, 943), rightBank: convert(735, 943), east: right.slice(0, banks.length), water: [...right, ...left.reverse()] };
}

export function paintSector(ctx, { water, east }, sx, sy, defense = false, showWater = true) {
  function path(points) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (showWater) {
    path(water);
    ctx.closePath();
    ctx.fillStyle = '#327e9ead';
    ctx.fill();
    // Leave the two limits of the source sheet open.
    const half = water.length / 2;
    path(water.slice(0, half));
    for (let i = half; i < water.length; i++) {
      const p = water[i];
      if (i === half) ctx.moveTo(sx(p.x), sy(p.y));
      else ctx.lineTo(sx(p.x), sy(p.y));
    }
    ctx.strokeStyle = '#216379';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (!defense) {
    ctx.restore();
    return;
  }
  path(east);
  ctx.strokeStyle = '#b3392c50';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#ac2f22';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

export function paintDirection(ctx, [from, to], sx, sy) {
  const dx = sx(to.x) - sx(from.x),
    dy = sy(to.y) - sy(from.y);
  const end = Math.hypot(dx, dy) - 13;
  if (end < 30) return;
  ctx.save();
  ctx.translate(sx(from.x), sy(from.y));
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(end - 8, 0);
  ctx.strokeStyle = '#fff9ef';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#254e78';
  ctx.setLineDash([8, 5]);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(end, 0);
  ctx.lineTo(end - 14, 7);
  ctx.lineTo(end - 14, -7);
  ctx.closePath();
  ctx.fillStyle = '#254e78';
  ctx.fill();
  ctx.restore();
}

export function paintBattleStreets(ctx, battle, traces, sx, sy) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const name of battle.highlight ?? battle.streets.map(([name]) => name)) {
    for (const path of traces[name]) {
      ctx.moveTo(sx(path[0]), sy(path[1]));
      for (let i = 2; i < path.length; i += 2) ctx.lineTo(sx(path[i]), sy(path[i + 1]));
    }
  }
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#aa4728';
  if (battle.uncertain || battle.highlight) ctx.setLineDash([6, 6]);
  ctx.stroke();
  if (battle.crossing) {
    const [x, y] = battle.crossing;
    ctx.beginPath();
    ctx.arc(sx(x), sy(y), 12, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#88251c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}
