/**
 * 20 Dolar Oyunu — Yapay Zeka (AI Judge) Değerlendirme Motoru
 * - Gemini API ve OpenAI API desteği (Node 18+ yerleşik fetch ile sıfır ekstra bağımlılık)
 * - API anahtarı yoksa veya hata verirse 12 kategoriye özel kombo/sinerji kurallarıyla
 *   çalışan esprili "Local Rule-Based Fallback AI Judge"
 */

const CATEGORY_COMBOS = {
  'turk-yemekleri': [
    {
      name: 'Kalori Vicdanı / Çelişkiler Prensi',
      bonus: 22,
      badge: 'Çelişkiler Prensi',
      check: (ids, tags) => ids.includes('diyet-kola') && (tags.includes('heavy') || ids.includes('lahmacun') || ids.includes('manti') || ids.includes('iskender')),
      line: (p) => `${p.name}, ağır kalorili efsanelerin yanına Diyet Kola sıkıştırarak beslenme bilimine meydan okumuş.`
    },
    {
      name: 'Pazar Günü Gurme Klasiği',
      bonus: 28,
      badge: 'Gurme Krallığı',
      check: (ids) => (ids.includes('iskender') || ids.includes('adana-kebap')) && (ids.includes('baklava') || ids.includes('kunefe')) && ids.includes('cay'),
      line: (p) => `${p.name}, ana yemek + tatlı + tavşan kanı çay üçlüsüyle jüriyi masada ağlattı.`
    },
    {
      name: 'Milli İkili: Kuru-Pilav',
      bonus: 24,
      badge: 'Lokanta Efsanesi',
      check: (ids) => ids.includes('kuru-fasulye') && ids.includes('pilav'),
      line: (p) => `${p.name}, Kuru Fasulye ve Pilav'ı buluşturarak Türkiye'nin en kutsal gastronomi ittifakını kurmuş.`
    },
    {
      name: 'Gece 03:00 Mide Fesadı Ekspresi',
      bonus: 20,
      badge: 'Gece Kuşu Gurme',
      check: (ids) => ids.includes('kokorec') && (ids.includes('midye') || ids.includes('cig-kofte') || ids.includes('salgam')),
      line: (p) => `${p.name}, gece yarısı sokak lezzetlerini toplayıp ertesi sabahki mide yanmasını şimdiden rezerve etmiş.`
    }
  ],
  'hayal-evi': [
    {
      name: 'Zıt Kutuplar / Trajikomik Lüks',
      bonus: 25,
      badge: 'Müteahhit Kurbanı',
      check: (ids, tags) => tags.includes('luxury') && (ids.includes('kuflu-bodrum') || ids.includes('catisiz-banyo') || ids.includes('gurultulu-komsu')),
      line: (p) => `${p.name}, saray konforuyla gecekondu dramını aynı tapuda buluşturarak mimarlık tarihine geçmiş!`
    },
    {
      name: 'Milyarder Şovu',
      bonus: 24,
      badge: 'Görgüsüz Milyarder',
      check: (ids) => ids.includes('altin-klozet') && (ids.includes('helikopter-pisti') || ids.includes('jakuzili-teras') || ids.includes('sonsuzluk-havuzu')),
      line: (p) => `${p.name}, "para var huzur var, estetik opsiyonel" mottosuyla altın varaklı bir şato kurmuş.`
    },
    {
      name: 'Gizli Ajan Malikanesi',
      bonus: 26,
      badge: '007 Mimar',
      check: (ids) => ids.includes('gizli-kutuphane') && (ids.includes('gizli-siginak') || ids.includes('sarap-mahzeni')),
      line: (p) => `${p.name}, döner kitaplıklı gizli geçitlerle Batman'i kıskandıracak bir karargah tasarlamış.`
    },
    {
      name: 'Evden Hiç Çıkmama Paketi',
      bonus: 22,
      badge: 'Ev Kuşu Baronu',
      check: (ids) => ids.includes('sinema-odasi') && (ids.includes('oyun-odasi') || ids.includes('akilli-mutfak')),
      line: (p) => `${p.name}, dış dünyayla tüm bağını koparmak için kusursuz bir konfor sığınağı kurmuş.`
    }
  ],
  'super-kahraman': [
    {
      name: 'Kaos ve Lazer İttifakı',
      bonus: 24,
      badge: 'Kaos Yöneticisi',
      check: (ids) => ids.includes('lazer-kedi') && (ids.includes('kedi-ordusu') || ids.includes('wifi-kesici')),
      line: (p) => `${p.name}, düşmanları yenmek yerine dünyayı kedilere teslim edecek bir plan kurmuş gibi.`
    },
    {
      name: 'Karanlık Geçmiş & Sıcak Çorba',
      bonus: 25,
      badge: 'Terapi Ekibi Lideri',
      check: (ids) => ids.includes('depresif-milyarder') && ids.includes('iyilestiren-anne'),
      line: (p) => `${p.name}, depresif milyardere şifacı çorbası içirerek tüm travmaları tek bölümde çözmüş!`
    },
    {
      name: 'Kafeinli Hız & Zaman Bükücü',
      bonus: 23,
      badge: 'Son Saniye Kahramanı',
      check: (ids) => ids.includes('3sn-zaman') && (ids.includes('kahve-hizi') || ids.includes('kalkan-kurye')),
      line: (p) => `${p.name}, zamanı geri alıp espresso içerek evrenin en telaşlı ama etkili timini kurmuş.`
    },
    {
      name: 'Mahalle İstihbarat Teşkilatı',
      bonus: 22,
      badge: 'Dedikodu İstihbarat Şefi',
      check: (ids) => ids.includes('zihin-okuyan-dedikoducu') && (ids.includes('kedi-ordusu') || ids.includes('gorunmez-horlayan')),
      line: (p) => `${p.name}, kötü adamlar daha planı düşünürken tüm mahalleye duyuran rakipsiz bir istihbarat ağı kurmuş.`
    }
  ],
  'zombi-kiyameti': [
    {
      name: 'Kıyamet Fatihi Tam Donanım',
      bonus: 28,
      badge: 'Kıyamet Fatihi',
      check: (ids) => ids.includes('zirhli-karavan') && (ids.includes('su-aritma') || ids.includes('kurt-kopegi') || ids.includes('doktor-dost')),
      line: (p) => `${p.name}, zombi kıyametini 5 yıldızlı kamp tatiline çevirecek efsane bir hayatta kalma kombosu yapmış.`
    },
    {
      name: 'Zombilere Parti Davetiyesi',
      bonus: 18,
      badge: 'Zombi Mıknatısı',
      check: (ids) => (ids.includes('havai-fisek') || ids.includes('parlak-neon-ceket')) && (ids.includes('curuk-siginak') || ids.includes('sarji-5-telsiz')),
      line: (p) => `${p.name}, karanlıkta parlayıp havai fişek atarak zombilere konum paylaşmış; cesaretine +18 absürtlük puanı!`
    },
    {
      name: 'Sessiz Avcı & Sadık Dost',
      bonus: 24,
      badge: 'Sessiz Efsane',
      check: (ids) => (ids.includes('katana') || ids.includes('pasli-levye')) && ids.includes('kurt-kopegi'),
      line: (p) => `${p.name}, mermisiz ve sessizce ilerleyen tam bir sinematik kıyamet kahramanı olmuş.`
    }
  ],
  'futbol-draft': [
    {
      name: 'Şampiyonlar Ligi Omurgası',
      bonus: 27,
      badge: 'Taktik İmparatoru',
      check: (ids) => ids.includes('prime-golcu') && (ids.includes('maestro-10') || ids.includes('taktik-hoca')) && ids.includes('cizgi-kaleci'),
      line: (p) => `${p.name}, kaleden forvete kusursuz bir omurga kurup kupayı sezon başlamadan müzeye koymuş.`
    },
    {
      name: 'Hakem ve Kart Kaosu',
      bonus: 22,
      badge: 'Derbi Kaos Mimarı',
      check: (ids) => ids.includes('kirmizi-stoper') && (ids.includes('var-hakemi') || ids.includes('cim-bakimcisi')),
      line: (p) => `${p.name}, maçı futbolla değil VAR odası ve kasap stoperle kazanmaya yemin etmiş!`
    },
    {
      name: 'Kendi Kalesine Destan',
      bonus: 16,
      badge: 'Trajikomik Başkan',
      check: (ids) => ids.includes('kendi-kalesi') && (ids.includes('cam-yildiz') || ids.includes('hizli-kanat')),
      line: (p) => `${p.name}, taraftara kalp krizi garantili, spor programlarına 6 ay malzeme verecek bir kadro toplamış.`
    }
  ],
  'tatil-rotasi': [
    {
      name: 'Milyonerin Rüya Kaçamağı',
      bonus: 26,
      badge: 'VIP Gezgin',
      check: (ids) => ids.includes('5-yildiz-otel') && (ids.includes('tekne-turu') || ids.includes('business-class') || ids.includes('spa-masaj')),
      line: (p) => `${p.name}, tatil değil resmen kraliyet dinlencesi planlamış; dönerken gerçek hayata adapte olamayacak.`
    },
    {
      name: 'Bavulsuz & Vizesiz Dram',
      bonus: 20,
      badge: 'Balkon Turisti',
      check: (ids) => (ids.includes('vize-reddi') || ids.includes('kaybolan-bavul')) && (ids.includes('muson-yagmuru') || ids.includes('gunes-yanigi')),
      line: (p) => `${p.name}, Murphy Kanunları'nın canlı kanıtı gibi bir tatil rotası çizmiş; belgeseli çekilir!`
    },
    {
      name: 'Sırt Çantalı Gurme',
      bonus: 22,
      badge: 'Özgür Ruh',
      check: (ids) => (ids.includes('cadir-kampi') || ids.includes('hostel-odasi')) && (ids.includes('sokak-lezzetleri') || ids.includes('yerel-rehber')),
      line: (p) => `${p.name}, az parayla maksimum macera ve lezzet peşinde koşan gerçek bir gezgin ruhu taşımış.`
    }
  ],
  'teknoloji-sirketi': [
    {
      name: 'Milyar Dolarlık Unicorn',
      bonus: 28,
      badge: 'Unicorn Kurucusu',
      check: (ids) => ids.includes('ai-algoritma') && (ids.includes('melek-yatirimci') || ids.includes('dahi-uykucu')),
      line: (p) => `${p.name}, Silikon Vadisi'nin rüyasını kurmuş; yatırımcılar kapıda sıraya girdi bile!`
    },
    {
      name: 'Cuma 18:00 Prod Faciası',
      bonus: 22,
      badge: 'Hotfix Kahramanı',
      check: (ids) => (ids.includes('coken-sunucu') || ids.includes('spagetti-kod') || ids.includes('bug-canavari')) && (ids.includes('stajyer-ordusu') || ids.includes('sinirsiz-kahve')),
      line: (p) => `${p.name}, stajyer ordusu ve kahve eşliğinde cuma akşamı çöken sunucuyu kurtarmaya çalışan gerçek bir start-up dramı yazmış.`
    },
    {
      name: 'Kültür & Konfor Cenneti',
      bonus: 23,
      badge: 'Yılın İşvereni',
      check: (ids) => ids.includes('remote-calisma') && (ids.includes('sinirsiz-kahve') || ids.includes('langirt-masasi')),
      line: (p) => `${p.name}, LinkedIn'de herkesin başvurmak için yarıştığı o hayal ofisi kurmuş.`
    }
  ],
  'tarihi-ordu': [
    {
      name: 'Fetih Komutanı',
      bonus: 28,
      badge: 'Cihan Hükümdarı',
      check: (ids) => ids.includes('sahi-topu') && (ids.includes('yeniceri') || ids.includes('mehter')),
      line: (p) => `${p.name}, Şahi Topu ve Yeniçeri disipliniyle tarih kitaplarına altın harflerle yazılacak bir ordu kurmuş.`
    },
    {
      name: 'Gölge Diplomasi & Zeka',
      bonus: 24,
      badge: 'Gölge Stratejist',
      check: (ids) => ids.includes('casus-agi') && (ids.includes('truva-ati') || ids.includes('ipek-yolu')),
      line: (p) => `${p.name}, kılıç çekmeden masa başında ve kale içinden savaş kazanan kurnaz bir deha!`
    },
    {
      name: 'İçeriden Çöken İmparatorluk',
      bonus: 18,
      badge: 'Saray Entrikacısı',
      check: (ids) => ids.includes('hain-vezir') && (ids.includes('veba-salgini') || ids.includes('kale-surlari')),
      line: (p) => `${p.name}, dış düşmana gerek bırakmayan tam bir saray dizisi sezonu hazırlamış.`
    }
  ],
  'film-studyosu': [
    {
      name: 'Oscar Süpüren Başyapıt',
      bonus: 28,
      badge: 'Oscar Avcısı',
      check: (ids) => ids.includes('oscar-basrol') && (ids.includes('efsane-muzik') || ids.includes('dahi-senaryo') || ids.includes('vizyoner-yonetmen')),
      line: (p) => `${p.name}, Akademi Ödülleri'nde konuşma yapmaktan yorulacak bir sinema şaheseri toplamış.`
    },
    {
      name: 'Kült So-Bad-It\'s-Good Facia',
      bonus: 23,
      badge: 'Kült Yönetmen',
      check: (ids) => ids.includes('kotu-cgi') && (ids.includes('senaryo-krizi') || ids.includes('spoiler-oyuncu')),
      line: (p) => `${p.name}, o kadar kötü ki 10 yıl sonra gece yarısı sinemalarında alkışlanacak bir kült film çekmiş!`
    },
    {
      name: 'Gişe Para Basma Makinesi',
      bonus: 24,
      badge: 'Gişe Baronu',
      check: (ids) => (ids.includes('viral-fragman') || ids.includes('devam-filmi')) && (ids.includes('misir-sponsoru') || ids.includes('gizli-cameo')),
      line: (p) => `${p.name}, sanat eleştirmenlerini boş verip doğrudan 1 milyar dolarlık gişeyi hedeflemiş.`
    }
  ],
  'uzay-kolonisi': [
    {
      name: 'Mars\'ın Yeni Medeniyeti',
      bonus: 28,
      badge: 'Galaksi Mimarı',
      check: (ids) => ids.includes('oksijen-jenerator') && (ids.includes('hidroponik-sera') || ids.includes('meteor-kalkani') || ids.includes('fuzyon-reaktoru')),
      line: (p) => `${p.name}, Mars'ta sadece hayatta kalmakla kalmayıp 500 yıllık imparatorluk temeli atmış.`
    },
    {
      name: 'Bilimkurgu Korku Senaryosu',
      bonus: 21,
      badge: 'Uzay Dramı Kahramanı',
      check: (ids) => (ids.includes('asi-ai') || ids.includes('kacak-kubbe')) && (ids.includes('uzayli-evcil') || ids.includes('uzay-korsani')),
      line: (p) => `${p.name}, uzay üssü değil doğrudan "Alien" devam filmi seti kurmuş!`
    },
    {
      name: 'Galaktik Zenginlik',
      bonus: 24,
      badge: 'Asteroit Baronu',
      check: (ids) => ids.includes('uzay-madenciligi') && (ids.includes('uzay-otel') || ids.includes('isinlanma-odasi')),
      line: (p) => `${p.name}, uzayı turizm ve maden cennetine çevirip galaksinin ilk trilyoneri olmuş.`
    }
  ],
  'ruya-garaji': [
    {
      name: 'V8 & Sınırsız Depo Rüyası',
      bonus: 27,
      badge: 'Hız Tanrısı',
      check: (ids) => ids.includes('sinirsiz-yakit') && (ids.includes('amerikan-kasi') || ids.includes('italyan-super') || ids.includes('jdm-drift')),
      line: (p) => `${p.name}, yakıt derdi olmadan benzin kokusu ve egzoz senfonisiyle yaşayan gerçek bir petrolhead!`
    },
    {
      name: 'Sanayi Sitesi VIP Üyesi',
      bonus: 22,
      badge: 'Sanayi Müdavimi',
      check: (ids) => (ids.includes('modifiye-tofas') || ids.includes('hararet-radyator') || ids.includes('patlak-lastik')) && (ids.includes('cekici-hizmeti') || ids.includes('motor-ustasi')),
      line: (p) => `${p.name}, arabadan çok sanayi ustasıyla vakit geçirecek ama o çay sohbetlerinin tadına doyamayacak.`
    },
    {
      name: 'Radardan Kaçmayan Koleksiyon',
      bonus: 19,
      badge: 'Asfalt Haydutu',
      check: (ids) => ids.includes('radar-cezasi') && (ids.includes('elektrikli-spor') || ids.includes('yaris-motoru') || ids.includes('italyan-super')),
      line: (p) => `${p.name}, hız limitlerini "tavsiye" olarak gören adrenalin dolu bir garaj kurmuş.`
    }
  ],
  'luks-restoran': [
    {
      name: '3 Michelin Yıldızlı Mükemmeliyet',
      bonus: 29,
      badge: 'Michelin Efsanesi',
      check: (ids) => ids.includes('michelin-sef') && (ids.includes('bogaz-manzara') || ids.includes('organik-ciftlik') || ids.includes('gizli-sos')),
      line: (p) => `${p.name}, 6 ay sonrasına bile masa bulunamayan, eleştirmenlerin ayakta alkışladığı bir gastronomi mabedi kurmuş.`
    },
    {
      name: 'Zabıta & Müfettiş Kabusu',
      bonus: 20,
      badge: 'Mühür Koleksiyoncusu',
      check: (ids) => (ids.includes('bozuk-buzdolabi') || ids.includes('fare-mutfak') || ids.includes('kaba-garson')) && (ids.includes('gurme-elestirmen') || ids.includes('influencer-ordusu')),
      line: (p) => `${p.name}, müfettiş ve influencerların gözü önünde mutfak kaosu yaşatarak haber bültenlerine çıkmış!`
    },
    {
      name: 'Instagram & Şov Restoranı',
      bonus: 23,
      badge: 'Viral Restorancı',
      check: (ids) => ids.includes('altin-steak') && (ids.includes('viral-tatli') || ids.includes('influencer-ordusu') || ids.includes('mikro-porsiyon')),
      line: (p) => `${p.name}, müşteriyi doyurmaktan çok Instagram story'lerini doyurmaya odaklanan dahi bir işletmeci.`
    }
  ]
};

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function buildLocalFallbackEvaluation({ category, players, initialBudget }) {
  const categoryCombos = CATEGORY_COMBOS[category.id] || [];

  const evaluated = players.map((player) => {
    const items = player.items || [];
    const ids = items.map((i) => i.id);
    const allTags = items.flatMap((i) => i.tags || []);
    const baseScore = items.reduce((sum, i) => sum + (i.basePoints || 0), 0);
    const totalSpent = initialBudget - player.budget;
    const cursedItems = items.filter((i) => i.rarity === 'cursed');
    const epicItems = items.filter((i) => i.rarity === 'epic');
    const mysteryItems = items.filter((i) => i.wasMystery);

    let synergyScore = 0;
    const synergyNotes = [];
    let chosenBadge = null;
    const reviewParts = [];

    // 1) Sepet boşsa
    if (items.length === 0) {
      synergyScore = 5;
      chosenBadge = 'Cimri Banka Memuru';
      synergyNotes.push('Sıfır Harcama Tasarrufu +5');
      reviewParts.push(
        `${player.name}, bütün açık artırma boyunca cebindeki ${initialBudget}$'a sarılıp vitrin gezmekle yetinmiş.`,
        `${category.name} kategorisinde tek bir parça bile almayarak "en güvenli yatırım hiç harcamamaktır" felsefesini seçmiş ama jüri burada cesaret arar!`
      );
    } else {
      // 2) Kategoriye özel kombo kontrolleri
      for (const combo of categoryCombos) {
        if (combo.check(ids, allTags)) {
          synergyScore += combo.bonus;
          synergyNotes.push(`${combo.name} +${combo.bonus}`);
          if (!chosenBadge) chosenBadge = combo.badge;
          reviewParts.push(combo.line(player));
        }
      }

      // 3) Genel davranış ve sinerji kuralları
      if (epicItems.length >= 2) {
        synergyScore += 18;
        synergyNotes.push('Ağır Top Koleksiyonu +18');
        if (!chosenBadge) chosenBadge = 'VIP Koleksiyoncu';
      }

      if (cursedItems.length >= 2) {
        synergyScore += 12;
        synergyNotes.push('Trajikomedi Cesareti +12');
        if (!chosenBadge) chosenBadge = 'Felaket Mıknatısı';
        reviewParts.push(
          `Sepete ${cursedItems.map((c) => `"${c.name}"`).join(' ve ')} gibi lanetli parçaları doldurarak adeta kara mizah şovu yapmış.`
        );
      } else if (cursedItems.length === 1 && epicItems.length >= 1) {
        synergyScore += 14;
        synergyNotes.push('Tatlı-Ekşi Kontrast +14');
        reviewParts.push(
          `"${epicItems[0].name}" gibi bir şaheserin yanına "${cursedItems[0].name}" koymak tam bir cesaret (ya da panik teklifi) örneği!`
        );
      }

      if (mysteryItems.length >= 2) {
        synergyScore += 15;
        synergyNotes.push('Sürpriz Kutu Kumarbazı +15');
        if (!chosenBadge) chosenBadge = 'Gizem Avcısı';
        reviewParts.push(
          `Gözü kapalı ${mysteryItems.length} sürpriz kutuya dalarak masadaki en büyük kumarbaz olduğunu kanıtladı.`
        );
      }

      if (items.length === 1 && totalSpent >= initialBudget * 0.7) {
        synergyScore += 14;
        synergyNotes.push('Tek Kurşun All-In +14');
        if (!chosenBadge) chosenBadge = 'All-In Efsanesi';
        reviewParts.push(
          `Tüm servetini tek başına "${items[0].name}" uğruna yakarak "ya hep ya hiç" dedi.`
        );
      } else if (items.length >= 4) {
        synergyScore += 16;
        synergyNotes.push('Bolluk ve Çeşitlilik +16');
        if (!chosenBadge) chosenBadge = 'İndirim Canavarı';
        reviewParts.push(
          `${totalSpent}$ bütçeyle tam ${items.length} parça kapatarak gerçek bir açık artırma kurdu gibi avlandı.`
        );
      }

      // Temel çeşitlilik puanı
      const uniqueTags = new Set(allTags).size;
      const varietyBonus = clamp(Math.round(uniqueTags * 2.5), 6, 20);
      synergyScore += varietyBonus;
      if (synergyNotes.length === 0) {
        synergyNotes.push(`Tematik Uyum +${varietyBonus}`);
      }

      // Eğer özel cümle az kaldıysa genel komik eleştiri ekle
      const itemNames = items.slice(0, 3).map((i) => i.name).join(', ');
      if (reviewParts.length === 0) {
        reviewParts.push(
          `${player.name}, ${itemNames}${items.length > 3 ? ' ve dahası' : ''} ile ${category.name} arenasında iddialı bir sepet kurmuş.`
        );
      }

      if (player.budget >= initialBudget * 0.45) {
        reviewParts.push(
          `Cebinde hala ${player.budget}$ bırakması ise "keşke son turlarda biraz daha kesenin ağzını açsaydım" dedirtiyor.`
        );
      } else if (player.budget === 0) {
        reviewParts.push(
          `Son kuruşuna kadar (0$ kala) masaya koyması jüriyi duygulandırdı; bütçe disiplini sıfır, tutku 100!`
        );
      } else {
        reviewParts.push(
          `Toplam ${totalSpent}$ harcayıp ${baseScore} temel puan çıkarması fena sayılmaz ama rakiplerin gözü üstünde.`
        );
      }

      if (!chosenBadge) {
        if (baseScore >= 55) chosenBadge = 'Strateji Dehası';
        else if (baseScore <= 10) chosenBadge = 'Vizyonsuz Koleksiyoncu';
        else if (player.budget === 0) chosenBadge = 'Cüzdan Kurutan';
        else chosenBadge = 'Sürpriz Yarışmacı';
      }
    }

    synergyScore = clamp(Math.round(synergyScore), 0, 100);
    const totalScore = baseScore + synergyScore;

    return {
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      items,
      remainingBudget: player.budget,
      spentBudget: totalSpent,
      baseScore,
      synergyScore,
      synergyTag: synergyNotes.slice(0, 2).join(' • ') || 'Jüri Takdiri',
      totalScore,
      badge: chosenBadge,
      review: reviewParts.slice(0, 3).join(' ')
    };
  });

  evaluated.sort((a, b) => b.totalScore - a.totalScore || b.baseScore - a.baseScore || b.remainingBudget - a.remainingBudget);

  const winner = evaluated[0];
  const runnerUp = evaluated[1];

  let verdict = '';
  if (!winner) {
    verdict = 'Jüri masada kimseyi bulamadı, kupa müzeye kaldırıldı.';
  } else if (winner.items.length === 0) {
    verdict = `İnanılmaz ama gerçek: Kimse doğru düzgün alışveriş yapamayınca ${winner.name} en az hasarla zirveye oturdu!`;
  } else {
    const gap = runnerUp ? winner.totalScore - runnerUp.totalScore : winner.totalScore;
    verdict = `Jüri uzun (ve kahkahalı) tartışmaların ardından "${winner.badge}" unvanıyla ${winner.name}'i ${winner.totalScore} toplam puanla şampiyon ilan etti! ` +
      (runnerUp
        ? `${runnerUp.name} (${runnerUp.totalScore} puan) ile arasındaki ${gap} puanlık farkta özellikle "${winner.synergyTag}" sinerjisi belirleyici oldu.`
        : `Tek başına bile ortalığı kasıp kavurdu!`);
  }

  return {
    source: 'local-ai',
    providerLabel: 'Yerel AI Jüri Motoru',
    verdict,
    rankings: evaluated
  };
}

