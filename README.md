# SearchAndResqueFirst-nformation

Bu repo arama kurtarma ekiplerinin görev öncesi gerekli bilgileri elde etmek için kullanacağı bir bilgi sistemi içermektedir.

## Arama Kurtarma Ön-Görev Formu
Arama kurtarma ekiplerinin bir bölgeye intikal etmeden önce hazırladığı bilgi paketini
(INSARAG Guidelines Vol III, Annex B3 "Country Information / Affected Area Information Template")
web üzerinden ortak şablon olarak sunar.

## Neler var
- **Tek tıkla PDF brifing** (`/rapor.html?id=…`): Kandilli listesindeki herhangi bir depreme (5 altı da olabilir) "Bilgi topla, PDF al" ile tıklanır; bölge bilgileri ücretsiz kaynaklardan toplanır ve örnek brifing belgesi düzeninde, 16:9 sunum biçiminde PDF hazırlanır (kapak, harita ve ne biliyoruz, il bilgileri, önemli depremler, haritalar, coğrafya, iklim/hava, yapı, ulaşım, güvenlik, kritik altyapı, tahliye, sağlık, hastaneler, ekip yapısı, araçlar, telsizler, ana kamp, kaynaklar). Ekip bölümleri kullanıcının tarayıcıdaki ekip profilinden gelir.
- **Deprem sayfası** (`/deprem.html?id=…`): Her M5+ depremde otomatik oluşan, makale gibi okunan görselli sayfa: büyüklük kartı, harita (episantr, 50 km halkası, ekip üssü), "ne biliyoruz", bölüm bölüm il bilgileri ve haritalar. Altında **belge seçimi**: tam paket, bölge bilgi notu, intikal planı, güvenlik ve tahliye, medikal brifing, haberleşme planı. Seçilen belge kişiye ait bir kopya olarak açılır; sadece o belgenin bölümleri düzenlenir ve PDF'e (görsellerle) aktarılır.
- **Depremler ve formlar** (`/`): Kandilli son depremler listesi, M5+ depremler için otomatik hazırlanan form taslakları, elle yeni form.
- **Genel bilgiler** (`/bilgi.html`): Ülke ve il bilgileri, her satırda "Kopyala". İl bilgileri bir kez girilir, o ildeki depremlerde forma otomatik eklenir.
- **Ekip profilim** (`/ekip.html`): Araçlar, oturma planı, telsiz dağılımı, tahliye planı, üs koordinatı. Yalnızca kullanıcının tarayıcısında saklanır; dosyaya kaydedilip başka cihaza/ekip arkadaşına aktarılabilir.
- **Belgelerim** (`/belgelerim.html`): Bu tarayıcıda oluşturulan belgeler ve düzenleme bağlantıları.
- **Form** (`/form.html?id=…`): Dinamik form (otomatik kayıt), alan/bölüm/tüm form kopyalama, **PDF indir**.

