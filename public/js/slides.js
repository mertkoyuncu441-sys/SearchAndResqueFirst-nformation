// Örnek brifing belgesindeki gibi sunum (16:9 yatay) biçiminde PDF üretir. pdfmake kullanır.
const W = 720, H = 405;
const NAVY = '#0b2265', ORANGE = '#c2410c';
const LINE_CHARS = 100, MAX_LINES = 14;

const clean = (s) => String(s ?? '').trim();
const has = (s) => clean(s) !== '';
const trD = (d) => (d ? d.split('-').reverse().join('.') : '');

// Metni madde satırlarına böler (• / - ile başlayan ya da düz satırlar)
function lines(text) {
  return clean(text).split('\n').map((l) => l.replace(/^\s*[•\-–]\s*/, '').trim()).filter(Boolean);
}
const cost = (t) => Math.max(1, Math.ceil(t.length / LINE_CHARS));

// Maddeleri slaytlara sığacak parçalara ayırır
function chunk(items) {
  const out = [[]];
  let used = 0;
  for (const it of items) {
    const c = cost(typeof it === 'string' ? it : it.plain);
    if (used + c > MAX_LINES && out.at(-1).length) { out.push([]); used = 0; }
    out.at(-1).push(it); used += c;
  }
  return out.filter((x) => x.length);
}

function titleBlock(t) {
  return { text: t, fontSize: 22, bold: true, color: '#111', alignment: 'center', margin: [0, 0, 0, 12] };
}

function bulletSlides(title, items) {
  return chunk(items).map((part, i) => [
    titleBlock(i ? `${title} (devam)` : title),
    { ul: part.map((it) => (typeof it === 'string' ? { text: it } : it.node)), fontSize: 11, lineHeight: 1.15, margin: [10, 0, 10, 0] },
  ]);
}

// "Etiket: değer" maddeleri
let UNVERIFIED = {};
function kvItems(v, pairs) {
  const items = [];
  for (const [label, key] of pairs) {
    if (!has(v[key])) continue;
    const ls = lines(v[key]);
    const warn = UNVERIFIED[key] ? [{ text: ' [doğrulanmadı]', color: '#b91c1c', fontSize: 8 }] : [];
    items.push({ plain: `${label}: ${ls[0]}`, node: { text: [{ text: `${label}: `, bold: true }, ls[0], ...warn] } });
    for (const l of ls.slice(1)) items.push({ plain: l, node: { text: l, margin: [12, 0, 0, 0] } });
  }
  return items;
}

function imageSlide(title, dataUrl) {
  return [{
    columns: [
      { image: dataUrl, fit: [440, 270], width: 450 },
      { text: title.toLocaleUpperCase('tr'), fontSize: 18, bold: true, margin: [16, 110, 0, 0], width: '*' },
    ],
  }];
}

function tableSlide(title, columns, rows) {
  const body = rows.filter((r) => r.some((c) => has(c)));
  if (!body.length) return [];
  return chunk(body.map((r) => ({ plain: r.join(' '), node: r }))).map((part, i) => [
    titleBlock(i ? `${title} (devam)` : title),
    {
      table: { headerRows: 1, widths: columns.map(() => '*'), body: [columns.map((c) => ({ text: c, bold: true, fillColor: '#e8ecf6' })), ...part.map((p) => columns.map((_, ci) => clean(p.node[ci])))] },
      fontSize: columns.length > 6 ? 7 : 9, layout: 'lightHorizontalLines',
    },
  ]);
}

// ---- Haritalar: karo (tile) sunucularından canvas üzerinde harita üretir ----
const CW = 900, CH = 600;
const tileXY = (lat, lon, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n * 256, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * 256 };
};
// Verilen noktaları sığdıran en büyük yakınlaştırma
export function fitZoom(points, maxZ = 12, minZ = 5) {
  for (let z = maxZ; z >= minZ; z--) {
    const p = points.map((x) => tileXY(x.lat, x.lon, z));
    const w = Math.max(...p.map((a) => a.x)) - Math.min(...p.map((a) => a.x));
    const h = Math.max(...p.map((a) => a.y)) - Math.min(...p.map((a) => a.y));
    if (w <= CW * 0.82 && h <= CH * 0.82) return z;
  }
  return minZ;
}

