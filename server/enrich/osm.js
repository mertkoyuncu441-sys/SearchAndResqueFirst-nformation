// OpenStreetMap (Overpass API): episantr çevresindeki hastaneler, havalimanları, cezaevleri, itfaiye ve toplanma alanları.
import { distanceKm } from '../kandilli.js';

export const OVERPASS_URL = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';

export function overpassQuery(q) {
  const at = (r) => `(around:${r},${q.lat},${q.lon})`;
  return `[out:json][timeout:60];
(
  nwr["amenity"="hospital"]${at(30000)};
  nwr["aeroway"="aerodrome"]["iata"]${at(200000)};
  nwr["amenity"="prison"]${at(50000)};
  nwr["amenity"="fire_station"]${at(30000)};
  nwr["emergency"="assembly_point"]${at(30000)};
  nwr["railway"="station"]${at(60000)};
  nwr["harbour"="yes"]${at(150000)};
  nwr["landuse"="harbour"]${at(150000)};
  nwr["power"="plant"]${at(50000)};
  nwr["waterway"="dam"]["name"]${at(50000)};
  nwr["landuse"="industrial"]["name"~"OSB|Organize"]${at(50000)};
  nwr["amenity"="police"]${at(20000)};
);
out center tags;`;
}

export function formatOsm(data, q) {
  const items = (data.elements || []).map((e) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    return { t: e.tags || {}, lat, lon, km: lat != null ? distanceKm(q, { lat, lon }) : 9999 };
  }).sort((a, b) => a.km - b.km);
  const name = (x) => x.t['name:tr'] || x.t.name || 'Adsız';
  const km = (x) => `${Math.round(x.km)} km`;
  const of = (fn) => items.filter((x) => fn(x.t));
  const hosp = of((t) => t.amenity === 'hospital');
  const air = of((t) => t.aeroway === 'aerodrome');
  const pris = of((t) => t.amenity === 'prison');
  const fire = of((t) => t.amenity === 'fire_station');
  const asm = of((t) => t.emergency === 'assembly_point');
  const rail = of((t) => t.railway === 'station');
  const port = of((t) => t.harbour === 'yes' || t.landuse === 'harbour');
  const plant = of((t) => t.power === 'plant');
  const dam = of((t) => t.waterway === 'dam');
  const osb = of((t) => t.landuse === 'industrial');
  const police = of((t) => t.amenity === 'police');
  const v = {};
  if (rail.length) v.demiryolu = 'En yakın tren istasyonları (OpenStreetMap):\n' + rail.slice(0, 5).map((x) => `• ${name(x)} – ${km(x)}`).join('\n');
  if (port.length) v.limanlar = port.slice(0, 4).map((x) => `• ${name(x)} – ${km(x)}`).join('\n');
  if (plant.length) v.enerji = `Episantra 50 km içinde ${plant.length} enerji santrali (OpenStreetMap):\n` + plant.slice(0, 8).map((x) => `• ${name(x)}${x.t['plant:source'] ? ` (${x.t['plant:source']})` : ''} – ${km(x)}`).join('\n');
  if (hosp.length) v.hastaneler = `Episantra 30 km içinde ${hosp.length} hastane (OpenStreetMap):\n` + hosp.slice(0, 15).map((x) => `• ${name(x)} – ${km(x)}${x.t.emergency === 'yes' ? ', acil servis' : ''}${x.t.beds ? `, ${x.t.beds} yatak` : ''}`).join('\n');
  if (air.length) v.havaalani = air.slice(0, 5).map((x) => `• ${name(x)} (${x.t.iata}) – ${km(x)}`).join('\n');
  if (pris.length) v.cezaevleri = `Episantra 50 km içinde ${pris.length} ceza infaz kurumu (OpenStreetMap):\n` + pris.slice(0, 8).map((x) => `• ${name(x)} – ${km(x)}`).join('\n');
  const krit = [];
  if (fire.length) krit.push(`İtfaiye: 30 km içinde ${fire.length} istasyon, en yakını ${name(fire[0])} (${km(fire[0])})`);
  if (dam.length) krit.push('Barajlar: ' + dam.slice(0, 5).map((x) => `${name(x)} (${km(x)})`).join(', '));
  if (osb.length) krit.push('Sanayi bölgeleri (kimyasal sızıntı/yangın riski): ' + osb.slice(0, 5).map((x) => `${name(x)} (${km(x)})`).join(', '));
  if (police.length) krit.push(`Emniyet/jandarma: 20 km içinde ${police.length} birim, en yakını ${name(police[0])} (${km(police[0])})`);
  if (krit.length) v.kritikAltyapi = krit.join('\n');
  if (asm.length) v.toplanmaAlanlari = `OpenStreetMap'te 30 km içinde ${asm.length} afet toplanma alanı kayıtlı; en yakınları:\n` + asm.slice(0, 8).map((x) => `• ${name(x)} – ${km(x)}`).join('\n') + '\nGüncel liste: https://www.turkiye.gov.tr/afad-afet-ve-acil-durum-toplanma-alani-sorgulama';
  return v;
}

// Haritalarda kullanılmak üzere konumlu tesis listesi
export function osmGeo(data, q) {
  const pts = (data.elements || []).map((e) => ({ t: e.tags || {}, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon }))
    .filter((x) => x.lat != null).map((x) => ({ ...x, km: distanceKm(q, x), ad: x.t['name:tr'] || x.t.name || 'Adsız' }))
    .sort((a, b) => a.km - b.km);
  const pick = (fn, n) => pts.filter((x) => fn(x.t)).slice(0, n).map(({ ad, lat, lon, km }) => ({ ad, lat, lon, km: Math.round(km * 10) / 10 }));
  return { hastaneler: pick((t) => t.amenity === 'hospital', 20), toplanma: pick((t) => t.emergency === 'assembly_point', 30), havalimanlari: pick((t) => t.aeroway === 'aerodrome', 5) };
}

export async function osm(q) {
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'stk-onbilgi/1.0' },
    body: new URLSearchParams({ data: overpassQuery(q) }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const data = await res.json();
  return { values: formatOsm(data, q), geo: osmGeo(data, q), sources: [{ baslik: 'OpenStreetMap (Overpass API)', url: 'https://www.openstreetmap.org/' }] };
}
