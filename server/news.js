// Son durum ve haberler: deprem sonrası ücretsiz ve anahtarsız RSS akışlarından ilin adı geçen başlıkları toplar.
// Yalnızca başlık, kaynak, tarih ve bağlantı saklanır; haber metni kopyalanmaz.
import * as store from './store.js';
import { norm, distanceKm } from './kandilli.js';
import { refreshAfad } from './enrich/index.js';

const UA = 'stk-onbilgi/1.0 (arama kurtarma on-gorev formu)';
const REFRESH_MIN = Number(process.env.NEWS_REFRESH_MIN || 15);
const ACTIVE_DAYS = Number(process.env.NEWS_ACTIVE_DAYS || 3);
const MAX_ITEMS = 60;

const gnews = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=tr&gl=TR&ceid=TR:tr`;
export const FEEDS = (il) => [
  { id: 'google', name: 'Google Haberler', url: gnews(`"${il}" deprem when:3d`), search: true },
  { id: 'google-afad', name: 'Google Haberler (AFAD)', url: gnews(`"${il}" AFAD when:3d`), search: true },
  { id: 'google-yol', name: 'Google Haberler (yol durumu)', url: gnews(`"${il}" (yol OR karayolu OR köprü OR tünel) (kapandı OR kapalı OR ulaşıma OR heyelan) when:3d`), search: true, yol: true },
  { id: 'aa', name: 'Anadolu Ajansı', url: 'https://www.aa.com.tr/tr/rss/default?cat=guncel' },
  { id: 'trt', name: 'TRT Haber', url: 'https://www.trthaber.com/sondakika_articles.rss' },
  { id: 'trt-turkiye', name: 'TRT Haber', url: 'https://www.trthaber.com/turkiye_articles.rss' },
  { id: 'gdacs', name: 'GDACS (BM/AB afet uyarı sistemi)', url: 'https://www.gdacs.org/xml/rss.xml', gdacs: true },
];

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(\w+);/g, (m, n) => ENT[n] ?? m)
  .replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml); return m ? m[1] : ''; };

// Basit RSS 2.0 ayrıştırıcı (bağımlılık gerektirmez)
export function parseRss(xml) {
  return [...String(xml).matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(([it]) => ({
    title: decode(tag(it, 'title')),
    link: decode(tag(it, 'link')) || decode(tag(it, 'guid')),
    date: Date.parse(decode(tag(it, 'pubDate')) || decode(tag(it, 'dc:date'))) || null,
    desc: decode(tag(it, 'description')).slice(0, 400),
    source: decode(tag(it, 'source')),
    lat: Number(decode(tag(it, 'geo:lat'))) || null,
    lon: Number(decode(tag(it, 'geo:long'))) || null,
    eventType: decode(tag(it, 'gdacs:eventtype')),
    country: decode(tag(it, 'gdacs:country')),
  })).filter((x) => x.title && x.link);
}

const QUAKE_WORDS = ['deprem', 'sarsinti', 'artci', 'afad', 'enkaz', 'arama kurtarma', 'hasar', 'kandilli', 'buyuklugunde', 'earthquake'];
// Deprem yeri için aranacak adlar: il ve Kandilli bölge adındaki ilçe/köy adları
export function placeTerms(il, region = '') {
  const terms = new Set();
  if (il) terms.add(norm(il));
  for (const p of String(region).replace(/\(.*?\)/g, ' ').split(/[-\s]+/)) {
    const n = norm(p);
    if (n.length >= 4 && !['NASA'].includes(n)) terms.add(n);
  }
  return [...terms].map((t) => t.toLowerCase());
}
// Türkçe harfleri sadeleştirir ama kelime aralarını korur
const fold = (s) => String(s).split(/\s+/).map((w) => norm(w)).join(' ').toLowerCase();
const words = (s) => ` ${fold(String(s).replace(/[^\p{L}\p{N}]+/gu, ' '))} `;
export function relevant(item, terms) {
  const t = words(`${item.title} ${item.desc}`);
  return terms.some((p) => t.includes(` ${p}`)) && QUAKE_WORDS.some((w) => t.includes(w));
}
// Yol durumu: yol/köprü/tünel kelimesi ve kapanma/hasar kelimesi birlikte geçmeli
const ROAD_WORDS = ['yol', 'yolu', 'karayolu', 'otoyol', 'kopru', 'tunel', 'viyaduk', 'gecit'];
const ROAD_STATE = ['kapandi', 'kapali', 'kapatildi', 'ulasima', 'trafige', 'heyelan', 'cokme', 'hasar', 'acildi', 'tek seritten'];
export function isRoad(item) {
  const t = words(`${item.title} ${item.desc}`);
  return ROAD_WORDS.some((w) => t.includes(` ${w} `) || t.includes(` ${w}`)) && ROAD_STATE.some((w) => t.includes(w));
}
export const quakeTime = (q) => Date.parse(`${q.date}T${q.time}+03:00`);

function fromFeed(feed, items, q, il) {
  const since = quakeTime(q) - 30 * 60e3;
  const terms = placeTerms(il, q.region);
  return items.filter((x) => {
    if (x.date && x.date < since) return false;
    if (feed.gdacs) return /EQ/i.test(x.eventType) && x.lat != null && distanceKm(q, { lat: x.lat, lon: x.lon }) <= 150;
    if (feed.yol) return isRoad(x) && terms.some((p) => words(`${x.title} ${x.desc}`).includes(` ${p}`));
    return relevant(x, terms);
  }).map((x) => {
    // Google Haberler başlığı "Başlık - Kaynak" biçimindedir
    let title = x.title, source = x.source || feed.name;
    if (feed.search && x.source && title.endsWith(` - ${x.source}`)) title = title.slice(0, -(x.source.length + 3));
    return { title, link: x.link, source, date: x.date ? new Date(x.date).toISOString() : null, via: feed.id, ...(isRoad(x) ? { tur: 'yol' } : {}) };
  });
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

// İsteğe bağlı: ReliefWeb (BM OCHA) raporları. ReliefWeb onaylı bir appname ister: RELIEFWEB_APPNAME ile tanımlanır.
async function reliefweb(q, il) {
  const appname = process.env.RELIEFWEB_APPNAME;
  if (!appname) return null;
  const since = new Date(quakeTime(q) - 864e5).toISOString().replace(/\.\d+Z$/, '+00:00');
  const r = await fetch(`https://api.reliefweb.int/v2/reports?appname=${encodeURIComponent(appname)}`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      query: { value: `Türkiye earthquake ${il || ''}`.trim() },
      filter: { operator: 'AND', conditions: [{ field: 'country.iso3', value: 'tur' }, { field: 'date.created', value: { from: since } }] },
      fields: { include: ['title', 'url_alias', 'source.shortname', 'date.created'] },
      sort: ['date.created:desc'], limit: 10,
    }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  return (d.data || []).map(({ fields: f }) => ({ title: f.title, link: f.url_alias, source: `ReliefWeb · ${f.source?.[0]?.shortname || ''}`.replace(/ · $/, ''), date: f['date']?.created || null, via: 'reliefweb' }));
}

