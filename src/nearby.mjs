// Inverse of toPoint. Map units are 1/4096 of a Web Mercator tile at zoom 8.
export function geographicPoint(x, y) {
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (y / 4096 + 83) / 128))) * 180) / Math.PI,
    lon: ((x / 4096 + 155) * 360) / 256 - 180,
  };
}
export function placesNear(catalog, point) {
  const rad = Math.PI / 180;
  const list = [];
  for (const o of catalog) {
    if (!Number.isFinite(o.lat) || !Number.isFinite(o.lon)) continue;
    const dy = (o.lat - point.lat) * rad;
    const dx = (o.lon - point.lon) * rad * Math.cos(((point.lat + o.lat) * rad) / 2);
    const distance = Math.hypot(dx, dy) * 6371000;
    if (distance <= 300) list.push({ o, distance });
  }
  return list.sort((a, b) => a.distance - b.distance);
}
