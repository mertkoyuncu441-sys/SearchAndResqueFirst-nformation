import express from 'express';
import path from 'path';
import fs from 'fs/promises';
import * as store from './store.js';
import { blankForm, applyTeam } from './prefill.js';
import { DOCS } from '../public/js/schema.js';
import { startPoller, pollOnce, ingest, openQuake, MIN_MAG } from './poller.js';
import { parseList } from './kandilli.js';
import { enrichForm } from './enrich/index.js';
import { refreshNews } from './news.js';
import { teamsRouter } from './teams.js';
import { notifyRouter } from './notify.js';
import { isAdmin, login, logout, requireAdmin, canEdit, newKey, sha } from './auth.js';

const app = express();
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '12mb' }));
app.use(express.static(path.resolve('public')));
const UPLOADS = path.join(process.env.DATA_DIR || path.resolve('data'), 'uploads');
app.use('/uploads', express.static(UPLOADS, { maxAge: '7d' }));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));
// Herkesçe düzenlenebilen kaynaklardan (OpenStreetMap, Vikiveri) gelen alanlar yönetici onaylayana kadar "doğrulanmadı" sayılır.
// Onay, alanın o anki değerine bağlıdır: değer değişirse onay düşer.
const CROWD = ['osm', 'vikipedi'];
export function verification(f) {
  const out = {};
  for (const [k, src] of Object.entries(f.auto || {})) {
    if (!String(src).split('+').some((x) => CROWD.includes(x))) continue;
    out[k] = f.onay?.[k] === sha(String(f.values?.[k] ?? '')) ? 'onayli' : 'dogrulanmadi';
  }
  return out;
}
const publicForm = ({ editKeyHash, ...f }) => ({ ...f, dogrulama: verification(f) });

app.get('/api/status', wrap(async (req, res) => {
  const s = await store.getState();
  res.json({ lastPoll: s.lastPoll, lastError: s.lastError, minMag: MIN_MAG, dev: !!process.env.DEV, admin: isAdmin(req) });
}));
app.post('/api/admin/login', login);
app.post('/api/admin/logout', logout);

app.get('/api/quakes', wrap(async (req, res) => {
  const s = await store.getState();
  const min = Number(req.query.min || 0);
  res.json(s.quakes.filter((q) => (q.mag ?? 0) >= min).slice(0, Number(req.query.limit || 100))
    .map((q) => ({ ...q, formId: s.processed[q.id] || null })));
}));
app.post('/api/quakes/:id/open', wrap(async (req, res) => {
  const formId = await openQuake(String(req.params.id));
  formId ? res.json({ formId }) : res.status(404).json({ error: 'deprem listede yok' });
}));
app.post('/api/quakes/poll', requireAdmin, wrap(async (_req, res) => res.json(await pollOnce())));

app.get('/api/iller', wrap(async (_req, res) => res.json(await store.getIller())));
app.put('/api/iller/:plaka', requireAdmin, wrap(async (req, res) => {
  const iller = await store.getIller();
  const il = iller.find((x) => String(x.plaka) === req.params.plaka);
  if (!il) return res.status(404).json({ error: 'il yok' });
  il.bilgi = req.body.bilgi || {};
  if (Array.isArray(req.body.gorseller)) il.gorseller = req.body.gorseller;
  if (req.body.kaynak != null) il.kaynak = req.body.kaynak;
  await store.saveIller(iller);
  res.json(il);
}));

