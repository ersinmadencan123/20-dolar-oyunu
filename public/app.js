/* global io */
(() => {
  const socket = io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000
  });
  const isOfflineMode = Boolean(window.OFFLINE_CATEGORIES);

  function setConnBadge(text, cls) {
    const el = document.getElementById('conn-badge');
    if (!el) return;
    el.textContent = text;
    el.className = `px-3 py-1.5 rounded-full text-xs font-bold border shadow-lg backdrop-blur ${cls}`;
  }

  if (isOfflineMode) {
    setConnBadge('📱 Çevrimdışı Mod', 'bg-indigo-950/90 border-indigo-400/50 text-indigo-200');
  } else {
    socket.on('connect', () => {
      setConnBadge('🟢 Online Bağlı', 'bg-emerald-950/90 border-emerald-400/50 text-emerald-300');
    });
    socket.on('disconnect', () => {
      setConnBadge('🔴 Bağlantı Koptu', 'bg-rose-950/90 border-rose-500/60 text-rose-200');
    });
    socket.on('connect_error', () => {
      setConnBadge('🔴 Sunucuya Ulaşılamıyor', 'bg-rose-950/90 border-rose-500/60 text-rose-200');
    });
  }

  // --- Durum ---
  let myPlayerId = null;
  let roomState = null;
  let categories = [];
  let selectedAvatar = '😎';
  let soundEnabled = true;
  let timerRaf = null;
  let lastCountdownSec = null;
  let lastPhase = null;
  let judgingMsgInterval = null;
  let verdictTypedForRoom = null;

  const AVATARS = ['😎', '🦊', '🦁', '🐼', '🐸', '🐙', '🦄', '🤠', '👾', '🧙', '🥷', '👑'];
  const JUDGING_QUOTES = [
    'Sepetlerdeki gizli sinerjiler ve absürt seçimler inceleniyor...',
    'Jüri üyeleri kahkahadan masanın altına düştü, puanlar toplanıyor...',
    'Bütçe disiplini ve vizyon katsayısı hesaplanıyor...',
    'Özel unvanlar altın varakla basılıyor...',
    'Şampiyonun gerekçeli kararı yazılıyor...'
  ];

  // --- Web Audio API Ses Sentezleyici (Harici mp3 gerektirmez) ---
  let audioCtx = null;
  function getAudioCtx() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const SFX = {
    bid() {
      playTone(520, 0.08, 'triangle', 0.16, 0);
      playTone(760, 0.11, 'triangle', 0.14, 0.06);
    },
    gavel() {
      playTone(150, 0.14, 'square', 0.2, 0);
      playTone(95, 0.18, 'sawtooth', 0.16, 0.04);
    },
    tickUrgent() {
      playTone(880, 0.07, 'square', 0.12, 0);
    },
    mystery() {
      playTone(392, 0.12, 'triangle', 0.14, 0);
      playTone(523, 0.12, 'triangle', 0.14, 0.11);
      playTone(659, 0.14, 'triangle', 0.15, 0.22);
      playTone(1046, 0.26, 'sine', 0.16, 0.34);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.28, 'triangle', 0.15, i * 0.11));
    }
  };

  // --- Konfeti Motoru ---
  const confettiCanvas = document.getElementById('confetti-canvas');
  const confettiCtx = confettiCanvas.getContext('2d');
  let confettiPieces = [];
  let confettiRunning = false;

  function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeConfetti);
  resizeConfetti();

  function launchConfetti(count = 110) {
    const colors = ['#facc15', '#ec4899', '#22d3ee', '#10b981', '#a855f7', '#fb7185'];
    for (let i = 0; i < count; i++) {
      confettiPieces.push({
        x: Math.random() * confettiCanvas.width,
        y: -20 - Math.random() * 140,
        w: 7 + Math.random() * 6,
        h: 10 + Math.random() * 8,
        vx: (Math.random() - 0.5) * 5,
        vy: 3 + Math.random() * 5.5,
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 160 + Math.random() * 90
      });
    }
    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(tickConfetti);
    }
  }

  function tickConfetti() {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiPieces = confettiPieces.filter((p) => p.life > 0 && p.y < confettiCanvas.height + 40);
    for (const p of confettiPieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      p.life -= 1;
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate((p.rot * Math.PI) / 180);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      confettiCtx.restore();
    }
    if (confettiPieces.length > 0) {
      requestAnimationFrame(tickConfetti);
    } else {
      confettiRunning = false;
    }
  }

  // --- Yardımcılar ---
  const $ = (id) => document.getElementById(id);

  function showToast(message, type = 'info') {
    const colors = {
      info: 'bg-slate-900 border-cyan-400/60 text-cyan-100',
      error: 'bg-rose-950 border-rose-500 text-rose-100',
      success: 'bg-emerald-950 border-emerald-400 text-emerald-100'
    };
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-3 rounded-2xl border-2 shadow-xl text-sm font-bold ${colors[type] || colors.info}`;
    el.textContent = message;
    $('toast-container').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 320);
    }, 3000);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showScreen(screenId) {
    ['screen-home', 'screen-lobby', 'screen-auction', 'screen-judging', 'screen-results'].forEach((id) => {
      $(id).classList.toggle('hidden', id !== screenId);
    });
  }

  function typewriter(element, text, speed = 22) {
    element.textContent = '';
    let i = 0;
    const step = () => {
      if (i < text.length) {
        element.textContent += text[i++];
        setTimeout(step, speed);
      }
    };
    step();
  }

  function spawnFloatingEmoji(emoji, senderName) {
    const el = document.createElement('div');
    el.className = 'floating-emoji flex flex-col items-center';
    el.style.left = `${15 + Math.random() * 70}%`;
    el.innerHTML = `<span class="text-4xl drop-shadow">${emoji}</span><span class="text-[10px] font-bold bg-slate-950/80 px-2 py-0.5 rounded-full text-slate-200 mt-0.5">${escapeHtml(senderName)}</span>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }

  // --- İlk Kurulum ---
  function initAvatarPicker() {
    const container = $('avatar-picker');
    container.innerHTML = '';
    AVATARS.forEach((av) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `text-2xl py-2 rounded-2xl border-2 transition ${av === selectedAvatar ? 'bg-indigo-600/40 border-cyan-400 scale-105' : 'bg-slate-900/70 border-slate-700 hover:border-slate-500'}`;
      btn.textContent = av;
      btn.addEventListener('click', () => {
        selectedAvatar = av;
        initAvatarPicker();
      });
      container.appendChild(btn);
    });
  }

  const SEEN_HISTORY_KEY = '20dolar_seen_history_v1';

  function loadLocalSeenHistory() {
    try {
      const raw = localStorage.getItem(SEEN_HISTORY_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveLocalSeenHistory(historyMap) {
    try {
      localStorage.setItem(SEEN_HISTORY_KEY, JSON.stringify(historyMap));
    } catch {
      // localStorage kapalıysa sessizce devam et
    }
  }

  const DIFFICULTY_META = {
    easy: { label: '🟢 Kolay', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' },
    medium: { label: '🟡 Orta', cls: 'bg-amber-500/20 text-amber-300 border border-amber-400/40' },
    hard: { label: '🔴 Zor', cls: 'bg-rose-500/20 text-rose-300 border border-rose-400/40' }
  };

  async function loadCategories() {
    try {
      const res = await fetch('/api/categories');
      categories = await res.json();
      const regularCount = categories.filter((c) => !c.isMixed).length;
      const heading = $('category-heading');
      if (heading && regularCount > 0) {
        heading.textContent = `🎯 Kategori Seçimi (${regularCount} Kategori + Karışık Mod)`;
      }
      if (roomState && roomState.phase === 'lobby') {
        renderLobby(roomState);
      }
    } catch {
      categories = [];
    }
  }

  // --- Ses Aç/Kapat ---
  $('btn-sound-toggle').addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    $('btn-sound-toggle').textContent = soundEnabled ? '🔊' : '🔇';
    showToast(soundEnabled ? 'Ses efektleri açık' : 'Ses efektleri kapalı');
  });

  // --- Oda Kur & Katıl ---
  function ensureConnected() {
    if (!isOfflineMode && socket.connected === false) {
      showToast('Sunucuya henüz bağlanılamadı, lütfen birkaç saniye bekle veya ⚙️ ayarından sunucu linkini kontrol et.', 'error');
      return false;
    }
    return true;
  }

  $('btn-create-room').addEventListener('click', () => {
    if (!ensureConnected()) return;
    const name = $('input-name').value.trim() || 'Oyuncu';
    socket.emit('create_room', { name, avatar: selectedAvatar }, (res) => {
      if (res?.ok) {
        myPlayerId = res.playerId;
        loadCategories();
        showToast(`Oda kuruldu: ${res.code}`, 'success');
      } else {
        showToast(res?.error || 'Oda kurulamadı', 'error');
      }
    });
  });

  $('btn-join-room').addEventListener('click', () => {
    if (!ensureConnected()) return;
    const name = $('input-name').value.trim() || 'Oyuncu';
    const code = $('input-room-code').value.trim().replace(/ı/g, 'I').replace(/i/g, 'I').toUpperCase();
    if (!code) {
      showToast('Lütfen oda kodunu gir!', 'error');
      return;
    }
    socket.emit('join_room', { code, name, avatar: selectedAvatar }, (res) => {
      if (res?.ok) {
        myPlayerId = res.playerId;
        loadCategories();
        showToast(`${res.code} odasına katıldın!`, 'success');
      } else {
        showToast(res?.error || 'Odaya katılınamadı', 'error');
      }
    });
  });

  $('input-room-code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-join-room').click();
  });

  $('btn-copy-code').addEventListener('click', () => {
    if (!roomState) return;
    navigator.clipboard?.writeText(roomState.code).catch(() => {});
    showToast(`Oda kodu kopyalandı: ${roomState.code}`, 'success');
  });

  // --- Lobi Kontrolleri ---
  $('btn-add-bot').addEventListener('click', () => socket.emit('add_bot'));

  function emitSettingsPatch(patch) {
    socket.emit('update_settings', patch);
  }

  $('setting-budget').addEventListener('change', (e) => emitSettingsPatch({ initialBudget: Number(e.target.value) }));
  $('setting-duration').addEventListener('change', (e) => emitSettingsPatch({ turnDuration: Number(e.target.value) }));
  $('setting-cards').addEventListener('change', (e) => emitSettingsPatch({ cardCount: Number(e.target.value) }));
  $('setting-mystery').addEventListener('change', (e) => emitSettingsPatch({ mysteryCount: Number(e.target.value) }));
  $('setting-ai').addEventListener('change', (e) => emitSettingsPatch({ aiEnabled: e.target.checked }));

  $('btn-start-game').addEventListener('click', () => {
    socket.emit('start_game', { seenHistory: loadLocalSeenHistory() }, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
  });

  $('btn-random-category').addEventListener('click', () => {
    const regular = categories.filter((c) => !c.isMixed);
    if (regular.length === 0) return;
    const pick = regular[Math.floor(Math.random() * regular.length)];
    emitSettingsPatch({ categoryId: pick.id });
    showToast(`🎲 Rastgele seçildi: ${pick.emoji} ${pick.name}`, 'info');
  });

  $('btn-return-lobby').addEventListener('click', () => {
    verdictTypedForRoom = null;
    socket.emit('return_to_lobby');
  });

  // --- Teklif & Pas ---
  function sendBid(amount) {
    socket.emit('place_bid', { amount }, (res) => {
      if (res?.error) showToast(res.error, 'error');
    });
  }

  $('btn-bid-1').addEventListener('click', () => {
    if (!roomState?.auction) return;
    sendBid(roomState.auction.currentBid + 1);
  });
  $('btn-bid-2').addEventListener('click', () => {
    if (!roomState?.auction) return;
    sendBid(roomState.auction.currentBid + 2);
  });
  $('btn-bid-5').addEventListener('click', () => {
    if (!roomState?.auction) return;
    sendBid(roomState.auction.currentBid + 5);
  });
  $('btn-bid-allin').addEventListener('click', () => {
    const me = roomState?.players.find((p) => p.id === myPlayerId);
    if (me && me.budget > 0) sendBid(me.budget);
  });
  $('btn-pass').addEventListener('click', () => socket.emit('pass_turn'));

  // --- Sohbet & Tepkiler ---
  function bindChatForm(formId, inputId) {
    $(formId).addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $(inputId);
      const text = input.value.trim();
      if (!text) return;
      socket.emit('chat_message', { text });
      input.value = '';
    });
  }
  bindChatForm('lobby-chat-form', 'lobby-chat-input');
  bindChatForm('auction-chat-form', 'auction-chat-input');

  document.querySelectorAll('.reaction-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('send_reaction', { emoji: btn.dataset.emoji });
    });
  });

  function appendChatMessage(msg) {
    ['lobby-chat-log', 'auction-chat-log'].forEach((logId) => {
      const log = $(logId);
      const row = document.createElement('div');
      if (msg.system) {
        row.className = 'text-xs text-cyan-300/90 italic py-0.5';
        row.textContent = msg.text;
      } else {
        row.className = 'bg-slate-900/70 rounded-xl px-3 py-1.5';
        row.innerHTML = `<span class="font-bold text-yellow-300">${escapeHtml(msg.avatar)} ${escapeHtml(msg.name)}:</span> <span class="text-slate-200">${escapeHtml(msg.text)}</span>`;
      }
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
    });
  }

  // --- Render Fonksiyonları ---
  function renderLobby(state) {
    const isHost = state.hostId === myPlayerId;
    $('lobby-room-code').textContent = state.code;
    $('lobby-player-count').textContent = state.players.length;

    $('btn-add-bot').classList.toggle('hidden', !isHost);
    $('btn-random-category').classList.toggle('hidden', !isHost);
    $('btn-start-game').classList.toggle('hidden', !isHost);
    $('waiting-host-msg').classList.toggle('hidden', isHost);
    $('host-only-badge').textContent = isHost ? '👑 Oda Kurucusu Sensin' : 'Sadece Oda Kurucusu Değiştirebilir';

    // Oyuncular
    const list = $('lobby-players');
    list.innerHTML = '';
    state.players.forEach((p) => {
      const div = document.createElement('div');
      div.className = 'flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-900/80 border border-slate-700/80';
      div.innerHTML = `
        <div class="flex items-center gap-2.5">
          <span class="text-2xl">${escapeHtml(p.avatar)}</span>
          <div>
            <div class="font-bold text-sm text-white flex items-center gap-1.5">
              ${escapeHtml(p.name)}
              ${p.id === state.hostId ? '<span class="text-xs px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-300">👑 Host</span>' : ''}
              ${p.isBot ? '<span class="text-xs px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300">BOT</span>' : ''}
              ${p.id === myPlayerId ? '<span class="text-xs text-pink-400">(Sen)</span>' : ''}
            </div>
          </div>
        </div>
        ${isHost && p.isBot ? `<button data-remove-bot="${p.id}" class="text-xs text-rose-400 hover:text-rose-300 font-bold px-2 py-1">Sil ✕</button>` : ''}
      `;
      list.appendChild(div);
    });

    list.querySelectorAll('[data-remove-bot]').forEach((btn) => {
      btn.addEventListener('click', () => socket.emit('remove_bot', { botId: btn.dataset.removeBot }));
    });

    // Kategori ızgarası
    const grid = $('category-grid');
    grid.innerHTML = '';
    categories.forEach((cat) => {
      const selected = cat.id === state.settings.categoryId;
      const diff = DIFFICULTY_META[cat.difficulty] || DIFFICULTY_META.medium;
      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !isHost;
      card.className = `text-left p-3 rounded-2xl border-2 transition ${
        selected
          ? `bg-gradient-to-br ${cat.color} border-white text-white shadow-lg scale-[1.01]`
          : 'bg-slate-900/80 border-slate-700/80 hover:border-slate-500 text-slate-200'
      } ${cat.isMixed ? 'col-span-2 sm:col-span-3' : ''} ${!isHost ? 'cursor-default' : 'cursor-pointer'}`;
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-1">
          <span class="text-2xl">${cat.emoji}</span>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-950/60 text-slate-200">${cat.itemCount} kart</span>
            ${!cat.isMixed ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-950/60">${diff.label}</span>` : '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-yellow-400 text-slate-950">ÖNERİLEN</span>'}
          </div>
        </div>
        <div class="font-display font-bold text-sm leading-snug">${escapeHtml(cat.name)}</div>
        <div class="text-[11px] opacity-80 mt-0.5 line-clamp-2">${escapeHtml(cat.tagline)}</div>
      `;
      if (isHost) {
        card.addEventListener('click', () => emitSettingsPatch({ categoryId: cat.id }));
      }
      grid.appendChild(card);
    });

    // Ayarlar senkronizasyonu
    ['setting-budget', 'setting-duration', 'setting-cards', 'setting-mystery', 'setting-ai'].forEach((id) => {
      $(id).disabled = !isHost;
    });
    $('setting-budget').value = String(state.settings.initialBudget);
    $('setting-duration').value = String(state.settings.turnDuration);
    $('setting-cards').value = String(state.settings.cardCount);
    $('setting-mystery').value = String(state.settings.mysteryCount);
    $('setting-ai').checked = Boolean(state.settings.aiEnabled);
  }

  function renderAuction(state) {
    const auc = state.auction;
    if (!auc) return;
    const me = state.players.find((p) => p.id === myPlayerId);
    const myBudget = me ? me.budget : 0;

    $('auction-cat-emoji').textContent = state.category.emoji;
    $('auction-cat-name').textContent = state.category.name;
    $('auction-room-code').textContent = state.code;
    $('auction-progress').textContent = `${auc.cardIndex + 1} / ${auc.totalCards}`;
    $('my-budget').textContent = myBudget;

    // Kart
    const card = auc.card;
    const cardEl = $('auction-card');
    cardEl.className = `relative bg-gradient-to-b from-[#1a2044] to-[#11152e] border-4 rounded-3xl p-6 md:p-8 text-center transition-all rarity-${card.rarity || 'common'}`;

    const rarityLabels = {
      epic: { text: '👑 EFSANEVİ', cls: 'bg-yellow-400/20 text-yellow-300 border border-yellow-400/50' },
      rare: { text: '💎 NADİR', cls: 'bg-sky-400/20 text-sky-300 border border-sky-400/50' },
      common: { text: '🃏 STANDART', cls: 'bg-slate-700/80 text-slate-200 border border-slate-500/40' },
      cursed: { text: '☠️ LANETLİ / TROL', cls: 'bg-rose-500/20 text-rose-300 border border-rose-500/50' },
      mystery: { text: '🎁 SÜRPRİZ KUTU', cls: 'bg-purple-500/25 text-purple-200 border border-purple-400/60' }
    };
    const rInfo = rarityLabels[card.rarity] || rarityLabels.common;
    $('card-rarity-badge').className = `px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${rInfo.cls}`;
    $('card-rarity-badge').textContent = rInfo.text;

    const dInfo = DIFFICULTY_META[card.difficulty] || DIFFICULTY_META.medium;
    $('card-difficulty-badge').className = `px-2.5 py-1 rounded-full text-xs font-extrabold ${dInfo.cls}`;
    $('card-difficulty-badge').textContent = dInfo.label;

    const srcCatEl = $('card-source-cat');
    if (state.category.id === 'mixed' && card.categoryName) {
      srcCatEl.classList.remove('hidden');
      srcCatEl.textContent = `${card.categoryEmoji || '🃏'} ${card.categoryName}`;
    } else {
      srcCatEl.classList.add('hidden');
    }

    if (card.basePoints === null) {
      $('card-points-badge').textContent = '❓ ??? Puan';
      $('card-points-badge').className = 'px-3.5 py-1 rounded-full text-sm font-extrabold bg-purple-500/20 border border-purple-400/50 text-purple-200';
    } else {
      const sign = card.basePoints >= 0 ? '+' : '';
      $('card-points-badge').textContent = `⭐ ${sign}${card.basePoints} Puan`;
      $('card-points-badge').className = card.basePoints >= 0
        ? 'px-3.5 py-1 rounded-full text-sm font-extrabold bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
        : 'px-3.5 py-1 rounded-full text-sm font-extrabold bg-rose-500/20 border border-rose-400/50 text-rose-300';
    }

    $('card-emoji').textContent = card.emoji;
    $('card-name').textContent = card.name;
    $('card-desc').textContent = card.description;

    $('current-bid-amount').textContent = `${auc.currentBid}$`;
    $('current-bidder-name').textContent = auc.highestBidderName
      ? `👑 ${auc.highestBidderName}`
      : 'Henüz teklif yok';

    // Reveal durumu
    const revealBanner = $('reveal-banner');
    if (state.phase === 'reveal' && auc.lastResult) {
      $('auction-status-label').textContent = auc.lastResult.sold ? 'SATILDI!' : 'TEKLİF GELMEDİ — GEÇİLDİ';
      revealBanner.classList.remove('hidden');
      if (auc.lastResult.sold) {
        revealBanner.className = 'mt-5 p-4 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 text-emerald-100 font-display text-lg md:text-xl font-bold';
        revealBanner.textContent = `${auc.lastResult.winnerAvatar} ${auc.lastResult.winnerName}, ${auc.lastResult.price}$ karşılığında "${auc.lastResult.card.name}" kartını kaptı!${auc.lastResult.wasMystery ? ' 🎁 (Sürpriz Kutu Açıldı!)' : ''}`;
      } else {
        revealBanner.className = 'mt-5 p-4 rounded-2xl bg-slate-800/90 border-2 border-slate-600 text-slate-300 font-display text-lg font-bold';
        revealBanner.textContent = `Kimse teklif vermedi! "${auc.lastResult.card.name}" rafa kalktı.`;
      }
    } else {
      $('auction-status-label').textContent = 'TEKLİFLER AÇIK!';
      revealBanner.classList.add('hidden');
    }

    // Teklif butonları
    const isAuction = state.phase === 'auction';
    const isHighest = auc.highestBidderId === myPlayerId;
    const isPassed = me?.passed;

    const b1 = auc.currentBid + 1;
    const b2 = auc.currentBid + 2;
    const b5 = auc.currentBid + 5;

    $('lbl-bid-1').textContent = `${b1}$`;
    $('lbl-bid-2').textContent = `${b2}$`;
    $('lbl-bid-5').textContent = `${b5}$`;
    $('lbl-bid-allin').textContent = `${myBudget}$`;

    $('btn-bid-1').disabled = !isAuction || isHighest || myBudget < b1;
    $('btn-bid-2').disabled = !isAuction || isHighest || myBudget < b2;
    $('btn-bid-5').disabled = !isAuction || isHighest || myBudget < b5;
    $('btn-bid-allin').disabled = !isAuction || isHighest || myBudget <= auc.currentBid;
    $('btn-pass').disabled = !isAuction || isHighest || isPassed;
    $('lbl-pass-title').textContent = isPassed ? 'PAS GEÇİLDİ' : 'PAS GEÇ';

    // Oyuncular ve sepetleri
    const playersEl = $('auction-players');
    playersEl.innerHTML = '';
    state.players.forEach((p) => {
      const leading = auc.highestBidderId === p.id;
      const itemsHtml = p.items.length
        ? p.items.map((it) => `<span title="${escapeHtml(it.name)} (${it.paidPrice}$)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 text-xs">${it.emoji} <span class="text-slate-300">${escapeHtml(it.name.slice(0, 14))}${it.name.length > 14 ? '…' : ''}</span></span>`).join('')
        : '<span class="text-xs text-slate-500 italic">Sepet boş</span>';

      const div = document.createElement('div');
      div.className = `p-3 rounded-2xl border transition ${
        leading ? 'bg-yellow-400/10 border-yellow-400/70' : 'bg-slate-900/75 border-slate-700/70'
      }`;
      div.innerHTML = `
        <div class="flex items-center justify-between mb-1.5">
          <div class="font-bold text-sm flex items-center gap-1.5">
            <span>${escapeHtml(p.avatar)}</span>
            <span>${escapeHtml(p.name)}</span>
            ${p.passed ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">PAS</span>' : ''}
            ${leading ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-yellow-400 text-slate-950 font-extrabold">LİDER</span>' : ''}
          </div>
          <span class="font-display font-bold text-yellow-300">${p.budget}$</span>
        </div>
        <div class="flex flex-wrap gap-1">${itemsHtml}</div>
      `;
      playersEl.appendChild(div);
    });

    // Geri sayım döngüsü
    startTimerLoop(state);
  }

  function startTimerLoop(state) {
    if (timerRaf) cancelAnimationFrame(timerRaf);
    if (state.phase !== 'auction' || !state.auction) {
      $('timer-text').textContent = state.phase === 'reveal' ? 'SATILDI!' : '0.0s';
      $('timer-text').classList.remove('timer-urgent');
      $('timer-bar').style.width = '0%';
      return;
    }

    const totalMs = state.settings.turnDuration * 1000;
    const clockOffset = state.auction.serverTime - Date.now();
    const endsAt = state.auction.endsAt;

    function tick() {
      const remaining = Math.max(0, endsAt - (Date.now() + clockOffset));
      const sec = remaining / 1000;
      $('timer-text').textContent = `${sec.toFixed(1)}s`;
      $('timer-bar').style.width = `${Math.min(100, (remaining / totalMs) * 100)}%`;

      const ceilSec = Math.ceil(sec);
      if (sec <= 3.0 && sec > 0) {
        $('timer-text').classList.add('timer-urgent');
        if (lastCountdownSec !== ceilSec) {
          lastCountdownSec = ceilSec;
          SFX.tickUrgent();
        }
      } else {
        $('timer-text').classList.remove('timer-urgent');
        lastCountdownSec = null;
      }

      if (remaining > 0 && roomState?.phase === 'auction') {
        timerRaf = requestAnimationFrame(tick);
      }
    }
    tick();
  }

  function startJudgingAnimation() {
    let idx = 0;
    $('judging-subtitle').textContent = JUDGING_QUOTES[0];
    if (judgingMsgInterval) clearInterval(judgingMsgInterval);
    judgingMsgInterval = setInterval(() => {
      idx = (idx + 1) % JUDGING_QUOTES.length;
      $('judging-subtitle').textContent = JUDGING_QUOTES[idx];
    }, 1500);
  }

  function renderResults(state) {
    if (judgingMsgInterval) {
      clearInterval(judgingMsgInterval);
      judgingMsgInterval = null;
    }
    const res = state.results;
    if (!res) return;

    const isHost = state.hostId === myPlayerId;
    $('btn-return-lobby').classList.toggle('hidden', !isHost);
    $('results-wait-host').classList.toggle('hidden', isHost);

    $('results-provider-label').textContent = res.providerLabel || 'AI Jüri';

    const winner = res.rankings[0];
    $('results-winner-headline').textContent = winner
      ? `👑 ${winner.avatar} ${winner.name} — ${winner.totalScore} Puan!`
      : 'Oyun Tamamlandı!';

    const verdictKey = `${state.code}_${res.verdict}`;
    if (verdictTypedForRoom !== verdictKey) {
      verdictTypedForRoom = verdictKey;
      typewriter($('results-verdict'), res.verdict, 18);
      SFX.fanfare();
      launchConfetti(140);
      setTimeout(() => launchConfetti(90), 900);
    }

    // Podyum (1., 2., 3.)
    const podiumEl = $('results-podium');
    podiumEl.innerHTML = '';
    const top3 = res.rankings.slice(0, 3);
    const podiumOrder = top3.length >= 2 ? [top3[1], top3[0], top3[2]].filter(Boolean) : top3;

    podiumOrder.forEach((p) => {
      const rank = res.rankings.indexOf(p) + 1;
      const styles = {
        1: { border: 'border-yellow-400', bg: 'from-yellow-500/25 to-amber-900/20', medal: '🥇 1. ŞAMPİYON', pad: 'py-8' },
        2: { border: 'border-slate-300', bg: 'from-slate-400/20 to-slate-900/40', medal: '🥈 2. İKİNCİ', pad: 'py-6' },
        3: { border: 'border-amber-600', bg: 'from-amber-700/20 to-slate-900/40', medal: '🥉 3. ÜÇÜNCÜ', pad: 'py-5' }
      }[rank] || { border: 'border-slate-600', bg: 'from-slate-800 to-slate-900', medal: `#${rank}`, pad: 'py-5' };

      const card = document.createElement('div');
      card.className = `bg-gradient-to-b ${styles.bg} border-2 ${styles.border} rounded-3xl px-5 ${styles.pad} text-center shadow-xl`;
      card.innerHTML = `
        <div class="text-xs font-extrabold uppercase tracking-wider text-slate-200 mb-2">${styles.medal}</div>
        <div class="text-5xl mb-2">${escapeHtml(p.avatar)}</div>
        <div class="font-display text-2xl font-bold text-white">${escapeHtml(p.name)}</div>
        <div class="inline-block mt-2 px-3 py-1 rounded-full bg-pink-500/25 border border-pink-400/50 text-pink-200 text-xs font-extrabold">
          🏷️ ${escapeHtml(p.badge)}
        </div>
        <div class="font-display text-4xl font-bold text-yellow-300 mt-3">${p.totalScore} <span class="text-base text-slate-300">puan</span></div>
        <div class="text-xs text-slate-400 mt-1">Eşya: ${p.baseScore} + AI Sinerji: +${p.synergyScore}</div>
      `;
      podiumEl.appendChild(card);
    });

    // Tüm Oyuncuların AI Jüri Karnesi
    const cardsEl = $('results-cards');
    cardsEl.innerHTML = '';
    res.rankings.forEach((p, idx) => {
      const itemsHtml = p.items.length
        ? p.items.map((it) => `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-700 text-xs">
              <span>${it.emoji}</span>
              <span class="font-semibold text-slate-200">${escapeHtml(it.name)}</span>
              <span class="text-yellow-300 font-bold">(${it.paidPrice}$)</span>
              ${it.wasMystery ? '<span title="Sürpriz Kutudan Çıktı">🎁</span>' : ''}
            </span>`).join('')
        : '<span class="text-xs text-slate-500 italic">Sepette hiç eşya yok!</span>';

      const el = document.createElement('div');
      el.className = 'bg-[#151934]/95 border-2 border-indigo-500/35 rounded-3xl p-5 shadow-xl';
      el.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div class="flex items-center gap-3">
            <span class="font-display text-2xl font-bold text-slate-400">#${idx + 1}</span>
            <span class="text-3xl">${escapeHtml(p.avatar)}</span>
            <div>
              <div class="font-display text-xl font-bold text-white">${escapeHtml(p.name)}</div>
              <span class="inline-block px-2.5 py-0.5 rounded-full bg-pink-500/20 border border-pink-400/40 text-pink-200 text-xs font-bold">
                🏅 ${escapeHtml(p.badge)}
              </span>
            </div>
          </div>
          <div class="text-right">
            <div class="font-display text-3xl font-bold text-yellow-300">${p.totalScore}</div>
            <div class="text-[11px] text-slate-400">Eşya ${p.baseScore} • AI +${p.synergyScore}</div>
          </div>
        </div>

        <div class="mb-3 px-3.5 py-2 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-200 text-xs font-bold">
          ⚡ Sinerji: ${escapeHtml(p.synergyTag)} (+${p.synergyScore} puan) • Kalan Bütçe: ${p.remainingBudget}$
        </div>

        <p class="text-slate-200 text-sm leading-relaxed mb-4 bg-slate-900/60 p-3.5 rounded-2xl border border-slate-800">
          “${escapeHtml(p.review)}”
        </p>

        <div class="flex flex-wrap gap-1.5">${itemsHtml}</div>
      `;
      cardsEl.appendChild(el);
    });
  }

  // --- Socket Dinleyicileri ---
  socket.on('room_state', (state) => {
    const prevPhase = lastPhase;
    roomState = state;
    lastPhase = state.phase;

    if (state.phase === 'lobby') {
      showScreen('screen-lobby');
      renderLobby(state);
    } else if (state.phase === 'auction' || state.phase === 'reveal') {
      showScreen('screen-auction');
      if (state.phase === 'reveal' && prevPhase === 'auction') {
        if (state.auction?.lastResult?.wasMystery) {
          SFX.mystery();
        } else {
          SFX.gavel();
        }
        if (state.auction?.lastResult?.sold && state.auction.lastResult.winnerId === myPlayerId) {
          launchConfetti(60);
        }
      }
      renderAuction(state);
    } else if (state.phase === 'judging') {
      showScreen('screen-judging');
      if (prevPhase !== 'judging') startJudgingAnimation();
    } else if (state.phase === 'results') {
      showScreen('screen-results');
      renderResults(state);
    }
  });

  socket.on('bid_placed', ({ playerName, amount, isAllIn }) => {
    SFX.bid();
    const gavel = $('gavel-icon');
    if (gavel) {
      gavel.classList.remove('gavel-hit');
      void gavel.offsetWidth;
      gavel.classList.add('gavel-hit');
    }
    const bidBox = $('highest-bid-box');
    if (bidBox) {
      bidBox.classList.remove('bid-pop');
      void bidBox.offsetWidth;
      bidBox.classList.add('bid-pop');
    }
    if (isAllIn) {
      showToast(`🔥 ${playerName} ALL-IN YAPTI! (${amount}$)`, 'success');
    }
  });

  socket.on('history_sync', ({ historyKey, updatedSeenIds, historyWasReset }) => {
    if (!historyKey || !Array.isArray(updatedSeenIds)) return;
    const historyMap = loadLocalSeenHistory();
    historyMap[historyKey] = updatedSeenIds;
    saveLocalSeenHistory(historyMap);
    if (historyWasReset) {
      showToast('🔄 Bu kategorideki tüm kartlar görüldü, deste tazelendi!', 'info');
    }
  });

  socket.on('chat_message', appendChatMessage);
  socket.on('reaction_burst', ({ emoji, name }) => spawnFloatingEmoji(emoji, name));

  // Başlangıç
  initAvatarPicker();
  loadCategories();
})();