## Deprem olunca otomatik araştırma (ücretsiz)
Yeni bir M5+ deprem kaydı açıldığında sunucu arka planda bölge bilgilerini **ücretsiz ve anahtarsız** kaynaklardan toplar (`server/enrich/`):
| Adım | Kaynak | Doldurduğu alanlar | Kullanım sınırı |
|---|---|---|---|
| Hava | Open-Meteo | Anlık hava + 4 günlük tahmin, don uyarısı; 7 gün boyunca 3 saatte bir yenilenir | Ticari olmayan kullanım, günde 10.000 istek |
| Geçmiş depremler | USGS kataloğu | 100 km içindeki M5+ depremler | Anahtarsız, makul kullanım |
| Tesisler | OpenStreetMap / Overpass | Hastane, havalimanı, cezaevi, itfaiye, emniyet, toplanma alanı, tren istasyonu, liman, santral, baraj, OSB (mesafeleriyle) | Günde ~10.000 sorgu |
| İl bilgisi | Vikiveri + Türkçe Vikipedi | Nüfus (yılıyla), yüzölçümü, rakım, komşu iller ve uzaklıkları; coğrafya, iklim, ulaşım, ekonomi bölümleri | Anahtarsız, makul kullanım |
| Aktif faylar | GEM Küresel Aktif Fay Veritabanı (sunucuyla gelen dosya, CC BY-SA 4.0) | Episantra en yakın fay parçaları, türleri ve uzaklıkları; fay haritası | Ağ gerekmez |
| Yapı stoku | TÜİK Bina ve Konut Nitelikleri Araştırması 2021 (MEDAS, il düzeyi; sunucuyla gelen dosya) | 2001 öncesi binalarda yaşayan hanehalkı oranı, inşa yılı ve kat sayısı dağılımı (değerler hanehalkı sayısıdır) | Ağ gerekmez |
| Standart uyarılar | INSARAG/AFAD uygulamalarına dayanan sabit metinler | Kamu düzeni ve asayiş, salgın, su kalitesi, aşı, emniyet, kritik altyapı | — |
| Rota | OSRM (tarayıcıda) | Ekip üssünden en fazla 3 alternatif güzergâh, geçtiği yol numaraları, güzergâh haritası | Demo sunucu, saniyede 1 istek |
| Haritalar (PDF) | OpenStreetMap, Macrostrat (jeoloji, CC BY 4.0), OpenTopoMap (topoğrafya) karoları, tarayıcıda çizilir | Fay, jeoloji, topoğrafya, güzergâh ve numaralı hastane haritaları | Karo sunucularının adil kullanım kuralları |

### AFAD resmî deprem kaydı
Her deprem için AFAD Deprem Dairesi'nin kaydı (`deprem.afad.gov.tr`) aranır: aynı zamanda (±3 dk) ve yakın konumda (≤60 km) olan olay bulunur, AFAD büyüklüğü, derinliği, yeri ve olay sayfası bağlantısı "Depremle ilgili ne biliyoruz?" bölümüne eklenir. Kandilli ile AFAD büyüklüğü arasında 0,3 ve üstü fark varsa not düşülür. AFAD kaydı geç yayımlanırsa 15 dakikada bir yeniden denenir.

### Kaynak güvenliği (doğrulama)
OpenStreetMap ve Vikiveri herkesçe düzenlenebildiği için buralardan gelen bilgiler sayfada ve PDF'te **"doğrulanmadı"** etiketiyle gösterilir. Yönetici bilgiyi kontrol edip "Onayla" dediğinde etiket "yönetici onaylı" olur; değer sonradan değişirse onay kendiliğinden düşer. Vikipedi metinleri varsayılan olarak kullanılmaz (`WIKIPEDIA_METIN=1` ile açılabilir).

### Yol durumu uyarıları
Haber taramasına ayrıca ilin adıyla birlikte yol/köprü/tünel ve kapandı/heyelan/hasar geçen haberler aranır; deprem sayfasında ve PDF'in güzergâh sayfasında "Yol durumu uyarıları" olarak gösterilir. Güzergâh hesabı (OSRM) hasarı bilmez; yola çıkmadan Karayolları yol durumu ve AFAD duyuruları kontrol edilmelidir.

### Ekip koordinasyonu
Deprem sayfasında her ekip kendini bildirir: kurum, çıkış yeri, durum (alarm / yolda / bölgede / görevde / döndü), personel ve K9 sayısı, tahmini varış, görev bölgesi, iletişim. Herkes listeyi görür; bir bildirimi yalnızca bildiren tarayıcı (kendi anahtarıyla) ya da yönetici değiştirebilir. Liste brifing PDF'ine de eklenir. Veriler `data/teams/` altında tutulur.

