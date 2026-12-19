# 🔨 20 Dolar Oyunu — Online Açık Artırma & AI Jüri Parti Oyunu

Jackbox Games / Social Game Box tarzında tasarlanmış, gerçek zamanlı (Socket.io) çok oyunculu açık artırma ve Yapay Zeka Jüri değerlendirmeli tarayıcı parti oyunu.

## 🚀 Hızlı Başlangıç

Node.js (v18+) kurulu olduğundan emin olun ve proje klasöründe şu komutu çalıştırın:

```bash
npm install && node server.js
```

Tarayıcıda açın: `http://localhost:3000`

### 🤖 Yapay Zeka (AI Judge) API Ayarı (Opsiyonel)

`.env.example` dosyasını `.env` olarak kopyalayıp `GEMINI_API_KEY` veya `OPENAI_API_KEY` ekleyebilirsiniz.
API anahtarı eklemezseniz oyun, 12 kategoriye özel esprili kombo ve sinerji kurallarıyla çalışan **Local Fallback AI Judge** motoruyla sorunsuz çalışır.

## 📁 Proje Mimarisi

- `server.js` — Express + Socket.io oyun sunucusu, oda yönetimi, açık artırma zamanlayıcısı, sürpriz kutu ve AI bot rakipler.
- `categories.js` — 12 farklı kategoride toplam 192 adet esprili, puanlı ve etiketli açık artırma kartı.
- `aiJudge.js` — Gemini / OpenAI API entegrasyonu + 12 kategoriye özel kural tabanlı esprili Local Fallback AI Judge.
- `public/index.html` — Tailwind CSS ile Jackbox tarzı responsive parti oyunu arayüzü.
- `public/style.css` — Özel kart, çekiç, geri sayım, uçan emoji ve AI Jüri sahne animasyonları.
- `public/app.js` — Socket.io istemci mantığı, Web Audio API ses efektleri, konfeti motoru ve daktilo efektli AI Jüri ekranı.
