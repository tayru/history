import { nationalLayer } from './nationalLayer.mjs';
import { nationalLayer as libre } from '../experiments/maplibre/backdrop.js';
import { geographicPoint } from './nearby.mjs';

const scripts = new Map();
function script(id, src) {
  if (!scripts.has(id))
    scripts.set(
      id,
      new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = src;
        const deadline = setTimeout(() => el.onerror?.(), 12000);
        el.onload = () => {
          clearTimeout(deadline);
          resolve();
        };
        el.onerror = () => {
          clearTimeout(deadline);
          el.onerror = el.onload = null;
          scripts.delete(id);
          el.remove();
          reject(new Error(id));
        };
        document.head.append(el);
      })
    );
  return scripts.get(id);
}

function yandex(redraw, status, overview, fail) {
  let map, node, last, projection, cy, zoom, timer;
  function paint(ctx, w, h, x, y, s) {
    if (!last || last.x !== x || last.y !== y || last.s !== s || last.w !== w || last.h !== h) {
      const { lat, lon } = geographicPoint(x, y);
      const center = [lat, lon];
      zoom = Math.log2(s * 4096);
      if (!map) {
        node = document.createElement('div');
        node.className = 'yaBase';
        ctx.canvas.before(node);
        map = new window.ymaps.Map(
          node,
          { center, zoom, controls: [], behaviors: [] },
          { avoidFractionalZoom: false, suppressMapOpenBlock: true }
        );
        projection = map.options.get('projection');
      } else {
        if (w !== last.w || h !== last.h) map.container.fitToViewport();
        map.setCenter(center, zoom, { duration: 0, checkZoomRange: false });
      }
      cy = projection.toGlobalPixels(center, zoom)[1];
      last = { x, y, s, w, h };
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (map && Math.abs(map.getZoom() - zoom) > 0.01) fail();
      }, 800);
    }
    ctx.clearRect(0, 0, w, h);
    status({ loading: false, failed: false });
  }
  return {
    paint,
    dy(y) {
      if (!projection) return 0;
      const pos = last.y + (y - last.h / 2) / last.s;
      return (
        projection.toGlobalPixels([geographicPoint(0, pos).lat, 0], zoom)[1] - cy - (y - last.h / 2)
      );
    },
    destroy() {
      clearTimeout(timer);
      map?.destroy();
      node?.remove();
      map = null;
    },
  };
}

export function baseMaps(redraw, status, overview, scene, notify) {
  let active = nationalLayer(redraw, status, overview),
    generation = 0,
    renderer = 0,
    mode = 'osm',
    timeout;
  async function select(next) {
    const token = ++generation;
    clearTimeout(timeout);
    function fail() {
      if (token !== generation) return;
      select('osm');
      notify('osm', 'Карта недоступна. Включена основная.');
    }
    if (next !== mode && ['ya', 'gl'].includes(next)) {
      notify(next, 'Подключаем карту…');
      timeout = setTimeout(fail, 12000);
      try {
        if (next === 'ya') {
          if (typeof __YA_KEY__ === 'undefined' || !__YA_KEY__) throw Error('key');
          await script(
            'ya',
            'https://api-maps.yandex.ru/2.1/?lang=ru_RU&apikey=' + encodeURIComponent(__YA_KEY__)
          );
          await new Promise((ok, no) => window.ymaps.ready(ok, no));
        } else {
          if (!document.getElementById('libre-css')) {
            const style = document.createElement('link');
            style.id = 'libre-css';
            style.rel = 'stylesheet';
            style.href = 'maplibre-gl.css';
            document.head.append(style);
          }
          await Promise.all(['maplibre-gl', 'pmtiles'].map((name) => script(name, name + '.js')));
          if (!window.maplibregl || !window.pmtiles) throw Error('sdk');
        }
      } catch {
        fail();
        return;
      }
    }
    if (token !== generation) return;
    clearTimeout(timeout);
    if (next !== mode) {
      const current = ++renderer;
      active.destroy();
      mode = next;
      scene.dataset.base = mode;
      active = {
        osm: nationalLayer,
        street: nationalLayer,
        atlas: nationalLayer,
        ya: yandex,
        gl: libre,
      }[mode](
        redraw,
        status,
        overview,
        !['ya', 'gl'].includes(mode)
          ? undefined
          : () => {
              if (current !== renderer) return;
              select('osm');
              notify('osm', 'Карта недоступна. Включена основная.');
            }
      );
      redraw();
    }
    notify(mode, '');
  }
  return {
    select,
    get mode() {
      return mode;
    },
    paint(...args) {
      const [ctx, w, h, x, y, scale] = args;
      if (location.protocol === 'file:' || mode === 'atlas' || (mode === 'osm' && scale < 0.013)) {
        overview(ctx, w, h, scale, (x + 155 * 4096) * scale - w / 2, (y + 83 * 4096) * scale - h / 2);
        status({ loading: false, failed: false });
        return;
      }
      try {
        active.paint(...args);
      } catch (e) {
        if (mode === 'osm') throw e;
        select('osm');
        notify('osm', 'Карта недоступна. Включена основная.');
        active.paint(...args);
      }
    },
    dy(y) {
      return active.dy?.(y) || 0;
    },
    copyBase(...args) {
      active.copyBase?.(...args);
    },
    retry() {
      active.retry?.();
    },
    destroy() {
      generation++;
      renderer++;
      clearTimeout(timeout);
      active.destroy();
    },
  };
}
