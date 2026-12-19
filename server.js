require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const { CATEGORIES, MIXED_CATEGORY_ID, getCategoryById, getCategorySummaries } = require('./categories');
const { selectDeckForGame, getShuffledCategories, fisherYatesShuffle } = require('./contentSelector');
const { evaluateGame } = require('./aiJudge');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 30000,
  pingInterval: 15000,
  transports: ['websocket', 'polling']
});

const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, rooms: rooms.size });
});

app.get('/api/categories', (req, res) => {
  res.json(getShuffledCategories(getCategorySummaries()));
});

// --- Oda ve Oyun Durumu ---
const rooms = new Map();

const BOT_PROFILES = [
  { name: 'GurmeBot', avatar: '🤖', style: 'smart' },
  { name: 'KaosBot', avatar: '🤡', style: 'chaotic' },
  { name: 'CimriBot', avatar: '🦝', style: 'cheap' },
  { name: 'AllInBot', avatar: '🦁', style: 'aggressive' },
  { name: 'ŞanslıBot', avatar: '🦊', style: 'mystery' }
];

const ALLOWED_REACTIONS = new Set(['😂', '🔥', '😱', '💸', '🔨']);

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizeCardForAuction(card, isRevealed) {
  if (!card) return null;
  if (card.isMystery && !isRevealed) {
    return {
      id: 'mystery',
      name: '??? SÜRPRİZ KUTU ???',
      emoji: '🎁',
      basePoints: null,
      rarity: 'mystery',
      difficulty: card.difficulty || 'medium',
      categoryName: card.categoryName || null,
      categoryEmoji: card.categoryEmoji || null,
      description: 'İçinden efsane bir hazine de çıkabilir, lanetli bir trol kart da! Teklif bitince açılır.',
      isMystery: true,
      revealed: false
    };
  }
  return {
    id: card.id,
    name: card.name,
    emoji: card.emoji,
    basePoints: card.basePoints,
    rarity: card.rarity,
    difficulty: card.difficulty || 'medium',
    categoryId: card.categoryId || null,
    categoryName: card.categoryName || null,
    categoryEmoji: card.categoryEmoji || null,
    description: card.description,
    tags: card.tags,
    isMystery: Boolean(card.isMystery),
    revealed: true
  };
}

function getPublicRoomState(room) {
  const category = getCategoryById(room.settings.categoryId);
  const currentCard = room.deck[room.currentCardIndex] || null;
  const isRevealed = room.phase === 'reveal';

  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    category: {
      id: category.id,
      name: category.name,
      emoji: category.emoji,
      color: category.color,
      tagline: category.tagline
    },
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      budget: p.budget,
      items: p.items,
      passed: room.passedPlayers.has(p.id)
    })),
    auction: room.phase === 'auction' || room.phase === 'reveal'
      ? {
          cardIndex: room.currentCardIndex,
          totalCards: room.deck.length,
          card: sanitizeCardForAuction(currentCard, isRevealed),
          currentBid: room.currentBid,
          highestBidderId: room.highestBidderId,
          highestBidderName: room.highestBidderId
            ? (room.players.find((p) => p.id === room.highestBidderId)?.name || null)
            : null,
          endsAt: room.endsAt,
          serverTime: Date.now(),
          lastResult: room.lastResult
        }
      : null,
    results: room.results
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit('room_state', getPublicRoomState(room));
}

function clearRoomTimers(room) {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.botTimeout) {
    clearTimeout(room.botTimeout);
    room.botTimeout = null;
  }
}

function prepareDeck(room, clientSeenMap = {}) {
  const category = getCategoryById(room.settings.categoryId);
  const count = Math.min(Math.max(room.settings.cardCount, 8), Math.min(25, category.items.length));

  const selection = selectDeckForGame({
    category,
    count,
    mysteryCount: room.settings.mysteryCount,
    clientSeenMap,
    persistServerHistory: true
  });

  // İstemcilerin localStorage geçmişini senkronize et
  io.to(room.code).emit('history_sync', {
    historyKey: selection.historyKey,
    updatedSeenIds: selection.updatedSeenIds,
    historyWasReset: selection.historyWasReset,
    stats: selection.stats
  });

  return selection.deck;
}

