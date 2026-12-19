/**
 * 20 Dolar Oyunu — Dinamik Kategori Yükleyici
 * Tüm kategori içerikleri `data/categories/*.json` dosyalarından okunur.
 */

const fs = require('fs');
const path = require('path');

const CATEGORIES_DIR = path.join(__dirname, 'data', 'categories');

const MIXED_CATEGORY_ID = 'mixed';
const MIXED_CATEGORY_META = {
  id: MIXED_CATEGORY_ID,
  name: 'Karışık / Rastgele (Tüm Kategoriler)',
  emoji: '🎲',
  difficulty: 'medium',
  color: 'from-pink-500 via-purple-600 to-cyan-500',
  tagline: 'Tüm 28 kategoriden sürpriz kartlar harmanlanır — her tur bambaşka bir dünya!',
  judgePersona: 'Her alandan anlayan, absürt kombinasyonlara bayılan çok yönlü ve esprili bir baş jüri'
};

function loadCategoriesFromDisk() {
  if (!fs.existsSync(CATEGORIES_DIR)) {
    throw new Error(`Kategori dizini bulunamadı: ${CATEGORIES_DIR}`);
  }

  const files = fs
    .readdirSync(CATEGORIES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const loaded = [];
  for (const file of files) {
    const fullPath = path.join(CATEGORIES_DIR, file);
    let data;
    try {
      const raw = fs.readFileSync(fullPath, 'utf8');
      if (!raw.trim()) continue;
      data = JSON.parse(raw);
    } catch (err) {
      console.warn(`[categories] Bozuk veya boş kategori dosyası atlandı (${file}): ${err.message}`);
      continue;
    }

    if (!data.id || !data.name || !Array.isArray(data.items) || data.items.length === 0) {
      throw new Error(`Geçersiz kategori dosyası: ${file}`);
    }

    const normalizedItems = data.items.map((item) => ({
      ...item,
      difficulty: item.difficulty || 'medium',
      categoryId: data.id,
      categoryName: data.name,
      categoryEmoji: data.emoji
    }));

    loaded.push({
      id: data.id,
      name: data.name,
      emoji: data.emoji || '🃏',
      difficulty: data.difficulty || 'medium',
      color: data.color || 'from-indigo-500 to-purple-600',
      tagline: data.tagline || '',
      judgePersona: data.judgePersona || 'Esprili ve yaratıcı bir parti oyunu jürisi',
      items: normalizedItems
    });
  }

  return loaded;
}

const CATEGORIES = loadCategoriesFromDisk();

function getAllItems() {
  return CATEGORIES.flatMap((c) => c.items);
}

function getCategoryById(id) {
  if (id === MIXED_CATEGORY_ID) {
    return {
      ...MIXED_CATEGORY_META,
      items: getAllItems()
    };
  }
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

function getCategorySummaries() {
  const totalItems = CATEGORIES.reduce((sum, c) => sum + c.items.length, 0);
  const mixedSummary = {
    id: MIXED_CATEGORY_META.id,
    name: MIXED_CATEGORY_META.name,
    emoji: MIXED_CATEGORY_META.emoji,
    difficulty: MIXED_CATEGORY_META.difficulty,
    color: MIXED_CATEGORY_META.color,
    tagline: MIXED_CATEGORY_META.tagline,
    itemCount: totalItems,
    isMixed: true
  };

  const regular = CATEGORIES.map(({ id, name, emoji, difficulty, color, tagline, items }) => ({
    id,
    name,
    emoji,
    difficulty,
    color,
    tagline,
    itemCount: items.length,
    isMixed: false
  }));

  return { mixedSummary, regular };
}

module.exports = {
  CATEGORIES,
  MIXED_CATEGORY_ID,
  getAllItems,
  getCategoryById,
  getCategorySummaries
};
