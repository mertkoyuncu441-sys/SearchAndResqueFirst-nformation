// AFAD resmî deprem verisi (deprem.afad.gov.tr). Kandilli kaydıyla aynı depremi bulur: zaman ±3 dk, uzaklık ≤ 60 km.
import { distanceKm } from '../kandilli.js';

const API = process.env.AFAD_API || 'https://deprem.afad.gov.tr/apiv2/event/filter';
const UA = 'stk-onbilgi/1.0 (arama kurtarma on-gorev formu)';
const fmt = (d) => d.toISOString().slice(0, 19);
const quakeTime = (q) => Date.parse(`${q.date}T${q.time}+03:00`);
// AFAD tarihi saat dilimi belirtmeden UTC olarak döner; "Z" ya da ofset varsa ona uyulur
const afadTime = (s) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
const num = (v) => (v == null || v === '' ? null : Number(v));

export function pickEvent(list, q) {
  const t = quakeTime(q);
  const cands = (list || []).map((e) => ({
    id: e.eventID ?? e.eventId ?? e.id, lat: num(e.latitude), lon: num(e.longitude), depth: num(e.depth),
    mag: num(e.magnitude), type: e.type || e.magnitudeType || '', time: afadTime(String(e.date || e.eventDate || '')),
    location: e.location || [e.neighborhood, e.district, e.province].filter(Boolean).join(', '), province: e.province || '', district: e.district || '',
  })).filter((e) => e.lat != null && e.lon != null && Number.isFinite(e.time));
  const near = cands.map((e) => ({ ...e, dt: Math.abs(e.time - t), km: distanceKm(q, e) }))
    .filter((e) => e.dt <= 3 * 60e3 && e.km <= 60).sort((a, b) => a.dt / 60e3 + a.km / 20 - (b.dt / 60e3 + b.km / 20));
  return near[0] || null;
}

export function formatAfad(e, q) {
  const tsi = new Date(e.time + 3 * 3600e3).toISOString();
  const mag = Number(e.mag).toFixed(1).replace('.', ',');
  const lines = [`AFAD: ${e.type} ${mag} büyüklüğünde, ${e.depth != null ? `${String(e.depth).replace('.', ',')} km derinlikte` : ''} (${tsi.slice(8, 10)}.${tsi.slice(5, 7)}.${tsi.slice(0, 4)} ${tsi.slice(11, 19)} TSİ)`,
    `Yer: ${e.location || q.region}`];
  if (q.mag != null && Math.round(Math.abs(q.mag - e.mag) * 10) >= 3) lines.push(`Not: Kandilli ${q.magType} ${String(q.mag).replace('.', ',')} verdi; AFAD ile ${String(Math.abs(q.mag - e.mag).toFixed(1)).replace('.', ',')} fark var. Resmî değer AFAD'ındır.`);
  lines.push(`AFAD olay sayfası: https://deprem.afad.gov.tr/event-detail/${e.id}`);
  return lines.join('\n');
}

export async function afad(q) {
  const t = quakeTime(q);
  const p = new URLSearchParams({ start: fmt(new Date(t - 30 * 60e3)), end: fmt(new Date(t + 30 * 60e3)), orderby: 'timedesc' });
  const r = await fetch(`${API}?${p}`, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const e = pickEvent(await r.json(), q);
  if (!e) throw new Error('AFAD kaydı henüz yok');
  return {
    values: { afadDeprem: formatAfad(e, q) },
    afad: { id: e.id, mag: e.mag, type: e.type, depth: e.depth, lat: e.lat, lon: e.lon, location: e.location, time: new Date(e.time).toISOString() },
    sources: [{ baslik: 'AFAD Deprem Dairesi Başkanlığı', url: `https://deprem.afad.gov.tr/event-detail/${e.id}` }],
  };
}
