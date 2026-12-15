import { symbols, shield } from './eraSymbols';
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
    stripes: ['#ffffff', '#0039a6', '#d52b1e'],
  },
};
const paths = new Map();
const shieldPath = new Path2D(shield);
function symbolPaths(era) {
  if (!paths.has(era))
    paths.set(
      era,
      symbols[era].map(([color, d]) => [color, new Path2D(d)])
    );
  return paths.get(era);
}
export const imperialPin = 'url("' + arms + '")';
export const eagle = new Image();
eagle.src = arms;
export const neutral = '#756d5c';
export function mark(ctx, era, x, y, radius) {
  const item = eras[era];
  if (item === eras.Имперский && eagle.naturalWidth) {
    const h = radius * 2.5,
      w = (h * eagle.naturalWidth) / eagle.naturalHeight;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(eagle, x - w / 2, y - h / 2, w, h);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 10, radius / 10);
  if (item?.stripes) {
    ctx.scale(0.68, 0.68);
    ctx.translate(-16, -16);
    ctx.strokeStyle = '#fffcf2';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.stroke(shieldPath);
    ctx.save();
    ctx.clip(shieldPath);
    // Paint over a solid base to avoid hairlines at fractional zoom.
    item.stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(3, 3 + i * 8, 26, 27 - i * 8);
    });
    ctx.restore();
    ctx.strokeStyle = '#1b3961';
    ctx.lineWidth = 2;
    ctx.stroke(shieldPath);
    ctx.restore();
    return;
  }
  if (symbols[era]) {
    ctx.scale(0.68, 0.68);
    ctx.translate(-16, -16);
    ctx.strokeStyle = '#fffcf2';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    const layers = symbolPaths(era);
    ctx.stroke(layers[0][1]);
    for (const [color, path] of layers) {
      ctx.fillStyle = color;
      ctx.fill(path, 'evenodd');
    }
    ctx.restore();
    return;
  }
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