function startCardAuction(room) {
  clearRoomTimers(room);

  // Tüm oyuncuların parası bittiyse oyunu doğrudan finale taşı
  const anyoneCanBid = room.players.some((p) => p.budget > 0);
  if (room.currentCardIndex >= room.deck.length || !anyoneCanBid) {
    finishGameAndJudge(room);
    return;
  }

  room.phase = 'auction';
  room.currentBid = 0;
  room.highestBidderId = null;
  room.passedPlayers = new Set();
  room.lastResult = null;
  room.endsAt = Date.now() + room.settings.turnDuration * 1000;

  broadcastRoom(room);
  scheduleBotDecision(room);

  room.tickInterval = setInterval(() => {
    const remaining = room.endsAt - Date.now();
    if (remaining <= 0) {
      clearRoomTimers(room);
      resolveCurrentAuction(room);
    }
  }, 200);
}

function placeBid(room, playerId, amount) {
  if (room.phase !== 'auction') return { error: 'Şu an açık artırma aktif değil.' };
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { error: 'Oyuncu bulunamadı.' };

  const bidAmount = Math.floor(Number(amount));
  if (!Number.isFinite(bidAmount) || bidAmount <= room.currentBid) {
    return { error: `Teklif en az ${room.currentBid + 1}$ olmalı.` };
  }
  if (bidAmount > player.budget) {
    return { error: 'Yetersiz bütçe!' };
  }
  if (room.highestBidderId === player.id) {
    return { error: 'Zaten en yüksek teklif sende!' };
  }

  room.currentBid = bidAmount;
  room.highestBidderId = player.id;
  room.passedPlayers.delete(player.id);
  room.endsAt = Date.now() + room.settings.turnDuration * 1000;

  io.to(room.code).emit('bid_placed', {
    playerId: player.id,
    playerName: player.name,
    avatar: player.avatar,
    amount: bidAmount,
    isAllIn: bidAmount === player.budget
  });

  // Diğer herkesin bütçesi yeni teklifi geçmeye yetmiyorsa veya pas dediyse süreyi hızlandır
  const someoneElseCanOutbid = room.players.some(
    (p) => p.id !== player.id && p.budget > bidAmount && !room.passedPlayers.has(p.id)
  );
  if (!someoneElseCanOutbid) {
    room.endsAt = Math.min(room.endsAt, Date.now() + 2200);
  }

  broadcastRoom(room);
  scheduleBotDecision(room);
  return { ok: true };
}

function scheduleBotDecision(room) {
  if (room.botTimeout) {
    clearTimeout(room.botTimeout);
    room.botTimeout = null;
  }
  if (room.phase !== 'auction') return;

  const eligibleBots = room.players.filter(
    (p) =>
      p.isBot &&
      p.id !== room.highestBidderId &&
      p.budget > room.currentBid &&
      !room.passedPlayers.has(p.id)
  );
  if (eligibleBots.length === 0) return;

  const delay = 1400 + Math.floor(Math.random() * 2400);
  room.botTimeout = setTimeout(() => {
    if (room.phase !== 'auction') return;
    const card = room.deck[room.currentCardIndex];
    if (!card) return;

    const bot = eligibleBots[Math.floor(Math.random() * eligibleBots.length)];
    if (!bot || bot.id === room.highestBidderId || bot.budget <= room.currentBid) return;

    // Botun bu kart için maksimum ödeme isteği
    const budgetRatio = room.settings.initialBudget / 20;
    let maxWilling = 0;

    if (card.isMystery) {
      maxWilling = bot.style === 'mystery' || bot.style === 'chaotic'
        ? Math.round((4 + Math.random() * 5) * budgetRatio)
        : Math.round((2 + Math.random() * 3) * budgetRatio);
    } else if (card.rarity === 'cursed') {
      maxWilling = bot.style === 'chaotic' ? Math.round(2 * budgetRatio) : 0;
    } else {
      const baseDesire = Math.max(1, Math.round((card.basePoints / 4.2) * budgetRatio));
      const multiplier = bot.style === 'aggressive' ? 1.3 : bot.style === 'cheap' ? 0.7 : 1.0;
      maxWilling = Math.round(baseDesire * multiplier + (Math.random() * 2 - 1));
    }

    maxWilling = Math.min(maxWilling, bot.budget);
    const nextBid = room.currentBid + (Math.random() < 0.25 && bot.budget >= room.currentBid + 2 ? 2 : 1);

    if (nextBid <= maxWilling && nextBid <= bot.budget) {
      placeBid(room, bot.id, nextBid);
    } else {
      room.passedPlayers.add(bot.id);
      checkFastForwardIfAllPassed(room);
      broadcastRoom(room);
      scheduleBotDecision(room);
    }
  }, delay);
}