// Görsel yükleme (herkes): { name, dataUrl } -> { src }
app.post('/api/upload', wrap(async (req, res) => {
  const m = /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/.exec(req.body?.dataUrl || '');
  if (!m) return res.status(400).json({ error: 'yalnızca resim dosyası' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 6 * 1024 * 1024) return res.status(413).json({ error: 'görsel 6 MB sınırını aşıyor' });
  const base = String(req.body.name || 'gorsel').replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').slice(0, 40);
  const file = `${Date.now().toString(36)}-${newKey().slice(0, 6)}-${base}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await fs.mkdir(UPLOADS, { recursive: true });
  await fs.writeFile(path.join(UPLOADS, file), buf);
  res.json({ src: `/uploads/${file}` });
}));

// Herkese açık liste: yalnızca deprem ana kayıtları. Kişisel belgeler listelenmez.
app.get('/api/forms', wrap(async (_req, res) => res.json((await store.listForms()).filter((f) => !f.parentId))));

app.post('/api/forms', wrap(async (req, res) => {
  // Deprem kaydından kişisel belge: { fromId, doc, ekip } -> form + editKey (yalnızca bir kez döner)
  if (req.body?.fromId) {
    const src = await store.getForm(req.body.fromId);
    const doc = DOCS.find((d) => d.id === req.body.doc);
    if (!src || src.parentId || !doc) return res.status(404).json({ error: 'kaynak ya da belge yok' });
    const editKey = newKey();
    const values = applyTeam(structuredClone(src.values), req.body.ekip || {}, src.quake);
    if (typeof req.body.rota === 'string' && req.body.rota) values.ussUzaklik = [values.ussUzaklik, req.body.rota.slice(0, 200)].filter(Boolean).join('\n');
    const form = await store.saveForm({
      title: `${doc.title} – ${src.title}`, source: 'belge', doc: doc.id, parentId: src.id,
      il: src.il, quake: src.quake, values, editKeyHash: sha(editKey),
    });
    return res.json({ ...publicForm(form), editKey });
  }
  // Elle yeni ana kayıt: yalnızca yönetici
  if (!isAdmin(req)) return res.status(403).json({ error: 'Bu işlem için yönetici girişi gerekir' });
  const iller = await store.getIller();
  const il = iller.find((x) => x.ad === req.body?.il) || null;
  res.json(publicForm(await store.saveForm(blankForm({ il, title: req.body?.title }))));
}));

app.get('/api/forms/:id', wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (!f) return res.status(404).json({ error: 'form yok' });
  res.json({ ...publicForm(f), canEdit: canEdit(req, f) });
}));
app.use('/api/forms', teamsRouter);
// Yönetici onayı: { key, onay: true|false }
app.post('/api/forms/:id/onay', requireAdmin, wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (!f || f.parentId) return res.status(404).json({ error: 'deprem kaydı yok' });
  const keys = req.body?.key === '*' ? Object.keys(verification(f)) : [String(req.body?.key || '')];
  f.onay ||= {};
  for (const k of keys) { if (req.body?.onay === false) delete f.onay[k]; else f.onay[k] = sha(String(f.values?.[k] ?? '')); }
  res.json(publicForm(await store.saveForm(f)));
}));
app.use('/api/notify', notifyRouter);
// Son durum ve haberler (herkese açık). Kişisel belgeler ana deprem kaydının haberlerini gösterir.
app.get('/api/forms/:id/news', wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (!f) return res.status(404).json({ error: 'form yok' });
  const id = f.parentId || f.id;
  try { res.json((await refreshNews(id)) || { items: [] }); } catch (e) {
    res.json({ ...((await store.getNews(id)) || { items: [] }), error: e.message });
  }
}));
app.post('/api/forms/:id/news', requireAdmin, wrap(async (req, res) => res.json(await refreshNews(req.params.id, { force: true }))));
app.put('/api/forms/:id', wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (!f) return res.status(404).json({ error: 'form yok' });
  if (!canEdit(req, f)) return res.status(403).json({ error: 'Bu belgeyi düzenleme yetkiniz yok' });
  // Elle değiştirilen alanlar artık otomatik güncellenmez
  for (const k of Object.keys(f.auto || {})) if (req.body.values && req.body.values[k] !== f.values[k]) delete f.auto[k];
  f.values = req.body.values ?? f.values;
  f.title = req.body.title ?? f.title;
  res.json(publicForm(await store.saveForm(f)));
}));
app.post('/api/forms/:id/enrich', requireAdmin, wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (!f?.quake || f.parentId) return res.status(404).json({ error: 'deprem kaydı yok' });
  enrichForm(f.id);
  res.json({ ok: true });
}));
app.delete('/api/forms/:id', wrap(async (req, res) => {
  const f = await store.getForm(req.params.id);
  if (f && !canEdit(req, f)) return res.status(403).json({ error: 'yetki yok' });
  await store.deleteForm(req.params.id);
  res.json({ ok: true });
}));

// Geliştirme: Kandilli'ye erişmeden örnek liste ile 5+ deprem senaryosunu dener.
if (process.env.DEV) {
  app.post('/api/dev/simulate', wrap(async (_req, res) => {
    const text = await fs.readFile(path.resolve('server/fixtures/lst6-sample.txt'), 'utf8');
    const created = await ingest(parseList(text));
    res.json({ created: created.map((f) => f.id) });
  }));
}

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`STK ön-görev sitesi: http://localhost:${PORT}`);
  startPoller();
});
