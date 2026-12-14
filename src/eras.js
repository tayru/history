import arms from './imperial-1883.png';
export { arms };
// The symbol and its name are shared by the canvas and the catalogue.
export const eras = {
  Археология: {
    name: 'До нашей эры',
    range: 'Включая каменный и бронзовый века',
    color: '#815331',
    soft: '#f6e8d6',
    shape:
      'M-10 8V-1Q-9-10 0-8Q8-9 9-2L10 6Q10 10 5 8L6 5L7 6L6 0L3 1V8H-1V3H-5V8Z M3-5a1 1 0 1 0 .1 0Z',
  },
  Древность: {
    name: 'Древность',
    range: 'I–VIII века',
    color: '#ae521e',
    soft: '#ffecdd',
    shape:
      'M-5-10H5L3-6H8Q12-3 6 2L4 3L1 8L3 10H-3L-1 8L-4 3Q-13-3-8-6H-3Z M4-4L6 0Q10-5 4-4 M-4-4Q-10-5-6 0Z',
  },
  Средневековье: {
    name: 'Средневековье',
    range: 'IX век — 1546 год',
    color: '#53438a',
    soft: '#eee9fb',
    shape: 'M-10 9V-7H-7V-4H-4V-10H4V-4H7V-7H10V9H3V4A3 3 0 0 0-3 4V9Z',
  },
  Царство: {
    name: 'Русское царство',
    range: '1547–1721',
    color: '#186351',
    soft: '#e0f2e7',
    shape: 'M-10-6L-5-1L0-10L5-1L10-6L8 4H-8Z M-8 6H8V9H-8Z',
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
    shape: 'M-8 10V-10H-5V-9H10L5-4L10 1H-5V10Z',
  },
  Советский: {
    range: '1923–1991',
    name: 'Советская эпоха',
    color: '#ac372b',
    soft: '#fae8df',
    shape: 'M0 -11 L3 -3.4 11 -3 4.7 2.1 6.7 10 0 5.5 -6.7 10 -4.7 2.1 -11 -3 -3 -3.4Z',
  },
  Современный: {
    name: 'Российская Федерация',
    range: 'С 1992 года',
    color: '#1d5692',
    soft: '#e6effc',
    stripes: ['#ffffff', '#0039a6', '#d52b1e'],
  },
};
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
    ctx.strokeStyle = '#fffcf2';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeRect(-10.5, -7, 21, 14);
    // Paint over a solid base to avoid hairlines at fractional zoom.
    item.stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      const top = -7 + (i * 14) / 3;
      ctx.fillRect(-10.5, top, 21, 7 - top);
    });
    ctx.strokeStyle = '#263d5a';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-10.5, -7, 21, 14);
    ctx.restore();
    return;
  }
  const glyph = item?.shape ? new Path2D(item.shape) : new Path2D();
  if (!item?.shape) glyph.arc(0, 0, 6.4, 0, Math.PI * 2);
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
