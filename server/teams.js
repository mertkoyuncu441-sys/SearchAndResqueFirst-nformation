// Ekip koordinasyonu: ekipler bir depreme gittiklerini ve durumlarını bildirir; herkes görebilir.
// Her bildirim kendi düzenleme anahtarıyla korunur (yalnızca bildiren ekip ya da yönetici değiştirebilir).
import express from 'express';
import * as store from './store.js';
import { isAdmin, newKey, sha } from './auth.js';

export const DURUMLAR = { alarm: 'Alarm aldı / hazırlanıyor', yolda: 'Yolda', bolgede: 'Bölgede, görev bekliyor', gorevde: 'Görevde', dondu: 'Görev bitti / döndü' };
const MAX_TEAMS = 200;
const str = (v, n) => String(v ?? '').trim().slice(0, n);

function clean(body) {
  const durum = Object.hasOwn(DURUMLAR, body.durum) ? body.durum : 'alarm';
  const kisi = Math.max(0, Math.min(500, Math.round(Number(body.kisi) || 0)));
  const k9 = Math.max(0, Math.min(50, Math.round(Number(body.k9) || 0)));
  const out = { ekipAdi: str(body.ekipAdi, 80), ussu: str(body.ussu, 60), kurum: str(body.kurum, 60), durum, kisi, k9,
    varis: str(body.varis, 40), bolge: str(body.bolge, 120), iletisim: str(body.iletisim, 80), not: str(body.not, 300) };
  if (!out.ekipAdi) throw Object.assign(new Error('Ekip adı gerekli'), { status: 400 });
  return out;
}
const pub = ({ keyHash, ...t }) => t;
const file = (id) => `teams/${id}`;

export const teamsRouter = express.Router();
const wrap = (fn) => (req, res, next) => fn(req, res).catch((e) => (e.status ? res.status(e.status).json({ error: e.message }) : next(e)));

async function quakeForm(id) {
  const f = await store.getForm(id);
  if (!f) throw Object.assign(new Error('deprem kaydı yok'), { status: 404 });
  return f.parentId ? store.getForm(f.parentId) : f;
}
export async function listTeams(formId) { return (await store.getData(file(formId), [])).map(pub); }

teamsRouter.get('/:id/teams', wrap(async (req, res) => {
  const f = await quakeForm(req.params.id);
  res.json({ durumlar: DURUMLAR, teams: await listTeams(f.id) });
}));
teamsRouter.post('/:id/teams', wrap(async (req, res) => {
  const f = await quakeForm(req.params.id);
  const list = await store.getData(file(f.id), []);
  if (list.length >= MAX_TEAMS) return res.status(429).json({ error: 'Bu deprem için ekip sınırına ulaşıldı' });
  const key = newKey();
  const t = { id: newKey().slice(0, 10).replace(/[^\w]/g, 'x'), ...clean(req.body || {}), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), keyHash: sha(key) };
  list.push(t);
  await store.saveData(file(f.id), list);
  res.json({ ...pub(t), key });
}));
const canTouch = (req, t) => isAdmin(req) || (req.get('X-Edit-Key') && sha(req.get('X-Edit-Key')) === t.keyHash);
teamsRouter.put('/:id/teams/:tid', wrap(async (req, res) => {
  const f = await quakeForm(req.params.id);
  const list = await store.getData(file(f.id), []);
  const t = list.find((x) => x.id === req.params.tid);
  if (!t) return res.status(404).json({ error: 'ekip yok' });
  if (!canTouch(req, t)) return res.status(403).json({ error: 'Bu ekip bildirimini yalnızca bildiren ekip değiştirebilir' });
  Object.assign(t, clean({ ...t, ...req.body }), { updatedAt: new Date().toISOString() });
  await store.saveData(file(f.id), list);
  res.json(pub(t));
}));
teamsRouter.delete('/:id/teams/:tid', wrap(async (req, res) => {
  const f = await quakeForm(req.params.id);
  const list = await store.getData(file(f.id), []);
  const t = list.find((x) => x.id === req.params.tid);
  if (t && !canTouch(req, t)) return res.status(403).json({ error: 'yetki yok' });
  await store.saveData(file(f.id), list.filter((x) => x !== t));
  res.json({ ok: true });
}));
