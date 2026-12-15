// Aktif faylar: GEM Küresel Aktif Fay Veritabanı'nın Türkiye ve çevresi kesiti (EMME/SHARE katalogları).
// Kaynak: Styron & Pagani (2020), GEM Global Active Faults Database, CC BY-SA 4.0. Dosya sunucuyla birlikte gelir, ağ gerekmez.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'datasets', 'aktif-faylar-tr.geojson');
let cache;
const load = () => (cache ||= JSON.parse(fs.readFileSync(FILE, 'utf8')).features);

const TYPE = {
  Normal: 'normal', Dextral: 'sağ yanal doğrultu atımlı', Sinistral: 'sol yanal doğrultu atımlı', Reverse: 'ters',
  'Dextral-Normal': 'sağ yanal, normal bileşenli', 'Sinistral-Normal': 'sol yanal, normal bileşenli',
  'Dextral-Reverse': 'sağ yanal, ters bileşenli', 'Sinistral-Reverse': 'sol yanal, ters bileşenli', Subduction_Thrust: 'dalma-batma bindirmesi',
};
export const faultType = (t) => TYPE[t] || t || 'belirsiz';

// Episantr çevresinde düzlem yaklaşımıyla nokta–doğru parçası uzaklığı (km)
function segDist(q, a, b) {
  const kx = 111.32 * Math.cos((q.lat * Math.PI) / 180), ky = 110.57;
  const ax = (a[0] - q.lon) * kx, ay = (a[1] - q.lat) * ky, bx = (b[0] - q.lon) * kx, by = (b[1] - q.lat) * ky;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export function nearbyFaults(q, radiusKm = 150, features = load()) {
  const out = [];
  for (const f of features) {
    let min = Infinity;
    for (const line of f.geometry.coordinates) for (let i = 1; i < line.length; i++) min = Math.min(min, segDist(q, line[i - 1], line[i]));
    if (min <= radiusKm) out.push({ km: min, type: f.properties.slip_type, rate: f.properties.net_slip_rate, lines: f.geometry.coordinates });
  }
  return out.sort((a, b) => a.km - b.km);
}

const rate = (r) => { const m = /\(([\d.]+)/.exec(r || ''); return m ? `${m[1].replace('.', ',')} mm/yıl` : ''; };

export async function faults(q) {
  const list = nearbyFaults(q);
  const values = {};
  if (list.length) {
    const near = list.filter((f) => f.km <= 50);
    values.fayHatlari = `Episantra 50 km içinde ${near.length} aktif fay parçası; en yakını ${list[0].km.toFixed(1).replace('.', ',')} km uzakta (${faultType(list[0].type)}${rate(list[0].rate) ? `, kayma hızı ${rate(list[0].rate)}` : ''}).\n`
      + list.slice(0, 5).map((f) => `• ${f.km.toFixed(1).replace('.', ',')} km – ${faultType(f.type)}${rate(f.rate) ? `, ${rate(f.rate)}` : ''}`).join('\n')
      + '\n(GEM Küresel Aktif Fay Veritabanı)';
  } else {
    values.fayHatlari = 'Episantra 150 km içinde veritabanında kayıtlı aktif fay yok (GEM Küresel Aktif Fay Veritabanı).';
  }
  return {
    values,
    geo: { faylar: list.map((f) => ({ type: f.type, lines: f.lines })) },
    sources: [{ baslik: 'GEM Küresel Aktif Fay Veritabanı (CC BY-SA 4.0)', url: 'https://github.com/GEMScienceTools/gem-global-active-faults' }],
  };
}
