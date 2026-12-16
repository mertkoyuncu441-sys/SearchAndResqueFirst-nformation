import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRss, placeTerms, relevant, collectNews, mergeNews } from './news.js';

const q = { id: '20261215114210', date: '2026-12-15', time: '11:42:10', lat: 39.0731, lon: 28.9905, region: 'NASA-SIMAV (KUTAHYA)' };
const rss = (items) => `<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;
const item = (t, d, extra = '') => `<item><title><![CDATA[${t}]]></title><link>https://ornek.tr/${encodeURIComponent(t)}</link><pubDate>${d}</pubDate>${extra}</item>`;

test('RSS ayrıştırma ve yer/deprem süzgeci', () => {
  const items = parseRss(rss([item('Kütahya&#39;da 5,1 büyüklüğünde deprem', 'Tue, 15 Dec 2026 09:00:00 GMT', '<source url="https://aa.com.tr">AA</source>')]));
  assert.equal(items[0].title, "Kütahya'da 5,1 büyüklüğünde deprem");
  assert.equal(items[0].source, 'AA');
  const terms = placeTerms('Kütahya', q.region);
  assert.deepEqual(terms.sort(), ['kutahya', 'simav']);
  assert.ok(relevant({ title: 'Simav\'da artçı sarsıntılar sürüyor', desc: '' }, terms));
  assert.ok(!relevant({ title: 'Kütahya\'da porselen festivali', desc: '' }, terms));
  assert.ok(!relevant({ title: 'NASA yeni uydu fırlattı, deprem araştırması', desc: '' }, terms));
});

test('akışlardan haber toplama: tarih, GDACS uzaklığı, Google başlığı', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    let body = rss([]);
    if (u.includes('news.google.com')) body = rss([item('AFAD: Kütahya Simav depreminde 3 bina hasar gördü - Hürriyet', 'Tue, 15 Dec 2026 10:30:00 GMT', '<source url="https://hurriyet.com.tr">Hürriyet</source>'),
      item('Kütahya depremi 2011 yıl dönümü', 'Mon, 14 Nov 2026 10:00:00 GMT', '<source url="x">X</source>')]);
    if (u.includes('trthaber')) body = rss([item('Kütahya\'da deprem: AFAD ekipleri bölgede', 'Tue, 15 Dec 2026 09:10:00 GMT'), item('Ankara\'da trafik', 'Tue, 15 Dec 2026 09:10:00 GMT')]);
    if (u.includes('gdacs')) body = rss([item('Green earthquake alert in Turkey', 'Tue, 15 Dec 2026 09:00:00 GMT', '<gdacs:eventtype>EQ</gdacs:eventtype><geo:Point><geo:lat>39.07</geo:lat><geo:long>29.0</geo:long></geo:Point>'),
      item('Orange earthquake alert in Iran', 'Tue, 15 Dec 2026 09:00:00 GMT', '<gdacs:eventtype>EQ</gdacs:eventtype><geo:lat>35.7</geo:lat><geo:long>51.4</geo:long>')]);
    if (u.includes('aa.com.tr')) return new Response('hata', { status: 503 });
    return new Response(body);
  };
  try {
    const { items, status } = await collectNews(q, 'Kütahya');
    const titles = items.map((x) => x.title);
    assert.ok(titles.includes('AFAD: Kütahya Simav depreminde 3 bina hasar gördü'));
    assert.ok(!titles.some((t) => t.includes('yıl dönümü')), 'deprem öncesi haber alınmamalı');
    assert.ok(titles.includes('Green earthquake alert in Turkey'));
    assert.ok(!titles.some((t) => t.includes('Iran')));
    assert.ok(!titles.some((t) => t.includes('trafik')));
    assert.match(status.aa, /hata/);
    const merged = mergeNews(items, items);
    assert.equal(merged.length, new Set(titles).size);
  } finally { globalThis.fetch = real; }
});

test('yol durumu haberleri ayrılır', async () => {
  const { isRoad } = await import('./news.js');
  assert.ok(isRoad({ title: 'Simav-Gediz karayolu heyelan nedeniyle ulaşıma kapandı', desc: '' }));
  assert.ok(isRoad({ title: 'Deprem sonrası köprüde hasar oluştu', desc: '' }));
  assert.ok(!isRoad({ title: 'AFAD ekipleri bölgede çalışıyor', desc: '' }));
});
