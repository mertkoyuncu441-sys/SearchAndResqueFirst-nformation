// Yönetici oturumu ve kişisel belge düzenleme anahtarları.
// Site herkese açıktır; ortak bilgileri (il bilgileri, deprem ana kaydı) yalnızca yönetici,
// kişisel belgeleri yalnızca düzenleme anahtarına sahip olan değiştirebilir.
import crypto from 'crypto';

const PASSWORD = process.env.ADMIN_PASSWORD || (process.env.DEV ? 'admin' : '');
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE = 'stk_admin';
const MAX_AGE = 7 * 24 * 3600;

if (!PASSWORD) console.warn('[auth] ADMIN_PASSWORD tanımlı değil: yönetici girişi kapalı, ortak bilgiler düzenlenemez.');

const sign = (exp) => crypto.createHmac('sha256', SECRET).update(`admin.${exp}`).digest('base64url');
const eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const newKey = () => crypto.randomBytes(18).toString('base64url');

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

export function isAdmin(req) {
  const [exp, sig] = (cookies(req)[COOKIE] || '').split('.');
  return !!exp && !!sig && Number(exp) > Date.now() / 1000 && eq(sig, sign(exp));
}

export function login(req, res) {
  const pw = String(req.body?.password || '');
  if (!PASSWORD || !eq(sha(pw), sha(PASSWORD))) return res.status(401).json({ error: 'Şifre hatalı' });
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`);
  res.json({ admin: true });
}

export function logout(_req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ admin: false });
}

export function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(403).json({ error: 'Bu işlem için yönetici girişi gerekir' });
}

// Kişisel belge: anahtar eşleşirse ya da yönetici ise düzenlenebilir. Ana kayıt yalnızca yönetici.
export function canEdit(req, form) {
  if (isAdmin(req)) return true;
  const key = req.get('x-edit-key');
  return !!(form.parentId && form.editKeyHash && key && eq(sha(key), form.editKeyHash));
}
