import extra from '../data/plan-regions.json' with { type: 'json' };
import archive from '../data/city-plans.json' with { type: 'json' };
import capitals from '../data/plan-control.json' with { type: 'json' };
import kazan from '../data/plan-kazan.json' with { type: 'json' };
import nizhny from '../data/plan-nizhny.json' with { type: 'json' };
import { fitPlan } from './planTransform.mjs';

// Pixel bounds only apply during comparison. The full sheets remain intact in the reader.
const outlines = {
  16: {
    centre: [1210, 620],
    span: [1110, 840],
    frame: [
      [162, 440],
      [388, 344],
      [505, 328],
      [505, 204],
      [851, 204],
      [851, 330],
      [1340, 330],
      [1340, 315],
      [1817, 315],
      [1817, 1169],
      [1022, 1169],
      [1022, 750],
      [951, 661],
      [909, 576],
      [454, 576],
      [427, 587],
      [405, 607],
      [395, 636],
      [395, 822],
      [232, 822],
      [232, 1169],
      [162, 1169],
    ],
    detail: [
      [245, 837],
      [408, 837],
      [408, 657],
      [417, 615],
      [444, 594],
      [474, 589],
      [898, 589],
      [942, 676],
      [1009, 763],
      [1009, 1107],
      [725, 1107],
      [725, 1171],
      [245, 1171],
    ],
  },
  52: {
    centre: [506, 340],
    span: [780, 580],
    frame: [
      [20, 120],
      [280, 120],
      [322, 38],
      [710, 38],
      [710, 64],
      [837, 64],
      [839, 96],
      [984, 96],
      [984, 272],
      [925, 277],
      [902, 320],
      [734, 489],
      [556, 671],
      [479, 737],
      [452, 737],
      [452, 825],
      [374, 825],
      [344, 746],
      [165, 746],
      [137, 675],
      [137, 477],
      [50, 419],
      [110, 312],
      [202, 221],
      [262, 134],
      [22, 177],
    ],
  },
};
export const control = { ...capitals, ...extra, 16: kazan, 52: nizhny };
export const planPath = (id) =>
  'plans/' + id + (archive.find((p) => p.region === id)?.format === 'png' ? '.png' : '.jpg');
export const planYear = (id) =>
  Object.hasOwn(control, id) ? archive.find((p) => p.region === id)?.year : undefined;
export const planSet = (id) => (['77', '78'].includes(id) ? '1913' : 'plan');
export function calibrated(id, project) {
  const { width, height, points, inset } = control[id];
  const transform = fitPlan(points, project);
  return {
    width,
    height,
    density: id === '52' ? 1.5 : 1,
    transform,
    ...outlines[id],
    ...(extra[id] ? { centre: extra[id].centre, span: extra[id].span, frame: extra[id].frame } : {}),
    inset: inset && fitPlan(inset.points, project),
  };
}
export function checkDistances(layer, project) {
  const t = fitPlan(layer.points, project);
  return layer.checks.map(([u, v, lon, lat]) => {
    const [x, y] = t.at(u, v),
      [x0, y0] = project({ lon, lat });
    return (Math.hypot(x - x0, y - y0) * Math.cos((lat * Math.PI) / 180) * 40075016.69) / 1048576;
  });
}
export function precisionNote(id, project) {
  const ds = checkDistances(control[id], project).map(Math.round);
  if (id === '16') {
    const inset = checkDistances(control[id].inset, project).map(Math.round);
    return (
      'Отклонение на контрольных точках ' +
      Math.min(...ds) +
      '–' +
      Math.max(...ds) +
      ' м, на врезке центра при увеличении ' +
      Math.min(...inset) +
      '–' +
      Math.max(...inset) +
      ' м.'
    );
  }
  return (
    'На контрольных точках отклонение ' +
    (Math.min(...ds) === Math.max(...ds) ? 'около ' + ds[0] : Math.min(...ds) + '–' + Math.max(...ds)) +
    ' м.' +
    (Math.max(...ds) >= 100 ? ' Сверяйте адрес по современной карте.' : '')
  );
}
