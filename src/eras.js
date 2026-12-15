import { symbols, shield, ink, gold, paper } from './eraSymbols';
import arms from './imperial-1883.png';
export { arms };
// The symbol and its name are shared by the canvas and the catalogue.
export const eras = {
  Археология: {
    name: 'До нашей эры',
    range: 'Включая каменный и бронзовый века',
    color: '#815331',
    soft: '#f6e8d6',
  },
  Древность: {
    name: 'Древность',
    range: 'I–VIII века',
    color: '#ae521e',
    soft: '#ffecdd',
  },
  Средневековье: {
    name: 'Средневековье',
    range: 'IX век — 1546 год',
    color: '#53438a',
    soft: '#eee9fb',
  },
  Царство: {
    name: 'Русское царство',
    range: '1547–1721',
    color: '#186351',
    soft: '#e0f2e7',
  },
  Имперский: {
    range: '1721–1917',
    name: 'Российская Империя',
    color: '#242321',
    soft: '#fff2cc',
  },
  Революция: {
    name: 'Революция и Гражданская война',
    range: '1917–1922',
    color: '#89284e',
    soft: '#f8e3ee',
  },
  Советский: {
    range: '1923–1991',
    name: 'Советская эпоха',
    color: '#ac372b',
    soft: '#fae8df',
  },
  Современный: {
    name: 'Российская Федерация',
    range: 'С 1992 года',
    color: '#1d5692',
    soft: '#e6effc',
  },
};
const shieldPath = new Path2D(shield);
const paths = new Map(
  Object.entries(symbols)
    .filter(([, v]) => v.d)
    .map(([k, v]) => [k, new Path2D(v.d)])
);
export const eagle = new Image();
eagle.src = arms;
export const neutral = '#756d5c';
export function mark(ctx, era, x, y, radius) {
  const item = eras[era];
  ctx.save();
  ctx.translate(x, y);
  const symbol = symbols[era];
  if (symbol?.stripes) {
    ctx.scale(radius / 12, radius / 12);
    ctx.fillStyle = '#fffcf2';
    ctx.fillRect(-13.5, -9.5, 27, 19);
    symbol.stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(-12, -8 + (i * 16) / 3, 24, 16 / 3 + 0.01);
    });
    ctx.strokeStyle = '#49382e99';
    ctx.lineWidth = 0.85;
    ctx.strokeRect(-12, -8, 24, 16);
    ctx.restore();
    return;
  }
  if (symbol) {
    ctx.scale(radius / 25, radius / 25);
    ctx.translate(-32, -32);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#fffcf2';
    ctx.stroke(shieldPath);
    ctx.fillStyle = symbol.fill;
    ctx.fill(shieldPath);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.stroke(shieldPath);
    ctx.save();
    ctx.translate(4, 4);
    ctx.scale(0.875, 0.875);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1;
    ctx.stroke(shieldPath);
    ctx.restore();
    ctx.translate(32, 29);
    ctx.scale(1.13, 1.13);
    if (symbol.d) {
      ctx.translate(-16, -16);
      ctx.fillStyle = paper;
      ctx.fill(paths.get(era), 'evenodd');
    } else if (eagle.naturalWidth) {
      const w = (34 * eagle.naturalWidth) / eagle.naturalHeight;
      ctx.drawImage(eagle, -w / 2, -17, w, 34);
    }
    ctx.restore();
    return;
  }
  ctx.scale(radius / 10, radius / 10);
  const glyph = new Path2D();
  glyph.arc(0, 0, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = item?.color || neutral;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fffcf2';
  ctx.stroke(glyph);
  ctx.fill(glyph);

  ctx.restore();
}
export const leadPlaces = [
  ['3600047000', 'Каменный мост'],
  ['3630023000', 'Управление ЮВЖД', 46],
  ['3610021000', 'Памятник Петру I', 19],
  ['3640045000', 'Дом «Гармошка»'],
  ['3610026000', 'Гостиница «Бристоль»', 49],
  ['3630027000', 'Дом «Утюжок»'],
  ['3610016000', 'Памятник И. С. Никитину', 5],
  ['3610022000', 'Воронежский дворец', 32],
  ['3620001000', 'Синагога', 6],
  ['3610025000', 'Дом Тулиновых', 47],
];
export const featured = new Map(
  leadPlaces.map(([id, title, photo], rank) => [id, { title, photo, rank }])
);
