// The symbol and its name are shared by the canvas and the catalogue.
export const eras = {
  Имперский: {
    name: 'Российская Империя',
    color: '#242321',
    soft: '#fff2cc',
    shape:
      'M0 -3 L-2 -6 -2 -8 -4 -9 -6 -8 -7 -6 -4 -6 -3 -3 -5 -3 -10 -8 -12 -9 -11 -3 -8 -1 -11 -2 -10 1 -7 2 -10 2 -9 5 -5 3 -3 4 -7 7 -8 6 -9 8 -6 9 -3 6 -1 6 -4 10 0 12 4 10 1 6 3 6 6 9 9 8 8 6 7 7 3 4 5 3 9 5 10 2 7 2 10 1 11 -2 8 -1 11 -3 12 -9 10 -8 5 -3 3 -3 4 -6 7 -6 6 -8 4 -9 2 -8 2 -6 Z M-1.6 -8 -2.4 -11 0 -10 2.4 -11 1.6 -8Z',
    shield: 'M-2.6 -1.6H2.6V1Q2.6 3 0 4Q-2.6 3 -2.6 1Z',
  },
  Советский: {
    name: 'Советская эпоха',
    color: '#ac372b',
    soft: '#fae8df',
    shape: 'M0 -11 L3 -3.4 11 -3 4.7 2.1 6.7 10 0 5.5 -6.7 10 -4.7 2.1 -11 -3 -3 -3.4Z',
  },
};
const eagle = eras.Имперский;
export const imperialPin =
  'url("data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -14 28 28"><path d="${eagle.shape}" fill="${eagle.color}" stroke="#fffaf0" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/><path d="${eagle.shield}" fill="#f3c657"/></svg>`
  ) +
  '")';
export const neutral = '#756d5c';
export function mark(ctx, era, x, y, radius) {
  const item = eras[era];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 10, radius / 10);
  const glyph = item ? new Path2D(item.shape) : new Path2D();
  if (!item) glyph.arc(0, 0, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = item?.color || neutral;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fffcf2';
  ctx.stroke(glyph);
  ctx.fill(glyph);
  if (item?.shield) {
    ctx.fillStyle = '#f3c657';
    ctx.fill(new Path2D(item.shield));
  }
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
