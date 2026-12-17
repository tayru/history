import { clusterCache } from './clusters.mjs';
import { baseMaps } from './baseMaps';
import { overview as drawOverview } from './overview';
import { individualPlaces } from './sharedHouses.mjs';
import { geographicPoint } from './nearby.mjs';
import { paintOldLabels } from './oldLabels';
import { streetAnchors, anchoredStreets } from './streetAnchors';
import { eagle, mark, eras, neutral, featured } from './eras';
import {
  initialExtent,
  lite,
  toPoint,
  regionBase,
  byName,
  districts,
  city,
  fmt,
  cat,
  catalogueImages,
  photos,
} from './data';
import { paintTiles, covered, watchTiles, retryTiles } from './geometry';
export function mountRegion(
  region,
  {
    national = false,
    notifyBase,
    waiting = false,
    atlas,
    section,
    filtered,
    focus,
    subset,
    open,
    openHeritage,
    activeEra,
    oldCity,
    selectedStreet,
    streetNames,
    picking,
    onPoint,
    drillInto,
    onStack,
    onOverview,
    view,
    centre: initialCentre,
  }
) {
  const markerEra = (o) => (activeEra && o.epochs?.includes(activeEra) ? activeEra : o.era);
  const $ = (id) => region.querySelector('#' + id);
  const scene = $('rgScene'),
    cv = $('rgCanvas'),
    q = $('rgQuery'),
    area = $('rgArea'),
    kind = $('rgKind'),
    state = $('rgState');
  // In-memory navigation restores the marker and keeps this viewport out of sessionStorage.
  let userPoint = view?.userPoint ?? null;
  let stackPending = atlas && subset && !focus;
  function dismissStack() {
    stackPending = false;
    if (atlas && subset) onStack(null);
  }
  const previews = new Map();
  const landmarkOffsets = new Map();
  const ctx = cv.getContext('2d'),
    layers = Array.from({ length: 5 }, () => new Path2D());
  if (!national)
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
  function centre() {
    if (!W || !H) return;
    X = 3616;
    Y = W < 500 ? 7964 : 7957;
    S = Math.min(13, Math.max(4.9, Math.min(W / 99, H / 79)));
    if (oldCity) {
      [X, Y] = toPoint({ lat: 51.6672, lon: 39.2072 });
      S = W < 500 ? 12 : 15;
    }
    redraw();
  }
  let motion,
    movedBeforeLoad = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function fit(force = false, previous = null) {
    motion = null;
    if (scene.hidden || region.hidden || !scene.clientWidth || !scene.clientHeight) return;
    W = scene.clientWidth;
    H = scene.clientHeight;
    const a = area.value,
      catMode = section === 'catalog';
    nodes = catMode ? filtered.filter((o) => o.pos) : [];
    centers = national
      ? []
      : atlas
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
          : 'С координатами ' + fmt(nodes.length) + ' из ' + fmt(filtered.length)
      : catMode
        ? 'На схеме ' +
          nodes.length +
          ' из ' +
          filtered.length +
          (nodes.length ? '' : ' · нет координат')
        : 'Центры районов и городских округов';
    if (!W || !H) return;
    base = atlas
      ? Math.min((W - (W < 500 ? 56 : 90)) / 14500, (H - 116) / 12000)
      : Math.min((W - 42) / 14500, (H - 55) / 12000);
    base = national ? Math.max(W, H) / 1048576 : Math.max(0.001, base);
    if (previous?.S > 0 && !previous.overview) {
      // Preserve the geographic centre and scale, even across a mobile breakpoint.
      X = previous.X;
      Y = previous.Y;
      S = Math.max(previous.S, base);
      redraw();
      return;
    }
    X = 7490;
    Y = 11780 - (atlas ? 13 / base : 0);
    S = base;
    if (previous?.S > 0) {
      redraw();
      return;
    }
    const preview = national && waiting && initialExtent;
    if (
      catMode &&
      (nodes.length || preview) &&
      (national ||
        a ||
        (subset && !force) ||
        nodes.length < 30 ||
        (atlas && nodes.length < cat.length && (q.value || kind.value || state.value)))
    ) {
      const bounds = preview
        ? preview.map(([lon, lat]) => ({ pos: toPoint({ lon, lat }) }))
        : atlas && subset && !force
          ? [...subset]
          : nodes;
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      for (const {
        pos: [x, y],
      } of bounds) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      X = (left + right) / 2;
      Y = (top + bottom) / 2;
      const cap = atlas && subset && !force ? 36 : covered(X, Y) ? 11 : 3;
      S = Math.max(
        base,
        Math.min(
          cap,
          (W - 100) / Math.max(1, right - left),
          (H - (atlas ? 164 : 95)) / Math.max(1, bottom - top)
        )
      );
      if (atlas) Y -= 18 / S;
    }
    if (national && !nodes.length && !preview) {
      [X, Y] = toPoint({ lon: 75, lat: 59 });
      S = 0.005;
    }
    if (focus && !force) {
      [X, Y] = focus.pos;
      S = covered(X, Y) ? 18 : 3;
      redraw();
    } else if (initialCentre && !force && nodes.length > 1) centre();
    else redraw();
  }
  // The city tiles use z14 and the regional tiles z8, both with 4096 units per tile.
  const busy = $('tileBusy'),
    retry = $('tileRetry');
  let timer,
    lastView,
    snapshot,
    snapshotTimer,
    loadingMap = false;
  function releaseSnapshot() {
    if (!snapshot) return;
    scene.removeAttribute('data-transition');
    clearTimeout(snapshotTimer);
    snapshot?.remove();
    snapshot = null;
  }
  // Keep markers and geography together during a discrete camera jump.
  function transition() {
    const prev = lastView;
    lastView = { x: X, y: Y, scale: S, w: W, h: H, waiting };
    if (!prev || (prev.x === X && prev.y === Y && prev.scale === S && prev.w === W && prev.h === H))
      return;
    releaseSnapshot();
    if (
      backdrop.mode === 'ya' ||
      loadingMap ||
      prev.waiting ||
      pointers.size ||
      prev.w !== W ||
      prev.h !== H
    )
      return;
    if (
      Math.max(S / prev.scale, prev.scale / S) < 2 &&
      Math.abs(X - prev.x) * S < W &&
      Math.abs(Y - prev.y) * S < H
    )
      return;
    snapshot = document.createElement('canvas');
    snapshot.width = cv.width;
    snapshot.height = cv.height;
    snapshot.setAttribute('aria-hidden', 'true');
    snapshot.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const copy = snapshot.getContext('2d');
    backdrop.copyBase?.(copy, cv.width, cv.height);
    copy.drawImage(cv, 0, 0);
    scene.setAttribute('data-transition', '');
    cv.after(snapshot);
    snapshotTimer = setTimeout(releaseSnapshot, 1800);
  }
  const backdrop = national
    ? baseMaps(
        redraw,
        showStatus,
        (...args) => {
          drawOverview(...args);
          if (S >= 0.7 && covered(X, Y)) cityDetail();
        },
        scene,
        notifyBase
      )
    : null;
  retry.onclick = national ? backdrop.retry : retryTiles;
  function showStatus({ loading, failed }) {
    loadingMap = loading && !failed;
    if (!loadingMap) releaseSnapshot();
    else if (snapshot) busy.hidden = false;
    retry.hidden = !failed;
    if (!loading || failed) {
      clearTimeout(timer);
      timer = null;
      busy.hidden = true;
    } else if (!timer)
      timer = setTimeout(() => {
        busy.hidden = false;
      }, 350);
  }
  const anchors = streetAnchors();
  function cityDetail() {
    const status = {};
    if (S < 0.7) {
      if (!national) showStatus(status);
      return;
    }
    const x = px(3584),
      y = py(7936),
      s = S / 64;
    const streets = paintTiles(
      ctx,
      x,
      y,
      s,
      W,
      H,
      (paths) => {
        ctx.fillStyle = '#eee9d9';
        ctx.fillRect(-x / s, -y / s, W / s, H / s);
        const fill = (i, c) => {
          ctx.fillStyle = c;
          ctx.fill(paths[i]);
        };
        const stroke = (i, c, w) => {
          ctx.lineWidth = w / s;
          ctx.strokeStyle = c;
          ctx.stroke(paths[i]);
        };
        fill(1, '#ced8b7');
        fill(2, '#a9cbce');
        if (S > 3) {
          fill(3, '#dcd3bf');
          stroke(3, '#c3b598', 0.5);
        }
        stroke(4, '#aaa28f', 1.3);
        if (S > 4) stroke(5, '#fffef8', 1.9);
        const k = Math.max(0.65, S / 8);
        for (let i = 6; i < 9; i++) stroke(i, '#d4c9b0', [4, 6, 8][i - 6] * k + 1.6);
        for (let i = 6; i < 9; i++) stroke(i, '#fffdf5', [4, 6, 8][i - 6] * k);
      },
      status,
      oldCity || streetNames?.current
    );
    if (!national) showStatus(status);
    const pins = anchors(x, y, s, W, H, !!streetNames?.current);
    if (!streets) return null;
    const ordered = oldCity ? streets : anchoredStreets(streets, pins.modern);
    return { x, y, s, streets, ordered, ...pins };
  }
  function labelStreets(d, used, names = new Set()) {
    if (!d) return;
    if (oldCity) return paintOldLabels(ctx, d, used, W, H, false, selectedStreet);
    ctx.font = '600 11px Manrope,Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of d.ordered) {
      if (r.place ? S > 8 : S < 4) continue;
      const x = d.x + r.x * d.s,
        y = d.y + r.y * d.s;
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const label = r.name;
      if (names.has(label)) continue;
      const w = ctx.measureText(label).width / 2 + 6;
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
      names.add(label);
      d.modern.set(label, r);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r.angle);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fffcf4';
      ctx.fillStyle = '#655e51';
      ctx.strokeText(label, 0, 0);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  const centreOffsets = new Map(),
    objectOffsets = new Map();
  let labelLayout;
  const groupNodes = clusterCache();
  const clusterColors = new WeakMap();
  // One world centred on Russia. Longitudes east of 180° are stored unwrapped.
  function constrainWorld() {
    const world = 1048576;
    const cx = (((100 + 180) / 360) * 256 - 155) * 4096;
    const cy = (128 - 83) * 4096;
    const dx = Math.max(0, (world - W / S) / 2),
      dy = Math.max(0, (world - H / S) / 2);
    X = Math.min(cx + dx, Math.max(cx - dx, X));
    Y = Math.min(cy + dy, Math.max(cy - dy, Y));
  }
  function paint() {
    frame = 0;
    if (motion) {
      const { start, from, target, x, y } = motion;
      const t = Math.min(1, (performance.now() - start) / 115);
      const next = target * Math.pow(from / target, (1 - t) ** 3);
      if (t === 1) motion = null;
      zoom(next / S, x, y);
      if (motion) redraw();
    }
    if (!W || !H || scene.hidden || region.hidden) return;
    if (national) {
      constrainWorld();
      transition();
    }
    zoomIn.disabled = S >= (atlas ? 36 : 12);
    zoomOut.disabled = S <= base;
    const d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(W * d)) cv.width = Math.round(W * d);
    if (cv.height !== Math.round(H * d)) cv.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const layout = [W, H, S, !!streetNames?.current].join('/');
    if (layout !== labelLayout) {
      centreOffsets.clear();
      objectOffsets.clear();
      landmarkOffsets.clear();
      labelLayout = layout;
    }
    hits = [];
    if (national && waiting && !initialExtent)
      drawOverview(ctx, W, H, S, (X + 155 * 4096) * S - W / 2, (Y + 83 * 4096) * S - H / 2);
    else if (national) backdrop.paint(ctx, W, H, X, Y, S, !!snapshot);
    else {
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
    }
    const closeUp = !national && cityDetail();
    if (selectedStreet && S >= 1) {
      ctx.save();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#922336aa';
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const line of selectedStreet.paths) {
        ctx.moveTo(px(3584 + line[0] / 64), py(7936 + line[1] / 64));
        for (let i = 2; i < line.length; i += 2)
          ctx.lineTo(px(3584 + line[i] / 64), py(7936 + line[i + 1] / 64));
      }
      ctx.stroke();
      ctx.restore();
    }
    const overview = section !== 'catalog',
      small = W < 500 || H < 370;
    const used = atlas
      ? [
          [0, 0, W, 63],
          [W - 64, 0, W, 245],
          [0, H - 30, W, H],
          [0, H - 49, Math.min(190, W * 0.48), H],
        ]
      : [
          [0, 0, Math.min(W * 0.75, 244), 38],
          [W - 63, 0, W, 145],
          [W - 270, H - 26, W, H],
        ];
    if (atlas && !$('rgLegend').classList.contains('quietLegend'))
      used.push([0, H - 65, Math.min(348, W), H]);
    if (atlas && !small) used.push([W - 80, H - 131, W, H]);
    if (atlas && $('atlasAll')) used.push([0, 60, 238, 117]);
    function dot(x, y, r, active) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#a23a27' : '#797257';
      ctx.fill();
      ctx.strokeStyle = '#fffcf2';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    let bubbles = [];
    if (!overview) {
      const gap =
        oldCity && S < 20
          ? 76
          : atlas
            ? small
              ? S < 10
                ? Math.max(40, Math.min(77, (S * 77) / 4))
                : 40
              : S < 14
                ? Math.max(45, Math.min(75, (S * 75) / 4))
                : 45
            : small
              ? 29
              : 36;
      bubbles = groupNodes(nodes, focus, W, H, X, Y, S, gap);
      if (backdrop?.mode === 'ya') bubbles = bubbles.map((b) => ({ ...b, y: b.y + backdrop.dy(b.y) }));
      // Fitting the selection cannot separate coincident or very close coordinates.
      if (stackPending) {
        stackPending = false;
        const stack = bubbles.find(
          (b) =>
            b.items.length >= subset.size &&
            b.items.filter((item) => subset.has(item)).length === subset.size
        );
        onStack(stack ? subset : null);
      }
      // Keep the selected object independent of clusters. Neighbours remain clickable.
      if (focus)
        bubbles = bubbles.concat({
          x: px(focus.pos[0]),
          y: py(focus.pos[1]) + (backdrop?.dy(py(focus.pos[1])) || 0),
          items: [focus],
          featured: true,
        });
      for (const { x, y, items } of bubbles) {
        if (x < -24 || x > W + 24 || y < -24 || y > H + 24) continue;
        const picked = items[0] === focus;
        if (picked) {
          ctx.beginPath();
          ctx.arc(x, y, 21, 0, Math.PI * 2);
          ctx.fillStyle = '#fffcf4';
          ctx.fill();
          ctx.strokeStyle = '#792234';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        const visibleItems = national ? items : individualPlaces(items),
          n = visibleItems.length,
          r =
            national && n >= 1000
              ? 21
              : n === 1
                ? nodes.length === 1
                  ? 8
                  : 5
                : n < 10
                  ? 12
                  : n < 100
                    ? 14
                    : 17;
        if (picked || (!focus && nodes.length === 1)) {
          const t = items[0].title;
          ctx.font = '700 13px Manrope, Arial';
          let line = t;
          const limit = Math.min(W - 50, 285);
          while (line.length > 4 && ctx.measureText(line + '…').width > limit) line = line.slice(0, -1);
          if (line !== t) line = line.trimEnd() + '…';
          const ww = ctx.measureText(line).width + 18,
            xx = x - ww / 2,
            yy = y + (picked ? 25 : 13);
          if (xx > 0 && xx + ww < W && yy + 28 < H - 23) {
            ctx.fillStyle = '#fffcf4';
            ctx.fillRect(xx, yy, ww, 27);
            ctx.fillStyle = eras[markerEra(items[0])]?.color || '#38352b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(line, x, yy + 13);
            const box = [xx, yy, xx + ww, yy + 27];
            used.push(box);
            hits.push({ box, items, picked });
          }
        }
        if (n === 1)
          mark(ctx, markerEra(items[0]), x, y, picked || nodes.length === 1 ? 17 : small ? 9 : 11);
        else {
          let counts = clusterColors.get(visibleItems);
          if (!counts) {
            counts = new Map();
            for (const item of visibleItems) {
              const color = eras[markerEra(item)]?.color || neutral;
              counts.set(color, (counts.get(color) || 0) + 1);
            }
            clusterColors.set(visibleItems, counts);
          }
          ctx.beginPath();
          ctx.arc(x, y, r + 3.1, 0, Math.PI * 2);
          ctx.fillStyle = '#fffcf4';
          ctx.fill();
          let theta = -Math.PI / 2;
          for (const [color, count] of counts) {
            const next = theta + (Math.PI * 2 * count) / n;
            ctx.strokeStyle = color;
            ctx.lineWidth = 3.1;
            ctx.beginPath();
            ctx.arc(x, y, r + 0.1, theta, next);
            ctx.stroke();
            theta = next;
          }
          ctx.fillStyle = counts.size === 1 ? [...counts.keys()][0] : '#fffcf4';
          ctx.beginPath();
          ctx.arc(x, y, r - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = counts.size === 1 ? 'white' : '#403632';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = 'bold 12px Arial';
          ctx.fillText(n, x, y + 0.5);
        }
        hits.push({ x, y, r: picked ? 23 : Math.max(atlas ? 15 : 10, r + 5), items, picked });
        const pad = picked ? 24 : n === 1 ? 13 : r + 5;
        used.push([x - pad, y - pad, x + pad, y + pad]);
      }
    }
    if (national && nodes.length) {
      const inFrame = hits.some((hit) => hit.x >= 0 && hit.x <= W && hit.y >= 0 && hit.y <= H);
      const legend = $('rgLegend');
      legend.hidden = inFrame && nodes.length === 1;
      const caption = inFrame ? 'На карте · ' + fmt(nodes.length) : 'Метки за экраном · Показать';
      if (legend.textContent !== caption) legend.textContent = caption;
    }
    const paired =
      !oldCity && streetNames?.current && closeUp
        ? paintOldLabels(ctx, closeUp, used, W, H, true)
        : undefined;
    if (atlas && !oldCity && closeUp && S >= 2.1 && nodes.length > 1 && !focus)
      landmarkLabels(bubbles, used, small);
    const marks = (atlas && closeUp && S >= 2.1 ? [] : centers)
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
      const anchor = centreOffsets.get(o);
      for (const [xx, yy] of anchor ? [[x + anchor[0], y + anchor[1]]] : opts) {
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
        centreOffsets.set(o, [xx - x, yy - y]);
        used.push(b);
        if (overview) hits.push({ box: b, d: o });
        break;
      }
    }
    labelStreets(closeUp, used, paired);
    if (atlas && !focus) atlasLabels(bubbles, used);
    if (userPoint) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px(userPoint[0]), py(userPoint[1]), 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#1964ad';
      ctx.fill();
      ctx.restore();
    }
  }
  // Landmarks open one record. Numbered symbols still open the whole group.
  function landmarkLabels(bubbles, used, small) {
    const limit = small ? 2 : W < 720 ? 3 : 5;
    let count = 0,
      photographs = 0;
    const ordered = bubbles
      .flatMap((b) =>
        b.items.filter((o) => featured.has(o.id)).map((o) => ({ b, o, ...featured.get(o.id) }))
      )
      .sort((a, b) => a.rank - b.rank);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + (small ? 12 : 14) + 'px "PT Serif",Georgia,serif';
    for (const { b, o, title, photo } of ordered) {
      if (count >= limit) break;
      if (b.featured || b.x < 0 || b.x > W || b.y < 60 || b.y > H - 42) continue;
      const x = Math.round(b.x),
        y = Math.round(b.y);
      const short = small ? title.replace(/^Дом «|^Гостиница «|»$/g, '') : title;
      const url = photo != null ? photos[photo].url : catalogueImages[o.image];
      if (!small && url && !previews.has(url)) {
        const image = new Image();
        previews.set(url, image);
        image.onload = redraw;
        image.src = url;
      }
      const thumb = previews.get(url);
      const canShow = !small && photographs < 3 && thumb?.naturalWidth;
      for (const size of canShow ? [48, 0] : [0]) {
        const w = Math.ceil(ctx.measureText(short).width) + (small ? 26 : 32) + (size ? size + 3 : 0),
          h = size ? size + 6 : small ? 24 : 29;
        const rise = h / 2 + 21,
          side = w / 2 + 20;
        const positions = [
          [0, -rise],
          [0, rise],
          [-side, 0],
          [side, 0],
          [-w * 0.35, -rise],
          [w * 0.35, rise],
          [w * 0.35, -rise],
          [-w * 0.35, rise],
          [side, 18],
          [-side, -18],
          ...(small
            ? [-1, 1].flatMap((k) => [-0.45, -0.22, 0.22, 0.45].map((i) => [i * w, k * (rise + 9)]))
            : []),
        ];
        const pinned = landmarkOffsets.get(o.id);
        for (const [a, d] of pinned?.size === size ? [pinned.offset] : positions) {
          if (pinned?.size && !size) break;
          const cx = Math.round(x + a),
            cy = Math.round(y + d);
          const box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          if (
            box[0] < 6 ||
            box[1] < 58 ||
            box[2] > W - 7 ||
            box[3] > H - 37 ||
            used.some(
              (r) => r[0] < box[2] + 2 && box[0] - 2 < r[2] && r[1] < box[3] + 2 && box[1] - 2 < r[3]
            )
          )
            continue;
          ctx.save();
          ctx.fillStyle = '#fffcf3';
          ctx.shadowColor = '#392e2345';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;
          ctx.beginPath();
          ctx.roundRect(box[0], box[1], w, h, 4);
          ctx.fill();
          ctx.restore();
          if (size) {
            const s = Math.min(thumb.naturalWidth, thumb.naturalHeight);
            ctx.drawImage(
              thumb,
              (thumb.naturalWidth - s) / 2,
              (thumb.naturalHeight - s) / 2,
              s,
              s,
              box[0] + 3,
              box[1] + 3,
              size,
              size
            );
            photographs++;
          }
          mark(
            ctx,
            markerEra(o),
            box[0] + (small ? 10 : 12) + (size ? size + 3 : 0),
            cy,
            small ? 6.5 : 8
          );
          ctx.fillStyle = '#322a26';
          ctx.fillText(short, box[0] + (small ? 19 : 23) + (size ? size + 3 : 0), cy);
          landmarkOffsets.set(o.id, { size, offset: [a, d] });
          hits.push({ box, items: [o] });
          used.push(box);
          count++;
          b.featured = true;
          break;
        }
        if (b.featured) break;
      }
    }
    ctx.restore();
  }

  // Animate discrete mouse notches and button clicks only. Trackpads and
  // pinch gestures already supply continuous positions.
  function stepZoom(f, x = W / 2, y = H / 2) {
    if (!S || reducedMotion.matches) {
      motion = null;
      zoom(f, x, y);
      return;
    }
    const previous = motion && (motion.target - S) * (f - 1) > 0 ? motion.target : S;
    const target = Math.max(base, Math.min(atlas ? 36 : 12, previous * f));
    motion = target === S ? null : { start: performance.now(), from: S, target, x, y };
    redraw();
  }
  function zoom(f, x = W / 2, y = H / 2) {
    if (!S || !Number.isFinite(f) || f <= 0) return;
    const n = Math.max(base, Math.min(atlas ? 36 : 12, S * f));
    if (n === S) return;
    dismissStack();
    X += (x - W / 2) * (1 / S - 1 / n);
    Y += (y - H / 2) * (1 / S - 1 / n);
    S = n;
    if (national || S > base) pan(0, 0);
    if (!national && S === base) {
      X = 7490;
      Y = 11780 - (atlas ? 13 / base : 0);
    }
    redraw();
  }
  function locate(x, y, touch = false) {
    // The selected pin and its caption are painted over adjacent features.
    let nearest,
      label,
      best = Infinity;
    for (const h of hits) {
      if (h.box) {
        const [left, top, right, bottom] = h.box;
        if (x < left || x > right || y < top || y > bottom) continue;
        label = h;
      } else {
        const distance = Math.hypot(h.x - x, h.y - y);
        if (distance > (touch ? Math.max(22, h.r) : h.r)) continue;
        if (distance < best) {
          nearest = h;
          best = distance;
        }
      }
      if (h.picked) return h;
    }
    return nearest || label;
  }
  let previousTap;
  function tap(x, y, touch, time) {
    if (atlas && picking?.current && S) {
      previousTap = null;
      onPoint(geographicPoint(X + (x - W / 2) / S, Y + (y - H / 2) / S));
      return;
    }
    const h = locate(x, y, touch);
    const last = previousTap;
    previousTap = null;
    if (!h) {
      dismissStack();
      if (last && time - last.time < 350 && Math.hypot(x - last.x, y - last.y) < (touch ? 26 : 8))
        zoom(2, x, y);
      else previousTap = { x, y, time };
      return;
    }
    if (h.d) {
      open(section === 'local' ? 'local' : 'districts', h.d.name);
      return;
    }
    if (h.items.length === 1) {
      openHeritage(h.items[0]);
      return;
    }
    if (atlas && subset && h.items.length === subset.size && h.items.every((item) => subset.has(item))) {
      onStack(subset);
      return;
    }
    drillInto(h.items);
  }
  const pointers = new Map();
  function pan(dx, dy) {
    dismissStack();
    if (national) {
      if (waiting) movedBeforeLoad = true;
      X -= dx / S;
      Y -= dy / S;
      constrainWorld();
      redraw();
      return;
    }
    X = Math.min(14550, Math.max(450, X - dx / S));
    Y = Math.min(17700, Math.max(5800, Y - dy / S));
    redraw();
  }
  cv.onpointerdown = (e) => {
    motion = null;
    if (e.button !== 0 || pointers.size >= 2) return;
    cv.setPointerCapture(e.pointerId);
    const interrupted = !!snapshot;
    releaseSnapshot();
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY, drag: interrupted });
    if (pointers.size === 2) {
      previousTap = null;
      for (const p of pointers.values()) p.drag = true;
    }
  };
  let hovered;
  cv.onpointermove = (e) => {
    const p = pointers.get(e.pointerId),
      x = e.offsetX,
      y = e.offsetY;
    if (!p) {
      if (snapshot || pointers.size || e.pointerType === 'touch') return;
      const h = locate(x, y);
      if (h && hovered === h) return;
      hovered = h;
      cv.style.cursor = h ? 'pointer' : 'grab';
      if (national && h?.items?.length > 1) {
        const byEra = new Map();
        for (const item of h.items) {
          const name = eras[item.era]?.name || 'Эпоха не определена';
          byEra.set(name, (byEra.get(name) || 0) + 1);
        }
        cv.title = ['Всего ' + h.items.length, ...Array.from(byEra, ([name, n]) => name + ' ' + n)].join(
          ' · '
        );
        return;
      }
      const visible = h?.items && individualPlaces(h.items);
      cv.title = visible
        ? h.items.length === 1
          ? [h.items[0].title, ...(h.items[0].epochs || []).map((key) => eras[key].name)].join(' · ')
          : [
              'Всего ' + visible.length,
              ...Object.keys(eras)
                .filter((v) => visible.some((o) => markerEra(o) === v))
                .map((v) => eras[v].name + ' ' + visible.filter((o) => markerEra(o) === v).length),
            ].join(' · ')
        : h?.d?.center || '';
      return;
    }
    const dx = x - p.x,
      dy = y - p.y;
    if (!p.drag && Math.hypot(dx, dy) <= 6) return;
    p.drag = true;
    hovered = null;
    previousTap = null;
    cv.title = '';
    cv.style.cursor = 'grabbing';
    const other = [...pointers.values()].find((v) => v !== p);
    if (other) {
      // Zoom around the previous midpoint, then translate by its movement.
      const distance = (a, b) => Math.max(12, Math.hypot(a - other.x, b - other.y));
      zoom(distance(x, y) / distance(p.x, p.y), (p.x + other.x) / 2, (p.y + other.y) / 2);
      if (national || S > base) pan(dx / 2, dy / 2);
    } else pan(dx, dy);
    p.x = x;
    p.y = y;
  };
  cv.onpointerup = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!pointers.size) cv.style.cursor = 'grab';
    if (p && !p.drag && Math.hypot(e.offsetX - p.x, e.offsetY - p.y) <= 6)
      tap(e.offsetX, e.offsetY, e.pointerType === 'touch', e.timeStamp);
  };
  cv.onpointercancel = cv.onlostpointercapture = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    previousTap = null;
    if (!pointers.size) cv.style.cursor = 'grab';
  };
  cv.onwheel = (e) => {
    if (!e.deltaY) return;
    releaseSnapshot();
    cv.title = '';
    hovered = null;
    e.preventDefault();
    previousTap = null;
    // Trackpads send fractional pixels, mice can send lines or whole pages.
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1;
    const delta = e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0032);
    const factor = Math.exp(-Math.max(-0.45, Math.min(0.45, delta)));
    if (!e.ctrlKey && Math.abs(e.deltaY * unit) >= 90) stepZoom(factor, e.offsetX, e.offsetY);
    else {
      motion = null;
      zoom(factor, e.offsetX, e.offsetY);
    }
  };
  cv.onkeydown = (e) => {
    motion = null;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (national && e.key === 'Escape') onOverview?.();
    else if (e.key === 'Enter' && atlas && picking?.current) onPoint(geographicPoint(X, Y));
    else if (e.key === 'Home') $('rgFit').click();
    else if (e.key === '+' || e.key === '=') zoom(1.7);
    else if (e.key === '-') zoom(1 / 1.7);
    else if (e.key.startsWith('Arrow'))
      pan(
        ((e.key === 'ArrowLeft') - (e.key === 'ArrowRight')) * 55,
        ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')) * 55
      );
    else return;
    e.preventDefault();
  };
  const fitButton = $('rgFit'),
    zoomIn = $('rgZoomIn'),
    zoomOut = $('rgZoomOut');
  fitButton.onclick = () => {
    dismissStack();
    if (national) {
      onOverview?.();
      fit(true);
      return;
    }
    if (atlas) {
      if (focus) {
        fit();
        return;
      }
      fit(true);
      return;
    }
    X = 7490;
    Y = 11780;
    S = base;
    redraw();
  };
  zoomIn.onclick = () => stepZoom(1.85);
  zoomOut.onclick = () => stepZoom(1 / 1.85);
  function atlasLabels(bubbles, used) {
    if (S < base * 1.35 || nodes.length < 2 || (!national && S >= 4 && nodes.length > 30 && S < 12))
      return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px Manrope,Arial';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    const named = new Set(centers.map((c) => c.center));
    const query =
      national && q.value
        ? lite(q.value)
            .split(' ')
            .filter((w) => w.length >= 4)
        : [];
    const requested = (name) =>
      name &&
      query.length &&
      lite(name)
        .split(' ')
        .some((word) => query.includes(word));
    for (const b of bubbles) {
      const o = b.items[0];
      if (b.featured) continue;
      const commonStreet =
        national &&
        o.former?.find(
          (street) =>
            ((S >= 1.3 && o.former.length === 1) || requested(street.before)) &&
            b.items.every((item) => item.former?.includes(street))
        );
      const streetPair = commonStreet ? { former: commonStreet.before, city: commonStreet.after } : null;
      const pair =
        streetPair ||
        (national &&
        S >= 0.012 &&
        (S < 1.3 || requested(o.historicalCity?.former)) &&
        o.historicalCity &&
        b.items.every((item) => item.historicalCity === o.historicalCity)
          ? o.historicalCity
          : null);
      if (national && !streetPair && b.items.length > 1 && S >= 4 && nodes.length > 30 && S < 12)
        continue;
      const town = o.town && b.items.every((x) => x.town === o.town) ? o.town : '';
      const label =
        pair?.former || (b.items.length === 1 && (S > 1.3 || nodes.length <= 6) ? o.title : town);
      const dedup = commonStreet || pair || label;
      if (!label || named.has(dedup)) continue;
      let t = label;
      if (!pair) while (t.length > 6 && ctx.measureText(t).width > 162) t = t.slice(0, -1);
      if (t !== label) t = t.trim() + '…';
      const w = Math.max(ctx.measureText(t).width, pair ? ctx.measureText(pair.city).width : 0) / 2 + 5,
        x = b.x,
        half = pair ? 18 : 10,
        distance = pair ? 39 : 25;
      const offset = objectOffsets.get(o);
      const offsets =
        offset && Math.abs(offset) === distance ? [offset, -offset] : [distance, -distance];
      if (pair && requested(pair.former)) offsets.push(64, -64);
      for (const dy of offsets) {
        const y = b.y + dy;
        if (
          y < half ||
          y > H - half ||
          x - w < 4 ||
          x + w > W - 4 ||
          used.some(([l, u, r, d]) => x + w > l && x - w < r && y + half > u && y - half < d)
        )
          continue;
        ctx.strokeStyle = '#fffcf4';
        ctx.fillStyle = pair ? '#812438' : '#534839';
        const top = pair ? y - 7 : y;
        ctx.strokeText(t, x, top);
        ctx.fillText(t, x, top);
        if (pair) {
          ctx.fillStyle = '#534839';
          ctx.strokeText(pair.city, x, y + 7);
          ctx.fillText(pair.city, x, y + 7);
        }
        objectOffsets.set(o, y - b.y);
        const box = [x - w, y - half, x + w, y + half];
        used.push(box);
        hits.push({ box, items: b.items });
        named.add(dedup);
        break;
      }
    }
    ctx.restore();
  }

  const position = () => ({
    W,
    H,
    X,
    Y,
    S,
    ...(userPoint && { userPoint }),
    overview: S === base && X === 7490 && Y === 11780 - (atlas ? 13 / base : 0),
  });
  const unwatch = watchTiles(redraw);
  eagle.addEventListener('load', redraw);
  fit(false, view);
  const observer = new ResizeObserver(() => {
    if (scene.clientWidth !== W || scene.clientHeight !== H) fit(false, S ? position() : view);
  });
  observer.observe(scene);
  return {
    selectBase(next) {
      releaseSnapshot();
      backdrop.select(next);
    },
    updateNational(next) {
      if (!national || (filtered === next.filtered && focus === next.focus && subset === next.subset))
        return;
      const keepView = waiting && movedBeforeLoad && next.unfiltered ? position() : null;
      waiting = false;
      filtered = next.filtered;
      focus = next.focus;
      subset = next.subset;
      stackPending = !!subset && !focus;
      previousTap = null;
      hits = [];
      objectOffsets.clear();
      fit(false, keepView);
    },
    pickCentre() {
      if (atlas && picking?.current && S) onPoint(geographicPoint(X, Y));
    },
    locateUser({ latitude, longitude }) {
      const [x, y] = toPoint({ lat: latitude, lon: longitude });
      if (!(x >= 450 && x <= 14550 && y >= 5800 && y <= 17700)) return false;
      dismissStack();
      userPoint = [x, y];
      X = x;
      Y = y;
      S = covered(x, y) ? 12 : 3;
      redraw();
      return true;
    },
    redraw,
    centre,
    fit,
    position,
    destroy() {
      eagle.removeEventListener('load', redraw);
      unwatch();
      releaseSnapshot();
      backdrop?.destroy();
      clearTimeout(timer);
      busy.hidden = retry.hidden = true;
      retry.onclick = null;
      observer.disconnect();
      for (const img of previews.values()) img.onload = null;
      cancelAnimationFrame(frame);
      cv.style.cursor = '';
      cv.title = '';
      zoomIn.disabled = zoomOut.disabled = false;
      fitButton.onclick = zoomIn.onclick = zoomOut.onclick = null;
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
