import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWeather } from './enrich/weather.js';
import { formatHistory } from './enrich/history.js';
import { formatOsm, overpassQuery } from './enrich/osm.js';
import { extractJson, toResult, research, buildPrompt } from './enrich/research.js';

const q = { date: '2026-12-15', time: '11:42:10', lat: 39.0731, lon: 28.9905, depth: 9.8, mag: 5.1, magType: 'Mw', region: 'NASA-SIMAV (KUTAHYA)' };

test('hava tahmini metne çevrilir ve don uyarısı eklenir', () => {
  const t = formatWeather({
    current: { time: '2026-12-15T12:00', temperature_2m: 3.4, apparent_temperature: 0.1, relative_humidity_2m: 80, weather_code: 71, wind_speed_10m: 12.3 },
    daily: { time: ['2026-12-15', '2026-12-16'], weather_code: [71, 3], temperature_2m_min: [-4.2, -1], temperature_2m_max: [4, 6.5], precipitation_sum: [3.1, 0], wind_speed_10m_max: [20, 15] },
  });
  assert.match(t, /Hafif kar, 3,4 °C/);
  assert.match(t, /15\.12\.2026: Hafif kar, -4,2 \/ 4 °C/);
  assert.match(t, /Uyarı: gece sıcaklığı -4,2/);
});

test('USGS listesi bu depremi dışlar', () => {
  const t = formatHistory({ features: [
    { properties: { mag: 5.1, place: 'self', time: Date.parse('2026-12-15T08:42:12Z') }, geometry: { coordinates: [0, 0, 10] } },
    { properties: { mag: 7.2, place: 'Gediz, Turkey', time: Date.parse('1970-03-28T21:02:00Z') }, geometry: { coordinates: [0, 0, 18] } },
    { properties: { mag: 5.8, place: 'Simav, Turkey', time: Date.parse('2011-05-19T20:15:00Z') }, geometry: { coordinates: [0, 0, 9] } },
  ] }, q);
  assert.doesNotMatch(t, /self/);
  assert.match(t, /M7,2, 18 km derinlik \(Gediz, Turkey\)/);
  assert.ok(t.indexOf('2011') < t.indexOf('1970'), 'yeniden eskiye sıralı');
});

test('OSM sonuçları mesafeye göre sıralanıp alanlara dağıtılır', () => {
  assert.match(overpassQuery(q), /amenity"="hospital"\]\(around:30000,39.0731,28.9905\)/);
  const v = formatOsm({ elements: [
    { type: 'node', lat: 39.08, lon: 29.0, tags: { amenity: 'hospital', name: 'Simav Devlet Hastanesi', emergency: 'yes' } },
    { type: 'way', center: { lat: 39.42, lon: 29.98 }, tags: { amenity: 'hospital', name: 'Kütahya Şehir Hastanesi' } },
    { type: 'node', lat: 39.11, lon: 30.13, tags: { aeroway: 'aerodrome', iata: 'KZR', name: 'Zafer Havalimanı' } },
    { type: 'node', lat: 39.07, lon: 28.99, tags: { emergency: 'assembly_point', name: 'Cumhuriyet Parkı' } },
  ] }, q);
  assert.match(v.hastaneler, /2 hastane/);
  assert.ok(v.hastaneler.indexOf('Simav') < v.hastaneler.indexOf('Şehir'));
  assert.match(v.havaalani, /Zafer Havalimanı \(KZR\)/);
  assert.match(v.toplanmaAlanlari, /Cumhuriyet Parkı – 0 km/);
});

test('araştırma yanıtından JSON ve kaynaklar ayıklanır', () => {
  const r = toResult(extractJson('Metin...\n```json\n{"nufus":"580.701 (2024)","iklim":"","kaynaklar":[{"baslik":"TÜİK","url":"https://data.tuik.gov.tr"},{"baslik":"bozuk","url":"javascript:x"}]}\n```'));
  assert.deepEqual(r.values, { nufus: '580.701 (2024)' });
  assert.equal(r.sources.length, 1);
});

test('araştırma pause_turn sonrası devam eder ve istek doğru kurulur', async () => {
  const calls = [];
  const replies = [
    { stop_reason: 'pause_turn', content: [{ type: 'text', text: 'aranıyor' }] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: '```json\n{"rakim":"970 m","kaynaklar":[]}\n```' }] },
  ];
  const fake = { beta: { messages: { stream: (p) => { calls.push(structuredClone(p)); const r = replies.shift(); return { finalMessage: async () => r }; } } } };
  const r = await research(q, 'Kütahya', fake);
  assert.equal(r.values.rakim, '970 m');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].model, 'claude-opus-5-5');
  assert.equal(calls[0].tools[0].type, 'web_search_20260318');
  assert.equal(calls[1].messages.at(-1).role, 'assistant');
  assert.match(buildPrompt(q, 'Kütahya'), /"yapiKarakteristigi"/);
});

