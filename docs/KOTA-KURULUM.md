# Kota Takip — kota.orionarastirma.com

SPV'lerin kağıt yerine kotayı telefondan düştüğü sayfa. Giriş yok: her proje noktasının tahmin edilemeyen
kendi linki var (`https://kota.orionarastirma.com/k/<anahtar>`). Link sızarsa yönetim sayfasından "Linki yenile".

## Ekranlar
- `/k/<anahtar>` — SPV: Yeni görüşme (rotasyon + her kırılımdan bir seçim + görüşmeci adı → Kaydet),
  Kalan kota (kağıttaki gibi kutular; dolanlar nokta rengiyle), Kayıtlar (kendi kaydını Geri al / Düzelt).
  8 sn'de bir kendini yeniler, iki nokta aynı kalanı görür.
- `kota.orionarastirma.com/yonetim?anahtar=<KOTA_ADMIN_KEY>` — yönetim (giriş yok; anahtar bir kez okunur,
  tarayıcıda saklanır). Anahtar Vercel ortam değişkeni `KOTA_ADMIN_KEY` (en az 24 karakter). ERP yönetici oturumu da kabul edilir:
  proje oluşturma, linkler, "Kalanı güncelle" (her sabah iField kalanı), Kalan kota, Kayıtlar (her kaydı geri alabilir), Excel indir.

`kota.` ile başlayan alan adında yalnızca `/k/...` ve `/api/kota/k/...` açılır; ERP ekranları ve API'leri
bu adresten erişilemez (`src/proxy.ts`).

## Nokta bazlı kota
Yönetimde "Kalanı güncelle" → "Nokta bazlı kota" işaretlenirse her noktaya ayrı kalan yazılır; her nokta
kendi payından düşer, proje kalanı ikisinin toplamıdır. İşaret kaldırılırsa tek ortak kalana döner.

## Kalan kota metni
```
@NOT: SPV ekranında görünen not (isteğe bağlı)
@ROTASYON: F-M=75, M-F=90
CİNSİYET
Kadın	33	55
Erkek	42	35
```
Sayı içermeyen satır bölüm başlığı; altındaki satırlar etiket + her rotasyon için kalan. Rotasyon yoksa tek sayı.
Eksi = fazla. Kaydedince kalan bu sayılardan başlar, önceki kayıtlar artık düşmez (iField zaten saymıştır).

## Yayına alma (bir kez)
1. PR birleşince Vercel otomatik deploy eder; tablolar (`kota_projects`, `kota_points`, `kota_entries`) ilk istekte oluşur.
2. Vercel → orion-erp → Settings → Domains → `kota.orionarastirma.com` ekle.
3. Alan adının DNS'inde (Turhost) `kota` için CNAME kaydı: Vercel'in gösterdiği hedef (genelde `cname.vercel-dns.com`).

## iField'dan tek tıkla yenile (nokta bazlı projeler)

Yönetimde projenin **iField'dan yenile** düğmesi:

1. İlk sefer iField bağlantısını girin: kota raporunda örnek noktanın büyütecine tıklayınca açılan adresteki `clientid`, `fid` ve her noktanın `quotaid`'si.
2. Çıkan mavi **Kota yenile** düğmesini tarayıcının yer imleri çubuğuna sürükleyin.
3. iField açıkken (giriş yapılmış) bu yer imine tıklayın. Yer imi her noktanın kota yapısını gizli çerçevede okur, yönetim sayfasını `#ifield=…` ile yeni sekmede açar; sayfa kalanı yükler.

Kalan = noktanın kendi hedefi − kendi tamamlananı; bir noktanın fazlası diğer noktaların aynı hücresinden düşülür.
Sayılar adreste `#` sonrasında taşınır (sunucuya gitmez); yükleme yönetici anahtarıyla yapılır. iField oturumu Fatih'in tarayıcısındaki oturumdur, sunucu iField'a girmez.

# Saha ekibi başvuru formu — basvuru.orionarastirma.com

- `basvuru.orionarastirma.com` → başvuru formu (5 adım, Orion tasarımı). Başvurular Neon'da `saha_basvurulari` tablosuna düşer (ilk istekte oluşur).
- `basvuru.orionarastirma.com/yonetim?anahtar=<KOTA_ADMIN_KEY>` → başvuru listesi: arama, durum (Yeni/Arandı/Uygun/Yedek/Elendi), not, WhatsApp'tan yaz, Excel indir, KVKK silme talebi için sil. Anahtar kota yönetimiyle aynıdır, tarayıcıda saklanır.
- Alanlar ve doğrulama: `src/lib/basvuru-shared.ts`. Yayına alma: Vercel Domains'e `basvuru.orionarastirma.com` + Turhost'ta `basvuru` CNAME (kota ile aynı hedef).
