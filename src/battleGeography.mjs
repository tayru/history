// Shared nodes in the current OSM road network are reference points only.
// The source does not establish a trench line beyond either junction.
export function nekrasovSection(labels) {
  function roads(name) {
    return labels.filter(([street]) => street === name).map(([, , coords]) => {
      const points = [];
      for (let i=0;i<coords.length;i+=2) points.push([coords[i],coords[i+1]]);
      return points;
    });
  }
  const junction = name => new Set(roads(name).flat().map(p=>p.join(',')));
  const west = junction('Клубная улица');
  const east = junction('ул. Веры Фигнер');
  const sections = new Map();
  for (const line of roads('ул. Некрасова')) {
    const a = line.findIndex(p=>west.has(p.join(',')));
    const b = line.findIndex(p=>east.has(p.join(',')));
    if (a<0 || b<0 || a===b) continue;
    const points = a<b ? line.slice(a,b+1) : line.slice(b,a+1).reverse();
    sections.set(JSON.stringify(points),points);
  }
  if (sections.size!==1) throw Error('Неоднозначная привязка участка улицы Некрасова');
  return [...sections.values()][0];
}
