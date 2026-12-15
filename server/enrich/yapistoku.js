// Yapı stoku: TÜİK Bina ve Konut Nitelikleri Araştırması (il düzeyi) tablolarından derlenmiş statik veri seti.
// Dosya sunucuyla birlikte gelir (server/datasets/yapi-stoku.json); ağ gerekmez.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { norm } from '../kandilli.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'datasets', 'yapi-stoku.json');
let cache;
export function loadYapiStoku() {
  if (cache === undefined) cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  return cache;
}

// data: { kaynak, url, iller: { "Kütahya": ["satır", ...] }, turkiye: ["satır", ...] }
export function yapiText(il, data = loadYapiStoku()) {
  if (!data || !il) return null;
  const key = Object.keys(data.iller).find((k) => norm(k) === norm(il));
  if (!key) return null;
  const lines = [...data.iller[key]];
  if (data.turkiye?.length) lines.push(`Türkiye geneli: ${data.turkiye.join('; ')}`);
  lines.push(`(${data.kaynak})`);
  return lines.join('\n');
}

export async function yapiStoku(q, il) {
  const data = loadYapiStoku();
  if (!data) throw new Error('yapı stoku veri seti yüklü değil');
  const text = yapiText(il, data);
  if (!text) throw new Error(`${il || 'il'} için yapı stoku verisi yok`);
  return { values: { yapiKarakteristigi: text }, sources: [{ baslik: data.kaynak, url: data.url }] };
}
