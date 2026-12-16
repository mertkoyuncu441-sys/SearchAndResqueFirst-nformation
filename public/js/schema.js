// Ön-görev (pre-deployment) bilgi formu şeması.
// Bölümler INSARAG Guidelines Vol III, Annex B3 "Country Information / Affected Area
// Information Template" sırasını izler; ekip bölümleri GEA Kütahya örnek belgesinden alındı.
// Hem sunucu (ön-doldurma) hem tarayıcı (form, PDF) bu dosyayı kullanır.

export const SCHEMA = [
  {
    id: 'afet', title: '1. Afet Bilgisi', insarag: '1–6',
    fields: [
      { key: 'afetTuru', label: 'Afet türü', insarag: 1 },
      { key: 'etkilenenBolge', label: 'Etkilenen bölge', insarag: 2 },
      { key: 'tarih', label: 'Tarih', type: 'date', insarag: 3 },
      { key: 'yerelSaat', label: 'Yerel saat', type: 'time', insarag: 4 },
      { key: 'buyukluk', label: 'Büyüklük / ölçek', insarag: 5 },
      { key: 'derinlik', label: 'Derinlik' },
      { key: 'koordinat', label: 'Episantr koordinatı' },
      { key: 'ussUzaklik', label: 'Ekip üssüne uzaklık' },
      { key: 'ilkRaporlar', label: 'İlk raporlar / ne biliyoruz?', type: 'textarea', insarag: 6 },
      { key: 'afadDeprem', label: 'AFAD resmî deprem bilgisi', type: 'textarea' },
      { key: 'afadSeviye', label: 'AFAD seviyesi / açıklaması' },
      { key: 'ekipDurumu', label: 'Ekip durumu (ör. bölgeye hareket edecek)' },
      { key: 'sonDurum', label: 'Son durum (açıklamalar, kayıplar, hasar)', type: 'textarea' },
    ],
  },
  {
    id: 'guvenlik', title: '2. Emniyet ve Güvenlik', insarag: '7–8',
    fields: [
      { key: 'emniyet', label: 'Emniyet (safety) konuları', type: 'textarea', insarag: 7 },
      { key: 'guvenlikDurumu', label: 'Güvenlik durumu', type: 'textarea', insarag: 8 },
      { key: 'kamuDuzeni', label: 'Kamu düzeni ve asayiş riskleri', type: 'textarea' },
      { key: 'cezaevleri', label: 'Ceza infaz kurumları', type: 'textarea' },
      { key: 'toplanmaAlanlari', label: 'Toplanma alanları', type: 'textarea' },
      { key: 'ikincilRiskler', label: 'İkincil afet kaynaklı riskler', type: 'textarea' },
    ],
  },
  {
    id: 'ulke', title: '3. Ülke Bilgisi', insarag: '9–21',
    fields: [
      { key: 'ulke', label: 'Ülke', insarag: 9 },
      { key: 'baskent', label: 'Başkent', insarag: 10 },
      { key: 'dil', label: 'Dil(ler)', insarag: 11 },
      { key: 'yonetim', label: 'Yönetim', insarag: 12 },
      { key: 'din', label: 'Din(ler)', insarag: 13 },
      { key: 'kultur', label: 'Kültürel hususlar', type: 'textarea', insarag: 14 },
      { key: 'girisSartlari', label: 'Giriş şartları', insarag: 15 },
      { key: 'saatDilimi', label: 'Saat dilimi', insarag: 16 },
      { key: 'paraBirimi', label: 'Para birimi', insarag: 17 },
      { key: 'trafikYonu', label: 'Trafik yönü', insarag: 18 },
      { key: 'telefonKodu', label: 'Telefon kodu / acil hat', insarag: 19 },
      { key: 'ulkeNufus', label: 'Ülke nüfusu', insarag: 20 },
      { key: 'demografi', label: 'Demografi', type: 'textarea', insarag: 21 },
    ],
  },
  {
    id: 'bolge', title: '4. Etkilenen Bölge', insarag: '22–37',
    fields: [
      { key: 'nufus', label: 'Nüfus' },
      { key: 'yuzolcumu', label: 'Yüzölçümü', insarag: 26 },
      { key: 'rakim', label: 'Rakım' },
      { key: 'fayHatlari', label: 'Fay hatları / sismik durum', type: 'textarea' },
      { key: 'onemliDepremler', label: 'Önemli (geçmiş) depremler', type: 'textarea' },
      { key: 'arazi', label: 'Arazi / coğrafi yapı', type: 'textarea', insarag: 22 },
      { key: 'kirsalKentsel', label: 'Kırsal / kentsel', type: 'textarea', insarag: 24 },
      { key: 'arazOrtusu', label: 'Arazi örtüsü (orman vb.)', insarag: 23 },
      { key: 'bolgeRiskleri', label: 'Bölgesel riskler (taşkın, yangın…)', type: 'textarea' },
      { key: 'iklim', label: 'İklim', type: 'textarea', insarag: 27 },
      { key: 'havaTahmini', label: 'Hava tahmini', type: 'textarea', insarag: 28 },
      { key: 'yapiKarakteristigi', label: 'Baskın yapı karakteristiği', type: 'textarea', insarag: 25 },
    ],
  },
  {
    id: 'ulasim', title: '5. Ulaşım ve Kritik Altyapı', insarag: '29–35',
    fields: [
      { key: 'enYakinIller', label: 'En yakın iller / uzaklıklar', type: 'textarea' },
      { key: 'karayolu', label: 'Karayolu güzergâhları', type: 'textarea', insarag: 31 },
      { key: 'havaalani', label: 'Havaalanları', type: 'textarea', insarag: 29 },
      { key: 'limanlar', label: 'Limanlar', insarag: 30 },
      { key: 'demiryolu', label: 'Demiryolu', insarag: 32 },
      { key: 'kopruTunel', label: 'Köprü / tünel / viyadük', type: 'textarea', insarag: 33 },
      { key: 'enerji', label: 'Enerji / elektrik', type: 'textarea', insarag: 34 },
      { key: 'suKaynagi', label: 'Su şebekesi', insarag: 35 },
      { key: 'kritikAltyapi', label: 'Diğer kritik altyapı', type: 'textarea' },
    ],
  },
  {
    id: 'saglik', title: '6. Sağlık', insarag: '36–38',
    fields: [
      { key: 'asi', label: 'Aşılama / sağlık gereklilikleri', type: 'textarea', insarag: 36 },
      { key: 'suKalitesi', label: 'Su kalitesi', insarag: 37 },
      { key: 'salgin', label: 'Salgın riski', type: 'textarea' },
      { key: 'hayvanHastalik', label: 'Hayvan hastalıkları riski' },
      { key: 'yayginHastalik', label: 'Yaygın hastalıklar', type: 'textarea', insarag: 38 },
      { key: 'hastaneler', label: 'Kamu ve özel hastaneler', type: 'textarea' },
    ],
  },
  {
    id: 'mudahale', title: '7. Müdahale', insarag: '39–44',
    fields: [
      { key: 'ulusalMudahale', label: 'Ulusal müdahale (AFAD seviyesi vb.)', type: 'textarea', insarag: 39 },
      { key: 'uluslararasiMudahale', label: 'Uluslararası müdahale', type: 'textarea', insarag: 40 },
      { key: 'koordinasyon', label: 'Koordinasyon (AFAD / UCC / LEMA)', type: 'textarea', insarag: 41 },
      { key: 'ekipGorevi', label: 'Ekibin görev tanımı / yetkisi', type: 'textarea', insarag: 44 },
    ],
  },
  {
    id: 'ekip', title: '8. Ekip ve İntikal', team: true,
    fields: [
      { key: 'ekipAdi', label: 'Ekip adı' },
      { key: 'ekipUssu', label: 'Ekip üssü (şehir)' },
      { key: 'ekipYapisi', label: 'Ekip yapısı', type: 'textarea' },
      {
        key: 'araclar', label: 'Araç listesi ve intikal sırası', type: 'table',
        columns: ['Sıra', 'Plaka', 'Marka', 'Tip', 'Model yılı', 'Cins', 'Renk', 'Kullanım amacı', 'Sürücü', 'İletişim sorumlusu', 'Kapasite'],
      },
      {
        key: 'oturmaPlani', label: 'Araç oturma planı', type: 'table',
        columns: ['Ad Soyad', 'Araçtaki görevi', 'Oturma sırası', 'Araç plakası', 'İntikal sırası'],
      },
      { key: 'ulasimPlani', label: 'Ulaşım planı (güzergâh, mola)', type: 'textarea' },
    ],
  },
  {
    id: 'haberlesme', title: '9. Haberleşme Ağı', team: true,
    fields: [
      {
        key: 'telsizler', label: 'Telsiz dağılımı', type: 'table',
        columns: ['Telsiz', 'Telsiz no', 'Sorumlu', 'Görevi'],
      },
      { key: 'frekanslar', label: 'Frekanslar / kanal planı', type: 'textarea' },
    ],
  },
  {
    id: 'tahliye', title: '10. Tahliye ve Ana Kamp', team: true,
    fields: [
      { key: 'gorevSirasindaTahliye', label: 'Görev sırasında tahliye', type: 'textarea' },
      { key: 'gorevSonuTahliye', label: 'Görev sonunda (post-mission) tahliye', type: 'textarea' },
      { key: 'anaKamp', label: 'Ana kamp planı', type: 'textarea' },
    ],
  },
  {
    id: 'diger', title: '11. Diğer', insarag: '45–46',
    fields: [
      { key: 'digerBilgi', label: 'Diğer bilgiler', type: 'textarea', insarag: 45 },
      { key: 'kaynaklar', label: 'Kaynaklar', type: 'textarea' },
      { key: 'dolduran', label: 'Formu dolduran (ad, görev)', insarag: 46 },
      { key: 'doldurmaTarihi', label: 'Doldurma tarihi', type: 'date', insarag: 46 },
    ],
  },
];