export async function collectNews(q, il) {
  const status = {};
  const all = [];
  await Promise.all(FEEDS(il || q.region).map(async (feed) => {
    try {
      const got = fromFeed(feed, parseRss(await fetchText(feed.url)), q, il);
      all.push(...got);
      status[feed.id] = `tamam (${got.length})`;
    } catch (e) { status[feed.id] = `hata: ${e.message}`; }
  }));
  try { const rw = await reliefweb(q, il); if (rw) { all.push(...rw); status.reliefweb = `tamam (${rw.length})`; } } catch (e) { status.reliefweb = `hata: ${e.message}`; }
  return { items: all, status };
}

const key = (x) => norm(x.title).slice(0, 80);
export function mergeNews(old = [], fresh = []) {
  const map = new Map();
  for (const x of [...old, ...fresh]) { const k = key(x); if (!map.has(k) || (!map.get(k).date && x.date)) map.set(k, x); }
  return [...map.values()].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, MAX_ITEMS);
}

const inflight = new Map();
export function refreshNews(formId, { force = false } = {}) {
  if (inflight.has(formId)) return inflight.get(formId);
  const p = (async () => {
    const f0 = await store.getForm(formId);
    if (!f0?.quake || f0.parentId) return null;
    const old = await store.getNews(formId);
    if (!force && old?.updatedAt && Date.now() - Date.parse(old.updatedAt) < REFRESH_MIN * 60e3) return old;
    const { items, status } = await collectNews(f0.quake, f0.il);
    return store.saveNews(formId, { updatedAt: new Date().toISOString(), status, items: mergeNews(old?.items, items) });
  })().finally(() => inflight.delete(formId));
  inflight.set(formId, p);
  return p;
}

// Son ACTIVE_DAYS gün içindeki depremlerin haberlerini yeniler
export async function refreshAllNews() {
  const since = Date.now() - ACTIVE_DAYS * 864e5;
  for (const f of await store.listForms()) {
    if (f.parentId || !f.quake || quakeTime(f.quake) < since) continue;
    await refreshNews(f.id).catch((e) => console.error('[haber]', e.message));
    await refreshAfad(f.id).catch(() => {});
  }
}
export const NEWS_REFRESH_MS = REFRESH_MIN * 60e3;