### Anlık bildirim
"Bildirimler" sayfasından her cihaz, seçtiği büyüklüğün üstündeki yeni depremler için tarayıcı/telefon bildirimi açabilir (Web Push, ücretsiz). VAPID anahtarları ilk açılışta `data/vapid.json` dosyasına üretilir; sunucu taşınırken bu dosya da taşınmalıdır, yoksa abonelikler geçersiz olur. İsteğe bağlı olarak `NTFY_TOPIC` tanımlanırsa ücretsiz ntfy uygulamasına da gönderilir. Yalnızca son 2 saat içindeki depremler için bildirim gider (sunucu ilk açıldığında eski depremler için gitmez). iPhone'da bildirim için site önce "Ana Ekrana Ekle" ile eklenmelidir.

### Çevrimdışı ve mobil kullanım
Site telefona uygulama gibi kurulabilir (ana ekrana ekle). Açılan sayfalar ve veriler cihazda saklanır; deprem sayfasındaki **Çevrimdışı için kaydet** düğmesi o depremin sayfasını, brifing sayfasını, haberlerini, ekip listesini ve çevre haritasını indirir. İnternet yokken üstte uyarı şeridi görünür. Brifing PDF'i indirildikten sonra zaten cihazdadır.

### Son durum ve haberler
Deprem sayfasında ve brifing PDF'inde **Son durum ve haberler** bölümü bulunur. Sunucu, deprem kaydı açıldığında ve sonraki 3 gün boyunca 15 dakikada bir şu ücretsiz, anahtarsız RSS akışlarını tarar:
- Google Haberler araması (`"<il>" deprem` ve `"<il>" AFAD`): bütün haber sitelerini ve AFAD açıklamalarını kapsar
- Anadolu Ajansı (güncel) ve TRT Haber (son dakika, Türkiye)
- GDACS (BM/AB Küresel Afet Uyarı ve Koordinasyon Sistemi): episantra 150 km içindeki deprem uyarıları
- İsteğe bağlı ReliefWeb (BM OCHA) raporları: ReliefWeb onaylı bir uygulama adı ister; https://apidoc.reliefweb.int adresinden alınıp `RELIEFWEB_APPNAME` ile tanımlanır.

Yalnızca depremden sonra yayımlanmış, il ya da ilçe adını **ve** deprem/AFAD/artçı/enkaz gibi bir kelimeyi içeren başlıklar alınır. Haber metni kopyalanmaz; başlık, kaynak, saat ve bağlantı saklanır (`data/news/`).

Site deprem başına yalnızca birkaç istek yapar; bu sınırlara yaklaşmaz. Yalnızca boş alanlar ya da daha önce otomatik doldurulmuş alanlar yazılır; yöneticinin elle girdiği bilgi ezilmez. Kaynaklar formun "Kaynaklar" alanına ve deprem sayfasına eklenir. Yönetici "Yeniden araştır" ile süreci tekrar başlatabilir.

**İsteğe bağlı, ücretli:** `ANTHROPIC_API_KEY` tanımlanırsa ek olarak Claude ile web araştırması yapılır (AFAD açıklamaları, son durum, yapı stoku vb.). Varsayılan olarak kapalıdır.

## Kim neyi düzenleyebilir
Site herkese açıktır, giriş gerekmez.
- **Herkes:** deprem sayfalarını ve genel bilgileri okur, belge seçip kendi kopyasını oluşturur, görsel yükler.
- **Belge sahibi:** belge oluşturulduğunda tarayıcıya gizli bir düzenleme anahtarı verilir. Belgeyi yalnızca bu anahtara sahip olan (aynı tarayıcı ya da "düzenleme bağlantısı"nı alan kişi) değiştirebilir. Kişisel belgeler hiçbir listede herkese gösterilmez.
- **Yönetici** (`ADMIN_PASSWORD`, sağ üstte "Yönetici girişi"): il bilgileri ve görselleri, deprem ana kayıtları, elle yeni kayıt, Kandilli'yi elle tetikleme.

## Çalıştırma
Node.js 20+ gerekir.
```
npm install
npm start            # http://localhost:3000, Kandilli'yi dakikada bir kontrol eder
npm run dev          # + "Örnek 5+ deprem dene" düğmesi (Kandilli'ye bağlanmadan test)
npm test
```

