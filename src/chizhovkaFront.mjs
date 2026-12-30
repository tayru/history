// Interpretive diagram, never surveyed unit positions. Coordinates in the
// atlas z14 grid. Each axis uses a named area or two documented landmarks.
// The offset between opposing lines and the wash depth are graphic choices.
export const frontStages = {
  start: {
    // Eastern Chizhovka, on the city side of the Vogres dam.
    axis: [[2000, 11100], [1650, 10500], [1780, 9550]],
    depth: [1800, 700],
    arrows: [],
  },
  advance: {
    // Sazhnev Lane (Grodnenskaya) and Leo Tolstoy St.
    axis: [[-2214, 7216], [-700, 6850], [848, 6768]],
    depth: [1250, 3400],
    arrows: [{ from: [1610, 10310], to: [-680, 7260], side: 'red' }],
  },
  counter: {
    // Southern ends of Odoevskogo and Vera Figner streets.
    axis: [[-1010, 10735], [100, 9850], [1379, 9390]],
    depth: [2600, 1400],
    arrows: [
      { from: [-1260, 7580], to: [-620, 9740], side: 'blue' },
      { from: [290, 7270], to: [740, 10140], side: 'red', retreat: true },
    ],
  },
};

const colors = { red: '#af3025', blue: '#20538c' };

function movement(ctx, arrow, sx, sy) {
  const x = sx(arrow.from[0]), y = sy(arrow.from[1]);
  const dx = sx(arrow.to[0]) - x, dy = sy(arrow.to[1]) - y;
  const length = Math.hypot(dx, dy);
  if (length < 16) return;
  const head = Math.min(17, length * 0.31);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length - head * 0.6, 0);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#fffaf1';
  ctx.lineWidth = 8;
  ctx.stroke();
  if (arrow.retreat) ctx.setLineDash([6, 6]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = colors[arrow.side];
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(length, 0);
  ctx.lineTo(length - head, head * 0.57);
  ctx.lineTo(length - head * 0.78, 0);
  ctx.lineTo(length - head, -head * 0.57);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fffaf1';
  ctx.stroke();
  ctx.fillStyle = colors[arrow.side];
  ctx.fill();
  ctx.restore();
}

export function paintFront(ctx, key, sx, sy, scale, previous) {
  const { axis, depth, arrows } = frontStages[key];
  const [[x0,y0],[cx,cy],[x1,y1]] = axis;
  const angle = Math.atan2(y1-y0,x1-x0);
  const length = scale * Math.hypot(x1-x0,y1-y0);
  const gap = Math.min(10, Math.max(4, length / 24));
  ctx.save();
  ctx.translate(sx(x0),sy(y0));
  ctx.rotate(angle);
  const bend = scale * ((cy-y0)*Math.cos(angle) - (cx-x0)*Math.sin(angle));
  // Fade both outer edges. No closed border or computed area is implied.
  for (const [i, side] of ['blue','red'].entries()) {
    const sign = i ? 1 : -1;
    const color = colors[side];
    const radius = depth[i] * scale;
    const mid = length / 2;
    ctx.save();
    ctx.scale(1, sign);
    ctx.beginPath();
    ctx.moveTo(-mid, gap);
    ctx.lineTo(0, gap);
    ctx.quadraticCurveTo(mid, gap + sign*bend, length, gap);
    ctx.lineTo(length + mid, gap);
    ctx.lineTo(length + mid, radius + gap);
    ctx.lineTo(-mid, radius + gap);
    ctx.closePath();
    ctx.save();
    ctx.translate(mid, gap);
    ctx.scale(length * 0.86, radius);
    const wash = ctx.createRadialGradient(0,0,0,0,0,1);
    wash.addColorStop(0, color + '63');
    wash.addColorStop(0.55, color + '40');
    wash.addColorStop(1, color + '00');
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, gap);
    ctx.quadraticCurveTo(mid, gap + sign*bend, length, gap);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fffcf3';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    if (side === 'blue') ctx.setLineDash([7,5]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  if (previous) {
    const [a,b,c] = frontStages[previous].axis;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx(a[0]),sy(a[1]));
    ctx.quadraticCurveTo(sx(b[0]),sy(b[1]),sx(c[0]),sy(c[1]));
    ctx.strokeStyle = '#fffaf1';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#553c69';
    ctx.setLineDash([9,4,2,4]);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  for (const arrow of arrows) movement(ctx, arrow, sx, sy);
}

export function paintActions(ctx, action, points, sx, sy) {
  ctx.save();
  if (action.range) {
    const [index, km, bearing] = action.range;
    const origin = points[index];
    const radius = km * 1000 * 2 ** 26 / (40075016.686 * Math.cos(51.558 * Math.PI / 180));
    const angle = (bearing - 90) * Math.PI / 180;
    const pixels = Math.abs(sx(origin.x + radius) - sx(origin.x));
    ctx.beginPath();
    ctx.arc(sx(origin.x), sy(origin.y), pixels, angle - Math.PI / 8, angle + Math.PI / 8);
    ctx.strokeStyle = '#fffaf1';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.setLineDash([6,4]);
    ctx.strokeStyle = colors.red;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const kind of ['red','blue','clash']) {
    for (const index of action[kind] || []) {
      const p = points[index];
      const x = sx(p.x), y = sy(p.y);
      const sides = kind === 'clash' ? ['red','blue'] : [kind];
      sides.forEach((side,i) => {
        const angle = Math.PI * 2 / sides.length;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.arc(x,y,24,i*angle,(i+1)*angle);
        ctx.fillStyle = colors[side] + '42';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x,y,22,i*angle,(i+1)*angle);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fffaf1';
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = colors[side];
        ctx.stroke();
      });
    }
  }
  // Shorten the shaft at both ends so the arrowhead clears the landmark.
  function arrow(a,b,retreat=false,offset=0) {
    const [x,y] = a, dx = b[0]-x, dy = b[1]-y;
    const d = Math.hypot(dx,dy);
    if (d < 42) return;
    const at = t => [x+dx*t,y+dy*t+offset];
    movement(ctx,{from:at(12/d),to:at(1-14/d),side:action.counterattack ? 'blue' : 'red',retreat},v=>v,v=>v);
  }
  const screen = i => [sx(points[i].x),sy(points[i].y)];
  if (action.link) arrow(...action.link.map(screen));
  if (action.secondaryLink) arrow(...action.secondaryLink.map(screen));
  if (action.crossing) {
    // Floating east-west symbol between reference settlements, no landing pin.
    const [x,y] = screen(0), [u,v] = screen(1);
    const mid = (y+v)/2;
    const west = [x+(u-x)*0.20,mid], east = [x+(u-x)*0.80,mid];
    const offset = action.crossing === 'both' ? 13 : 0;
    if (action.crossing !== 'east') arrow(east,west,false,-offset);
    if (action.crossing !== 'west') arrow(west,east,true,offset);
  }
  ctx.restore();
}
