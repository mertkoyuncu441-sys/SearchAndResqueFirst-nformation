// Sayfalar arası ortak yardımcılar.
import { registerSW } from '/js/offline.js';
export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.key ? { 'X-Edit-Key': opts.key } : {}), ...(opts.headers || {}) },
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export function header(active) {
  const links = [['/', 'Depremler'], ['/belgelerim.html', 'Belgelerim'], ['/bilgi.html', 'Genel bilgiler'], ['/ekip.html', 'Ekip profilim'], ['/bildirim.html', 'Bildirimler']];
  registerSW();
  window.addEventListener('offline', () => document.body.classList.add('offline'));
  window.addEventListener('online', () => document.body.classList.remove('offline'));
  if (!navigator.onLine) document.body.classList.add('offline');
  document.body.insertAdjacentHTML('afterbegin', `
    <header class="top"><b>Arama Kurtarma Ön-Görev Formu</b>
      <nav>${links.map(([h, t]) => `<a href="${h}" class="${h === active ? 'active' : ''}">${t}</a>`).join('')}</nav>
      <span class="grow"></span><a href="#" id="adminLink" style="color:#94a3b8;font-size:.85rem;text-decoration:none"></a>
    </header><div class="offline-bar">Çevrimdışısınız: daha önce açılan ya da kaydedilen bilgiler gösteriliyor.</div><div class="toast" id="toast"></div>`);
  status().then((st) => {
    const a = $('#adminLink');
    a.textContent = st.admin ? 'Yönetici · çıkış' : 'Yönetici girişi';
    a.onclick = async (e) => {
      e.preventDefault();
      if (st.admin) { await api('/api/admin/logout', { method: 'POST' }); location.reload(); return; }
      const password = prompt('Yönetici şifresi');
      if (!password) return;
      try { await api('/api/admin/login', { method: 'POST', body: { password } }); location.reload(); }
      catch (err) { toast(err.message); }
    };
  });
}

let _status;
export const status = () => (_status ||= api('/api/status'));

// Ekip profili: her ekibin kendi tarayıcısında saklanır.
const PROFILE = 'stk.ekipProfili';
export const getProfile = () => { try { return JSON.parse(localStorage.getItem(PROFILE)) || {}; } catch { return {}; } };
export const saveProfile = (p) => localStorage.setItem(PROFILE, JSON.stringify(p));

// Kişisel belgeler: id + düzenleme anahtarı bu tarayıcıda tutulur.
const DOCS_KEY = 'stk.belgelerim';
export const myDocs = () => { try { return JSON.parse(localStorage.getItem(DOCS_KEY)) || []; } catch { return []; } };
export function rememberDoc(d) {
  const list = myDocs().filter((x) => x.id !== d.id);
  list.unshift({ id: d.id, key: d.key, title: d.title, parentId: d.parentId, doc: d.doc, createdAt: d.createdAt || new Date().toISOString() });
  localStorage.setItem(DOCS_KEY, JSON.stringify(list));
}
export function forgetDoc(id) { localStorage.setItem(DOCS_KEY, JSON.stringify(myDocs().filter((x) => x.id !== id))); }
export const docKey = (id) => myDocs().find((x) => x.id === id)?.key;
export const editLink = (id, key) => `${location.origin}/form.html?id=${id}#k=${encodeURIComponent(key)}`;

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 1400);
}

export async function copy(text, msg = 'Kopyalandı') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(msg);
}

export const trDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
export const trDateTime = (iso) => (iso ? new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '');

// Bir alan değerini düz metne çevirir (tablo → satırlar, sekmeyle ayrılmış; Excel/Word'e yapıştırılabilir)
export function valueText(field, v) {
  if (field.type === 'table') {
    const rows = (v || []).filter((r) => r.some((c) => c));
    return rows.length ? [field.columns, ...rows].map((r) => r.join('\t')).join('\n') : '';
  }
  return v ?? '';
}
