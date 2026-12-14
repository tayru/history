// The public map at ЭтоМесто uses y for latitude and x for longitude.
// These limits describe the sheet, not the visibility of individual buildings.
export function satellite1964({ lat, lon } = { lat: 51.662257, lon: 39.198071 }) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat <= 51.323116 ||
    lat >= 51.727345 ||
    lon <= 38.963799 ||
    lon >= 39.319992
  )
    return null;
  return 'https://etomesto.com/map-voronezh_sputnik-1964/?y=' + lat + '&x=' + lon;
}
