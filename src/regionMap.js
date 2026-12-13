import { regionBase, byName, districts, city, fmt, cat } from './data';
import { paths, streets } from './geometry';
export function mountRegion(
  region,
  { atlas, section, filtered, subset, open, openHeritage, drillInto, view }
) {
  const $ = (id) => region.querySelector('#' + id);
  const scene = $('rgScene'),
    cv = $('rgCanvas'),
    q = $('rgQuery'),
    area = $('rgArea'),
    kind = $('rgKind'),
    state = $('rgState');
  const ctx = cv.getContext('2d'),
    layers = Array.from({ length: 5 }, () => new Path2D());
  for (const [id, x, y, ...p] of regionBase) {
    const path = layers[id];
    path.moveTo(x, y);
    for (let i = 0; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
    if (id <= 2) path.closePath();
  }
  let W = 0,
    H = 0,
    X = 7500,
    Y = 11800,
    S = 0,
    base = 0,
    hits = [],
    nodes = [],
    centers = [],
    frame = 0;
  const px = (x) => W / 2 + (x - X) * S,
    py = (y) => H / 2 + (y - Y) * S;
  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  function fit() {
    if (scene.hidden || region.hidden) return;
    W = scene.clientWidth;
    H = scene.clientHeight;
    const a = area.value,
      catMode = section === 'catalog';
    nodes = catMode ? filtered.filter((o) => o.pos) : [];
    centers = atlas
      ? districts
      : area.value
        ? [byName.get(a)]
        : section === 'districts'
          ? filtered
          : section === 'local'
            ? districts.filter((d) => filtered.some((x) => x[0] === d.name))
            : districts;
    $('rgLegend').hidden = atlas && nodes.length === 1;
    $('rgLegend').textContent = atlas
      ? !filtered.length
        ? 'Нет совпадений'
        : !nodes.length
          ? 'Нет координат'
          : 'На карте ' + fmt(nodes.length) + ' из ' + fmt(filtered.length)
      : catMode
        ? 'На схеме ' +
          nodes.length +
          ' из ' +
          filtered.length +
          (nodes.length ? '' : ' · нет координат')
        : 'Центры районов и городских округов';
    if (!W || !H) return;
    const d = Math.min(2, devicePixelRatio || 1);
    cv.width = W * d;
    cv.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    base = atlas
      ? Math.min((W - (W < 500 ? 56 : 90)) / 14500, (H - 116) / 12000)
      : Math.min((W - 42) / 14500, (H - 55) / 12000);
    X = 7490;
    Y = 11780 - (atlas ? 13 / base : 0);
    S = base;
    if (
      catMode &&
      nodes.length &&
      (a ||
        subset ||
        nodes.length < 30 ||
        (atlas && nodes.length < cat.length && (q.value || kind.value || state.value)))
    ) {
      const xs = nodes.map((o) => o.pos[0]),
        ys = nodes.map((o) => o.pos[1]);
      X = (Math.min(...xs) + Math.max(...xs)) / 2;
      Y = (Math.min(...ys) + Math.max(...ys)) / 2;
      const cap = X > 3460 && X < 3774 && Y > 7746 && Y < 8126 ? 11 : 3;
      S = Math.max(
        base,
        Math.min(
          cap,
          (W - 100) / Math.max(1, Math.max(...xs) - Math.min(...xs)),
          (H - (atlas ? 164 : 95)) / Math.max(1, Math.max(...ys) - Math.min(...ys))
        )
      );
      if (atlas) Y -= 18 / S;
    }
    redraw();
  }
  // The city tiles use z14 and the regional tiles z8, both with 4096 units per tile.
  function cityDetail() {
    if (S < 2.1) return;
    const x = px(3584),
      y = py(7936),
      s = S / 64;
    if (x + 12288 * s < 0 || x - 8192 * s > W || y + 12288 * s < 0 || y - 12288 * s > H) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.rect(-8185, -12280, 20465, 24560);
    ctx.clip();
    ctx.fillStyle = '#eee8d8';
    ctx.fillRect(-8192, -12288, 20480, 24576);
    const fill = (i, c) => {
      ctx.fillStyle = c;
      ctx.fill(paths[i]);
    };
    const stroke = (i, c, w) => {
      ctx.lineWidth = w / s;
      ctx.strokeStyle = c;
      ctx.stroke(paths[i]);
    };
    fill(1, '#c7ceaa');
    fill(2, '#adc9cc');
    if (S > 3) {
      fill(3, '#dcd3bd');
      stroke(3, '#d0c6b0', 0.4);
    }
    stroke(4, '#aaa28f', 1.2);
    if (S > 4) stroke(5, '#fbf8ef', 1.4);
    const k = Math.max(0.65, S / 8);
    for (let i = 6; i < 9; i++) stroke(i, '#d4c9b0', [4, 6, 8][i - 6] * k + 1.6);
    for (let i = 6; i < 9; i++) stroke(i, '#fffdf5', [4, 6, 8][i - 6] * k);
    ctx.restore();
    return { x, y, s };
  }
  function labelStreets(d, used) {
    if (!d || S < 4) return;
    const names = new Set();
    ctx.font = '600 11px Manrope,Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of streets) {
      const x = d.x + r.x * d.s,
        y = d.y + r.y * d.s;
      if (x < 0 || x > W || y < 0 || y > H || names.has(r.name)) continue;
      const w = ctx.measureText(r.name).width / 2 + 6;
      if (w * 1.6 > r.len * d.s) continue;
      const dx = w * Math.abs(Math.cos(r.angle)) + 9,
        dy = w * Math.abs(Math.sin(r.angle)) + 9;
      const b = [x - dx, y - dy, x + dx, y + dy];
      if (
        b[0] < 0 ||
        b[1] < 0 ||
        b[2] > W ||
        b[3] > H ||
        used.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])
      )
        continue;
      used.push(b);
      names.add(r.name);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r.angle);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fffcf4';
      ctx.fillStyle = '#655e51';
      ctx.strokeText(r.name, 0, 0);
      ctx.fillText(r.name, 0, 0);
      ctx.restore();
    }
  }

  function paint() {
    frame = 0;
    if (!W || !H || scene.hidden || region.hidden) return;
    hits = [];
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(px(0), py(0));
    ctx.scale(S, S);
    ctx.lineJoin = 'round';
    const fill = (i, c) => {
      ctx.fillStyle = c;
      ctx.fill(layers[i]);
    };
    const line = (i, c, w) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = w / S;
      ctx.stroke(layers[i]);
    };
    fill(0, '#fbf8eb');
    ctx.save();
    ctx.clip(layers[0]);
    fill(1, '#d7dfc4');
    fill(2, '#95bdc6');
    line(3, '#8fbac6', 1.45);
    line(4, '#e1c8a4', 1.3);
    ctx.restore();
    line(0, '#aa987b', 1.4);
    ctx.restore();
    const closeUp = cityDetail();
    const overview = section !== 'catalog',
      small = W < 500 || H < 370;
    const used = atlas
      ? [
          [0, 0, W, 63],
          [W - 61, 65, W, 211],
          [0, H - 30, W, H],
          [0, H - 49, Math.min(190, W * 0.48), H],
        ]
      : [
          [0, 0, Math.min(W * 0.75, 244), 38],
          [W - 63, 0, W, 145],
          [W - 270, H - 26, W, H],
        ];
    if (atlas && subset) used.push([0, 60, 159, 117]);
    function dot(x, y, r, active) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#a23a27' : '#797257';
      ctx.fill();
      ctx.strokeStyle = '#fffcf2';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    const bubbles = [];
    if (!overview) {
      const gap = atlas ? (small ? 34 : 42) : small ? 29 : 36;
      for (const o of nodes) {
        const x = px(o.pos[0]),
          y = py(o.pos[1]);
        if (x < 0 || x > W || y < 0 || y > H) continue;
        let b = bubbles.find((v) => Math.hypot(v.x - x, v.y - y) < gap);
        if (!b) {
          b = { x, y, items: [] };
          bubbles.push(b);
        }
        b.items.push(o);
        b.x += (x - b.x) / b.items.length;
        b.y += (y - b.y) / b.items.length;
      }
      for (let i = 0; i < bubbles.length; i++) {
        const a = bubbles[i];
        for (let j = bubbles.length - 1; j > i; j--) {
          const b = bubbles[j];
          if (Math.hypot(a.x - b.x, a.y - b.y) > gap * 0.91) continue;
          const w = b.items.length / (a.items.length + b.items.length);
          a.x += (b.x - a.x) * w;
          a.y += (b.y - a.y) * w;
          a.items.push(...b.items);
          bubbles.splice(j, 1);
        }
      }
      for (const { x, y, items } of bubbles) {
        const n = items.length,
          r = n === 1 ? (nodes.length === 1 ? 8 : 5) : n < 10 ? 11 : n < 100 ? 14 : 17;
        if (nodes.length === 1) {
          const t = items[0].title;
          ctx.font = '700 13px Manrope, Arial';
          let line = t;
          const limit = Math.min(W - 50, 285);
          while (line.length > 4 && ctx.measureText(line + '…').width > limit) line = line.slice(0, -1);
          if (line !== t) line = line.trimEnd() + '…';
          const ww = ctx.measureText(line).width + 18,
            xx = x - ww / 2,
            yy = y + 13;
          if (xx > 0 && xx + ww < W && yy + 28 < H - 23) {
            ctx.fillStyle = '#fffcf4';
            ctx.fillRect(xx, yy, ww, 27);
            ctx.fillStyle = '#832e20';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(line, x, yy + 13);
            const box = [xx, yy, xx + ww, yy + 27];
            used.push(box);
            hits.push({ box, items });
          }
        }
        dot(x, y, r, true);
        if (n > 1) {
          ctx.fillStyle = 'white';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = 'bold 11px Arial';
          ctx.fillText(n, x, y + 0.5);
        }
        hits.push({ x, y, r: Math.max(atlas ? 15 : 10, r + 5), items });
        used.push([x - r - 2, y - r - 2, x + r + 2, y + r + 2]);
      }
    }
    const marks = centers
      .map((c) => [c, px(c.pos[0]), py(c.pos[1])])
      .filter(([, x, y]) => x > 0 && y > 0 && x < W && y < H);
    for (const [o, x, y] of marks) {
      if (overview) {
        dot(x, y, area.value === o.name ? 9 : o.name === city ? 7 : 4.7, true);
        hits.push({ x, y, r: 13, d: o });
      }
      used.push([x - 6, y - 6, x + 6, y + 6]);
    }
    const special = [
      'Воронеж',
      'Борисоглебск',
      'Россошь',
      'Павловск',
      'Лиски',
      'Калач',
      'Кантемировка',
      'Острогожск',
      'Новохопёрск',
      'Бобров',
      'Анна',
      'Рамонь',
    ];
    const rank = ([c]) => (special.includes(c.center) ? special.indexOf(c.center) : 90);
    for (const [o, x, y] of marks.sort((a, b) => rank(a) - rank(b))) {
      const big = o.name === city,
        sz = (big ? 4 : 0) + (small ? 10 : 12);
      ctx.font = (big ? 'bold ' : '600 ') + sz + 'px ' + (big ? '"PT Serif"' : 'Manrope') + ',Arial';
      const w = ctx.measureText(o.center).width + 5;
      const opts = [
        [x + 9, y],
        [x - 9 - w, y],
        [x - w / 2, y - 16],
        [x - w / 2, y + 16],
        [x + 10, y - 16],
        [x - w - 10, y + 16],
        [x + 11, y + 17],
        [x - w - 11, y - 17],
      ];
      if (big || !overview)
        opts.push(
          [x - w / 2, y + 26],
          [x - w / 2, y - 26],
          [x + 22, y],
          [x - w - 22, y],
          [x + 21, y + 21],
          [x + 21, y - 21],
          [x - 21 - w, y + 21],
          [x - 21 - w, y - 21]
        );
      if (atlas && big && S < base * 1.35) {
        for (const dy of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
          for (const dx of [24, 36, 48, 60]) opts.push([x - w - dx, y + dy], [x + dx, y + dy]);
        }
      }
      for (const [xx, yy] of opts) {
        const b = [xx - 1, yy - 8, xx + w + 1, yy + 8];
        if (
          b[0] < 2 ||
          b[1] < 2 ||
          b[2] > W - 2 ||
          b[3] > H - 2 ||
          used.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])
        )
          continue;
        if (atlas && big && Math.hypot(Math.max(xx - x, 0, x - xx - w), y - yy) > 27) {
          const tx = Math.max(xx, Math.min(xx + w, x)),
            dx = tx - x,
            dy = yy - y,
            len = Math.hypot(dx, dy);
          ctx.beginPath();
          ctx.moveTo(x + (dx * 19) / len, y + (dy * 19) / len);
          ctx.lineTo(tx, yy);
          ctx.strokeStyle = '#963727';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = big ? '#8f2f1e' : '#393630';
        ctx.strokeStyle = '#fbf8ec';
        ctx.lineWidth = 3.2;
        ctx.strokeText(o.center, xx + 2, yy);
        ctx.fillText(o.center, xx + 2, yy);
        used.push(b);
        if (overview) hits.push({ box: b, d: o });
        break;
      }
    }
    labelStreets(closeUp, used);
    if (atlas) atlasLabels(bubbles, used);
  }
  function zoom(f, x = W / 2, y = H / 2) {
    const n = Math.max(base, Math.min(atlas ? 36 : 12, S * f));
    X += (x - W / 2) * (1 / S - 1 / n);
    Y += (y - H / 2) * (1 / S - 1 / n);
    S = n;
    if (S === base) {
      X = 7490;
      Y = 11780 - (atlas ? 13 / base : 0);
    }
    redraw();
  }
  function locate(x, y) {
    return (
      hits
        .filter((o) => !o.box && Math.hypot(o.x - x, o.y - y) <= o.r)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ||
      hits.find((o) => o.box && x >= o.box[0] && x <= o.box[2] && y >= o.box[1] && y <= o.box[3])
    );
  }
  function tap(x, y) {
    const h = locate(x, y);
    if (!h) return;
    if (h.d) {
      open(section === 'local' ? 'local' : 'districts', h.d.name);
      return;
    }
    if (h.items.length === 1) {
      openHeritage(h.items[0]);
      return;
    }
    if (atlas) {
      drillInto(h.items);
      return;
    }
    drillInto(h.items);
  }
  const pointers = new Map();
  function pan(dx, dy) {
    X = Math.min(14550, Math.max(450, X - dx / S));
    Y = Math.min(17700, Math.max(5800, Y - dy / S));
    redraw();
  }
  cv.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY, drag: false });
    if (pointers.size === 2) for (const p of pointers.values()) p.drag = true;
  };
  cv.onpointermove = (e) => {
    const p = pointers.get(e.pointerId),
      x = e.offsetX,
      y = e.offsetY;
    if (!p) {
      const h = locate(x, y);
      cv.style.cursor = h ? 'pointer' : 'grab';
      cv.title = h?.items
        ? h.items.length === 1
          ? h.items[0].title
          : 'Записей в группе — ' + h.items.length
        : h?.d?.center || '';
      return;
    }
    const dx = x - p.x,
      dy = y - p.y;
    if (!p.drag && Math.hypot(dx, dy) <= 6) return;
    p.drag = true;
    const other = [...pointers.values()].find((v) => v !== p);
    if (other) {
      const k =
        Math.hypot(x - other.x, y - other.y) / Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
      zoom(k, other.x, other.y);
    } else pan(dx, dy);
    p.x = x;
    p.y = y;
  };
  cv.onpointerup = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p && !p.drag) tap(e.offsetX, e.offsetY);
  };
  cv.onpointercancel = cv.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  cv.onwheel = (e) => {
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.38 : 1 / 1.38, e.offsetX, e.offsetY);
  };
  cv.onkeydown = (e) => {
    if (e.key === '+' || e.key === '=') zoom(1.7);
    else if (e.key === '-') zoom(1 / 1.7);
    else if (e.key.startsWith('Arrow'))
      pan(
        ((e.key === 'ArrowLeft') - (e.key === 'ArrowRight')) * 55,
        ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')) * 55
      );
    else return;
    e.preventDefault();
  };
  $('rgFit').onclick = () => {
    if (atlas) {
      fit();
      return;
    }
    X = 7490;
    Y = 11780;
    S = base;
    redraw();
  };
  $('rgZoomIn').onclick = () => zoom(1.85);
  $('rgZoomOut').onclick = () => zoom(1 / 1.85);
  function atlasLabels(bubbles, used) {
    if (S < base * 1.35 || nodes.length < 2) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px Manrope,Arial';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    const named = new Set(centers.map((c) => c.center));
    for (const b of bubbles) {
      const o = b.items[0];
      const town = o.town && b.items.every((x) => x.town === o.town) ? o.town : '';
      const label = b.items.length === 1 && (S > 1.3 || nodes.length <= 6) ? o.title : town;
      if (!label || named.has(label)) continue;
      let t = label;
      while (t.length > 6 && ctx.measureText(t).width > 162) t = t.slice(0, -1);
      if (t !== label) t = t.trim() + '…';
      const w = ctx.measureText(t).width / 2 + 5,
        x = b.x;
      for (const y of [b.y + 25, b.y - 25]) {
        if (
          x - w < 4 ||
          x + w > W - 4 ||
          used.some(([l, u, r, d]) => x + w > l && x - w < r && y + 10 > u && y - 10 < d)
        )
          continue;
        ctx.strokeStyle = '#fffcf4';
        ctx.fillStyle = '#534839';
        ctx.strokeText(t, x, y);
        ctx.fillText(t, x, y);
        const box = [x - w, y - 10, x + w, y + 10];
        used.push(box);
        hits.push({ box, items: b.items });
        named.add(label);
        break;
      }
    }
    ctx.restore();
  }

  fit();
  if (view?.W === W && view?.H === H) {
    X = view.X;
    Y = view.Y;
    S = view.S;
    redraw();
  }
  const observer = new ResizeObserver(() => {
    if (scene.clientWidth !== W || scene.clientHeight !== H) fit();
  });
  observer.observe(scene);
  return {
    position: () => ({ W, H, X, Y, S }),
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      cv.onpointerdown =
        cv.onpointermove =
        cv.onpointerup =
        cv.onpointercancel =
        cv.onlostpointercapture =
        cv.onwheel =
        cv.onkeydown =
          null;
    },
  };
}
