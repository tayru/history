import { useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import './postcard.css';

const paper = '#fff6dc';
const ink = '#163d40';
const gold = '#edbb64';
const wine = '#802135';

// Decorative view of the city. Drawn locally, without importing third-party images.
function skyline(c) {
  function shape(path, color) {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  }
  c.save();
  c.translate(0, 110);
  c.fillStyle = gold;
  c.beginPath();
  c.arc(785, 174, 134, 0, Math.PI * 2);
  c.fill();
  for (const [x, y] of [
    [266, 136],
    [316, 112],
    [361, 152],
    [558, 103],
  ]) {
    c.save();
    c.translate(x, y);
    shape('M-25 0Q-10 -1 0 6Q10 -1 25 0Q9 2 0 12Q-10 2 -25 0', paper);
    c.restore();
  }
  shape('M0 248 Q260 375 554 256 Q771 158 1080 216 V359 H0Z', '#669086');
  for (let i = 0; i < 17; i++) {
    c.save();
    c.translate(510 + 35 * i, 253 - 27 * Math.sin(i / 5));
    shape('M0 70V0L19 -15L40 0V70Z', i % 2 ? '#305754' : '#3f716b');
    c.restore();
  }
  for (const [x, y, scale] of [
    [728, 188, 0.6],
    [856, 185, 0.6],
    [792, 130, 1],
    [949, 178, 0.72],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    shape(
      'M-39 210V85H-33V0Q-50 -29 0 -66Q50 -29 33 0V85H39V210ZM-2 -103H2V-60H-2ZM-14 -91H14V-87H-14Z',
      ink
    );
    shape('M-35 3H35V10H-35ZM-39 80H39V85H-39Z M-6 69V34Q0 14 6 34V69Z', gold);
    c.restore();
  }
  shape('M0 294Q242 346 510 289T1080 270V373H0Z', ink);
  c.strokeStyle = gold;
  c.lineWidth = 3;
  c.beginPath();
  for (const [x, y] of [
    [158, 116],
    [273, 69],
    [393, 98],
  ]) {
    c.moveTo(x, y);
    c.lineTo(x, 336);
    c.moveTo(x, y + 13);
    c.lineTo(x - 71, 304);
    c.lineTo(x + 65, 304);
    c.lineTo(x, y + 13);
  }
  c.stroke();
  for (const [x, y] of [
    [158, 116],
    [273, 69],
    [393, 98],
  ]) {
    c.save();
    c.translate(x, y);
    shape('M0 0L-58 -5L-40 5L-53 12L0 14Z', gold);
    for (let j = 0; j < 3; j++) {
      c.translate(0, 60);
      shape('M-39 -30Q0 -35 42 -26Q31 -2 39 22Q-3 12 -46 20Q-34 2 -39 -30', paper);
    }
    c.restore();
  }
  shape('M37 273L126 302L433 299L491 280L456 345L137 342L96 304Z', gold);
  shape('M120 309L476 305L469 318L135 318Z', ink);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 ? '#619388' : gold;
    c.fillRect(60 + i * 27, 351 + i * 13, 455 - i * 79, 3);
    c.fillRect(612 + (i % 3) * 55, 330 + i * 14, 412 - i * 72, 3);
  }
  c.restore();
}

function lines(c, text, y, width, size, max, serif = false) {
  let rows;
  for (; size >= 26; size -= 2) {
    c.font = '700 ' + size + 'px ' + (serif ? '"PT Serif", serif' : 'Manrope, sans-serif');
    rows = [''];
    for (const word of text.trim().split(/\s+/)) {
      const current = rows.at(-1);
      const next = current ? current + ' ' + word : word;
      if (current && c.measureText(next).width > width) rows.push(word);
      else rows[rows.length - 1] = next;
    }
    if (rows.length <= max || size === 26) break;
  }
  if (rows.length > max) rows = [...rows.slice(0, max - 1), rows.slice(max - 1).join(' ')];
  for (const row of rows) {
    y += size * 1.15;
    c.fillText(row, 78, y, width);
  }
  return y;
}

function draw(canvas, o, url) {
  const c = canvas.getContext('2d');
  c.fillStyle = paper;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = ink;
  c.fillRect(0, 0, 1080, 546);
  skyline(c);
  c.strokeStyle = gold;
  c.lineWidth = 3;
  c.strokeRect(32, 32, 1016, 1286);
  c.fillStyle = paper;
  c.font = '700 31px Manrope, sans-serif';
  c.fillText('ВОРОНЕЖ И ОБЛАСТЬ', 78, 105);
  c.fillStyle = gold;
  c.fillText('ИСТОРИЧЕСКИЙ АТЛАС', 635, 105, 369);
  c.fillStyle = wine;
  lines(c, [o.kind, o.year].filter(Boolean).join('  ·  ').toUpperCase(), 578, 920, 30, 1);
  c.fillStyle = ink;
  const y = lines(c, o.title, 650, 920, 76, 3, true);
  lines(c, o.address || o.area || '', y + 23, 920, 36, 2);
  c.fillStyle = wine;
  if (o.former?.length === 1) lines(c, 'Прежде — ' + o.former[0].before, 1031, 917, 32, 1);
  c.fillRect(78, 1092, 924, 2);
  lines(c, 'Открыть в атласе', 1131, 680, 44, 1, true);
  c.fillStyle = ink;
  lines(c, new URL(url).host + '/history/', 1190, 680, 32, 1);
  lines(c, 'Каталог атласа · Викигид и др. · CC BY-SA 4.0', 1247, 680, 26, 1);
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const unit = Math.floor(190 / n);
  for (let r = 0; r < n; r++)
    for (let col = 0; col < n; col++)
      if (qr.isDark(r, col)) c.fillRect(1000 - (n - col) * unit, 1120 + r * unit, unit, unit);
}

export function Postcard({ object }) {
  const canvas = useRef();
  const [image, setImage] = useState();
  const [error, setError] = useState('');
  const url = new URL('voronezh/#place=' + encodeURIComponent(object.id), __ATLAS_ROOT__).href;
  useEffect(() => {
    let disposed = false;
    let href;
    async function render() {
      if (document.fonts)
        await Promise.allSettled(
          ['700 76px "PT Serif"', '700 31px Manrope'].map((font) => document.fonts.load(font, 'Воронеж'))
        );
      if (disposed) return;
      draw(canvas.current, object, url);
      const blob = await new Promise((resolve) => canvas.current.toBlob(resolve, 'image/png'));
      if (disposed) return;
      if (!blob) throw new Error();
      const name = 'voronezh-' + object.id + '.png';
      href = URL.createObjectURL(blob);
      const file = navigator.canShare && new File([blob], name, { type: blob.type });
      setImage({ href, name, file: file && navigator.canShare({ files: [file] }) && file });
    }
    render().catch(() => {
      if (!disposed) setError('Не удалось создать открытку. Скопируйте ссылку в карточке места.');
    });
    return () => {
      disposed = true;
      if (href) URL.revokeObjectURL(href);
    };
  }, [object, url]);
  const share = async () => {
    try {
      await navigator.share({ files: [image.file], title: object.title, text: url });
    } catch (e) {
      if (e.name !== 'AbortError')
        setError('Не удалось отправить. Скачайте открытку и отправьте её как изображение.');
    }
  };
  return (
    <section className="placeList postcard">
      <h2>Открытка</h2>
      <canvas ref={canvas} width="1080" height="1350" aria-label={object.title} role="img" />
      {image && (
        <div>
          <a download={image.name} href={image.href}>
            Скачать PNG
          </a>
          {image.file && <button onClick={share}>Поделиться</button>}
        </div>
      )}
      <p role="status">
        {error || (image ? 'QR-код ведёт к описанию места и его источникам.' : 'Готовим открытку…')}
      </p>
    </section>
  );
}
