// Çevrimdışı kullanım: servis çalışanını kaydeder ve bir depremin sayfalarını, verilerini ve çevre haritasını cihaza indirir.
export function registerSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const tile = (lat, lon, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};
// Episantr çevresindeki OpenStreetMap karoları (yakınlaştırma 7–12, merkez çevresinde)
export function tileUrls(q) {
  const out = [];
  for (const [z, r] of [[7, 1], [8, 1], [9, 2], [10, 2], [11, 3], [12, 3]]) {
    const [x, y] = tile(q.lat, q.lon, z);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) out.push(`https://tile.openstreetmap.org/${z}/${x + dx}/${y + dy}.png`);
  }
  return out;
}

export async function saveOffline(form, extra = []) {
  if (!('serviceWorker' in navigator)) throw new Error('Bu tarayıcı çevrimdışı kaydı desteklemiyor');
  const reg = await navigator.serviceWorker.ready;
  const id = form.id;
  const urls = [`/deprem.html?id=${id}`, `/rapor.html?id=${id}`, `/api/forms/${id}`, `/api/forms/${id}/news`, `/api/forms/${id}/teams`, '/api/status', '/api/forms',
    ...(form.values?.gorseller || []).map((g) => g.src), ...(form.quake ? tileUrls(form.quake) : []), ...extra];
  return new Promise((resolve) => {
    const onMsg = (e) => { if (e.data?.type === 'cache-done') { navigator.serviceWorker.removeEventListener('message', onMsg); resolve(e.data); } };
    navigator.serviceWorker.addEventListener('message', onMsg);
    reg.active.postMessage({ type: 'cache-urls', urls: [...new Set(urls)] });
  });
}
