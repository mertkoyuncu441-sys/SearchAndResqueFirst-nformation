// Şemadan dinamik form üretir. form.html ve ekip.html kullanır.
import { esc, copy, valueText } from './common.js';
import { galleryHtml, bindGallery } from './images.js';

export function renderForm(root, sections, values, onChange, { images = true } = {}) {
  values.gorseller ||= [];
  root.innerHTML = sections.map((s) => `
    <section class="card section" id="s-${s.id}">
      <header><h2>${esc(s.title)}</h2>
        ${s.insarag ? `<span class="muted">INSARAG B3 · ${s.insarag}</span>` : ''}
        <span class="grow"></span>
        <button type="button" class="small" data-copy-section="${s.id}">Bölümü kopyala</button>
      </header>
      ${s.fields.map((f) => fieldHtml(f, values[f.key])).join('')}
      ${images ? `<div class="field wide"><label>Görseller</label><div id="g-${s.id}">${galleryHtml(values.gorseller, s.id, { editable: true })}</div></div>` : ''}
    </section>`).join('');
  if (images) {
    bindGallery(root, values, () => onChange?.(), () => sections.forEach((s) => {
      root.querySelector(`#g-${s.id}`).innerHTML = galleryHtml(values.gorseller, s.id, { editable: true });
    }));
  }

  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.gcap != null) return;
    if (el.dataset.key) values[el.dataset.key] = el.value;
    if (el.dataset.tkey) {
      const t = values[el.dataset.tkey] ||= [];
      (t[el.dataset.r] ||= [])[el.dataset.c] = el.value;
    }
    onChange?.();
  });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const field = sections.flatMap((s) => s.fields).find((f) => f.key === (b.dataset.copy || b.dataset.add || b.dataset.del));
    if (b.dataset.copy) copy(valueText(field, values[field.key]));
    if (b.dataset.copySection) {
      const s = sections.find((x) => x.id === b.dataset.copySection);
      copy(s.fields.map((f) => `${f.label}:\n${valueText(f, values[f.key])}`).join('\n\n'), 'Bölüm kopyalandı');
    }
    if (b.dataset.add) {
      (values[field.key] ||= []).push(field.columns.map(() => ''));
      rerenderTable(root, field, values);
      onChange?.();
    }
    if (b.dataset.del) {
      values[field.key].splice(Number(b.dataset.r), 1);
      rerenderTable(root, field, values);
      onChange?.();
    }
  });
}

function fieldHtml(f, v) {
  const lbl = `<label for="f-${f.key}">${esc(f.label)}${f.insarag ? `<small>B3 madde ${f.insarag}</small>` : ''}</label>`;
  const copyBtn = `<button type="button" class="small" data-copy="${f.key}" title="Kopyala">Kopyala</button>`;
  if (f.type === 'table') {
    return `<div class="field wide"><div class="row">${lbl}<span class="grow"></span>${copyBtn}</div>
      <div id="t-${f.key}">${tableHtml(f, v)}</div></div>`;
  }
  const input = f.type === 'textarea'
    ? `<textarea id="f-${f.key}" data-key="${f.key}" rows="${Math.min(10, Math.max(3, String(v || '').split('\n').length + 1))}">${esc(v)}</textarea>`
    : `<input id="f-${f.key}" data-key="${f.key}" type="${f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text'}" value="${esc(v)}">`;
  return `<div class="field">${lbl}${input}${copyBtn}</div>`;
}

function tableHtml(f, rows = []) {
  return `<div style="overflow-x:auto"><table class="tbl"><thead><tr>${f.columns.map((c) => `<th>${esc(c)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${rows.map((r, ri) => `<tr>${f.columns.map((_, ci) =>
      `<td><input data-tkey="${f.key}" data-r="${ri}" data-c="${ci}" value="${esc(r[ci])}"></td>`).join('')}
      <td><button type="button" class="small" data-del="${f.key}" data-r="${ri}" title="Satırı sil">✕</button></td></tr>`).join('')}</tbody></table></div>
    <button type="button" class="small" data-add="${f.key}">+ Satır ekle</button>`;
}

function rerenderTable(root, f, values) {
  root.querySelector(`#t-${f.key}`).innerHTML = tableHtml(f, values[f.key]);
}