async function renderMap({ center, zoom, tiles, attribution, draw }) {
  try {
    const c = tileXY(center.lat, center.lon, zoom);
    const x0 = c.x - CW / 2, y0 = c.y - CH / 2;
    const canvas = Object.assign(document.createElement('canvas'), { width: CW, height: CH });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eef'; ctx.fillRect(0, 0, CW, CH);
    const jobs = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + CW) / 256); tx++) {
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + CH) / 256); ty++) {
        jobs.push(new Promise((ok, err) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => { ctx.drawImage(img, tx * 256 - x0, ty * 256 - y0); ok(); };
          img.onerror = err;
          img.src = tiles.replace('{z}', zoom).replace('{x}', tx).replace('{y}', ty);
        }));
      }
    }
    await Promise.all(jobs);
    const px = (lat, lon) => { const t = tileXY(lat, lon, zoom); return [t.x - x0, t.y - y0]; };
    const kmPerPx = (40075 * Math.cos((center.lat * Math.PI) / 180)) / (256 * 2 ** zoom);
    draw?.(ctx, px, kmPerPx);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '12px sans-serif';
    const w = ctx.measureText(attribution).width + 12;
    ctx.fillRect(CW - w, CH - 20, w, 20); ctx.fillStyle = '#333'; ctx.fillText(attribution, CW - w + 6, CH - 6);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return null;
  }
}

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const FAULT_COLOR = '#d40000';

