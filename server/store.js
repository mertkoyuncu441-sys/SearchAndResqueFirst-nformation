// Basit JSON dosyası deposu. İlk sürüm için veritabanı gerekmez; data/ klasörü yedeklenebilir.
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const DATA = process.env.DATA_DIR || path.resolve('data');
const FORMS = path.join(DATA, 'forms');

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}
async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2));
  await fs.rename(tmp, file);
}

export const getIller = () => readJson(path.join(DATA, 'iller.json'), []);
export const saveIller = (v) => writeJson(path.join(DATA, 'iller.json'), v);
export const getState = () => readJson(path.join(DATA, 'state.json'), { quakes: [], processed: {}, lastPoll: null, lastError: null });
export const saveState = (v) => writeJson(path.join(DATA, 'state.json'), v);

const safeId = (id) => /^[\w-]+$/.test(id) ? id : null;

export async function listForms() {
  await fs.mkdir(FORMS, { recursive: true });
  const files = (await fs.readdir(FORMS)).filter((f) => f.endsWith('.json'));
  const forms = await Promise.all(files.map((f) => readJson(path.join(FORMS, f), null)));
  return forms.filter(Boolean)
    .map(({ id, title, source, createdAt, updatedAt, quake, doc, parentId, il }) => ({ id, title, source, createdAt, updatedAt, quake, doc, parentId, il }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}
export async function getForm(id) {
  return safeId(id) ? readJson(path.join(FORMS, `${id}.json`), null) : null;
}
export async function saveForm(form) {
  if (!form.id) form.id = crypto.randomUUID().slice(0, 8);
  if (!safeId(form.id)) throw new Error('geçersiz id');
  form.updatedAt = new Date().toISOString();
  form.createdAt ||= form.updatedAt;
  await writeJson(path.join(FORMS, `${form.id}.json`), form);
  return form;
}
export async function deleteForm(id) {
  if (safeId(id)) await fs.rm(path.join(FORMS, `${id}.json`), { force: true });
}

// Haberler ayrı dosyada tutulur; form kaydıyla aynı anda yazılsalar da birbirini ezmezler.
const NEWS = path.join(DATA, 'news');
export const getNews = (id) => (safeId(id) ? readJson(path.join(NEWS, `${id}.json`), null) : null);
export async function saveNews(id, news) {
  if (!safeId(id)) throw new Error('geçersiz id');
  await writeJson(path.join(NEWS, `${id}.json`), news);
  return news;
}

// Genel amaçlı küçük kayıtlar (ekip bildirimleri, bildirim abonelikleri vb.)
export const getData = (name, fallback) => readJson(path.join(DATA, `${name}.json`), fallback);
export const saveData = (name, value) => writeJson(path.join(DATA, `${name}.json`), value);
export const safe = safeId;
