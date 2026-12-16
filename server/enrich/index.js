// Deprem olunca ana kaydı otomatik zenginleştirir: hava, geçmiş depremler, OSM tesisleri ve (varsa) Claude araştırması.
// Kural: yalnızca boş alanlar ya da daha önce otomatik doldurulmuş (ve sonradan elle değiştirilmemiş) alanlar yazılır.
import * as store from '../store.js';
import { weather } from './weather.js';
import { history } from './history.js';
import { osm } from './osm.js';
import { wiki } from './wiki.js';
import { faults } from './faults.js';
import { yapiStoku, loadYapiStoku } from './yapistoku.js';
import { afad } from './afad.js';
import { research, researchEnabled } from './research.js';
import { STANDART } from '../prefill.js';

const running = new Set();

function merge(form, results) {
  const v = form.values;
  form.auto ||= {};
  const byKey = {};
  for (const [src, r] of results) for (const [k, val] of Object.entries(r.values || {})) (byKey[k] ||= []).push([src, val]);
  for (const [k, parts] of Object.entries(byKey)) {
    const text = parts.map(([, t]) => t).join('\n\n');
    const srcs = parts.map(([s]) => s).join('+');
    if (k === 'onemliDepremler' && !form.auto[k]) {
      // İl bilgisindeki tarihsel liste korunur, katalog listesi altına eklenir
      if (!(v[k] || '').includes(text)) v[k] = [v[k], text].filter(Boolean).join('\n\n');
      continue;
    }
    if (form.auto[k]?.includes('standart') && STANDART[k]) {
      v[k] = `${text}\n${STANDART[k]}`;
      form.auto[k] = `${srcs}+standart`;
    } else if (!String(v[k] ?? '').trim() || form.auto[k]) {
      v[k] = text;
      form.auto[k] = srcs;
    }
  }
  for (const [, r] of results) if (r.geo) form.geo = { ...(form.geo || {}), ...r.geo };
  for (const [, r] of results) if (r.afad) form.afad = r.afad;
  const sources = new Map((form.enrich?.sources || []).map((s) => [s.url, s]));
  for (const [, r] of results) for (const s of r.sources || []) sources.set(s.url, s);
  return [...sources.values()];
}

async function apply(formId, steps, label) {
  const f0 = await store.getForm(formId);
  if (!f0?.quake) return;
  const q = f0.quake;
  const settled = await Promise.allSettled(steps.map(([, fn]) => fn(q, f0.il)));
  // Araştırma uzun sürebilir: yazmadan önce formu yeniden oku ki arada yapılan düzenlemeler kaybolmasın
  const form = await store.getForm(formId);
  const results = [];
  const status = { ...(form.enrich?.steps || {}) };
  settled.forEach((s, i) => {
    const name = steps[i][0];
    if (s.status === 'fulfilled') { results.push([name, s.value]); status[name] = 'tamam'; }
    else { status[name] = `hata: ${s.reason?.message || s.reason}`; console.error(`[enrich] ${name}:`, s.reason?.message); }
  });
  const sources = merge(form, results);
  form.values.kaynaklar = sources.map((s) => `${s.baslik}: ${s.url}`).join('\n');
  form.enrich = { ...(form.enrich || {}), steps: status, sources, [label]: new Date().toISOString() };
  await store.saveForm(form);
}

export async function enrichForm(formId) {
  if (running.has(formId)) return;
  running.add(formId);
  try {
    let form = await store.getForm(formId);
    form.enrich = { ...(form.enrich || {}), status: 'calisiyor', startedAt: new Date().toISOString() };
    await store.saveForm(form);
    await apply(formId, [['hava', weather], ['gecmisDepremler', history], ['osm', osm], ['vikipedi', wiki], ['faylar', faults], ['afad', afad], ...(loadYapiStoku() ? [['yapiStoku', yapiStoku]] : [])], 'hizliBitti');
    if (researchEnabled()) await apply(formId, [['arastirma', research]], 'arastirmaBitti');
    else {
      form = await store.getForm(formId);
      form.enrich.steps = { ...form.enrich.steps };
      await store.saveForm(form);
    }
  } catch (e) {
    console.error('[enrich]', e);
  } finally {
    const form = await store.getForm(formId);
    if (form) { form.enrich = { ...(form.enrich || {}), status: 'bitti', finishedAt: new Date().toISOString() }; await store.saveForm(form); }
    running.delete(formId);
  }
}

// Son 7 gündeki depremlerin hava tahminini yeniler.
// AFAD kaydı geç yayımlanabilir: bulunana kadar haber taramasıyla birlikte yeniden denenir
export async function refreshAfad(formId) {
  const f = await store.getForm(formId);
  if (!f?.quake || f.parentId || f.afad || running.has(formId)) return;
  await apply(formId, [['afad', afad]], 'afadGuncellendi');
}

export async function refreshWeather() {
  const week = Date.now() - 7 * 864e5;
  for (const f of await store.listForms()) {
    if (f.parentId || !f.quake || Date.parse(f.createdAt) < week || running.has(f.id)) continue;
    await apply(f.id, [['hava', weather]], 'havaGuncellendi').catch((e) => console.error('[enrich] hava', e.message));
  }
}
