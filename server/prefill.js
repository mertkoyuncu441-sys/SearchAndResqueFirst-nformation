// Bir depremden (Kandilli kaydı) formu otomatik ön-doldurur.
import { SCHEMA, TEAM_KEYS, TURKIYE } from '../public/js/schema.js';
import { findProvince, distanceKm } from './kandilli.js';

const fmt = (n, d = 1) => (n == null ? '-' : n.toFixed(d).replace('.', ','));

export function emptyValues() {
  const v = {};
  for (const s of SCHEMA) for (const f of s.fields) v[f.key] = f.type === 'table' ? [] : '';
  return v;
}

export function teamValues(ekip) {
  const v = {};
  for (const k of TEAM_KEYS) if (ekip[k] != null) v[k] = structuredClone(ekip[k]);
  return v;
}

export function provinceValues(il) {
  return il ? { ...il.bilgi } : {};
}

// Ekibin kendi profili (tarayıcıdan gelir) belgeye işlenir. Görsellerden yalnızca sunucuya yüklenmiş olanlar alınır.
export function applyTeam(values, ekip, quake) {
  Object.assign(values, teamValues(ekip));
  const imgs = (Array.isArray(ekip.gorseller) ? ekip.gorseller : [])
    .filter((g) => typeof g?.src === 'string' && g.src.startsWith('/uploads/'))
    .map((g) => ({ bolum: String(g.bolum || 'ekip'), baslik: String(g.baslik || ''), src: g.src }));
  values.gorseller = [...(values.gorseller || []), ...imgs];
  const b = ekip.ussKonum;
  if (quake && b && Number.isFinite(b.lat) && Number.isFinite(b.lon)) {
    values.ussUzaklik = `${Math.round(distanceKm(b, quake))} km kuş uçuşu (${ekip.ekipUssu || 'ekip üssü'})`;
  }
  if (ekip.ekipAdi && values.ilkRaporlar) values.ilkRaporlar = values.ilkRaporlar.replace('• Ekip durumu:', `• ${ekip.ekipAdi} durumu:`);
  return values;
}

export function blankForm({ ekip = {}, il, title }) {
  return {
    title: title || (il ? `${il.ad} ön-görev formu` : 'Yeni ön-görev formu'),
    source: 'manuel',
    il: il?.ad || null,
    values: {
      ...emptyValues(), ...TURKIYE, ...provinceValues(il), ...teamValues(ekip), doldurmaTarihi: today(),
      gorseller: [...(il?.gorseller || []), ...(ekip.gorseller || [])].map((g) => ({ ...g })),
    },
  };
}

function today() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
}

// Her depremde geçerli standart uyarılar (WHO deprem sonrası halk sağlığı rehberleri ve INSARAG güvenlik ilkeleri esas alınmıştır).
// İl bilgisi ya da otomatik araştırma daha özel bilgi getirirse bu metinlerin yerine geçmez, yanına eklenir.
export const STANDART = {
  kamuDuzeni: [
    'Panik ve kitlesel kaçış: izdiham, kavga ve yaralanma riski.',
    'Yağma ve hırsızlık girişimleri: boşalan konut ve iş yerleri.',
    'Trafik kaosu: acil geçiş hakkı olan araçların yollarda engellenmesi.',
    'Yardım dağıtım noktalarında kalabalık ve gerginlik.',
    'Enkaz başında yakınların çalışma alanına girmesi; alan güvenliği kolluk ile sağlanmalı.',
  ].join('\n'),
  salgin: [
    'İlk 72 saatten sonra altyapı hasarı ve toplu barınma nedeniyle salgın riski artar (ishal, solunum yolu enfeksiyonları, deri hastalıkları).',
    'Tetanoz: yaralanmalarda aşı durumu sorgulanmalı.',
    'Cenazelerin hızlı ve uygun koşullarda defni halk sağlığı açısından önemlidir; ekip kişisel koruyucu kullanmalı.',
  ].join('\n'),
  suKalitesi: 'Şebeke suyu ilk andan itibaren güvenilir kabul edilmemeli; ekip kendi içme suyunu getirmeli ya da arıtmalı.',
  yayginHastalik: 'Ekip üyeleri kronik hastalıklar açısından izlenmeli; soğuk havada hipotermi, sıcak havada sıvı kaybı riski.',
  asi: 'Ekip üyelerinin tetanoz ve hepatit B aşıları güncel olmalı.',
  emniyet: [
    'Artçı depremler: çalışma öncesi toplanma alanı ve tahliye işareti (düdük) belirlenmeli.',
    'Hasarlı yapılarda ikincil çökme, gaz kaçağı ve elektrik riski; yapısal değerlendirme yapılmadan girilmemeli.',
  ].join('\n'),
  kritikAltyapi: [
    'Emniyet, jandarma, itfaiye ve sağlık binalarının hasar görme ihtimali.',
    'Sanayi tesislerinde kimyasal sızıntı ve patlama riski.',
    'Elektrik, su ve doğalgaz kesintisi olasılığı.',
  ].join('\n'),
};

