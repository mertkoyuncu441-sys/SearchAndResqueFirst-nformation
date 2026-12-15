// pdfmake ile doldurulmuş formdan PDF üretir (tarayıcıda; Roboto fontu Türkçe karakterleri destekler).
import { docSections, DOCS } from './schema.js';

export function buildDoc(form, images = {}) {
  const v = form.values || {};
  const doc = DOCS.find((d) => d.id === form.doc);
  const content = [
    { text: form.title || 'Ön-görev formu', style: 'title' },
    { text: `${v.ekipAdi || ''}  ·  ${doc ? doc.title : 'Arama Kurtarma Ön-Görev Bilgi Formu'} (INSARAG Vol III Annex B3 esaslı)`, style: 'sub' },
  ];
  for (const s of docSections(form.doc)) {
    content.push({ text: s.title, style: 'h2' });
    const simple = s.fields.filter((f) => f.type !== 'table');
    if (simple.length) {
      content.push({
        table: {
          widths: [150, '*'],
          body: simple.map((f) => {
            const val = f.type === 'date' && v[f.key] ? v[f.key].split('-').reverse().join('.') : v[f.key];
            return [{ text: f.label, style: 'k' }, { text: val || '—', color: val ? '#111' : '#aaa' }];
          }),
        },
        layout: 'lightHorizontalLines',
      });
    }
    for (const f of s.fields.filter((x) => x.type === 'table')) {
      const rows = (v[f.key] || []).filter((r) => r.some((c) => c));
      content.push({ text: f.label, style: 'k', margin: [0, 8, 0, 3] });
      content.push(rows.length ? {
        table: {
          headerRows: 1,
          widths: f.columns.map(() => '*'),
          body: [f.columns.map((c) => ({ text: c, style: 'th' })), ...rows.map((r) => f.columns.map((_, i) => ({ text: r[i] || '', fontSize: 8 })))],
        },
        layout: 'lightHorizontalLines',
      } : { text: '—', color: '#aaa' });
    }
    for (const g of (v.gorseller || []).filter((x) => x.bolum === s.id && images[x.src])) {
      content.push({ image: images[g.src], fit: [523, 300], margin: [0, 8, 0, 2], alignment: 'center' });
      content.push({ text: g.baslik || '', alignment: 'center', fontSize: 8, color: '#555' });
    }
  }
  return {
    pageSize: 'A4',
    pageMargins: [36, 40, 36, 40],
    content,
    footer: (page, pages) => ({ text: `${form.title || ''} · ${page}/${pages}`, alignment: 'center', fontSize: 8, color: '#888' }),
    defaultStyle: { fontSize: 9.5 },
    styles: {
      title: { fontSize: 18, bold: true, color: '#c2410c' },
      sub: { fontSize: 9, color: '#555', margin: [0, 2, 0, 10] },
      h2: { fontSize: 12.5, bold: true, margin: [0, 14, 0, 5], color: '#1d2433' },
      k: { bold: true, color: '#444' },
      th: { bold: true, fontSize: 8, color: '#444' },
    },
  };
}

async function toDataUrl(src) {
  const blob = await (await fetch(src)).blob();
  return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
}

export async function downloadPdf(form) {
  const ids = new Set(docSections(form.doc).map((s) => s.id));
  const images = {};
  for (const g of (form.values.gorseller || []).filter((x) => ids.has(x.bolum))) {
    try { images[g.src] = await toDataUrl(g.src); } catch { /* görsel okunamazsa atla */ }
  }
  const name = (form.title || 'form').replace(/[^\wçğıöşüÇĞİÖŞÜ.-]+/g, '_');
  window.pdfMake.createPdf(buildDoc(form, images)).download(`${name}.pdf`);
}
