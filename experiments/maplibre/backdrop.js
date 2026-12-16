import { nationalLayer as fallback } from '../../src/nationalLayer.mjs';
import { earth, layers, vector, ensureDetail } from './style.js';
let protocol;
export function nationalLayer(redraw, status, overview, fail) {
  let map,
    node,
    legacy,
    loadingTimer,
    last,
    loaded = false,
    disposed = false;
  function cleanup() {
    clearTimeout(loadingTimer);
    const old = map;
    map = null;
    old?.remove();
    node?.remove();
    node = null;
  }
  function recover() {
    if (disposed || legacy) return;
    if (fail) {
      fail();
      return;
    }
    legacy = fallback(redraw, status, overview);
    cleanup();
    redraw();
  }
  function paint(ctx, w, h, x, y, s) {
    if (disposed) return;
    if (legacy) return legacy.paint(ctx, w, h, x, y, s);
    const center = [
      ((x / 4096 + 155) * 360) / 256 - 180,
      (Math.atan(Math.sinh(Math.PI * (1 - (y / 4096 + 83) / 128))) * 180) / Math.PI,
    ];
    const zoom = Math.log2(s * 2048);
    if (!map) {
      try {
        if (!protocol) {
          protocol = new pmtiles.Protocol();
          maplibregl.addProtocol('pmtiles', protocol.tile);
        }
        node = document.createElement('div');
        node.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:-1';
        ctx.canvas.before(node);
        const credit = ctx.canvas.parentElement.querySelector('.nationalCredit');
        if (credit && !credit.querySelector('.ofm')) {
          const link = document.createElement('a');
          link.textContent = 'OpenFreeMap';
          link.className = 'ofm';
          link.href = 'https://openfreemap.org/';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = ' · OpenFreeMap';
          credit.append(link);
        }
        map = new maplibregl.Map({
          container: node,
          canvasContextAttributes: { preserveDrawingBuffer: true },
          center,
          zoom,
          interactive: false,
          attributionControl: false,
          trackResize: false,
          fadeDuration: 0,
          maxZoom: 22,
          style: {
            version: 8,
            sources: { earth: vector('earth'), archive: vector('city') },
            layers: [...earth, ...layers.slice(1)],
          },
        });
        map.on('idle', () => {
          if (map && loaded) {
            clearTimeout(loadingTimer);
            status({ loading: false, failed: false });
          }
        });
        map.on('error', () => queueMicrotask(recover));
        map.getCanvas().addEventListener('webglcontextlost', recover, { once: true });
        map.once('load', () => {
          if (!map) return;
          loaded = true;
          ensureDetail(map);
          redraw();
        });
      } catch {
        if (fail) throw Error('webgl');
        recover();
        return legacy.paint(ctx, w, h, x, y, s);
      }
    }
    if (!last || last.w !== w || last.h !== h || last.x !== x || last.y !== y || last.s !== s) {
      clearTimeout(loadingTimer);
      loadingTimer = setTimeout(recover, 18000);
      status({ loading: true, failed: false });
    }
    if (!last || last.w !== w || last.h !== h) map.resize();
    if (!last || last.x !== x || last.y !== y || last.s !== s) {
      map.jumpTo({ center, zoom });
    }
    if (loaded) ensureDetail(map);
    last = { w, h, x, y, s };
    if (loaded) ctx.clearRect(0, 0, w, h);
    else overview(ctx, w, h, s, (x + 155 * 4096) * s - w / 2, (y + 83 * 4096) * s - h / 2);
  }
  return {
    paint,
    copyBase(ctx, w, h) {
      if (map && loaded) ctx.drawImage(map.getCanvas(), 0, 0, w, h);
    },
    retry() {
      legacy?.retry();
    },
    destroy() {
      node?.parentNode?.querySelector('.nationalCredit .ofm')?.remove();
      disposed = true;
      cleanup();
      legacy?.destroy();
    },
  };
}
