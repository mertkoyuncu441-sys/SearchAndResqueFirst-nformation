// USGS deprem kataloğundan episantra 100 km içindeki geçmiş M5+ depremler.
export function usgsUrl(q) {
  const p = new URLSearchParams({
    format: 'geojson', latitude: q.lat, longitude: q.lon, maxradiuskm: '100', minmagnitude: '5',
    starttime: '1900-01-01', orderby: 'magnitude', limit: '12',
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${p}`;
}

export function formatHistory(geo, q) {
  const qt = Date.parse(`${q.date}T${q.time}+03:00`);
  const rows = (geo.features || [])
    .filter((f) => Math.abs(f.properties.time - qt) > 10 * 60 * 1000) // bu depremin kendisi hariç
    .slice(0, 10)
    .sort((a, b) => b.properties.time - a.properties.time)
    .map((f) => {
      const d = new Date(f.properties.time).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
      const depth = f.geometry?.coordinates?.[2];
      return `${d}: M${f.properties.mag.toFixed(1).replace('.', ',')}${depth != null ? `, ${Math.round(depth)} km derinlik` : ''} (${f.properties.place})`;
    });
  return rows.length ? `Episantra 100 km içindeki M5+ depremler (USGS kataloğu):\n${rows.join('\n')}` : '';
}

export async function history(q) {
  const res = await fetch(usgsUrl(q), { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
  const text = formatHistory(await res.json(), q);
  return { values: text ? { onemliDepremler: text } : {}, sources: [{ baslik: 'USGS deprem kataloğu', url: 'https://earthquake.usgs.gov/earthquakes/search/' }] };
}
