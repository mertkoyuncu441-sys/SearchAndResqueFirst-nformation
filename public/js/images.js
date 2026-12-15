// Görsel yükleme ve galeri yardımcıları.
import { api, esc } from './common.js';

// Dosyayı en fazla 1800 px'e küçültüp sunucuya yükler, { src } döndürür.
export async function uploadImage(file) {
  const img = await new Promise((ok, err) => {
    const i = new Image();
    i.onload = () => ok(i); i.onerror = err;
    i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return api('/api/upload', { method: 'POST', body: { name: file.name, dataUrl: c.toDataURL('image/jpeg', 0.85) } });
}

export function pickImage() {
  return new Promise((ok) => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    inp.onchange = () => ok(inp.files[0] || null);
    inp.click();
  });
}

// Galeri: gorseller dizisinden ilgili bölümün görselleri. editable ise sil/ekle düğmeleri.
export function galleryHtml(list, bolum, { editable = false } = {}) {
  const items = (list || []).map((g, i) => ({ ...g, i })).filter((g) => !bolum || g.bolum === bolum);
  if (!items.length && !editable) return '';
  return `<div class="gallery">${items.map((g) => `
    <figure><a href="${esc(g.src)}" target="_blank"><img src="${esc(g.src)}" alt="${esc(g.baslik)}" loading="lazy"></a>
      <figcaption>${editable ? `<input data-gcap="${g.i}" value="${esc(g.baslik)}">` : esc(g.baslik)}</figcaption>
      ${editable ? `<button type="button" class="small" data-gdel="${g.i}">Görseli kaldır</button>` : ''}
    </figure>`).join('')}
    ${editable ? `<button type="button" class="addimg" data-gadd="${esc(bolum || '')}">+ Görsel ekle</button>` : ''}</div>`;
}

// Galeri olaylarını bağlar. owner.gorseller değiştirilir, sonra onChange çağrılır.
export function bindGallery(root, owner, onChange, rerender) {
  root.addEventListener('input', (e) => {
    const i = e.target.dataset.gcap;
    if (i != null) { owner.gorseller[i].baslik = e.target.value; onChange(); }
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.gdel != null) {
      owner.gorseller.splice(Number(b.dataset.gdel), 1);
      onChange(); rerender();
    }
    if (b.dataset.gadd != null) {
      const file = await pickImage();
      if (!file) return;
      b.textContent = 'Yükleniyor…';
      const { src } = await uploadImage(file);
      (owner.gorseller ||= []).push({ bolum: b.dataset.gadd, baslik: file.name.replace(/\.[^.]+$/, ''), src });
      onChange(); rerender();
    }
  });
}
