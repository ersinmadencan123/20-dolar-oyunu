# 🌐 Ücretsiz Canlı Link Alma Rehberi (Render.com)

Bu proje **Render.com** üzerinde ücretsiz olarak yayınlanıp arkadaşlarınla paylaşabileceğin kalıcı bir `https://...onrender.com` linki almak için hazırdır.

## Adım 1: Projeyi GitHub'a Yükle
1. https://github.com/new adresinden yeni bir repo oluştur (ör. `20-dolar-oyunu`).
2. Bilgisayarından proje klasöründeki tüm dosyaları (`server.js`, `categories.js`, `aiJudge.js`, `package.json`, `render.yaml`, `public/` klasörü) bu repoya yükle (GitHub web arayüzünden **Upload files** ile sürükleyip bırakabilir veya `git push` kullanabilirsin).

## Adım 2: Render.com'da Tek Tıkla Yayınla
1. https://dashboard.render.com adresine GitHub hesabınla giriş yap.
2. Sağ üstten **New +** → **Blueprint** seçeneğine tıkla.
3. GitHub'daki `20-dolar-oyunu` reponu seç → **Connect** de.
4. Render, `render.yaml` dosyasını otomatik okuyacak ve tüm ayarları (Frankfurt bölgesi, Node 20, `npm install`, `npm start`, ücretsiz plan) kendisi dolduracaktır.
5. (Opsiyonel) Gerçek Yapay Zeka Jürisi için `GEMINI_API_KEY` veya `OPENAI_API_KEY` alanına anahtarını girebilirsin. Boş bırakırsan esprili **Yerel AI Jüri Motoru** otomatik çalışır.
6. **Apply** butonuna bas ve 1-2 dakika bekle.

## Adım 3: Oyna ve Paylaş! 🎉
Kurulum bitince ekranın üstünde şu şekilde bir link çıkacak:
`https://20-dolar-oyunu.onrender.com`

Bu linki arkadaşlarına at, biriniz **"Yeni Oda Kur"** desin, diğerleri 5 haneli oda koduyla katılıp aynı anda oynasın!

> **Not:** Render ücretsiz planı 15 dakika kimse girmezse sunucuyu uyku moduna alır; ilk açılışta sayfanın uyanması ~30 saniye sürebilir, sonrasında gerçek zamanlı ve hızlı çalışır.
