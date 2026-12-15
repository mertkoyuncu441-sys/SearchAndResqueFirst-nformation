import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import iconv from 'iconv-lite';
import { parseList, decode, findProvince } from './kandilli.js';

const iller = JSON.parse(fs.readFileSync('data/iller.json', 'utf8'));
const sample = fs.readFileSync('server/fixtures/lst6-sample.txt', 'utf8');

test('Kandilli satırları ayrıştırılır', () => {
  const list = parseList(sample);
  assert.equal(list.length, 6);
  const q = list[0];
  assert.equal(q.date, '2026-12-15');
  assert.equal(q.time, '11:42:10');
  assert.equal(q.mag, 5.1);
  assert.equal(q.magType, 'Mw');
  assert.equal(q.mags.ML, 5.3);
  assert.equal(q.region, 'NASA-SIMAV (KUTAHYA)');
  assert.equal(q.quality, 'İlksel');
  assert.equal(list[3].quality, 'REVIZE01 (2026.12.14 22:12:01)');
  assert.equal(list[2].region, 'AKDENIZ');
});

test('windows-1254 kodlu sayfa doğru çözülür', () => {
  const buf = iconv.encode(sample, 'windows-1254');
  assert.match(decode(buf), /Çözüm Niteliği/);
  assert.equal(parseList(decode(buf))[0].quality, 'İlksel');
});

test('bölge metninden il bulunur', () => {
  assert.equal(findProvince('NASA-SIMAV (KUTAHYA)', iller).ad, 'Kütahya');
  assert.equal(findProvince('GOKSUN (KAHRAMANMARAS)', iller).ad, 'Kahramanmaraş');
  assert.equal(findProvince('SINANPASA (AFYON)', iller).ad, 'Afyonkarahisar');
  assert.equal(findProvince('AKDENIZ', iller), null);
  assert.equal(findProvince('IZMIT KORFEZI (MARMARA DENIZI)', iller), null);
});