function checkFastForwardIfAllPassed(room) {
  if (room.phase !== 'auction') return;
  const activeContenders = room.players.filter(
    (p) => p.id !== room.highestBidderId && p.budget > room.currentBid && !room.passedPlayers.has(p.id)
  );
  if (activeContenders.length === 0) {
    room.endsAt = Math.min(room.endsAt, Date.now() + 1200);
  }
}

function resolveCurrentAuction(room) {
  const card = room.deck[room.currentCardIndex];
  if (!card) {
    finishGameAndJudge(room);
    return;
  }

  room.phase = 'reveal';

  if (room.highestBidderId && room.currentBid > 0) {
    const winner = room.players.find((p) => p.id === room.highestBidderId);
    if (winner) {
      winner.budget -= room.currentBid;
      winner.items.push({
        id: card.id,
        name: card.name,
        emoji: card.emoji,
        basePoints: card.basePoints,
        rarity: card.rarity,
        description: card.description,
        tags: card.tags,
        paidPrice: room.currentBid,
        wasMystery: Boolean(card.isMystery)
      });
      room.lastResult = {
        sold: true,
        winnerId: winner.id,
        winnerName: winner.name,
        winnerAvatar: winner.avatar,
        price: room.currentBid,
        wasMystery: Boolean(card.isMystery),
        card: sanitizeCardForAuction(card, true)
      };
    }
  } else {
    room.lastResult = {
      sold: false,
      wasMystery: Boolean(card.isMystery),
      card: sanitizeCardForAuction(card, true)
    };
  }

  broadcastRoom(room);

  const revealWait = card.isMystery ? 4500 : 3200;
  room.phaseTimeout = setTimeout(() => {
    room.currentCardIndex += 1;
    startCardAuction(room);
  }, revealWait);
}

async function finishGameAndJudge(room) {
  clearRoomTimers(room);
  room.phase = 'judging';
  room.results = null;
  broadcastRoom(room);

  const category = getCategoryById(room.settings.categoryId);
  const startTime = Date.now();

  try {
    const evaluation = await evaluateGame({
      category,
      players: room.players,
      initialBudget: room.settings.initialBudget,
      aiEnabled: room.settings.aiEnabled
    });

    // Dramatik "Yapay Zeka Karar Veriyor..." animasyonu için en az 2.6 sn bekle
    const elapsed = Date.now() - startTime;
    const minWait = room.settings.aiEnabled ? 2600 : 1200;
    const remainingWait = Math.max(0, minWait - elapsed);

    room.phaseTimeout = setTimeout(() => {
      if (!rooms.has(room.code)) return;
      room.phase = 'results';
      room.results = evaluation;
      broadcastRoom(room);
    }, remainingWait);
  } catch (err) {
    console.error('[finishGameAndJudge] Hata:', err);
    room.phase = 'results';
    room.results = {
      source: 'error',
      providerLabel: 'Acil Jüri',
      verdict: 'Jüri kahvesini döktü ama oyun tamamlandı!',
      rankings: room.players.map((p) => ({
        playerId: p.id,
        name: p.name,
        avatar: p.avatar,
        items: p.items,
        remainingBudget: p.budget,
        spentBudget: room.settings.initialBudget - p.budget,
        baseScore: p.items.reduce((s, i) => s + i.basePoints, 0),
        synergyScore: 0,
        synergyTag: '—',
        totalScore: p.items.reduce((s, i) => s + i.basePoints, 0),
        badge: 'Yarışmacı',
        review: 'Harika bir açık artırmaydı!'
      })).sort((a, b) => b.totalScore - a.totalScore)
    };
    broadcastRoom(room);
  }
}