export function quakeForm(q, { ekip = {}, iller, history = [] }) {
  const il = findProvince(q.region, iller);
  const base = ekip.ussKonum;
  const dist = base ? distanceKm(base, q) : null;
  const magText = Object.entries(q.mags).filter(([, v]) => v != null).map(([k, v]) => `${k} ${fmt(v)}`).join(', ');

  // Episantra 100 km içinde, kayıtlı geçmişteki M4+ depremler
  const nearby = history
    .filter((h) => h.id !== q.id && h.mag >= 4 && distanceKm(h, q) <= 100)
    .slice(0, 10)
    .map((h) => `${h.date} ${h.time.slice(0, 5)} ${h.region}: ${h.magType} ${fmt(h.mag)}, ${fmt(h.depth)} km`);

  const onemli = [il?.bilgi?.onemliDepremler, nearby.length ? `Kandilli listesinde son dönem yakın depremler:\n${nearby.join('\n')}` : '']
    .filter(Boolean).join('\n\n');

  const values = {
    ...blankForm({ ekip, il }).values,
    afetTuru: 'Deprem',
    etkilenenBolge: il && !q.region.includes('(') ? `${q.region} (${il.ad})` : q.region,
    tarih: q.date,
    yerelSaat: q.time.slice(0, 5),
    buyukluk: `${q.magType} ${fmt(q.mag)} (${magText})`,
    derinlik: `${fmt(q.depth)} km`,
    koordinat: `${q.lat.toFixed(4)} K, ${q.lon.toFixed(4)} D`,
    ussUzaklik: dist != null ? `${Math.round(dist)} km kuş uçuşu (${ekip.ekipUssu || 'ekip üssü'})` : '',
    ilkRaporlar:
      `• ${q.date.split('-').reverse().join('.')} saat ${q.time.slice(0, 5)} (TSİ), ${q.region} merkezli, ${q.magType} ${fmt(q.mag)} büyüklüğünde, ${fmt(q.depth)} km derinlikte deprem (Kandilli Rasathanesi, ${q.quality || 'ilksel çözüm'}).`,
    onemliDepremler: onemli,
    ikincilRiskler: 'Artçı depremler bekleniyor.',
  };
  // Standart uyarılar: alan boşsa doğrudan, doluysa sonuna eklenir
  const auto = {};
  for (const [k, t] of Object.entries(STANDART)) {
    if (values[k]) values[k] = `${values[k]}\n${t}`;
    else { values[k] = t; auto[k] = 'standart'; }
  }
  return {
    title: `${il ? il.ad : q.region} depremi ${fmt(q.mag)} – ${q.date.split('-').reverse().join('.')}`,
    source: 'kandilli',
    il: il?.ad || null,
    quake: q,
    values,
    auto,
  };
}