function buildPrompt({ category, players, initialBudget }) {
  const playerSummary = players.map((p) => {
    const baseScore = (p.items || []).reduce((s, i) => s + (i.basePoints || 0), 0);
    const itemList = (p.items || []).length
      ? p.items.map((i) => `${i.name} (Temel Puan: ${i.basePoints}, Ödenen: ${i.paidPrice}$, Nadirlik: ${i.rarity}${i.wasMystery ? ', Sürpriz Kutudan Çıktı!' : ''})`).join('; ')
      : 'HİÇBİR ŞEY ALMADI';
    return `- Oyuncu ID: "${p.id}" | Ad: "${p.name}" | Kalan Bütçe: ${p.budget}$ / ${initialBudget}$ | Temel Eşya Puanı: ${baseScore} | Sepet: ${itemList}`;
  }).join('\n');

  return `Sen "${category.name}" temalı "20 Dolar Oyunu" adlı açık artırma parti oyununun Yapay Zeka Jürisisin.
Jüri karakterin: ${category.judgePersona}.

Oyuncular ${initialBudget}$ bütçeyle açık artırmaya katıldı ve şu sepetleri oluşturdu:
${playerSummary}

GÖREVİN:
Her oyuncunun sepetini komik, hicivli, yaratıcı ve Türkçe bir dille değerlendir.
1. Her oyuncu için en az 2-3 cümlelik esprili bir jüri eleştirisi (review) yaz. Oyuncunun adını ve aldığı eşyalardan özellikle komik/uyumlu/çelişkili olanları mutlaka an.
2. Her oyuncu için 0 ile 100 arasında bir "synergyScore" (AI Yaratıcılık & Sinerji Skoru) ver. Birbirini tamamlayan eşyalara yüksek puan, zıt ama çok komik eşyalara sürpriz bonus, boş veya alakasız sepetlere düşük puan ver.
3. Her oyuncunun sinerjisini özetleyen kısa bir "synergyTag" (örn: "Zıt Kutuplar / Trajikomik Lüks +25" veya "Gurme Üçlüsü +30") yaz.
4. Her oyuncuya sepetine cuk oturan komik ve yaratıcı bir Türkçe "badge" (unvan, 2-4 kelime, örn: "Karbonhidrat Canavarı", "Müteahhit Kurbanı", "Çelişkiler Prensi") ata.
5. Tüm oyuncuların toplam puanına (baseScore + synergyScore) göre kazananı açıklayan 2-3 cümlelik eğlenceli bir "verdict" (Jüri Gerekçeli Karar) yaz.

SADECE geçerli bir JSON nesnesi döndür (markdown kod bloğu kullanma, ekstra açıklama ekleme):
{
  "verdict": "Jüri gerekçeli karar metni...",
  "players": [
    {
      "playerId": "oyuncu_id",
      "badge": "Özel Unvan",
      "synergyScore": 45,
      "synergyTag": "Kısa Sinerji Etiketi",
      "review": "2-3 cümlelik komik jüri eleştirisi..."
    }
  ]
}`;
}