// --- Socket.io Olayları ---
io.on('connection', (socket) => {
  socket.data.roomCode = null;

  socket.on('create_room', ({ name, avatar }, cb) => {
    const cleanName = String(name || '').trim().slice(0, 18) || 'Oyuncu';
    const cleanAvatar = String(avatar || '😎').slice(0, 4);
    const code = generateRoomCode();

    const randomInitialCategory = fisherYatesShuffle(CATEGORIES)[0]?.id || MIXED_CATEGORY_ID;

    const room = {
      code,
      hostId: socket.id,
      phase: 'lobby',
      settings: {
        categoryId: randomInitialCategory,
        initialBudget: 20,
        turnDuration: 10,
        cardCount: 15,
        mysteryCount: 3,
        aiEnabled: true
      },
      players: [
        {
          id: socket.id,
          name: cleanName,
          avatar: cleanAvatar,
          isBot: false,
          budget: 20,
          items: []
        }
      ],
      deck: [],
      currentCardIndex: 0,
      currentBid: 0,
      highestBidderId: null,
      passedPlayers: new Set(),
      endsAt: 0,
      lastResult: null,
      results: null,
      tickInterval: null,
      phaseTimeout: null,
      botTimeout: null
    };

    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;

    if (typeof cb === 'function') cb({ ok: true, code, playerId: socket.id });
    broadcastRoom(room);
  });

  socket.on('join_room', ({ code, name, avatar }, cb) => {
    const roomCode = String(code || '').trim().replace(/ı/g, 'I').replace(/i/g, 'I').toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Bu kodla bir oda bulunamadı.' });
      return;
    }
    if (room.phase !== 'lobby') {
      if (typeof cb === 'function') cb({ ok: false, error: 'Bu odada oyun çoktan başladı!' });
      return;
    }
    if (room.players.length >= 10) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Oda dolu (maksimum 10 oyuncu).' });
      return;
    }

    const cleanName = String(name || '').trim().slice(0, 18) || 'Oyuncu';
    const cleanAvatar = String(avatar || '😎').slice(0, 4);

    room.players.push({
      id: socket.id,
      name: cleanName,
      avatar: cleanAvatar,
      isBot: false,
      budget: room.settings.initialBudget,
      items: []
    });

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    if (typeof cb === 'function') cb({ ok: true, code: roomCode, playerId: socket.id });
    io.to(roomCode).emit('chat_message', {
      system: true,
      text: `${cleanAvatar} ${cleanName} odaya katıldı!`,
      time: Date.now()
    });
    broadcastRoom(room);
  });

  socket.on('update_settings', (patch) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== 'lobby') return;

    if (patch.categoryId) {
      room.settings.categoryId = getCategoryById(patch.categoryId).id;
    }
    if (patch.initialBudget !== undefined) {
      room.settings.initialBudget = Math.min(100, Math.max(10, Math.floor(Number(patch.initialBudget) || 20)));
      room.players.forEach((p) => { p.budget = room.settings.initialBudget; });
    }
    if (patch.turnDuration !== undefined) {
      room.settings.turnDuration = Math.min(20, Math.max(5, Math.floor(Number(patch.turnDuration) || 10)));
    }
    if (patch.cardCount !== undefined) {
      room.settings.cardCount = Math.min(25, Math.max(8, Math.floor(Number(patch.cardCount) || 15)));
    }
    if (patch.mysteryCount !== undefined) {
      room.settings.mysteryCount = Math.min(5, Math.max(0, Math.floor(Number(patch.mysteryCount) || 0)));
    }
    if (patch.aiEnabled !== undefined) {
      room.settings.aiEnabled = Boolean(patch.aiEnabled);
    }

    broadcastRoom(room);
  });

  socket.on('add_bot', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== 'lobby') return;
    if (room.players.length >= 10) return;

    const existingNames = new Set(room.players.map((p) => p.name));
    const profile = BOT_PROFILES.find((b) => !existingNames.has(b.name)) || {
      name: `Bot-${room.players.length + 1}`,
      avatar: '🤖',
      style: 'smart'
    };

    room.players.push({
      id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: profile.name,
      avatar: profile.avatar,
      isBot: true,
      style: profile.style,
      budget: room.settings.initialBudget,
      items: []
    });

    broadcastRoom(room);
  });

  socket.on('remove_bot', ({ botId }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== 'lobby') return;
    room.players = room.players.filter((p) => !(p.id === botId && p.isBot));
    broadcastRoom(room);
  });

  socket.on('start_game', (payload, cb) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== 'lobby') return;
    if (room.players.length < 2) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Başlamak için en az 2 oyuncu (veya 1 Bot) gerekli!' });
      return;
    }

    const clientSeenMap = payload && typeof payload === 'object' ? payload.seenHistory || {} : {};

    room.players.forEach((p) => {
      p.budget = room.settings.initialBudget;
      p.items = [];
    });
    room.deck = prepareDeck(room, clientSeenMap);
    room.currentCardIndex = 0;
    room.results = null;

    if (typeof cb === 'function') cb({ ok: true });
    startCardAuction(room);
  });

  socket.on('place_bid', ({ amount }, cb) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const res = placeBid(room, socket.id, amount);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('pass_turn', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== 'auction') return;
    if (room.highestBidderId === socket.id) return;
    room.passedPlayers.add(socket.id);
    checkFastForwardIfAllPassed(room);
    broadcastRoom(room);
  });

  socket.on('return_to_lobby', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    clearRoomTimers(room);
    room.phase = 'lobby';
    room.results = null;
    room.lastResult = null;
    room.players.forEach((p) => {
      p.budget = room.settings.initialBudget;
      p.items = [];
    });
    broadcastRoom(room);
  });

  socket.on('chat_message', ({ text }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;
    const clean = String(text || '').trim().slice(0, 160);
    if (!clean) return;

    io.to(room.code).emit('chat_message', {
      system: false,
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      text: clean,
      time: Date.now()
    });
  });

  socket.on('send_reaction', ({ emoji }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !ALLOWED_REACTIONS.has(emoji)) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;

    io.to(room.code).emit('reaction_burst', {
      emoji,
      name: player.name
    });
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;

    const leaving = room.players.find((p) => p.id === socket.id);
    room.players = room.players.filter((p) => p.id !== socket.id);
    room.passedPlayers.delete(socket.id);

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      clearRoomTimers(room);
      rooms.delete(code);
      return;
    }

    if (room.hostId === socket.id) {
      room.hostId = remainingHumans[0].id;
    }

    if (leaving) {
      io.to(code).emit('chat_message', {
        system: true,
        text: `${leaving.avatar} ${leaving.name} odadan ayrıldı.`,
        time: Date.now()
      });
    }
    broadcastRoom(room);
  });
});

server.listen(PORT, () => {
  console.log(`\n🔨 20 Dolar Oyunu sunucusu çalışıyor: http://localhost:${PORT}`);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  if (hasGemini || hasOpenAI) {
    console.log(`🤖 AI Jüri Modu: Harici API aktif (${hasGemini ? 'Gemini' : 'OpenAI'})`);
  } else {
    console.log('🤖 AI Jüri Modu: Local Fallback AI Judge aktif (.env ile Gemini/OpenAI ekleyebilirsiniz)');
  }
});
