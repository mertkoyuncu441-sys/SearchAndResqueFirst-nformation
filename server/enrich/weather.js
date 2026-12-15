// Open-Meteo (ücretsiz, anahtarsız) ile episantr için anlık hava ve 4 günlük tahmin.
export const WMO = {
  0: 'Açık', 1: 'Az bulutlu', 2: 'Parçalı bulutlu', 3: 'Kapalı', 45: 'Sis', 48: 'Kırağılı sis',
  51: 'Hafif çisenti', 53: 'Çisenti', 55: 'Yoğun çisenti', 56: 'Dondurucu çisenti', 57: 'Yoğun dondurucu çisenti',
  61: 'Hafif yağmur', 63: 'Yağmur', 65: 'Kuvvetli yağmur', 66: 'Dondurucu yağmur', 67: 'Kuvvetli dondurucu yağmur',
  71: 'Hafif kar', 73: 'Kar', 75: 'Yoğun kar', 77: 'Kar taneleri', 80: 'Hafif sağanak', 81: 'Sağanak', 82: 'Şiddetli sağanak',
  85: 'Kar sağanağı', 86: 'Yoğun kar sağanağı', 95: 'Gök gürültülü fırtına', 96: 'Dolulu fırtına', 99: 'Şiddetli dolulu fırtına',
};

export function weatherUrl(lat, lon) {
  const p = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'Europe/Istanbul', forecast_days: '4',
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

const r1 = (n) => (n == null ? '-' : String(Math.round(n * 10) / 10).replace('.', ','));

export function formatWeather(d) {
  const c = d.current || {};
  const lines = [`Şu an (${(c.time || '').replace('T', ' ')}): ${WMO[c.weather_code] ?? '-'}, ${r1(c.temperature_2m)} °C (hissedilen ${r1(c.apparent_temperature)} °C), nem %${c.relative_humidity_2m ?? '-'}, rüzgâr ${r1(c.wind_speed_10m)} km/sa`];
  const dl = d.daily || {};
  (dl.time || []).forEach((t, i) => {
    lines.push(`${t.split('-').reverse().join('.')}: ${WMO[dl.weather_code[i]] ?? '-'}, ${r1(dl.temperature_2m_min[i])} / ${r1(dl.temperature_2m_max[i])} °C, yağış ${r1(dl.precipitation_sum[i])} mm, rüzgâr en çok ${r1(dl.wind_speed_10m_max[i])} km/sa`);
  });
  const minT = Math.min(...(dl.temperature_2m_min || [99]));
  if (minT <= 0) lines.push(`Uyarı: gece sıcaklığı ${r1(minT)} °C'ye düşüyor; çadır, uyku tulumu ve ısınma ekipmanı planlanmalı.`);
  return lines.join('\n');
}

export async function weather(q) {
  const res = await fetch(weatherUrl(q.lat, q.lon), { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  return {
    values: { havaTahmini: `${formatWeather(await res.json())}\n(Open-Meteo, episantr noktası, güncelleme: ${new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })})` },
    sources: [{ baslik: 'Open-Meteo hava tahmini', url: 'https://open-meteo.com/' }],
  };
}