## Ayarlar (ortam değişkenleri)
| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `PORT` | 3000 | |
| `MIN_MAG` | 5 | Otomatik form eşiği (Mw, yoksa ML, yoksa MD) |
| `POLL_SEC` | 60 | Kandilli kontrol aralığı (sn) |
| `KANDILLI_URL` | http://www.koeri.boun.edu.tr/scripts/lst6.asp | |
| `DATA_DIR` | ./data | JSON veri klasörü (yedekleyin) |
| `POLL_DISABLED` | – | Takibi kapatır |
| `ADMIN_PASSWORD` | (dev: admin) | Yönetici şifresi. Tanımlı değilse yönetici girişi kapalıdır |
| `NEWS_REFRESH_MIN` / `NEWS_ACTIVE_DAYS` | Haber tarama sıklığı (dk, varsayılan 15) ve kaç gün süreceği (varsayılan 3) |
| `PUBLIC_URL` | Sitenin adresi (ör. https://turguz.app); ntfy bildirimindeki bağlantı için |
| `NTFY_TOPIC` / `NTFY_SERVER` | İsteğe bağlı ntfy bildirimi konusu (tahmin edilmesi zor bir ad seçin) ve sunucusu |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `PUSH_SUBJECT` | İsteğe bağlı: tarayıcı bildirimi anahtarları (verilmezse `data/vapid.json` üretilir) |
| `WIKIPEDIA_METIN` | `1` ise Vikipedi bölüm metinleri de kullanılır (varsayılan kapalı) |
| `RELIEFWEB_APPNAME` | İsteğe bağlı ReliefWeb uygulama adı |
| `ANTHROPIC_API_KEY` | – | İsteğe bağlı, ücretli: tanımlıysa ek olarak Claude ile web araştırması yapılır |
| `RESEARCH_MODEL` | claude-opus-5-5 | Araştırma modeli |
| `SESSION_SECRET` | rastgele | Yönetici çerezini imzalar; sabit verilmezse yeniden başlatmada oturum düşer |

## Mimari
- `server/kandilli.js` – lst6.asp sayfasını indirir (windows-1254), satırları ayrıştırır, bölgeden ili bulur.
- `server/poller.js` – eşik üstü yeni depremde form oluşturur; Kandilli REVIZE kayıtlarını aynı depreme bağlar.
- `server/prefill.js` – deprem + il bilgisi + ülke bilgisi + ekip profili → form değerleri.
- `public/js/schema.js` – form şeması (tek kaynak; hem sunucu hem tarayıcı kullanır).
- Veri `data/` altında JSON dosyalarında: `iller.json`, `ekip.json`, `state.json`, `forms/*.json`; görseller `data/uploads/`.
- Harita altlığı OpenStreetMap karolarıdır (tile.openstreetmap.org); yoğun kullanımda kendi karo sunucusu ya da ücretli sağlayıcı önerilir.

## Yayınlama (turguz.app)
Sunucuda Docker varsa:
```
docker compose up -d --build        # uygulama 127.0.0.1:3000'de
sudo cp deploy/nginx-turguz.app.conf /etc/nginx/sites-available/turguz.app
sudo ln -s /etc/nginx/sites-available/turguz.app /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d turguz.app   # HTTPS
```
Docker yoksa Node.js 20+ kurup `deploy/stk.service` dosyasındaki adımları izleyin.
Alan adının DNS A kaydı sunucunun IP'sini göstermeli. Sunucunun Kandilli'ye (http://www.koeri.boun.edu.tr) erişebildiğini kontrol edin:
`curl -s http://www.koeri.boun.edu.tr/scripts/lst6.asp | head`

**Önemli:** `ADMIN_PASSWORD` ve `SESSION_SECRET` değerlerini değiştirmeden yayına almayın. HTTPS (certbot) açık olmalı; düzenleme anahtarları ve yönetici çerezi ancak böyle korunur.