function extractJson(text) {
  if (!text) throw new Error('Boş AI yanıtı');
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '');
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('JSON bloğu bulunamadı');
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

async function callGeminiAPI(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.9,
          responseMimeType: 'application/json'
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return extractJson(text);
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAIAPI(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.9,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Sen esprili, yaratıcı bir Türkçe parti oyunu yapay zeka jürisisin. Sadece geçerli JSON döndür.' },
          { role: 'user', content: prompt }
        ]
      })
    });
    if (!res.ok) {
      throw new Error(`OpenAI HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return extractJson(text);
  } finally {
    clearTimeout(timeout);
  }
}

function mergeExternalEvaluation(aiJson, players, initialBudget, source, providerLabel) {
  const aiMap = new Map();
  if (Array.isArray(aiJson.players)) {
    for (const p of aiJson.players) {
      if (p && p.playerId) aiMap.set(String(p.playerId), p);
    }
  }

  const rankings = players.map((player) => {
    const items = player.items || [];
    const baseScore = items.reduce((s, i) => s + (i.basePoints || 0), 0);
    const aiEntry = aiMap.get(String(player.id)) || {};
    const synergyScore = clamp(Math.round(Number(aiEntry.synergyScore) || 15), 0, 100);
    const totalScore = baseScore + synergyScore;

    return {
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      items,
      remainingBudget: player.budget,
      spentBudget: initialBudget - player.budget,
      baseScore,
      synergyScore,
      synergyTag: aiEntry.synergyTag || 'AI Sinerji Bonusu',
      totalScore,
      badge: aiEntry.badge || 'Gizemli Koleksiyoncu',
      review: aiEntry.review || `${player.name}, ${items.length} parça ile jüriyi şaşırtmayı başardı.`
    };
  });

  rankings.sort((a, b) => b.totalScore - a.totalScore || b.baseScore - a.baseScore || b.remainingBudget - a.remainingBudget);

  return {
    source,
    providerLabel,
    verdict: aiJson.verdict || `Jüri kararı kesinleşti: ${rankings[0]?.name || 'Şampiyon'} zirvede!`,
    rankings
  };
}

async function evaluateGame({ category, players, initialBudget, aiEnabled = true }) {
  // AI Modu kapalıysa klasik puanlama
  if (!aiEnabled) {
    const rankings = players.map((player) => {
      const items = player.items || [];
      const baseScore = items.reduce((s, i) => s + (i.basePoints || 0), 0);
      return {
        playerId: player.id,
        name: player.name,
        avatar: player.avatar,
        items,
        remainingBudget: player.budget,
        spentBudget: initialBudget - player.budget,
        baseScore,
        synergyScore: 0,
        synergyTag: 'Klasik Mod (AI Kapalı)',
        totalScore: baseScore,
        badge: baseScore >= 50 ? 'Puan Makinesi' : 'Klasik Yarışmacı',
        review: `${player.name}, ${items.length} eşya toplayarak saf eşya puanıyla ${baseScore} puana ulaştı.`
      };
    }).sort((a, b) => b.totalScore - a.totalScore || b.remainingBudget - a.remainingBudget);

    return {
      source: 'classic',
      providerLabel: 'Klasik Puanlama',
      verdict: `Klasik modda en yüksek eşya puanını toplayan ${rankings[0]?.name || 'Oyuncu'} (${rankings[0]?.totalScore || 0} puan) kazandı!`,
      rankings
    };
  }

  const provider = (process.env.AI_PROVIDER || 'auto').toLowerCase();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  const prompt = buildPrompt({ category, players, initialBudget });

  try {
    if ((provider === 'gemini' || provider === 'auto') && hasGemini) {
      const json = await callGeminiAPI(prompt);
      return mergeExternalEvaluation(json, players, initialBudget, 'gemini', 'Google Gemini AI Jüri');
    }
    if ((provider === 'openai' || provider === 'auto') && hasOpenAI) {
      const json = await callOpenAIAPI(prompt);
      return mergeExternalEvaluation(json, players, initialBudget, 'openai', 'OpenAI GPT Jüri');
    }
  } catch (err) {
    console.warn(`[AI Judge] Harici API hatası (${err.message}), Local Fallback AI Judge devreye alınıyor.`);
  }

  return buildLocalFallbackEvaluation({ category, players, initialBudget });
}

module.exports = {
  evaluateGame,
  buildLocalFallbackEvaluation
};
