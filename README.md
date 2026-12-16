# Sinemood – Stremio eklentisi

Stremio'ya film ve dizi katalogları ekler ve izleme alışkanlığına göre öneri yapar.
Eklenti **senin bilgisayarında** çalışır. TMDB anahtarın, Stremio ve Trakt hesabın yalnızca sende kalır.

**İndir:** [Son sürüm (zip)](https://github.com/cempng/sinemood/releases/latest)

Eklenti sadece liste gösterir, yayın bulmaz. Bir filmi açtığında yayınlar zaten kullandığın
eklentiden (Torrentio + Real-Debrid vb.) gelir.

## Kataloglar

**Kişisel** (Stremio hesabı, Trakt veya ayar sayfasındaki beğeniler gerekir)
- **Sana Özel:** tüm geçmişine, puanlarına ve beğenilerine göre öneriler (türe göre süzülebilir)
- **Son İzlediklerine Benzer:** en son izlediğin 3 yapıma göre ("💡 Çünkü X izledin")
- **Sevdiğin Yönetmen ve Oyunculardan:** sık izlediğin kişilerin kaçırdığın işleri
- **Yarım Kalan Filmler / Yeni Bölümü Çıkan Diziler** (Stremio hesabı gerekir)
- **Bu Akşam Ne İzlesem?:** önerilerinden her gün değişen 12 seçim

**Genel:** IMDb Top 250 (IMDb'nin kendi verisiyle), En Yüksek Puanlılar, Bu Hafta Trend, Popüler,
Yeni ve Beğenilen, Yakında Çıkacaklar
**Bölgesel:** Türk, Kore, Anime
**Platformlar:** Netflix, Disney+, Prime Video, HBO Max… (bölgene göre seçilir)

Afişlerde IMDb puanı görünür. Stremio'daki dil Türkçe veya İngilizce seçilebilir.

## Kurulum (Windows, bir kez)

1. Zip'i kalıcı bir klasöre çıkar, örneğin `Belgeler\Sinemood`.
   İndirilenler'de bırakma: klasörü sonra taşırsan `KUR.bat`'ı yeniden çalıştırman gerekir.
2. **`KUR.bat`**'a çift tıkla. Pencere birkaç saniyede kendiliğinden kapanır ve tarayıcıda ayar sayfası açılır.
   - Windows "bilgisayarınızı korudu" derse: **Ek bilgi → Yine de çalıştır**.
3. Ayar sayfasında:
   1. **TMDB anahtarı** gir. Ücretsiz: [themoviedb.org](https://www.themoviedb.org/signup) hesabı aç →
      [Ayarlar → API](https://www.themoviedb.org/settings/api) → "Developer" → çıkan **API Key**.
   2. **Stremio** e-posta ve şifrenle giriş yap (şifre saklanmaz).
   3. İstersen **Trakt**'ı bağla (aşağıya bak) ve sevdiğin/sevmediğin birkaç yapımı ekle.
   4. Katalogları ve platformları seç, **Kaydet**.
   5. **Stremio'ya yükle** → Stremio açılır → **Yükle**.

Hepsi bu. Bundan sonra hiçbir şey başlatman gerekmez: **Stremio'yu açtığında eklenti kendiliğinden
çalışır, Stremio'yu kapattıktan 1 dakika sonra durur.** (Windows açılışında yalnızca küçük bir izleyici
başlar ve saatin yanında simge olarak durur.)

Saatin yanındaki simgeden ayarları açabilir, eklentiyi yeniden başlatabilir veya kayıtlara bakabilirsin.
Ayarları Başlat menüsündeki **Sinemood** kısayolundan da açabilirsin.

Kaldırmak için **`KALDIR.bat`**, sonra Stremio → Eklentiler'den eklentiyi kaldır ve klasörü sil.

## Trakt bağlama (isteğe bağlı)

Trakt kullanıyorsan verdiğin puanlar (1–10), izlediklerin ve izleme listen önerilere katılır.
Düşük puan verdiklerinin benzerleri aşağı iner.

1. [trakt.tv/oauth/applications/new](https://trakt.tv/oauth/applications/new) adresinde yeni uygulama oluştur.
   Ad: istediğin bir ad. Redirect URI: `urn:ietf:wg:oauth:2.0:oob`
2. Çıkan **Client ID**'yi ayar sayfasına yapıştır → **Trakt'a bağlan**. Yeni Trakt uygulamaları Client Secret
   vermez (PKCE); o alanı boş bırak. Eski uygulamanda Secret varsa onu da girebilirsin.
3. Açılan Trakt sayfasına ekrandaki kodu gir. Ayar sayfası kendiliğinden "Bağlı ✓" olur.

## Ne zaman Stremio'ya yeniden yüklemem gerekir?

Sadece **katalog seçimini veya dili** değiştirdiğinde (ayar sayfası söyler). Beğeniler, Trakt,
Stremio hesabı ve platform dışındaki her değişiklik hemen geçerli olur.

## Sık sorulanlar

**Dili İngilizce yaptım ama Stremio'da kataloglar hâlâ Türkçe.** Stremio katalog adlarını eklentiyi
kurduğun anda kaydeder. Ayar sayfasının üstündeki sarı uyarıdaki **Stremio'ya tekrar yükle**'ye bas;
yeni kurulum eskisinin yerine geçer.

**Eski adı "İzleme Rehberi" olan sürümden geçiyorum.** Yeni zip'i eski klasörün üzerine (veya yeni bir
klasöre) çıkar ve `KUR.bat`'ı çalıştır. Eski sürüm kendiliğinden kapatılır, kısayolları Sinemood ile
değişir; ayarların ve hesapların (`data` klasörü) korunur. Stremio'da yeniden yüklemen yeterli.

**Kataloglar boş / "Failed to fetch".** Eklenti Stremio açıldıktan 1-2 saniye sonra hazır olur; Stremio
çok hızlı açıldıysa ana sayfada aşağı kaydır veya yenile. Saatin yanında simge yoksa Başlat menüsünden
"Sinemood"ni aç veya `KUR.bat`'ı yeniden çalıştır. Sorun sürerse simge → "Kayıtları göster".

**Telefonda / TV'de çalışır mı?** Hayır, yalnızca kurulduğu bilgisayardaki Stremio'da.

**Öneriler neye göre?** Ayar sayfasının altındaki "Önerilerim neye göre?" bağlantısı hangi yapımların
ne ağırlıkla kullanıldığını gösterir. Öneriler 3 saatte bir yenilenir.

**Stremio'dan çıkış yaptım, kişisel kataloglar boşaldı.** Ayar sayfasından tekrar giriş yap.

**Arkadaşıma vermek istiyorum.** Zip'i ver, kendi anahtarlarıyla kursun. `data` klasörünü verme,
içinde senin hesap anahtarların var.

## Öneri motoru nasıl çalışır

1. Kaynaklar birleştirilir: Stremio kütüphanen, Trakt (izlenenler, puanlar, izleme listesi) ve elle beğenilerin.
2. Her yapıma ağırlık verilir: bitirilen film 1.0, yarım bırakılan 0.3–0.75, kütüphaneye eklenen 0.35,
   dizi izlenen saate göre 0.5–1.6, Trakt puanı 10 → +1.8 … 1 → −1.8, elle 👍 +1.5 / 👎 −1.2.
   Birkaç dakikada bırakıp bir daha açmadığın filmler "beğenmedin" sayılır. Son izlediklerin daha ağır basar.
3. En güçlü 30 yapımın TMDB önerileri toplanır; beğenmediklerinin benzerleri puan kaybeder.
4. Sıralama tür zevkine, puan kalitesine ve kaç farklı izlediğinin aynı yapımı önerdiğine göre yapılır.
   Bir film serisinden en fazla bir film gösterilir.
5. Bir türde (film/dizi) az geçmişin varsa diğer türdeki zevkin kullanılır.
6. Zaten izlediğin veya listene eklediğin her şey çıkarılır.

---

## Geliştiriciler için

```powershell
npm install    # yalnızca paketleme aracı (esbuild) için
npm start      # sunucu: http://127.0.0.1:7000
npm test
npm run build  # dist\sinemood-<sürüm>.zip (Node gömülü .exe ile)
```

| Dosya | Görev |
|---|---|
| `src/server.js` | HTTP sunucusu, Stremio protokolü, ayar API'si, güvenlik |
| `src/catalogs.js` | manifest ve katalog sorguları |
| `src/recommend.js` | öneri motoru ve kişisel kataloglar |
| `src/profile.js` | Stremio/Trakt/beğenilerden zevk profili |
| `src/trakt.js` | Trakt cihaz kodu girişi ve verileri |
| `src/imdbData.js` | IMDb puan veri seti (haftalık) ve Top 250 |
| `src/tmdb.js` | TMDB istemcisi, TMDB ↔ IMDb eşleştirme önbelleği |
| `src/settings.js`, `src/config.js` | `data/settings.json` ve doğrulama |
| `src/configurePage.js`, `src/i18n.js` | ayar sayfası ve çeviriler |
| `src/update.js`, `src/version.js` | GitHub sürüm kontrolü |
| `tools/` | kurulum, kaldırma; `tray.ps1` Stremio'yu izleyip eklentiyi başlatır/durdurur |

**Güncelleme kontrolü:** Kodu GitHub'a koyup sürümleri "Release" olarak yayımlarsan,
`src/version.js` içindeki `UPDATE_REPO` bu depoyu gösterir (fork'larda kendi deponu yaz). Eklenti yeni sürümü ayar sayfasında
ve tepsi bildiriminde haber verir.

**Güvenlik:** Sunucu yalnızca 127.0.0.1'i dinler; `Host` başlığı kontrol edilir (DNS rebinding);
`/api/*` uç noktaları CORS vermez ve özel başlık ister, böylece başka siteler tarayıcı üzerinden
ayarlara erişemez. Stremio'nun okuduğu `manifest.json` ve `catalog/*` herkese açıktır.

Ortam değişkenleri (`.env`): `PORT` (7000), `HOST` (127.0.0.1), `TMDB_API_KEY`, `UPDATE_REPO`.