export const TEAM_KEYS = SCHEMA.filter((s) => s.team).flatMap((s) => s.fields.map((f) => f.key));
export const ALL_FIELDS = SCHEMA.flatMap((s) => s.fields);

// Türkiye için sabit ülke bilgileri (Annex B3, madde 9–21).
export const TURKIYE = {
  ulke: 'Türkiye Cumhuriyeti',
  baskent: 'Ankara',
  dil: 'Türkçe (resmî)',
  yonetim: 'Cumhurbaşkanlığı hükümet sistemi; 81 il, valilikler',
  din: 'Çoğunluk Müslüman',
  girisSartlari: 'Yurt içi görev: kimlik ve görev belgesi',
  saatDilimi: 'UTC+3 (TRT, yaz saati uygulaması yok)',
  paraBirimi: 'Türk lirası (TRY)',
  trafikYonu: 'Sağdan',
  telefonKodu: '+90 / Acil: 112',
};

// Deprem sayfasında kişinin seçebileceği belgeler. Her belge, şemadaki bölümlerin bir alt kümesidir.
export const DOCS = [
  { id: 'tam', title: 'Tam ön-görev bilgi paketi', icon: '📘', who: 'Ekip lideri, planlama',
    desc: 'INSARAG Annex B3 formunun tamamı ve ekip bölümleri.', sections: SCHEMA.map((s) => s.id) },
  { id: 'bolge', title: 'Bölge bilgi notu', icon: '🗺️', who: 'Tüm ekip',
    desc: 'Afet, ülke ve etkilenen bölge bilgileri; haritalar.', sections: ['afet', 'ulke', 'bolge', 'diger'] },
  { id: 'intikal', title: 'İntikal ve ulaşım planı', icon: '🚐', who: 'Lojistik, sürücüler',
    desc: 'Güzergâhlar, kritik altyapı, araç listesi ve oturma planı.', sections: ['afet', 'ulasim', 'ekip', 'diger'] },
  { id: 'guvenlik', title: 'Güvenlik ve tahliye planı', icon: '🛡️', who: 'Güvenlik sorumlusu',
    desc: 'Emniyet, asayiş, toplanma alanları, tahliye ve ana kamp.', sections: ['afet', 'guvenlik', 'tahliye', 'diger'] },
  { id: 'medikal', title: 'Medikal brifing', icon: '🩺', who: 'Medikal ekip',
    desc: 'Sağlık riskleri, su kalitesi, hastaneler.', sections: ['afet', 'saglik', 'diger'] },
  { id: 'haberlesme', title: 'Haberleşme planı', icon: '📻', who: 'Haberleşme, yönetim',
    desc: 'Telsiz dağılımı, frekanslar, koordinasyon.', sections: ['afet', 'haberlesme', 'mudahale', 'diger'] },
];

export const docSections = (docId) => {
  const d = DOCS.find((x) => x.id === docId);
  return d ? SCHEMA.filter((s) => d.sections.includes(s.id)) : SCHEMA;
};
