// Ücretsiz kaynaklar: Vikiveri (nüfus, yüzölçümü, rakım, komşu iller) ve Türkçe Vikipedi (coğrafya, iklim, ulaşım… bölümleri).
import { distanceKm } from '../kandilli.js';

const UA = 'stk-onbilgi/1.0 (arama kurtarma on-gorev formu)';
const WDQS = 'https://query.wikidata.org/sparql';
const WP_API = 'https://tr.wikipedia.org/w/api.php';

export function sparql(ilAdi) {
  const label = `${ilAdi} ili`.replace(/"/g, '');
  return `SELECT ?il ?pop ?popDate ?area ?elev ?coord ?article ?nLabel ?nCoord WHERE {
  ?il rdfs:label "${label}"@tr ; wdt:P17 wd:Q43 .
  OPTIONAL { ?il p:P1082 ?ps . ?ps ps:P1082 ?pop . OPTIONAL { ?ps pq:P585 ?popDate } }
  OPTIONAL { ?il wdt:P2046 ?area }
  OPTIONAL { ?il wdt:P2044 ?elev }
  OPTIONAL { ?il wdt:P625 ?coord }
  OPTIONAL { ?article schema:about ?il ; schema:isPartOf <https://tr.wikipedia.org/> }
  OPTIONAL { ?il wdt:P47 ?n . ?n wdt:P17 wd:Q43 ; wdt:P625 ?nCoord . ?n rdfs:label ?nLabel . FILTER(LANG(?nLabel) = "tr") }
}`;
}

const point = (wkt) => {
  const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(wkt || '');
  return m ? { lat: Number(m[2]), lon: Number(m[1]) } : null;
};
const fmtInt = (n) => Math.round(n).toLocaleString('tr-TR');

export function parseWikidata(json, q) {
  const rows = json?.results?.bindings || [];
  if (!rows.length) return { values: {}, article: null };
  const val = (r, k) => r[k]?.value;
  // En güncel nüfus
  const pops = rows.filter((r) => val(r, 'pop')).map((r) => ({ n: Number(val(r, 'pop')), d: val(r, 'popDate') || '' }));
  pops.sort((a, b) => b.d.localeCompare(a.d));
  const area = rows.map((r) => val(r, 'area')).find(Boolean);
  const elev = rows.map((r) => val(r, 'elev')).find(Boolean);
  const article = rows.map((r) => val(r, 'article')).find(Boolean) || null;
  const neighbors = new Map();
  for (const r of rows) {
    const name = val(r, 'nLabel'), c = point(val(r, 'nCoord'));
    if (name && c && !neighbors.has(name)) neighbors.set(name, Math.round(distanceKm(q, c)));
  }
  const values = {};
  if (pops[0]) values.nufus = `${fmtInt(pops[0].n)}${pops[0].d ? ` (${pops[0].d.slice(0, 4)})` : ''}`;
  if (area) values.yuzolcumu = `${fmtInt(Number(area))} km²`;
  if (elev) values.rakim = `${fmtInt(Number(elev))} m`;
  if (neighbors.size) {
    values.enYakinIller = 'Komşu iller ve merkezlerinin episantra kuş uçuşu uzaklığı:\n'
      + [...neighbors].sort((a, b) => a[1] - b[1]).map(([n, km]) => `• ${n.replace(/ ili$/, '')}: ${km} km`).join('\n');
  }
  return { values, article };
}

// Vikipedi düz metnindeki "== Başlık ==" bölümlerini ayırır.
export function splitSections(text) {
  const out = [{ title: '_giris', level: 1, body: '' }];
  for (const line of text.split('\n')) {
    const m = /^(={2,6})\s*(.+?)\s*\1\s*$/.exec(line);
    if (m) out.push({ title: m[2], level: m[1].length, body: '' });
    else out[out.length - 1].body += `${line}\n`;
  }
  return out.map((s) => ({ ...s, body: s.body.replace(/\n{3,}/g, '\n\n').trim() }));
}

export function clip(s, max = 900) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return `${cut.slice(0, end > max * 0.5 ? end + 1 : max)} …`;
}

// Başlık -> form alanı eşlemesi
const MAP = [
  [/jeoloji|deprem|sismi|fay/i, 'fayHatlari'],
  [/iklim/i, 'iklim'],
  [/coğrafya|yer ?şekil|topoğrafya|akarsu|göl|dağ/i, 'arazi'],
  [/ulaşım|karayol|demiryol|havaliman|havaalan/i, 'karayolu'],
  [/nüfus|demografi/i, 'kirsalKentsel'],
  [/ekonomi|sanayi|madencilik|enerji/i, 'kritikAltyapi'],
  [/sağlık/i, 'hastaneler'],
];

export function sectionsToValues(sections, title) {
  const acc = {};
  for (const s of sections) {
    if (!s.body) continue;
    const t = s.title.toLocaleLowerCase('tr');
    const hit = MAP.find(([re]) => re.test(t));
    if (hit) (acc[hit[1]] ||= []).push(`${s.title}: ${clip(s.body, 700)}`);
  }
  const values = {};
  for (const [k, parts] of Object.entries(acc)) values[k] = `${clip(parts.join('\n\n'), 1400)}\n(Vikipedi: ${title})`;
  const intro = sections.find((s) => s.title === '_giris')?.body;
  if (intro) values.digerBilgi = `${clip(intro, 900)}\n(Vikipedi: ${title})`;
  return values;
}

async function getJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(40000) });
  if (!res.ok) throw new Error(`${new URL(url).host} HTTP ${res.status}`);
  return res.json();
}

export async function wiki(q, il) {
  if (!il) throw new Error('il belirlenemedi');
  const wd = parseWikidata(await getJson(`${WDQS}?${new URLSearchParams({ query: sparql(il), format: 'json' })}`), q);
  const sources = [{ baslik: `Vikiveri: ${il} ili`, url: 'https://www.wikidata.org/' }];
  let values = { ...wd.values };
  // Vikipedi metinleri herkesçe düzenlenebildiği için varsayılan olarak kullanılmaz (WIKIPEDIA_METIN=1 ile açılır)
  if (wd.article && process.env.WIKIPEDIA_METIN === '1') {
    const title = decodeURIComponent(wd.article.split('/wiki/')[1] || '').replace(/_/g, ' ');
    const p = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', titles: title, format: 'json', formatversion: '2', redirects: '1' });
    const page = (await getJson(`${WP_API}?${p}`))?.query?.pages?.[0];
    if (page?.extract) {
      values = { ...sectionsToValues(splitSections(page.extract), title), ...values };
      sources.push({ baslik: `Vikipedi: ${title}`, url: wd.article });
    }
  }
  return { values, sources };
}
