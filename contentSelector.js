/**
 * 20 Dolar Oyunu — Rastgele Seçim ve Görülen İçerik Geçmişi Modülü
 * - Yanlı olmayan Fisher-Yates Shuffle algoritması
 * - Kategori bazlı ve "Karışık / Rastgele" modunda tekrar önleme
 * - Kalıcı geçmiş yönetimi (sunucu JSON dosyası + istemci localStorage birleşimi)
 * - Bir kategorideki tüm öğeler görüldüğünde o kategorinin geçmişini otomatik sıfırlama
 */

const fs = require('fs');
const path = require('path');

const HISTORY_FILE = path.join(__dirname, 'data', 'seen-history.json');

function fisherYatesShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadServerHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveServerHistory(history) {
  try {
    const dir = path.dirname(HISTORY_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
  } catch (err) {
    console.warn('[contentSelector] Geçmiş kaydedilemedi:', err.message);
  }
}

function getCombinedSeenSet(historyKey, clientSeenMap = {}, serverHistory = {}) {
  const combined = new Set();
  const serverList = Array.isArray(serverHistory[historyKey]) ? serverHistory[historyKey] : [];
  const clientList = Array.isArray(clientSeenMap?.[historyKey]) ? clientSeenMap[historyKey] : [];
  for (const id of serverList) combined.add(String(id));
  for (const id of clientList) combined.add(String(id));
  return combined;
}

function selectDeckForGame({
  category,
  count,
  mysteryCount = 3,
  clientSeenMap = {},
  persistServerHistory = true
}) {
  const allItems = category.items || [];
  const desiredCount = Math.min(Math.max(Number(count) || 15, 1), allItems.length);
  const historyKey = category.id;

  const serverHistory = persistServerHistory ? loadServerHistory() : {};
  const seenSet = getCombinedSeenSet(historyKey, clientSeenMap, serverHistory);

  const itemKey = (item) => `${item.categoryId || historyKey}:${item.id}`;

  const unseenPool = allItems.filter((item) => !seenSet.has(itemKey(item)) && !seenSet.has(item.id));
  let selected = [];
  let historyWasReset = false;

  if (unseenPool.length >= desiredCount) {
    selected = fisherYatesShuffle(unseenPool).slice(0, desiredCount);
  } else {
    const firstBatch = fisherYatesShuffle(unseenPool);
    const usedKeys = new Set(firstBatch.map(itemKey));

    historyWasReset = true;
    const remainingNeeded = desiredCount - firstBatch.length;
    const refillPool = allItems.filter((item) => !usedKeys.has(itemKey(item)));
    const secondBatch = fisherYatesShuffle(refillPool).slice(0, remainingNeeded);

    selected = fisherYatesShuffle([...firstBatch, ...secondBatch]);
  }

  const uniqueSelected = [];
  const finalCheck = new Set();
  for (const item of selected) {
    const key = itemKey(item);
    if (!finalCheck.has(key)) {
      finalCheck.add(key);
      uniqueSelected.push({ ...item, isMystery: false });
    }
  }

  const clampedMystery = Math.min(Math.max(Number(mysteryCount) || 0, 0), Math.floor(uniqueSelected.length / 2));
  const mysteryIndices = fisherYatesShuffle(uniqueSelected.map((_, idx) => idx)).slice(0, clampedMystery);
  for (const idx of mysteryIndices) {
    uniqueSelected[idx].isMystery = true;
  }

  const nextSeenSet = historyWasReset ? new Set() : new Set(seenSet);
  for (const item of uniqueSelected) {
    nextSeenSet.add(itemKey(item));
  }

  if (nextSeenSet.size >= allItems.length) {
    historyWasReset = true;
    nextSeenSet.clear();
  }

  const updatedHistoryList = Array.from(nextSeenSet);

  if (persistServerHistory) {
    serverHistory[historyKey] = updatedHistoryList;
    saveServerHistory(serverHistory);
  }

  return {
    deck: uniqueSelected,
    historyKey,
    historyWasReset,
    updatedSeenIds: updatedHistoryList,
    stats: {
      totalInPool: allItems.length,
      unseenBeforeGame: unseenPool.length,
      seenAfterGame: updatedHistoryList.length
    }
  };
}

function getShuffledCategories(categorySummaries) {
  const { mixedSummary, regular } = categorySummaries;
  return [mixedSummary, ...fisherYatesShuffle(regular)];
}

module.exports = {
  fisherYatesShuffle,
  selectDeckForGame,
  getShuffledCategories,
  loadServerHistory,
  saveServerHistory
};
