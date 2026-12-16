// Kandilli listesini düzenli aralıklarla çeker; eşik üstü yeni depremler için form taslağı oluşturur.
import { fetchList, distanceKm } from './kandilli.js';
import { quakeForm } from './prefill.js';
import * as store from './store.js';
import { enrichForm, refreshWeather } from './enrich/index.js';
import { refreshNews, refreshAllNews, NEWS_REFRESH_MS } from './news.js';
import { notifyQuake } from './notify.js';

export const MIN_MAG = Number(process.env.MIN_MAG || 5);
const POLL_SEC = Number(process.env.POLL_SEC || 60);

// Kandilli aynı depremi "REVIZE" ile birkaç saniye/km farkla yeniden yayınlayabilir.
function sameEvent(a, b) {
  const ta = Date.parse(`${a.date}T${a.time}`), tb = Date.parse(`${b.date}T${b.time}`);
  return Math.abs(ta - tb) <= 90_000 && distanceKm(a, b) <= 30;
}

export async function ingest(list) {
  const state = await store.getState();
  const iller = await store.getIller();

  // Geçmişi güncelle (en yeni ilk, en fazla 2000 kayıt)
  const byId = new Map(state.quakes.map((q) => [q.id, q]));
  for (const q of list) byId.set(q.id, q);
  state.quakes = [...byId.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 2000);

  const created = [];
  for (const q of list) {
    if (q.mag == null || q.mag < MIN_MAG) continue;
    if (state.processed[q.id]) continue;
    const prevId = Object.keys(state.processed).find((id) => {
      const p = byId.get(id);
      return p && sameEvent(p, q);
    });
    if (prevId) {
      // Revizyon: mevcut formun deprem bilgisini güncelle, kullanıcı alanlarına dokunma
      const formId = state.processed[prevId];
      state.processed[q.id] = formId;
      const form = await store.getForm(formId);
      if (form) {
        form.revisions = [...(form.revisions || []), { at: new Date().toISOString(), quake: q }];
        form.quake = q;
        await store.saveForm(form);
      }
      continue;
    }
    const form = await store.saveForm(quakeForm(q, { iller, history: state.quakes }));
    state.processed[q.id] = form.id;
    created.push(form);
    enrichForm(form.id); // arka planda: hava, geçmiş depremler, tesisler, araştırma
    refreshNews(form.id).catch((e) => console.error('[haber]', e.message));
    notifyQuake(form).catch((e) => console.error('[bildirim]', e.message));
    console.log(`[poller] ${q.region} ${q.magType}${q.mag} için form oluşturuldu: ${form.id}`);
  }
  await store.saveState(state);
  return created;
}

export async function pollOnce() {
  const state = await store.getState();
  try {
    const list = await fetchList();
    const created = await ingest(list);
    const s = await store.getState();
    s.lastPoll = new Date().toISOString();
    s.lastError = null;
    await store.saveState(s);
    return { ok: true, count: list.length, created: created.length };
  } catch (e) {
    state.lastError = `${new Date().toISOString()} ${e.message}`;
    await store.saveState(state);
    console.error('[poller]', e.message);
    return { ok: false, error: e.message };
  }
}

export function startPoller() {
  if (process.env.POLL_DISABLED) return;
  pollOnce();
  setInterval(pollOnce, POLL_SEC * 1000).unref();
  setInterval(refreshWeather, 3 * 3600 * 1000).unref(); // hava tahmini 3 saatte bir yenilenir
  setInterval(refreshAllNews, NEWS_REFRESH_MS).unref(); // haberler 15 dakikada bir
}

// Kullanıcı listedeki herhangi bir depreme tıkladığında (eşik altı da olsa) kayıt açar ve bilgi toplamayı başlatır.
const opening = new Map();
export function openQuake(quakeId) {
  if (!opening.has(quakeId)) {
    opening.set(quakeId, (async () => {
      const state = await store.getState();
      if (state.processed[quakeId]) return state.processed[quakeId];
      const q = state.quakes.find((x) => x.id === quakeId);
      if (!q) return null;
      const form = await store.saveForm({ ...quakeForm(q, { iller: await store.getIller(), history: state.quakes }), source: 'istek' });
      const s = await store.getState();
      s.processed[quakeId] = form.id;
      await store.saveState(s);
      enrichForm(form.id);
      refreshNews(form.id).catch((e) => console.error('[haber]', e.message));
      return form.id;
    })().finally(() => setTimeout(() => opening.delete(quakeId), 5000)));
  }
  return opening.get(quakeId);
}