function drawFaults(ctx, px, faylar, width = 2.5) {
  ctx.strokeStyle = FAULT_COLOR; ctx.lineWidth = width; ctx.setLineDash([]);
  for (const f of faylar || []) for (const line of f.lines) {
    ctx.beginPath(); line.forEach(([lon, lat], i) => { const [x, y] = px(lat, lon); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  }
}
function drawEpicenter(ctx, px, q, kmPerPx, ring = 50) {
  const [ex, ey] = px(q.lat, q.lon);
  if (ring) { ctx.strokeStyle = ORANGE; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(194,65,12,.10)'; ctx.beginPath(); ctx.arc(ex, ey, ring / kmPerPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = ORANGE; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ex, ey, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function legend(ctx, items) {
  ctx.font = '13px sans-serif';
  const w = Math.max(...items.map(([t]) => ctx.measureText(t).width)) + 40;
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(10, 10, w, items.length * 20 + 10);
  items.forEach(([t, color, kind], i) => {
    const y = 25 + i * 20;
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 3;
    if (kind === 'line') { ctx.beginPath(); ctx.moveTo(18, y - 4); ctx.lineTo(38, y - 4); ctx.stroke(); } else { ctx.beginPath(); ctx.arc(28, y - 4, 6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#222'; ctx.fillText(t, 44, y);
  });
}

// Episantr ve aktif faylar (OpenStreetMap altlık)
export const faultMap = (q, geo, base) => renderMap({
  center: q, zoom: 9, tiles: OSM, attribution: '© OpenStreetMap · Faylar: GEM GAF (CC BY-SA)',
  draw: (ctx, px, k) => {
    drawFaults(ctx, px, geo?.faylar);
    if (base) { const [bx, by] = px(base.lat, base.lon); const [ex, ey] = px(q.lat, q.lon); ctx.setLineDash([8, 6]); ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]); }
    drawEpicenter(ctx, px, q, k);
    legend(ctx, [['Episantr', ORANGE], ['50 km', ORANGE, 'line'], ['Aktif fay', FAULT_COLOR, 'line']]);
  },
});
// Jeoloji (Macrostrat genel jeoloji haritası)
export const geologyMap = (q, geo) => renderMap({
  center: q, zoom: 8, tiles: 'https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png', attribution: 'Jeoloji: Macrostrat (CC BY 4.0) · Faylar: GEM GAF',
  draw: (ctx, px, k) => { drawFaults(ctx, px, geo?.faylar, 2); drawEpicenter(ctx, px, q, k, 0); legend(ctx, [['Episantr', ORANGE], ['Aktif fay', FAULT_COLOR, 'line']]); },
});
// Topoğrafya (OpenTopoMap)
export const topoMap = (q) => renderMap({
  center: q, zoom: 9, tiles: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap, SRTM · OpenTopoMap (CC BY-SA)',
  draw: (ctx, px, k) => drawEpicenter(ctx, px, q, k, 30),
});
const ROUTE_COLORS = ['#1d4ed8', '#7c3aed', '#059669'];
// Ekip üssünden alternatif güzergâhlar
export function routeMap(q, base, routes) {
  const pts = [q, base, ...routes.flatMap((r) => r.geometry.coordinates.filter((_, i) => i % 20 === 0).map(([lon, lat]) => ({ lat, lon })))];
  const center = { lat: (Math.max(...pts.map((p) => p.lat)) + Math.min(...pts.map((p) => p.lat))) / 2, lon: (Math.max(...pts.map((p) => p.lon)) + Math.min(...pts.map((p) => p.lon))) / 2 };
  return renderMap({
    center, zoom: fitZoom(pts, 10), tiles: OSM, attribution: '© OpenStreetMap · Rota: OSRM',
    draw: (ctx, px) => {
      [...routes].reverse().forEach((r, ri) => {
        const i = routes.length - 1 - ri;
        ctx.strokeStyle = ROUTE_COLORS[i % 3]; ctx.lineWidth = i ? 4 : 6; ctx.globalAlpha = 0.85;
        ctx.beginPath(); r.geometry.coordinates.forEach(([lon, lat], j) => { const [x, y] = px(lat, lon); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      const [bx, by] = px(base.lat, base.lon);
      ctx.fillStyle = '#1d4ed8'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const [ex, ey] = px(q.lat, q.lon);
      ctx.fillStyle = ORANGE; ctx.beginPath(); ctx.arc(ex, ey, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      legend(ctx, [['Ekip üssü', '#1d4ed8'], ['Episantr', ORANGE], ...routes.map((r, i) => [`Rota ${i + 1}: ${r.text}`, ROUTE_COLORS[i % 3], 'line'])]);
    },
  });
}
// Hastaneler (numaralı)
export function hospitalMap(q, hastaneler) {
  const list = hastaneler.slice(0, 12);
  const pts = [q, ...list];
  return renderMap({
    center: { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lon: pts.reduce((a, p) => a + p.lon, 0) / pts.length },
    zoom: fitZoom(pts, 14, 8), tiles: OSM, attribution: '© OpenStreetMap',
    draw: (ctx, px, k) => {
      drawEpicenter(ctx, px, q, k, 0);
      list.forEach((h, i) => {
        const [x, y] = px(h.lat, h.lon);
        ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x, y + 4); ctx.textAlign = 'left';
      });
    },
  });
}

// OSRM: alternatif rotalar ve geçtiği yol numaraları
export async function fetchRoutes(base, q) {
  try {
    const u = `https://router.project-osrm.org/route/v1/driving/${base.lon},${base.lat};${q.lon},${q.lat}?alternatives=3&steps=true&overview=full&geometries=geojson`;
    const d = await (await fetch(u)).json();
    return (d.routes || []).slice(0, 3).map((r) => {
      const refs = [];
      for (const st of r.legs.flatMap((l) => l.steps)) {
        for (const ref of String(st.ref || '').split(';').map((x) => x.trim()).filter(Boolean)) {
          if (refs.at(-1) !== ref && st.distance > 3000 && !refs.includes(ref)) refs.push(ref);
        }
      }
      const h = Math.floor(r.duration / 3600), m = Math.round((r.duration % 3600) / 60);
      return { geometry: r.geometry, km: Math.round(r.distance / 1000), sure: `${h} sa ${m} dk`, yollar: refs.slice(0, 8), text: `${Math.round(r.distance / 1000)} km, ${h} sa ${m} dk` };
    });
  } catch { return []; }
}

// Görseli tarayıcıda yeniden kodlar (her JPEG/PNG türü PDF'e güvenle girsin diye düz RGB JPEG)
async function toDataUrl(src) {
  try {
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = src; });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } catch { return null; }
}

export async function buildBriefing(form, ekip = {}, { routes = [], maps = {}, news = [], teams = null } = {}) {
  const rota = routes[0] ? `${routes[0].text}${routes[0].yollar.length ? ` (${routes[0].yollar.join(', ')})` : ''}` : '';
  const v = { ...form.values };
  const q = form.quake;
  UNVERIFIED = Object.fromEntries(Object.entries(form.dogrulama || {}).filter(([, d]) => d === 'dogrulanmadi').map(([k]) => [k, true]));
  for (const k of ['ekipAdi', 'ekipYapisi', 'araclar', 'oturmaPlani', 'telsizler', 'frekanslar', 'gorevSirasindaTahliye', 'gorevSonuTahliye', 'anaKamp']) {
    if (ekip[k] != null && (Array.isArray(ekip[k]) ? ekip[k].length : has(ekip[k]))) v[k] = ekip[k];
  }
  const footer = `${ekip.ekipAdi ? `${ekip.ekipAdi.toLocaleUpperCase('tr')} · ` : ''}ARAMA KURTARMA ÖN-GÖREV BRİFİNGİ`;
  const placeName = form.il || q?.region || form.title;
  const place = placeName.toLocaleUpperCase('tr');
  const imgs = {};
  for (const g of [...(v.gorseller || []), ...(ekip.gorseller || [])]) if (!imgs[g.src]) imgs[g.src] = await toDataUrl(g.src);
  const pics = (bolum) => [...(v.gorseller || []), ...(ekip.gorseller || [])].filter((g, i, a) => g.bolum === bolum && imgs[g.src] && a.findIndex((x) => x.src === g.src) === i);

  const slides = [];
  // 1. Kapak
  slides.push([
    { text: `${place} DEPREMİ`, fontSize: 34, bold: true, alignment: 'center', margin: [0, 80, 0, 18] },
    { text: q ? `${trD(q.date)} · ${q.time.slice(0, 5)} (TSİ)` : trD(v.tarih), fontSize: 16, alignment: 'center' },
    { text: q ? `${q.magType} ${String(q.mag).replace('.', ',')} · ${q.depth} km · ${q.region}` : '', fontSize: 13, alignment: 'center', color: '#444', margin: [0, 6, 0, 0] },
    { text: ekip.ekipAdi || '', fontSize: 16, bold: true, alignment: 'center', margin: [0, 26, 0, 0], color: NAVY },
  ]);
  // 2. Ne biliyoruz
  const know = [...lines(v.ilkRaporlar).filter((l) => !/:\s*$/.test(l))];
  for (const l of lines(v.afadDeprem).filter((x) => !/olay sayfası/.test(x))) know.push(l);
  if (has(v.afadSeviye)) know.push(`AFAD seviyesi: ${clean(v.afadSeviye)}`);
  if (has(v.ekipDurumu)) know.push(`${ekip.ekipAdi || 'Ekip'}: ${clean(v.ekipDurumu)}`);
  know.push(...lines(v.sonDurum));
  if (rota || v.ussUzaklik) know.push(`Üsse uzaklık: ${[rota, ...lines(v.ussUzaklik)].filter(Boolean)[0]}`);
  const map = maps.fay;
  if (map) slides.push([{ columns: [{ image: map, fit: [400, 270], width: 410 }, { width: '*', stack: [{ text: 'Depremle ilgili ne biliyoruz?', fontSize: 18, bold: true, margin: [10, 10, 0, 10] }, { ul: know, fontSize: 10.5, margin: [10, 0, 0, 0] }] }] }]);
  else if (know.length) slides.push(...bulletSlides('Depremle ilgili ne biliyoruz?', know));
  // 2b. Son durum ve haberler (başlık ve bağlantı)
  if (news.some((x) => x.tur !== 'yol')) {
    const fmt = (iso) => (iso ? new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
    const list = news.filter((x) => x.tur !== 'yol').slice(0, 10).map((x) => ({ text: [{ text: x.title, link: x.link, color: NAVY }, { text: `  ${x.source}${x.date ? ` · ${fmt(x.date)}` : ''}`, color: '#666', fontSize: 8.5 }], margin: [0, 0, 0, 3] }));
    slides.push([titleBlock('Son durum ve haberler'), { ul: list, fontSize: 10 },
      { text: `PDF hazırlanırken derlendi (${fmt(new Date().toISOString())}). Bilgileri AFAD ve resmî kaynaklardan doğrulayın.`, fontSize: 8, color: '#666', margin: [0, 8, 0, 0] }]);
  }
  // 2c. Ekip koordinasyonu
  if (teams?.teams?.length) {
    const D = teams.durumlar;
    slides.push(...tableSlide('Bölgeye bildirilen ekipler', ['Ekip', 'Kurum', 'Durum', 'Çıkış', 'Kişi', 'K9', 'Varış', 'Bölge'],
      teams.teams.map((t) => [t.ekipAdi, t.kurum, D[t.durum] || t.durum, t.ussu, t.kisi || '', t.k9 || '', t.varis, t.bolge])));
  }
  // 3. Şehre ait önemli bilgiler
  slides.push(...bulletSlides('Şehre ait önemli bilgiler', kvItems(v, [['Nüfus', 'nufus'], ['Yüzölçümü', 'yuzolcumu'], ['Rakım', 'rakim'], ['Koordinat', 'koordinat'], ['Fay hatları', 'fayHatlari']])));
  // 4. Önemli depremler
  if (has(v.onemliDepremler)) slides.push(...bulletSlides('Önemli depremler', lines(v.onemliDepremler)));
  for (const g of pics('bolge')) slides.push(imageSlide(g.baslik, imgs[g.src]));
  if (maps.jeoloji) slides.push(imageSlide(`${placeName} ve çevresinin jeoloji haritası`, maps.jeoloji));
  if (maps.fay && map !== maps.fay) slides.push(imageSlide('Aktif fay hatları', maps.fay));
  if (maps.topo) slides.push(imageSlide(`${placeName} topoğrafik (coğrafi) harita`, maps.topo));
  // 5. Coğrafi yapı, iklim, yapı
  slides.push(...bulletSlides('Coğrafi yapı', kvItems(v, [['Coğrafi özellikler', 'arazi'], ['Kırsal / kentsel', 'kirsalKentsel'], ['Arazi örtüsü', 'arazOrtusu'], ['Riskler', 'bolgeRiskleri']])));
  slides.push(...bulletSlides('İklim ve hava durumu', kvItems(v, [['İklim', 'iklim'], ['Hava tahmini', 'havaTahmini']])));
  if (has(v.yapiKarakteristigi)) slides.push(...bulletSlides('Yapı karakteristiği', lines(v.yapiKarakteristigi)));
  // 6. Ulaşım
  slides.push(...bulletSlides('Ulaşım seçenekleri', kvItems({ ...v, rota }, [['Üsten karayolu', 'rota'], ['Kuş uçuşu', 'ussUzaklik'], ['En yakın iller', 'enYakinIller'], ['Karayolu', 'karayolu'], ['Havalimanı', 'havaalani'], ['Demiryolu', 'demiryolu'], ['Limanlar', 'limanlar'], ['Köprü / tünel', 'kopruTunel']])));
  if (routes.length) {
    const yol = news.filter((x) => x.tur === 'yol').slice(0, 5).map((x) => `Uyarı (${x.source}): ${x.title}`);
    slides.push(...bulletSlides(`Güzergâhlar: ${ekip.ekipUssu || 'üs'} – ${placeName}`, routes.map((r, i) => `Rota ${i + 1}: ${r.text}${r.yollar.length ? ` – ${r.yollar.join(', ')}` : ''}`)
      .concat(yol.length ? yol : ['Bölgede yol kapanması haberi bulunamadı (PDF hazırlanırken).'])
      .concat(['Süreler trafik ve deprem hasarı hesaba katılmadan hesaplanmıştır; köprü, viyadük ve tünel geçişleri kontrollü yapılmalıdır. Yola çıkmadan Karayolları yol durumu ve AFAD duyurularını kontrol edin.'])));
    if (maps.rota) slides.push(imageSlide(`${ekip.ekipUssu || 'Üs'} – ${placeName} güzergâhları`, maps.rota));
  }
  for (const g of pics('ulasim')) slides.push(imageSlide(g.baslik, imgs[g.src]));
  // 7. Güvenlik, kritik altyapı, asayiş
  slides.push(...bulletSlides('Güvenlik riskleri', kvItems(v, [['Emniyet', 'emniyet'], ['Güvenlik durumu', 'guvenlikDurumu'], ['Ceza infaz kurumları', 'cezaevleri'], ['Toplanma alanları', 'toplanmaAlanlari'], ['İkincil afet kaynaklı', 'ikincilRiskler']])));
  slides.push(...bulletSlides('Kritik altyapı', kvItems(v, [['Altyapı', 'kritikAltyapi'], ['Enerji', 'enerji'], ['Su', 'suKaynagi']])));
  if (has(v.kamuDuzeni)) slides.push(...bulletSlides('Kamu düzeni ve asayiş', lines(v.kamuDuzeni)));
  // 8. Tahliye
  if (has(v.gorevSirasindaTahliye) || has(v.gorevSonuTahliye)) {
    slides.push([titleBlock('Ekibin tahliyesi'), { columns: [
      { width: '*', stack: [{ text: 'Görev sırasında tahliye', bold: true, margin: [0, 0, 0, 4] }, { text: clean(v.gorevSirasindaTahliye), fontSize: 10 }] },
      { width: '*', stack: [{ text: 'Görev sonunda (post-mission) tahliye', bold: true, margin: [0, 0, 0, 4] }, { text: clean(v.gorevSonuTahliye), fontSize: 10 }] },
    ], columnGap: 20 }]);
  }
  // 9. Sağlık
  slides.push(...bulletSlides('Sağlık hizmetleri', kvItems(v, [['Salgın riski', 'salgin'], ['Hayvan hastalıkları', 'hayvanHastalik'], ['Su kalitesi', 'suKalitesi'], ['Genel hastalıklar', 'yayginHastalik'], ['Aşılama', 'asi']])));
  const hs = form.geo?.hastaneler || [];
  if (maps.hastane && hs.length) {
    slides.push([{ columns: [
      { image: maps.hastane, fit: [440, 270], width: 450 },
      { width: '*', stack: [{ text: 'HASTANELER', fontSize: 16, bold: true, margin: [12, 0, 0, 2] }, { text: UNVERIFIED.hastaneler ? 'Kaynak: OpenStreetMap [doğrulanmadı]' : (form.auto?.hastaneler || '').includes('saglik') ? 'Kaynak: T.C. Sağlık Bakanlığı' : 'Kaynak: OpenStreetMap', fontSize: 8, color: UNVERIFIED.hastaneler ? '#b91c1c' : '#666', margin: [12, 0, 0, 6] }, { ol: hs.slice(0, 12).map((h) => `${h.ad} – ${String(h.km).replace('.', ',')} km`), fontSize: 9, margin: [12, 0, 0, 0] }] },
    ] }]);
  } else if (has(v.hastaneler)) slides.push(...bulletSlides('Hastaneler', lines(v.hastaneler)));
  for (const g of pics('saglik')) slides.push(imageSlide(g.baslik, imgs[g.src]));
  // 10. Ekip
  if (has(v.ekipYapisi)) slides.push(...bulletSlides('Ekip yapısı', lines(v.ekipYapisi)));
  for (const g of pics('ekip')) slides.push(imageSlide(g.baslik, imgs[g.src]));
  slides.push(...tableSlide('Araç listesi ve intikal sırası', ['Sıra', 'Plaka', 'Marka', 'Tip', 'Model yılı', 'Cins', 'Renk', 'Kullanım amacı', 'Sürücü', 'İletişim sor.', 'Kapasite'], v.araclar || []));
  slides.push(...tableSlide('Araç oturma planı', ['Ad Soyad', 'Araçtaki görevi', 'Oturma sırası', 'Araç plakası', 'İntikal sırası'], v.oturmaPlani || []));
  slides.push(...tableSlide('Haberleşme ağı – telsiz dağılımı', ['Telsiz', 'Telsiz no', 'Sorumlu', 'Görevi'], v.telsizler || []));
  for (const g of [...pics('haberlesme'), ...pics('tahliye')]) slides.push(imageSlide(g.baslik, imgs[g.src]));
  if (has(v.anaKamp)) slides.push(...bulletSlides('Ana kamp planı', lines(v.anaKamp)));
  // 11. Kaynaklar
  if (has(v.kaynaklar)) slides.push(...bulletSlides('Kaynaklar', lines(v.kaynaklar).concat(Object.keys(UNVERIFIED).length ? ['[doğrulanmadı]: Herkesçe düzenlenebilen kaynaklardan (OpenStreetMap, Vikiveri) gelen ve yönetici tarafından henüz kontrol edilmemiş bilgi.'] : [])));

  const content = slides.filter((s) => s.length).flatMap((s, i) => (i ? [{ text: '', pageBreak: 'before' }, ...s] : s));
  return {
    pageSize: { width: W, height: H },
    pageMargins: [36, 70, 36, 44],
    defaultStyle: { fontSize: 11 },
    background: () => ({
      canvas: [
        { type: 'rect', x: 0, y: 22, w: W, h: 28, color: NAVY },
        { type: 'rect', x: 0, y: H - 30, w: W, h: 22, color: NAVY },
      ],
    }),
    footer: (page, pages) => ({
      columns: [
        { text: footer, color: '#fff', fontSize: 8, alignment: 'center', width: '*' },
        { text: `${page}/${pages}`, color: '#fff', fontSize: 8, width: 40 },
      ],
      margin: [20, 22, 10, 0],
    }),
    content,
  };
}

export async function downloadBriefing(form, ekip, opts) {
  const doc = await buildBriefing(form, ekip, opts);
  const name = `${(form.il || form.quake?.region || 'deprem')}-depremi-brifing`.replace(/[^\wçğıöşüÇĞİÖŞÜ-]+/g, '_');
  window.pdfMake.createPdf(doc).download(`${name}.pdf`);
}
