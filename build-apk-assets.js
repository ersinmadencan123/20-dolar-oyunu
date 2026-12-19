/**
 * Android APK için tüm 28 kategori (1.176 kart) + yerel oyun motorunu
 * `android-app/app/src/main/assets/www/` içine paketler.
 */
const fs = require('fs');
const path = require('path');
const { CATEGORIES } = require('./categories');

const OUT_DIR = path.join(__dirname, 'android-app', 'app', 'src', 'main', 'assets', 'www');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1) Tüm 28 kategori verisini tek JS dosyasına paketle
const dataJs = `window.OFFLINE_CATEGORIES = ${JSON.stringify(CATEGORIES)};\n`;
fs.writeFileSync(path.join(OUT_DIR, 'offline-data.js'), dataJs, 'utf8');

// 2) public/style.css ve public/app.js dosyalarını kopyala
fs.copyFileSync(path.join(__dirname, 'public', 'style.css'), path.join(OUT_DIR, 'style.css'));
fs.copyFileSync(path.join(__dirname, 'public', 'app.js'), path.join(OUT_DIR, 'app.js'));

// 3) index.html'i yerel asset yollarına ve offline-engine.js'e göre uyarla
let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
html = html.replace('href="/style.css"', 'href="./style.css"');
html = html.replace(
  '<script src="/socket.io/socket.io.js"></script>',
  '<script src="./offline-data.js"></script>\n  <script src="./offline-engine.js"></script>'
);
html = html.replace('<script src="/app.js"></script>', '<script src="./app.js"></script>');
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html, 'utf8');

console.log(`APK offline paketi hazırlandı: ${CATEGORIES.length} kategori, ${CATEGORIES.reduce((s, c) => s + c.items.length, 0)} kart -> ${OUT_DIR}`);