import { parseWikidata, splitSections, sectionsToValues, sparql } from './enrich/wiki.js';

test('Vikiveri: en güncel nüfus, yüzölçümü ve komşu iller', () => {
  assert.match(sparql('Kütahya'), /"Kütahya ili"@tr/);
  const b = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const r = parseWikidata({ results: { bindings: [
    b({ pop: '578640', popDate: '2023-12-31T00:00:00Z', area: '11634', article: 'https://tr.wikipedia.org/wiki/K%C3%BCtahya_ili', nLabel: 'Eskişehir ili', nCoord: 'Point(30.52 39.78)' }),
    b({ pop: '580701', popDate: '2024-12-31T00:00:00Z', area: '11634', nLabel: 'Uşak ili', nCoord: 'Point(29.40 38.68)' }),
  ] } }, q);
  assert.equal(r.values.nufus, '580.701 (2024)');
  assert.equal(r.values.yuzolcumu, '11.634 km²');
  assert.match(r.values.enYakinIller, /Uşak: \d+ km\n• Eskişehir/);
  assert.equal(r.article, 'https://tr.wikipedia.org/wiki/K%C3%BCtahya_ili');
});

test('Vikipedi bölümleri form alanlarına eşlenir', () => {
  const text = 'Kütahya ili, Ege Bölgesi\'nde bir ildir.\n\n== Coğrafya ==\nDağlık bir ildir.\n\n=== İklim ===\nKarasal iklim.\n\n== Ulaşım ==\nD650 karayolu geçer.\n\n== Kaynakça ==\nx';
  const v = sectionsToValues(splitSections(text), 'Kütahya ili');
  assert.match(v.arazi, /^Coğrafya: Dağlık/);
  assert.match(v.iklim, /Karasal/);
  assert.match(v.karayolu, /D650/);
  assert.match(v.digerBilgi, /Ege Bölgesi/);
  assert.ok(!Object.values(v).some((t) => t.includes('Kaynakça')));
});

test('OSM: istasyon, santral ve OSB', () => {
  const v = formatOsm({ elements: [
    { type: 'node', lat: 39.2, lon: 29.1, tags: { railway: 'station', name: 'Simav Garı' } },
    { type: 'way', center: { lat: 39.1, lon: 29.0 }, tags: { power: 'plant', name: 'Simav JES', 'plant:source': 'geothermal' } },
    { type: 'way', center: { lat: 39.1, lon: 29.1 }, tags: { landuse: 'industrial', name: 'Simav OSB' } },
  ] }, q);
  assert.match(v.demiryolu, /Simav Garı/);
  assert.match(v.enerji, /Simav JES \(geothermal\)/);
  assert.match(v.kritikAltyapi, /Sanayi bölgeleri.*Simav OSB/);
});

test('yapı stoku metni il adını normalleştirerek bulur', async () => {
  const { yapiText } = await import('./enrich/yapistoku.js');
  const data = { kaynak: 'TÜİK BKNA 2021', url: 'https://data.tuik.gov.tr', iller: { 'Kütahya': ['2001 öncesi binalarda yaşayan hanehalkı: %60'] }, turkiye: ['%52,6'] };
  const t = yapiText('KUTAHYA', data);
  assert.match(t, /2001 öncesi/);
  assert.match(t, /Türkiye geneli/);
  assert.equal(yapiText('Bilinmeyen', data), null);
});

test('AFAD kaydı Kandilli depremiyle eşleşir (UTC saat, yakınlık)', async () => {
  const { pickEvent, formatAfad } = await import('./enrich/afad.js');
  const q = { date: '2026-12-15', time: '11:42:10', lat: 39.0731, lon: 28.9905, mag: 5.1, magType: 'Mw', region: 'NASA-SIMAV (KUTAHYA)' };
  const list = [
    { eventID: '700001', date: '2026-12-15T08:42:20', latitude: '39.08', longitude: '29.01', depth: '7.2', type: 'Mw', magnitude: '4.8', location: 'Simav (Kütahya)', province: 'Kütahya', district: 'Simav' },
    { eventID: '700002', date: '2026-12-15T08:42:15', latitude: '36.0', longitude: '28.0', depth: '10', type: 'ML', magnitude: '3.0', location: 'Akdeniz' },
    { eventID: '700003', date: '2026-12-15T09:30:00', latitude: '39.07', longitude: '28.99', depth: '5', type: 'ML', magnitude: '2.1', location: 'Simav (Kütahya)' },
  ];
  const e = pickEvent(list, q);
  assert.equal(e.id, '700001');
  const t = formatAfad(e, q);
  assert.match(t, /AFAD: Mw 4,8 büyüklüğünde, 7,2 km derinlikte \(15\.12\.2026 11:42:20 TSİ\)/);
  assert.match(t, /0,3 fark/);
  assert.match(t, /event-detail\/700001/);
  assert.equal(pickEvent([list[1], list[2]], q), null);
});
