// Anlık bildirim: yeni deprem kaydı açılınca abonelere haber verir. Hepsi ücretsizdir.
// 1) Web Push: tarayıcı/telefon bildirimi (siteye "Bildirimleri aç" diyen cihazlar). VAPID anahtarları ilk açılışta üretilir.
// 2) ntfy.sh (isteğe bağlı): NTFY_TOPIC tanımlıysa ntfy uygulamasındaki o konuya da gönderilir.
import webpush from 'web-push';
import express from 'express';
import * as store from './store.js';
import { isAdmin } from './auth.js';

const SUBJECT = process.env.PUSH_SUBJECT || 'https://turguz.app';
const NTFY_SERVER = process.env.NTFY_SERVER || 'https://ntfy.sh';
const MAX_SUBS = 5000;
let vapid;

async function keys() {
  if (vapid) return vapid;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  else {
    vapid = await store.getData('vapid', null);
    if (!vapid) { vapid = webpush.generateVAPIDKeys(); await store.saveData('vapid', vapid); }
  }
  webpush.setVapidDetails(SUBJECT, vapid.publicKey, vapid.privateKey);
  return vapid;
}

export const notifyRouter = express.Router();
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

notifyRouter.get('/config', wrap(async (_req, res) => {
  res.json({ publicKey: (await keys()).publicKey, ntfy: process.env.NTFY_TOPIC ? { server: NTFY_SERVER, topic: process.env.NTFY_TOPIC } : null });
}));
notifyRouter.post('/subscribe', wrap(async (req, res) => {
  const sub = req.body?.subscription;
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return res.status(400).json({ error: 'geçersiz abonelik' });
  const minMag = Math.max(3, Math.min(8, Number(req.body.minMag) || 5));
  const list = (await store.getData('push', [])).filter((s) => s.subscription.endpoint !== sub.endpoint);
  if (list.length >= MAX_SUBS) return res.status(429).json({ error: 'abone sınırı' });
  list.push({ subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, minMag, createdAt: new Date().toISOString() });
  await store.saveData('push', list);
  res.json({ ok: true, minMag });
}));
notifyRouter.post('/unsubscribe', wrap(async (req, res) => {
  const ep = req.body?.endpoint;
  await store.saveData('push', (await store.getData('push', [])).filter((s) => s.subscription.endpoint !== ep));
  res.json({ ok: true });
}));

// Yönetici: bütün abonelere deneme bildirimi
notifyRouter.post('/test', wrap(async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Bu işlem için yönetici girişi gerekir' });
  await keys();
  const subs = await store.getData('push', []);
  let ok = 0;
  await Promise.all(subs.map((s) => webpush.sendNotification(s.subscription, JSON.stringify({ title: 'Deneme bildirimi', body: 'Ön-görev formu bildirim sistemi çalışıyor.', url: '/' })).then(() => ok++).catch(() => {})));
  res.json({ abone: subs.length, gonderilen: ok });
}));

export function message(form) {
  const q = form.quake;
  return {
    title: `${q.magType} ${String(q.mag).replace('.', ',')} – ${form.il || q.region}`,
    body: `${q.region} · ${q.date.split('-').reverse().join('.')} ${q.time.slice(0, 5)} (TSİ) · ${q.depth} km. Ön-görev bilgileri toplanıyor.`,
    url: `/deprem.html?id=${form.id}`,
  };
}

// Yeni deprem kaydı için bütün kanallara gönderir
export async function notifyQuake(form, { baseUrl = process.env.PUBLIC_URL || '' } = {}) {
  if (!form?.quake) return { push: 0, ntfy: false };
  // Yalnızca yeni depremler: sunucu ilk açıldığında listedeki eski depremler için bildirim gitmesin
  const age = Date.now() - Date.parse(`${form.quake.date}T${form.quake.time}+03:00`);
  if (!(age < 2 * 3600e3)) return { push: 0, ntfy: false, skipped: 'eski deprem' };
  const msg = message(form);
  let sent = 0;
  const subs = await store.getData('push', []);
  if (subs.length) {
    await keys();
    const gone = new Set();
    await Promise.all(subs.filter((s) => form.quake.mag >= s.minMag).map(async (s) => {
      try { await webpush.sendNotification(s.subscription, JSON.stringify(msg), { TTL: 6 * 3600, urgency: 'high' }); sent++; } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) gone.add(s.subscription.endpoint);
        else console.error('[bildirim] push', e.statusCode || e.message);
      }
    }));
    if (gone.size) await store.saveData('push', (await store.getData('push', [])).filter((s) => !gone.has(s.subscription.endpoint)));
  }
  let ntfy = false;
  if (process.env.NTFY_TOPIC) {
    try {
      // JSON ile yayın: Türkçe karakterler başlıkta sorunsuz gider
      const r = await fetch(NTFY_SERVER, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ topic: process.env.NTFY_TOPIC, title: msg.title, message: msg.body, priority: form.quake.mag >= 6 ? 5 : 4, tags: ['warning'], ...(baseUrl ? { click: baseUrl + msg.url } : {}) }),
      });
      ntfy = r.ok;
    } catch (e) { console.error('[bildirim] ntfy', e.message); }
  }
  return { push: sent, ntfy };
}
