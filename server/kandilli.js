// Kandilli Rasathanesi "son depremler" listesini (lst6.asp) okur ve ayrıştırır.
import iconv from 'iconv-lite';

export const KANDILLI_URL = process.env.KANDILLI_URL || 'http://www.koeri.boun.edu.tr/scripts/lst6.asp';

const LINE_RE =
  /^(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}:\d{2}:\d{2})\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(\d+(?:\.\d+)?)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+?)\s*$/;

const num = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null);

// Sayfanın baytlarını doğru karakter setiyle metne çevirir (sayfa windows-1254 yayınlıyor).
export function decode(buf, contentType = '') {
  const m = /charset=([\w-]+)/i.exec(contentType) || /charset=["']?([\w-]+)/i.exec(buf.toString('latin1', 0, 2000));
  const cs = m ? m[1].toLowerCase() : 'windows-1254';
  return iconv.decode(buf, iconv.encodingExists(cs) ? cs : 'windows-1254');
}

export function parseList(text) {
  const pre = /<pre[^>]*>([\s\S]*?)<\/pre>/i.exec(text);
  const body = (pre ? pre[1] : text).replace(/<[^>]+>/g, '');
  const out = [];
  for (const raw of body.split(/\r?\n/)) {
    const m = LINE_RE.exec(raw.trim());
    if (!m) continue;
    const [, y, mo, d, time, lat, lon, depth, md, ml, mw, rest] = m;
    // "BÖLGE ADI (İL)      İlksel" ya da "... REVIZE01 (2026.01.10 08:45:10)"
    const parts = rest.split(/\s{2,}/);
    const region = parts[0].trim();
    const quality = parts.slice(1).join(' ').trim();
    const mags = { MD: num(md), ML: num(ml), Mw: num(mw) };
    const best = mags.Mw ?? mags.ML ?? mags.MD;
    const bestType = mags.Mw != null ? 'Mw' : mags.ML != null ? 'ML' : 'MD';
    out.push({
      id: `${y}${mo}${d}${time.replace(/:/g, '')}`,
      date: `${y}-${mo}-${d}`,
      time,
      lat: Number(lat),
      lon: Number(lon),
      depth: Number(depth),
      mags,
      mag: best,
      magType: bestType,
      region,
      quality,
    });
  }
  return out;
}

export async function fetchList(url = KANDILLI_URL) {
  const res = await fetch(url, { headers: { 'User-Agent': 'stk-onbilgi/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Kandilli HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return parseList(decode(buf, res.headers.get('content-type') || ''));
}

// Türkçe karakterleri sadeleştirip büyük harfe çevirir: "Kütahya" -> "KUTAHYA"
export function norm(s) {
  return s
    .replace(/[İIı]/g, 'I').replace(/[Şş]/g, 'S').replace(/[Ğğ]/g, 'G')
    .replace(/[Üü]/g, 'U').replace(/[Öö]/g, 'O').replace(/[Çç]/g, 'C').replace(/[Ââ]/g, 'A')
    .toUpperCase().replace(/[^A-Z]/g, '');
}

// Bölge metninden ili bulur: önce parantez içi, sonra metindeki kelimeler.
export function findProvince(region, iller) {
  const byNorm = new Map(iller.map((il) => [norm(il.ad), il]));
  if (byNorm.has('AFYONKARAHISAR')) byNorm.set('AFYON', byNorm.get('AFYONKARAHISAR'));
  if (byNorm.has('KAHRAMANMARAS')) byNorm.set('KMARAS', byNorm.get('KAHRAMANMARAS'));
  const paren = [...region.matchAll(/\(([^)]+)\)/g)].map((x) => x[1]);
  const candidates = [...paren.reverse(), ...region.replace(/\([^)]*\)/g, ' ').split(/[\s\-]+/)];
  for (const c of candidates) {
    const il = byNorm.get(norm(c));
    if (il) return il;
  }
  return null;
}

export function distanceKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
