// Claude ile web araştırması: deprem olan il için ön-görev formunun metin alanlarını doldurur.
// ANTHROPIC_API_KEY tanımlı değilse bu adım atlanır.
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = process.env.RESEARCH_MODEL || 'claude-opus-5-5';

// Araştırılacak alanlar ve modele verilen kısa tarifleri
export const RESEARCH_FIELDS = {
  sonDurum: 'Depremden sonra yayımlanan resmî açıklamalar ve haberler: AFAD seviye/alarm açıklaması, can kaybı, yaralı, yıkılan/hasarlı bina, artçılar. Saatleriyle, kaynak adıyla. Henüz bilgi yoksa boş.',
  ulusalMudahale: 'AFAD ve ulusal müdahale: ilan edilen seviye, görevlendirilen ekipler, koordinasyon merkezi, toplanma/kabul noktası.',
  nufus: 'İl nüfusu (son ADNKS yılıyla) ve episantra yakın ilçelerin nüfusları.',
  yuzolcumu: 'İl yüzölçümü (km²).',
  rakim: 'Ortalama rakım ve il merkezi rakımı.',
  fayHatlari: 'Bölgedeki aktif faylar ve sismik durum (MTA, AFAD kaynakları).',
  arazi: 'Coğrafi yapı: dağ/ova/plato oranları, önemli yükseltiler, akarsular, barajlar.',
  kirsalKentsel: 'Kentsel/kırsal nüfus oranı, yerleşim dokusu.',
  arazOrtusu: 'Orman ve arazi örtüsü.',
  bolgeRiskleri: 'Taşkın, heyelan, orman yangını, kimyasal tesis (Seveso), maden gibi ikincil riskler.',
  iklim: 'İklim tipi; deprem tarihine denk gelen mevsimde tipik sıcaklık ve yağış.',
  yapiKarakteristigi: 'Bina stoku: TÜİK yapı izin istatistikleri, 1999/2007/2018 yönetmelik öncesi yapı oranı, kentsel dönüşüm, tipik kat sayısı ve yapı türü.',
  enYakinIller: 'Komşu iller ve il merkezine karayolu mesafeleri.',
  karayolu: 'Ankara, İstanbul, İzmir gibi büyük merkezlerden ulaşım güzergâhları; otoyol/devlet yolu numaraları, mesafe ve süre.',
  limanlar: 'Yakındaki limanlar (varsa).',
  demiryolu: 'Demiryolu ve YHT bağlantıları, istasyonlar.',
  kopruTunel: 'Güzergâhtaki kritik köprü, viyadük ve tüneller.',
  enerji: 'Elektrik dağıtım şirketi, santraller, doğalgaz dağıtım şirketi; deprem sonrası kesinti haberleri.',
  suKaynagi: 'İçme suyu kaynakları ve su idaresi; deprem sonrası kesinti haberleri.',
  kritikAltyapi: 'Diğer kritik altyapı: OSB ve büyük sanayi tesisleri, kimyasal depolama, barajlar.',
  kamuDuzeni: 'Kamu düzeni ve asayişe ilişkin bilinen riskler.',
  cezaevleri: 'İldeki ceza infaz kurumları ve türleri.',
  salgin: 'Salgın ve halk sağlığı riskleri.',
  hayvanHastalik: 'Bölgede bildirilmiş hayvan hastalıkları (şap vb.), son 1 yıl.',
  yayginHastalik: 'Bölgede yaygın hastalıklar, endemik durumlar.',
  hastaneler: 'Büyük kamu ve özel hastaneler, şehir hastanesi, yatak kapasiteleri.',
};

const SYSTEM = `Sen bir arama kurtarma (USAR) ekibi için INSARAG Vol III Annex B3 "Country / Affected Area Information" esaslı ön-görev bilgi paketini hazırlayan bir araştırmacısın.
Web araması yaparak verilen deprem ve il için istenen alanları doldur.
Kurallar:
- Türkçe yaz. Her alan kısa, maddeli, sayılı ve tarihli olsun (en fazla ~6 satır).
- Yalnızca bulduğun bilgiyi yaz; bulamadığın alanı boş string bırak. Tahmin üretme.
- Resmî kaynakları tercih et (AFAD, TÜİK, MTA, Valilik, Karayolları, DHMİ, Sağlık Bakanlığı), yoksa güvenilir haber kaynakları.
- Deprem sonrası durum için yalnızca deprem saatinden sonra yayımlanmış bilgiyi kullan.
- Yanıtının sonunda tek bir \`\`\`json kod bloğu ver; içinde istenen anahtarlar ve "kaynaklar": [{"baslik": "...", "url": "..."}] olsun. Kod bloğundan sonra başka bir şey yazma.`;

export function buildPrompt(q, il) {
  const keys = Object.entries(RESEARCH_FIELDS).map(([k, d]) => `- "${k}": ${d}`).join('\n');
  return `Deprem: ${q.date.split('-').reverse().join('.')} ${q.time} (TSİ), ${q.region}, ${q.magType} ${q.mag}, derinlik ${q.depth} km, episantr ${q.lat}, ${q.lon}. Kaynak: Kandilli Rasathanesi.
İl: ${il || 'belirlenemedi (bölge adından ve koordinattan ili sen bul)'}.

Doldurulacak JSON anahtarları:
${keys}`;
}

// Son metin bloğundan JSON'u çıkarır.
export function extractJson(text) {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  const candidates = fenced.length ? fenced.reverse() : [text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)];
  for (const c of candidates) {
    try { return JSON.parse(c); } catch { /* sonrakini dene */ }
  }
  throw new Error('Araştırma yanıtında JSON bulunamadı');
}

export function toResult(obj) {
  const values = {};
  for (const k of Object.keys(RESEARCH_FIELDS)) {
    const v = obj[k];
    const s = Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : '';
    if (s.trim()) values[k] = s.trim();
  }
  const sources = (Array.isArray(obj.kaynaklar) ? obj.kaynaklar : [])
    .filter((s) => s && /^https?:\/\//.test(s.url || ''))
    .slice(0, 30)
    .map((s) => ({ baslik: String(s.baslik || s.url).slice(0, 200), url: String(s.url) }));
  return { values, sources };
}

export const researchEnabled = () => !!process.env.ANTHROPIC_API_KEY;

export async function research(q, il, client = new Anthropic()) {
  const messages = [{ role: 'user', content: buildPrompt(q, il) }];
  let msg;
  for (let i = 0; i < 6; i++) {
    msg = await client.beta.messages.stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: SYSTEM,
      tools: [
        { type: 'web_search_20260318', name: 'web_search', max_uses: 15, user_location: { type: 'approximate', country: 'TR' } },
        { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 10 },
      ],
      messages,
    }).finalMessage();
    if (msg.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: msg.content }); // sunucu araçları devam etsin
  }
  if (msg.stop_reason === 'refusal') throw new Error('Araştırma modeli isteği reddetti');
  if (msg.stop_reason === 'max_tokens') throw new Error('Araştırma yanıtı uzunluk sınırına takıldı');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return toResult(extractJson(text));
}
