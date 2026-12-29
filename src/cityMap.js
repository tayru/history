import { tramSheet, drawTrams } from './trams';
import { routeLayer } from './routeLayer';
import { planSheets, photos } from './data';
import { streetAnchors, anchoredStreets } from './streetAnchors';
import { paintTiles, watchTiles, retryTiles } from './geometry';
export function mountCity(
  root,
  { current, list, walking, hidden, plan, right, alpha, split, ink, tram, view, fitAll }
) {
  const $ = (id) => root.ownerDocument.getElementById(id);
  const vector = plan === 1989 && tram !== 'scan';
  const sheet = vector ? tramSheet : planSheets[plan];
  const second = right ? planSheets[right] : null;
  const toolbar = $('mapActions'),
    ctx = $('canvas').getContext('2d'),
    filtered = () => list;
  const anchors = streetAnchors();
  let W,
    H,
    mobile,
    pinWidth, pinHeight,
    S = 0,
    X,
    Y,
    originX,
    originY,
    frame = 0,
    previousSheet = view?.previousSheet,
    checkBounds = !!(hidden && plan && view && previousSheet !== plan),
    fitOnLoad = !!(hidden && plan && !view),
    fitted = false,
    minS,
    normal,
    objects = [];
  const clamp = (v, l, h) => Math.max(l, Math.min(v, h));
  const sx = (x) => originX + (x - X) * S,
    sy = (y) => originY + (y - Y) * S;
  function resize(reset = true) {
    const m = $('mapView');
    W = m.clientWidth;
    H = m.clientHeight;
    const sideCard = getComputedStyle($('card')).getPropertyValue('--side-card') === '1';
    mobile = W <= 900 && !sideCard;
    pinWidth = sideCard || W <= 700 ? 50 : mobile ? 58 : 76;
    pinHeight = sideCard || W <= 700 ? 39 : mobile ? 46 : 58;
    const b = $('timebar').offsetTop - (mobile && !$('card').hidden ? $('card').offsetHeight + 10 : 0);
    originX = mobile ? W * 0.49 : (W + ($('card').hidden ? 0 : $('card').offsetWidth)) / 2;
    originY = (b + 76) / 2;
    // Keep the viewport inside the available city tiles, including the overview layer.
    minS = Math.max(W / 192000, H / 192000, 0.003);
    normal = Math.max(minS, Math.min((b - 42) / 5350, (mobile ? W : W - 410) / 5400, 0.19));
    if (reset || !S) home();
    else if (fitted) fitSheet();
    else draw();
  }
  function home(fit = false) {
    X = mobile ? 1610 : 1730;
    Y = 2060;
    S = normal;
    if (fit) {
      let m = filtered(),
        xs = m.map((p) => p.x),
        ys = m.map((p) => p.y),
        w = mobile ? W : 2 * (W - originX);
      X = (Math.min(...xs) + Math.max(...xs)) / 2;
      Y = (Math.min(...ys) + Math.max(...ys)) / 2;
      S = Math.max(
        minS,
        Math.min(
          0.22,
          (w - 128) / (Math.max(...xs) - Math.min(...xs) || 1),
          (2 * originY - 222) / (Math.max(...ys) - Math.min(...ys) || 1)
        )
      );
    }
    draw();
  }
  function reveal(p) {
    const x = sx(p.x),
      y = sy(p.y),
      mx = Math.min(W - originX - 10, mobile ? 80 : 110),
      my = Math.min(originY - 12, mobile ? 125 : 114);
    X += (x - clamp(x, 2 * originX - W + mx, W - mx)) / S;
    Y += (y - clamp(y, my, 2 * originY - my)) / S;
    draw();
  }
  // Only a slider change requests a cached base. Invalidating the old image
  // must not discard that request when two updates share one animation frame.
  let backdrop = null, cacheRequested = false;
  // Don't synchronously unpack the entire city centre on the first wheel
  // tick across the overview boundary. Keep an existing detail view intact.
  let overview = false, detailTimer;
  const detailScale = 2.1;
  function draw() {
    backdrop = null;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function drawOverlay() {
    cacheRequested = true;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function paint() {
    frame = 0;
    if (!W || !H) return;
    // Resizing clears the bitmap, even when assigning the same dimensions.
    // Do it only inside the frame that replaces it.
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * d)) cv.width = Math.round(W * d);
    if (cv.height !== Math.round(H * d)) cv.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const cacheBase = cacheRequested && hidden && sheet?.im?.naturalWidth && !checkBounds &&
      !fitOnLoad && cv.width * cv.height <= 5_000_000;
    cacheRequested = false;
    if (cacheBase && backdrop?.canvas.width === cv.width &&
      backdrop.canvas.height === cv.height && backdrop.scale === d) {
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(backdrop.canvas, 0, 0);
      ctx.restore();
      paintPlans();
      return;
    }
    backdrop = null;
    if (checkBounds && sheet?.im?.naturalWidth) {
      checkBounds = false;
      // Keep the focus across years unless the centre lies outside the new sheet.
      const [a, b, c, d, e, f] = sheet.m;
      const x = X * 0.12 + 420 - e,
        y = Y * 0.12 + 420 - f,
        det = a * d - b * c;
      const u = (x * d - y * c) / det,
        v = (y * a - x * b) / det;
      // A city-wide view can shrink an earlier plan to a thumbnail.
      fitOnLoad =
        S < fitScale() * (H < 480 ? 0.85 : 0.45) ||
        u < 0 ||
        u > 1000 ||
        v < 0 ||
        v > (1000 * sheet.im.naturalHeight) / sheet.im.naturalWidth;
    }
    if (fitOnLoad && sheet.im?.naturalWidth) {
      fitOnLoad = false;
      fitSheet(false);
    }
    S = clamp(S, minS, 0.66);
    $('minus').disabled = S <= minS;
    $('plus').disabled = S >= 0.66;
    $('home').disabled = !!(hidden && plan && !sheet.im?.naturalWidth);
    const safeLeft = 0;
    const safeBottom = Math.min(H, 2 * originY - 76);
    // At overview scales the z11 layer extends beyond the street-level tile bounds.
    const extraX = Math.max(0, W / S - 64000) / 2;
    const extraY = Math.max(0, H / S - 72000) / 2;
    X = clamp(X, -32740 - extraX + (originX - safeLeft) / S, 40940 + extraX - (W - originX) / S);
    Y = clamp(Y, -40940 - extraY + (originY - 58) / S, 40940 + extraY - (safeBottom - originY) / S);
    ctx.fillStyle = '#eee8d8';
    ctx.fillRect(0, 0, W, H);
    if (detailTimer != null && S >= 0.075) {
      clearTimeout(detailTimer);
      detailTimer = undefined;
    }
    overview = S * 64 < detailScale || detailTimer != null;
    const status = {};
    const streets =
      paintTiles(
        ctx,
        sx(0),
        sy(0),
        S,
        W,
        H,
        (paths) => {
          const fill = (i, c) => {
            ctx.fillStyle = c;
            ctx.fill(paths[i]);
          };
          const stroke = (i, c, w) => {
            ctx.lineWidth = w / S;
            ctx.strokeStyle = c;
            ctx.stroke(paths[i]);
          };
          ctx.lineCap = ctx.lineJoin = 'round';
          fill(1, '#c7ceaa');
          fill(2, '#adc9cc');
          fill(3, '#dbd3bf');
          if (!hidden || S >= 0.06) stroke(3, '#d0c6b0', 0.48);
          const k = clamp(S / 0.108, 0.75, 2.1);
          stroke(4, '#aaa28f', 2.4 * k);
          ctx.setLineDash([5 / S, 5 / S]);
          stroke(4, '#f8f2e5', 1.45 * k);
          ctx.setLineDash([]);
          stroke(5, '#fbf8ef', 2 * k);
          for (let i = 6; i < 9; i++) stroke(i, '#cfc4aa', [0, 0, 0, 0, 0, 0, 5, 7, 9][i] * k + 1.6);
          for (let i = 6; i < 9; i++)
            stroke(i, i === 8 ? '#fff5d9' : '#fffdf5', [0, 0, 0, 0, 0, 0, 5, 7, 9][i] * k);
        },
        status,
        false,
        overview ? Infinity : detailScale
      ) || [];
    const failed = (plan && sheet.failed) || second?.failed;
    const busy = $('cityBusy');
    if (failed || status.failed || !(status.loading || (plan && !sheet.im?.naturalWidth) || (second && !second.im?.naturalWidth))) {
      clearTimeout(busyTimer);
      busyTimer = null;
      busy.hidden = true;
    } else if (!busyTimer && busy.hidden)
      busyTimer = setTimeout(() => {
        busy.hidden = false;
      }, 300);
    $('cityRetry').hidden = !(failed || status.failed);
    if (!$('cityRetry').hidden)
      $('cityRetry').textContent = failed
        ? (second?.failed ? 'План справа не загрузился · Повторить' : 'План не загрузился · Повторить')
        : 'Карта загружена частично · Повторить';
    const rectangles = [],
      used = new Set();
    const label = (x, y, n, a, font, col, glow, pad) => {
      ctx.font = font;
      let len = ctx.measureText(n).width / 2 + pad,
        w = Math.abs(Math.cos(a)) * len + 10,
        h = Math.abs(Math.sin(a)) * len + 10;
      if (rectangles.some(([b, c, d, e]) => Math.abs(x - b) < w + d && Math.abs(y - c) < h + e)) return;
      rectangles.push([x, y, w, h]);
      used.add(n);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = glow;
      ctx.strokeText(n, 0, 0);
      ctx.fillStyle = col;
      ctx.fillText(n, 0, 0);
      ctx.restore();
    };
    for (const [x, y, t, a] of [
      [4620, 2450, 'Воронежское водохранилище', -1.13],
      [5560, -1700, 'Воронежское водохранилище', -1.16],
    ]) {
      if (sy(y) > 0 && sy(y) < H && !used.has(t) && S > 0.073)
        label(sx(x), sy(y), t, a, 'italic 18px Georgia', '#4b757e', '#bbd3d5', 12);
    }
    for (const [x, y, t] of [
      [-1160, 970, 'Ц Е Н Т Р А Л Ь Н Ы Й'],
      [-1810, 4800, 'Л Е Н И Н С К И Й'],
      [7560, 3800, 'Л Е В О Б Е Р Е Ж Н Ы Й'],
    ])
      if (!plan && S < 0.19 && sx(x) > 75 && sx(x) < W - 75)
        label(sx(x), sy(y), t, 0, '600 12px Manrope', '#8f826b', '#eee8d8', 10);
    const { modern } = anchors(sx(0), sy(0), S, W, H);
    for (const r of anchoredStreets(streets, modern)) {
      const x = sx(r.x),
        y = sy(r.y);
      if (
        x < 0 ||
        y < 0 ||
        x > W ||
        y > H ||
        used.has(r.name) ||
        r.len * S < r.name.length * 6.2 ||
        r.name.length > 31
      )
        continue;
      label(
        x,
        y,
        r.name,
        r.angle,
        (r.big ? '700 12px' : '600 11px') + ' Manrope',
        r.big ? '#716453' : '#887d69',
        '#faf7eafa',
        10
      );
      if (used.has(r.name)) modern.set(r.name, r);
    }
    if (cacheBase) {
      const copy = document.createElement('canvas');
      copy.width = cv.width;
      copy.height = cv.height;
      const buffer = copy.getContext('2d');
      if (buffer) {
        buffer.drawImage(cv, 0, 0);
        backdrop = { canvas: copy, scale: d };
      }
    }
    paintPlans();
    if (hidden) return;
    paintWalk();
    const { top, left } = cv.getBoundingClientRect();
    const blocked = [toolbar, root.querySelector('.tools'), $('card'), $('reopen'), $('timebar')]
      .filter(el => el && !el.hidden)
      .map(el => el.getBoundingClientRect());
    const placed = [];
    // Project once per frame, before testing alternate positions for every photo.
    const visible = [];
    for (const el of objects) {
      const x = sx(el.p.x), y = sy(el.p.y);
      if (x < 0 || y < 0 || x > W || y > H) {
        pinOffsets.delete(el.p);
        // A visibility:hidden image still intersects and starts a network request.
        if (!el.hidden) el.hidden = true;
        continue;
      }
      visible.push({ el, x, y });
    }
    const layout = [W, H, S].join('/');
    if (layout !== pinLayout) {
      pinOffsets.clear();
      pinLayout = layout;
    }
    visible.sort((a, b) => (b.el.p === current) - (a.el.p === current));
    const w = pinWidth, h = pinHeight;
    const candidates = [
      [0, 0],
      [-0.65, -4],
      [0.65, -4],
      [-1, -10],
      [1, -10],
      [0, -h * 0.8],
      [-1.35, -4],
      [1.35, -4],
    ];
    // In a narrow viewport the toolbar can cover every position above the pin.
    const activeOptions = [...candidates, [-1, h / 2 + 11], [1, h / 2 + 11], [0, h + 22],
      [-1, h + 22], [1, h + 22]];
    for (const { el, x, y } of visible) {
      const p = el.p;
      const saved = pinOffsets.get(p);
      const choices = p === current ? activeOptions : candidates;
      const options = !saved ? choices : p === current ? [saved, ...choices] : [saved];
      const offset = options.find(([unit, dy]) => {
        const cx = x + w * unit,
          cy = y - h / 2 - 11 + dy;
        if (cy < h / 2 + 6 || cy > H - h / 2 - 6 || cx < w / 2 + 6 || cx > W - w / 2 - 6) return false;
        if (blocked.some(rect =>
          cx + left + w / 2 + 8 > rect.left && cx + left - w / 2 - 8 < rect.right &&
          cy + top + h / 2 + 6 > rect.top && cy + top - h / 2 - 6 < rect.bottom
        )) return false;
        if (placed.some(([a, b]) => Math.abs(a - cx) < w + 12 && Math.abs(b - cy) < h + 10))
          return false;
        return !visible.some(
          o => o.el !== el && Math.abs(o.x - cx) < w / 2 + 11 && Math.abs(o.y - cy) < h / 2 + 11
        );
      });
      if (offset) pinOffsets.set(p, offset);
      const dot = !offset && p !== current;
      const [unit, dy] = offset || saved || [0, 0],
        dx = unit * w;
      if (!dot) placed.push([x + dx, y - h / 2 - 11 + dy]);
      el.style.setProperty('--dx', dx + 'px');
      el.style.setProperty('--dy', dy + 'px');
      el.style.setProperty('--len', Math.hypot(dx, 11 - dy + h / 2) + 'px');
      el.style.setProperty('--ang', Math.atan2(dx, 11 - dy + h / 2) + 'rad');
      el.classList.toggle('dot', dot);
      el.style.left = x - (dot ? 11 : w / 2) + 'px';
      el.style.top = y - (dot ? 11 : h + 11) + 'px';
      if (el.hidden) el.hidden = false;
    }
  }
  function zoom(f, x = originX, y = originY) {
    previousSheet = undefined;
    fitted = checkBounds = fitOnLoad = false;
    const s = clamp(S * f, minS, 0.66);
    X += (x - originX) * (1 / S - 1 / s);
    Y += (y - originY) * (1 / S - 1 / s);
    S = s;
    if (hidden && overview && S * 64 >= detailScale && S < 0.075) {
      clearTimeout(detailTimer);
      detailTimer = setTimeout(() => {
        detailTimer = undefined;
        if (overview && S * 64 >= detailScale) draw();
      }, 110);
    }
    draw();
  }
  function tramInset() {
    if (!vector || W > 620) return 0;
    const panel = root.querySelector('.tramBy');
    return Math.max(0, Math.min((panel?.offsetHeight || 0) + 6, (2 * originY - 184) * 0.4));
  }
  function fitScale() {
    const [a, b, c, d] = sheet.m;
    const h = (1000 * sheet.im.naturalHeight) / sheet.im.naturalWidth;
    return Math.min(
      ((W - 48) * 0.12) / (1000 * Math.abs(a) + h * Math.abs(c)),
      ((2 * originY - 184 - tramInset()) * 0.12) / (1000 * Math.abs(b) + h * Math.abs(d))
    );
  }
  function fitSheet(redraw = true) {
    const im = sheet?.im;
    if (!im?.naturalWidth) return;
    const [a, b, c, d, e, f] = sheet.m;
    const h = (1000 * im.naturalHeight) / im.naturalWidth;
    // Use the rotated sheet bounds in the same coordinates as paintSheet.
    X = (500 * a + (h * c) / 2 + e - 420) / 0.12;
    Y = (500 * b + (h * d) / 2 + f - 420) / 0.12;
    fitted = true;
    S = fitScale();
    if (S > 0) Y -= tramInset() / (2 * S);
    if (redraw) draw();
  }
  $('home').onclick = hidden && plan ? () => fitSheet() : () => home(true);
  $('plus').onclick = () => zoom(1.38);
  $('minus').onclick = () => zoom(1 / 1.38);
  const cv = $('canvas'),
    points = new Map();
  const pinOffsets = new Map();
  let pinLayout, busyTimer;
  function wheel(e) {
    if (!e.deltaY) return;
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1);
    zoom(Math.exp(clamp(-pixels * 0.0025, -0.35, 0.35)), e.clientX - rect.left, e.clientY - rect.top);
  }
  const pins = $('pins');
  for (const layer of [cv, pins]) layer.addEventListener('wheel', wheel, { passive: false });
  cv.ondblclick = (e) => zoom(1.5, e.offsetX, e.offsetY);
  function down(e) {
    if (e.button !== 0 || points.size >= 2) return;
    const target = e.target.closest('.pin') || cv;
    target.setPointerCapture(e.pointerId);
    const rect = cv.getBoundingClientRect();
    points.set(e.pointerId, [e.clientX - rect.left, e.clientY - rect.top]);
    if (points.size === 1) suppressed.clear();
    else suppressed.delete(e.pointerId);
    if (points.size === 2) for (const id of points.keys()) suppressed.add(id);
  }
  function move(e) {
    if (!points.has(e.pointerId)) return;
    const rect = cv.getBoundingClientRect();
    const [x, y] = points.get(e.pointerId),
      a = e.clientX - rect.left,
      b = e.clientY - rect.top;
    if (!suppressed.has(e.pointerId) && Math.hypot(a - x, b - y) < 5) return;
    previousSheet = undefined;
    fitted = checkBounds = fitOnLoad = false;
    suppressed.add(e.pointerId);
    points.set(e.pointerId, [a, b]);
    if (points.size === 1) {
      X -= (a - x) / S;
      Y -= (b - y) / S;
      draw();
    } else {
      const [u, v] = [...points].find(([k]) => k !== e.pointerId)[1];
      const distance = (cx, cy) => Math.max(12, Math.hypot(u - cx, v - cy));
      zoom(distance(a, b) / distance(x, y), (u + x) / 2, (v + y) / 2);
      X -= (a - x) / (2 * S);
      Y -= (b - y) / (2 * S);
    }
  }
  const suppressed = new Set();
  function end(e) {
    if (!points.delete(e.pointerId)) return;
    if (e.type === 'pointercancel') suppressed.delete(e.pointerId);
  }
  function preventDragClick(e) {
    if (e.detail && suppressed.delete(e.pointerId)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  pins.addEventListener('click', preventDragClick, true);
  for (const layer of [cv, pins]) {
    layer.onpointerdown = down;
    layer.onpointermove = move;
    layer.onlostpointercapture = layer.onpointerup = layer.onpointercancel = end;
  }
  cv.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Home') {
      e.preventDefault();
      $('home').click();
      return;
    }
    let d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      previousSheet = undefined;
      fitted = checkBounds = fitOnLoad = false;
      X += (d[0] * 80) / S;
      Y += (d[1] * 80) / S;
      draw();
    }
    if (['+', '=', '-'].includes(e.key)) e.preventDefault();
    if (['+', '='].includes(e.key)) zoom(1.38);
    if (e.key === '-') zoom(1 / 1.38);
  };
  const unsubscribe = watchTiles(() => {
    // When a delayed tile arrives mid-comparison, refresh the snapshot too.
    if (backdrop) cacheRequested = true;
    draw();
  });
  const sheetTimers = new Set();
  function loadSheet(sheet, plan) {
    if (!sheet || sheet.im?.naturalWidth) return;
    const im = sheet.failed || !sheet.im ? new Image() : sheet.im;
    sheet.failed = false;
    sheet.im = im;
    const finish = (failed) => {
      clearTimeout(timer);
      sheetTimers.delete(timer);
      im.onload = im.onerror = null;
      sheet.failed = failed;
      draw();
    };
    const timer = setTimeout(() => {
      finish(true);
      im.removeAttribute('src');
    }, 30000);
    sheetTimers.add(timer);
    im.onload = () => finish(false);
    im.onerror = () => finish(true);
    if (!im.src) im.src = photos[plan].url;
  }
  loadSheet(sheet, plan);
  if (second) loadSheet(second, right);
  $('cityRetry').onclick = () => {
    if (sheet?.failed) loadSheet(sheet, plan);
    if (second?.failed) loadSheet(second, right);
    retryTiles();
  };
  function paintPlans() {
    if (split == null ? alpha > 0 : split > 0) paintSheet(sheet, plan, vector);
    if (second && split < 1) paintSheet(second, right, false, true);
  }
  function paintSheet(sheet, plan, vector, onRight = false) {
    if (!sheet?.im?.naturalWidth) return;
    const [a, b, c, d, e, f] = sheet.m;
    ctx.save();
    if (split != null) {
      ctx.beginPath();
      if (onRight) ctx.rect(W * split, 0, W * (1 - split), H);
      else ctx.rect(0, 0, W * split, H);
      ctx.clip();
    }
    if (vector) {
      ctx.globalAlpha = split == null ? alpha : 1;
      if (ink) ctx.globalCompositeOperation = 'multiply';
      drawTrams(ctx, sx, sy, S, W, H, tram);
      ctx.restore();
      return;
    }
    ctx.translate(sx(0), sy(0));
    ctx.scale(S / 0.12, S / 0.12);
    ctx.transform(a, b, c, d, e - 420, f - 420);
    if (ink) ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = split == null ? alpha : 1;
    if (plan === 1989) sheet.routes ??= routeLayer(sheet.im, sheet.m);
    ctx.drawImage(sheet.routes || sheet.im, 0, 0, 1000, (1000 * sheet.im.height) / sheet.im.width);
    ctx.restore();
  }
  function paintWalk() {
    if (!walking) return;
    const line = [
      [2371, -368],
      [2168, -312],
      [2022, 0],
      [1710, 760],
      [1390, 1540],
      [1240, 1920],
      [894, 2283],
      [1070, 2580],
      [1602, 3440],
    ];
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    line.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#fff9ed';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.setLineDash([6, 7]);
    ctx.strokeStyle = '#a23923';
    ctx.stroke();
    ctx.restore();
  }

  objects = Array.from($('pins').children);
  objects.forEach((el, i) => (el.p = list[i]));
  resize();
  if (view) {
    X = view.X;
    Y = view.Y;
    S = view.S;
  }
  function focusPlace() {
    if (walking) {
      X = current.x;
      Y = current.y;
      S = clamp(Math.max(normal * 1.9, mobile ? 0.18 : 0.26), minS, 0.42);
      draw();
    } else reveal(current);
  }
  if (hidden) draw();
  else if (fitAll) home(true);
  else {
    if (!view && current.id >= 21) {
      X = current.x;
      Y = current.y;
    }
    focusPlace();
  }
  const observer = new ResizeObserver(() => resize(false));
  observer.observe(root);
  observer.observe($('card'));
  observer.observe($('timebar'));
  function dispose() {
    for (const timer of sheetTimers) clearTimeout(timer);
    clearTimeout(detailTimer);
    clearTimeout(busyTimer);
    $('cityBusy').hidden = true;
    $('cityRetry').hidden = true;
    unsubscribe();
    observer.disconnect();
    pins.removeEventListener('click', preventDragClick, true);
    for (const layer of [cv, pins]) {
      layer.removeEventListener('wheel', wheel);
      layer.onpointerdown =
        layer.onpointermove =
        layer.onpointerup =
        layer.onpointercancel =
        layer.onlostpointercapture =
          null;
    }
    cancelAnimationFrame(frame);
    backdrop = null;
    for (const layer of [vector ? null : sheet, second]) {
      if (!layer?.im) continue;
      layer.im.onload = layer.im.onerror = null;
      if (!layer.im.naturalWidth) layer.im = null;
    }
    $('home').onclick = $('plus').onclick = $('minus').onclick = $('cityRetry').onclick = null;
    cv.onkeydown = cv.ondblclick = null;
    return { X, Y, S, previousSheet: hidden ? plan || previousSheet : undefined };
  }
  // Pixel coordinates relative to the z14 tile origin, in 4096 units per tile.
  dispose.center = () => {
    const lon = ((9976 + X / 4096) / 16384) * 360 - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (5436 + Y / 4096)) / 16384))) * 180) / Math.PI;
    return { lat, lon };
  };
  // Story navigation keeps the same pin list, observers and tile subscription.
  dispose.setCurrent = (next) => {
    if (current === next || hidden) return;
    current = next;
    pinOffsets.clear();
    resize(false);
    focusPlace();
  };
  dispose.setAlpha = (value, position, multiply) => {
    if (alpha === value && split === position && ink === multiply) return;
    ink = multiply;
    alpha = value;
    split = position;
    drawOverlay();
  };
  return dispose;
}
