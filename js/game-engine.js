// js/game-engine.js
let allMaterials = [];
let progressMap = {};
let activeJenjang = localStorage.getItem('active_jenjang') || 'tk_b';
let activeLevel = 1;
let starsByJenjang = {
  tk_b: Number(localStorage.getItem('calistung_stars_tk_b') || localStorage.getItem('calistung_stars') || 0),
  sd_4: Number(localStorage.getItem('calistung_stars_sd_4') || 0)
};

// Timer Sesi 10 Menit
let timerSeconds = 600;
let timerInterval = null;

// State Audio
let currentAudio = null;

// State Soal Aktif
let currentBaca = null;
let selectedTokens = [];
let bacaMistakeMade = false;
let bacaSolved = false;

let currentTulis = null;
let tulisSolved = false;

let currentHitung = null;
let hitungMistakeMade = false;
let hitungSolved = false;

// --- SUARA BAHASA INDONESIA (/api/tts + FALLBACK OFFLINE) ---
function speak(text) {
  if (!text) return;

  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  const audio = new Audio(`/api/tts?q=${encodeURIComponent(text)}`);
  currentAudio = audio;

  audio.play().catch(() => {
    if ('speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices();
      const idVoice =
        voices.find((v) => v.lang.toLowerCase().includes('id-id')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        voices.find((v) => v.name.toLowerCase().includes('indonesia'));

      const utter = new SpeechSynthesisUtterance(text);
      if (idVoice) utter.voice = idVoice;
      utter.lang = 'id-ID';
      utter.rate = 0.88;
      window.speechSynthesis.speak(utter);
    }
  });
}

// --- MUAT MATERI KHUSUS JENJANG AKTIF (ANTI-LIMIT 1000 BARIS SUPABASE) ---
async function loadMaterialsForActiveJenjang() {
  const dot = document.getElementById('syncDot');
  try {
    const { data: materiData, error: errMateri } = await supabaseClient
      .from('materi_calistung')
      .select('*')
      .eq('aktif', true)
      .eq('jenjang', activeJenjang)
      .range(0, 2999);

    if (errMateri) throw errMateri;
    allMaterials = materiData || [];

    const playerName = activeJenjang === 'sd_4' ? 'Sofia' : 'Sakti';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400';
    dot.title = `Terhubung (${allMaterials.length} soal ${playerName})`;
  } catch (err) {
    console.error('Supabase error:', err);
    dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
    dot.title = 'Gagal memuat data dari Supabase';
  }
}

// --- INISIALISASI & SINKRONISASI SUPABASE ---
async function initApp() {
  updateStarsDisplay();
  applyProfileUI(activeJenjang);

  try {
    await loadMaterialsForActiveJenjang();

    const { data: progData } = await supabaseClient
      .from('progres_penguasaan')
      .select('*')
      .range(0, 4999);

    progressMap = {};
    (progData || []).forEach(row => {
      progressMap[row.materi_id] = row;
    });

    const { data: logData } = await supabaseClient
      .from('log_sesi')
      .select('jenjang, bintang')
      .range(0, 4999);

    if (logData) {
      const tkDb = logData
        .filter(r => (r.jenjang || 'tk_b') === 'tk_b')
        .reduce((s, r) => s + (r.bintang || 0), 0);
      const sdDb = logData
        .filter(r => r.jenjang === 'sd_4')
        .reduce((s, r) => s + (r.bintang || 0), 0);

      starsByJenjang.tk_b = Math.max(starsByJenjang.tk_b, tkDb);
      starsByJenjang.sd_4 = Math.max(starsByJenjang.sd_4, sdDb);

      localStorage.setItem('calistung_stars_tk_b', starsByJenjang.tk_b);
      localStorage.setItem('calistung_stars_sd_4', starsByJenjang.sd_4);
      updateStarsDisplay();
    }
  } catch (err) {
    console.error('Init error:', err);
  }

  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}

function updateStarsDisplay() {
  document.getElementById('starCount').textContent = `⭐ ${starsByJenjang[activeJenjang] || 0}`;
  const prevTk = document.getElementById('previewStarsTk');
  const prevSd = document.getElementById('previewStarsSd');
  if (prevTk) prevTk.textContent = `⭐ ${starsByJenjang.tk_b} Bintang`;
  if (prevSd) prevSd.textContent = `⭐ ${starsByJenjang.sd_4} Bintang`;
}

// --- PILIH & TERAPKAN PROFIL PEMAIN ---
function openProfilePicker() {
  updateStarsDisplay();
  document.getElementById('profileOverlay').classList.remove('hidden');
}

async function selectProfile(jenjang) {
  activeJenjang = jenjang;
  localStorage.setItem('active_jenjang', jenjang);
  document.getElementById('profileOverlay').classList.add('hidden');
  applyProfileUI(jenjang);
  speak(
    jenjang === 'sd_4'
      ? 'Halo Sofia! Ayo mulai tantangan kelas 4.'
      : 'Halo Sakti! Ayo mulai bermain dan belajar.'
  );

  await loadMaterialsForActiveJenjang();
  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}

function applyProfileUI(jenjang) {
  const isSd = jenjang === 'sd_4';
  updateStarsDisplay();

  document.getElementById('appTitle').textContent = isSd ? '🚀 MISI SOFIA' : '🚀 MISI SAKTI';
  const badgeBtn = document.getElementById('profileBadgeBtn');

  if (isSd) {
    badgeBtn.textContent = '👧 Sofia (Kelas 4) ▾';
    badgeBtn.className = 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold px-2 py-0.5 rounded-lg hover:bg-emerald-600/30';
    document.getElementById('tab-baca').innerHTML = '📖 Kalimat';
    document.getElementById('tab-tulis').innerHTML = '✍️ Ejaan EYD';
    document.getElementById('tab-hitung').innerHTML = '🧮 Logika';
    document.getElementById('bacaPromptLabel').textContent = 'Susun potongan kata menjadi kalimat efektif (S-P-O-K):';
    document.getElementById('tulisModeTk').classList.add('hidden');
    document.getElementById('tulisModeSd').classList.remove('hidden');
    document.getElementById('mathVisualTk').classList.add('hidden');
    document.getElementById('mathSdEmoji').classList.remove('hidden');
    document.getElementById('mathChoices').className = 'grid grid-cols-2 gap-3';
    document.getElementById('footerTip').textContent = 'Sesi ideal Sofia: 15–20 menit latihan mandiri Kelas 4 SD';
  } else {
    badgeBtn.textContent = '👦 Sakti (TK B) ▾';
    badgeBtn.className = 'bg-blue-600/20 text-blue-300 border border-blue-500/40 text-[11px] font-bold px-2 py-0.5 rounded-lg hover:bg-blue-600/30';
    document.getElementById('tab-baca').innerHTML = '🔤 Baca';
    document.getElementById('tab-tulis').innerHTML = '✍️ Tulis';
    document.getElementById('tab-hitung').innerHTML = '🔢 Hitung';
    document.getElementById('bacaPromptLabel').textContent = 'Ketuk suku kata secara berurutan:';
    document.getElementById('tulisModeTk').classList.remove('hidden');
    document.getElementById('tulisModeSd').classList.add('hidden');
    document.getElementById('mathVisualTk').classList.remove('hidden');
    document.getElementById('mathSdEmoji').classList.add('hidden');
    document.getElementById('mathChoices').className = 'grid grid-cols-3 gap-3';
    document.getElementById('footerTip').textContent = 'Sesi ideal Sakti: 10–15 menit per hari didampingi orang tua';
  }
}

// --- ALGORITMA PEMILIHAN SOAL BERBOBOT (SPACED REPETITION) ---
function pickWeightedMaterial(kategori, excludeId = null) {
  let pool = allMaterials.filter(
    m => (m.jenjang || 'tk_b') === activeJenjang && m.kategori === kategori && m.level === activeLevel
  );
  if (pool.length === 0) {
    pool = allMaterials.filter(m => (m.jenjang || 'tk_b') === activeJenjang && m.kategori === kategori);
  }
  if (pool.length === 0) return null;

  if (pool.length > 1 && excludeId) {
    pool = pool.filter(m => m.id !== excludeId);
  }

  const weightedBag = [];
  pool.forEach(item => {
    const prog = progressMap[item.id];
    let weight = 3;
    if (prog) {
      if (prog.status === 'latih_lagi') weight = 5;
      else if (prog.status === 'lancar') weight = 1;
    }
    for (let i = 0; i < weight; i++) {
      weightedBag.push(item);
    }
  });

  return weightedBag[Math.floor(Math.random() * weightedBag.length)];
}

// --- SIMPAN PROGRES & LOG KE SUPABASE ---
async function recordAttempt(materi, isCorrect, detailLabel, starsReward = 1) {
  if (isCorrect && starsReward > 0) {
    starsByJenjang[activeJenjang] = (starsByJenjang[activeJenjang] || 0) + starsReward;
    localStorage.setItem(`calistung_stars_${activeJenjang}`, starsByJenjang[activeJenjang]);
    updateStarsDisplay();
  }

  const prev = progressMap[materi.id] || { percobaan: 0, benar: 0, salah: 0, status: 'baru' };
  const percobaan = prev.percobaan + 1;
  const benar = prev.benar + (isCorrect ? 1 : 0);
  const salah = prev.salah + (isCorrect ? 0 : 1);

  let status = 'baru';
  if (!isCorrect) status = 'latih_lagi';
  else if (benar >= 3 && benar > salah) status = 'lancar';
  else status = 'latih_lagi';

  const updatedProg = {
    materi_id: materi.id,
    percobaan,
    benar,
    salah,
    status,
    terakhir_main: new Date().toISOString()
  };
  progressMap[materi.id] = updatedProg;

  supabaseClient.from('progres_penguasaan').upsert(updatedProg).then();

  if (isCorrect) {
    supabaseClient.from('log_sesi').insert([{
      jenjang: activeJenjang,
      kategori: materi.kategori,
      detail_soal: detailLabel,
      bintang: starsReward,
      durasi_detik: 600 - timerSeconds
    }]).then();
  }
}

// --- KONTROL LEVEL & TIMER ---
function changeLevel(newLevel) {
  activeLevel = Number(newLevel);
  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}

function toggleTimer() {
  const btn = document.getElementById('timerBtn');
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    btn.classList.replace('bg-amber-600', 'bg-emerald-600');
  } else {
    btn.classList.replace('bg-emerald-600', 'bg-amber-600');
    timerInterval = setInterval(() => {
      if (timerSeconds > 0) {
        timerSeconds--;
        const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
        const s = String(timerSeconds % 60).padStart(2, '0');
        btn.textContent = `⏸️ ${m}:${s}`;
      } else {
        clearInterval(timerInterval);
        timerInterval = null;
        timerSeconds = 600;
        btn.textContent = '⏱️ 10:00';
        starsByJenjang[activeJenjang] += 3;
        localStorage.setItem(`calistung_stars_${activeJenjang}`, starsByJenjang[activeJenjang]);
        updateStarsDisplay();
        const playerName = activeJenjang === 'sd_4' ? 'Sofia' : 'Sakti';
        supabaseClient.from('log_sesi').insert([{
          jenjang: activeJenjang,
          kategori: 'sesi_selesai',
          detail_soal: `Fokus 10 Menit Penuh (${playerName})`,
          bintang: 3,
          durasi_detik: 600
        }]).then();
        speak(`Hebat sekali ${playerName}! Waktu belajar 10 menit sudah selesai.`);
        alert(`🎉 Misi 10 menit selesai! ${playerName} dapat bonus +3 Bintang.`);
      }
    }, 1000);
  }
}

// --- NAVIGASI TAB ---
function switchTab(tab) {
  ['baca', 'tulis', 'hitung'].forEach(t => {
    document.getElementById(`sec-${t}`).classList.add('hidden');
    const btn = document.getElementById(`tab-${t}`);
    btn.className = 'tab-btn bg-slate-800 text-slate-300 py-3 rounded-2xl font-bold text-xs sm:text-sm transition';
  });

  document.getElementById(`sec-${tab}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`tab-${tab}`);
  const colorMap = { baca: 'bg-blue-600', tulis: 'bg-amber-600', hitung: 'bg-purple-600' };
  activeBtn.className = `tab-btn ${colorMap[tab]} text-white py-3 rounded-2xl font-bold text-xs sm:text-sm shadow-lg transition`;

  if (tab === 'tulis' && activeJenjang === 'tk_b' && currentTulis) {
    setTimeout(() => TactileBoard.loadCharacter(currentTulis.konten_json.karakter), 50);
  }
}

// ==============================================================================
// MODUL 1: BACA (SAKTI: SUKU KATA | SOFIA: SUSUN KALIMAT S-P-O-K)
// ==============================================================================
function loadNextBaca() {
  const item = pickWeightedMaterial('baca', currentBaca?.id);
  if (!item) {
    document.getElementById('bacaTemaBadge').textContent = 'Belum ada soal';
    document.getElementById('syllableSlots').innerHTML = '';
    document.getElementById('syllableChoices').innerHTML = '';
    return;
  }

  currentBaca = item;
  selectedTokens = [];
  bacaMistakeMade = false;
  bacaSolved = false;

  const k = item.konten_json;
  const isSd = activeJenjang === 'sd_4';
  const expectedList = isSd ? (k.potongan_kata || []) : (k.suku_kata || []);

  document.getElementById('bacaTemaBadge').textContent = `${item.tema} • Level ${item.level}`;
  document.getElementById('wordEmoji').textContent = k.emoji || '📘';
  document.getElementById('bacaFeedback').textContent = '';

  const slotsDiv = document.getElementById('syllableSlots');
  slotsDiv.innerHTML = expectedList.map((_, i) =>
    `<div id="slot-${i}" class="${isSd ? 'min-w-[5rem] px-3 h-12 text-sm sm:text-base' : 'min-w-[4.5rem] px-3 h-16 text-2xl'} rounded-2xl border-2 border-dashed border-blue-400/60 flex items-center justify-center font-extrabold bg-slate-950">?</div>`
  ).join('');

  const pool = [...expectedList, ...(k.pengecoh || [])].sort(() => Math.random() - 0.5);
  document.getElementById('syllableChoices').innerHTML = pool.map(token => {
    const safeToken = String(token).replace(/'/g, "\\'");
    return `<button onclick="pickBacaToken('${safeToken}')" class="${isSd ? 'py-3 px-2 text-sm sm:text-base' : 'py-4 text-2xl'} rounded-2xl bg-slate-700 hover:bg-blue-600 active:scale-95 font-extrabold tracking-wide shadow transition">${token}</button>`;
  }).join('');
}

function pickBacaToken(token) {
  if (!currentBaca || bacaSolved) return;
  const k = currentBaca.konten_json;
  const isSd = activeJenjang === 'sd_4';
  const expectedList = isSd ? (k.potongan_kata || []) : (k.suku_kata || []);
  const fullText = isSd ? k.kalimat_utuh : k.kata_utuh;

  speak(token.toLowerCase());

  const expected = expectedList[selectedTokens.length];
  if (token === expected) {
    const slot = document.getElementById(`slot-${selectedTokens.length}`);
    slot.textContent = token;
    slot.classList.remove('border-dashed', 'border-blue-400/60');
    slot.classList.add('bg-blue-600', 'border-blue-400', 'text-white', 'animate-pop');
    selectedTokens.push(token);

    if (selectedTokens.length === expectedList.length) {
      bacaSolved = true;
      document.getElementById('bacaFeedback').textContent = isSd
        ? `🎉 Tepat Sofia! "${fullText}."`
        : `🎉 Hebat Sakti! Ini kata "${fullText}"`;
      recordAttempt(currentBaca, !bacaMistakeMade, `${isSd ? 'Kalimat' : 'Baca'}: ${fullText}`, 1);
      setTimeout(() => speak(fullText.toLowerCase()), 550);
    }
  } else {
    bacaMistakeMade = true;
    document.getElementById('bacaFeedback').textContent = isSd
      ? 'Urutan kata belum tepat, perhatikan pola S-P-O-K!'
      : 'Yuk dengarkan lagi bunyi suku katanya, Sakti!';
  }
}

function speakCurrentWord() {
  if (!currentBaca) return;
  const k = currentBaca.konten_json;
  const text = activeJenjang === 'sd_4' ? k.kalimat_utuh : k.kata_utuh;
  if (text) speak(text.toLowerCase());
}

// ==============================================================================
// MODUL 2: TULIS (SAKTI: PAPAN PASIR | SOFIA: DETEKTIF EYD & KATA BAKU)
// ==============================================================================
function loadNextTulis() {
  const item = pickWeightedMaterial('tulis', currentTulis?.id);
  if (!item) return;

  currentTulis = item;
  tulisSolved = false;
  const k = item.konten_json;

  if (activeJenjang === 'sd_4') {
    document.getElementById('eydBadge').textContent = `${item.tema} • Level ${item.level}`;
    document.getElementById('eydResultBox').classList.add('hidden');
    document.getElementById('eydFeedback').textContent = '';

    const words = (k.kalimat_salah || '').split(/\s+/);
    document.getElementById('eydSentenceBox').innerHTML = words.map((w, idx) => {
      const safeW = w.replace(/'/g, "\\'");
      return `<button id="eyd-word-${idx}" onclick="checkEydWord(${idx}, '${safeW}')" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-amber-600/30 border border-slate-700 text-base sm:text-lg font-bold text-slate-100 transition">${w}</button>`;
    }).join('');
  } else {
    document.getElementById('tulisBadge').textContent = `Level ${item.level} • ${k.karakter}`;
    document.getElementById('tulisPetunjuk').textContent = k.petunjuk || 'Ikuti bentuk garis dengan jarimu';
    TactileBoard.loadCharacter(k.karakter);
  }
}

function checkEydWord(idx, clickedWord) {
  if (!currentTulis || tulisSolved) return;
  const k = currentTulis.konten_json;
  const cleanClicked = clickedWord.replace(/[.,!?"]/g, '').toLowerCase();
  const cleanTarget = (k.kata_salah || '').replace(/[.,!?"]/g, '').toLowerCase();

  const btn = document.getElementById(`eyd-word-${idx}`);
  if (cleanClicked === cleanTarget) {
    tulisSolved = true;
    btn.className = 'px-3 py-2 rounded-xl bg-emerald-600 border border-emerald-400 text-base sm:text-lg font-extrabold text-white';
    document.getElementById('eydFeedback').textContent = '';
    document.getElementById('eydCorrectionText').textContent = `✅ Jeli sekali Sofia! "${k.kata_salah}" seharusnya ditulis "${k.kata_benar}"`;
    document.getElementById('eydExplanationText').textContent = k.penjelasan;
    document.getElementById('eydResultBox').classList.remove('hidden');
    speak(`Benar Sofia! Seharusnya ditulis ${k.kata_benar}`);
    recordAttempt(currentTulis, true, `EYD: ${k.kata_salah} -> ${k.kata_benar}`, 1);
  } else {
    btn.classList.add('border-rose-500', 'text-rose-300');
    document.getElementById('eydFeedback').textContent = `Kata "${clickedWord}" sudah tepat. Cari kata lain yang keliru!`;
  }
}

function speakTulisHint() {
  if (currentTulis && activeJenjang === 'tk_b') {
    const k = currentTulis.konten_json;
    speak(`Ayo tulis ${k.karakter}. ${k.petunjuk}`);
  }
}

function finishTracing() {
  if (!currentTulis) return;
  if (!TactileBoard.hasStrokes()) {
    alert('Tulis dulu huruf atau angkanya di papan pasir ya Sakti!');
    return;
  }
  const karakter = currentTulis.konten_json.karakter;
  speak(`Bagus sekali Sakti! Ini ${karakter}`);
  recordAttempt(currentTulis, true, `Tulis: ${karakter}`, 1);
  loadNextTulis();
}

// ==============================================================================
// MODUL 3: BERHITUNG (SAKTI: OBJEK KONKRET | SOFIA: SOAL CERITA & LOGIKA)
// ==============================================================================
function loadNextHitung() {
  const item = pickWeightedMaterial('hitung', currentHitung?.id);
  if (!item) return;

  currentHitung = item;
  hitungMistakeMade = false;
  hitungSolved = false;

  const k = item.konten_json;
  const isSd = activeJenjang === 'sd_4';

  document.getElementById('hitungBadge').textContent = `${item.tema} • Level ${item.level}`;
  document.getElementById('mathFeedback').textContent = '';
  document.getElementById('mathPembahasanBox').classList.add('hidden');

  if (isSd) {
    document.getElementById('mathSdEmoji').textContent = k.emoji || '🧮';
    document.getElementById('mathQuestionText').textContent = k.soal_teks;

    const shuffled = [...(k.opsi || [])].sort(() => Math.random() - 0.5);
    document.getElementById('mathChoices').innerHTML = shuffled.map(opt => {
      const safeOpt = String(opt).replace(/'/g, "\\'");
      return `<button onclick="checkMathSd('${safeOpt}')" class="py-3.5 px-2 rounded-2xl bg-slate-700 hover:bg-purple-600 active:scale-95 text-lg sm:text-xl font-extrabold shadow transition">${opt}</button>`;
    }).join('');
  } else {
    document.getElementById('mathQuestionText').textContent = k.cerita_singkat;
    document.getElementById('mathOperator').textContent = k.operator;

    const emoji = k.emoji || '🚗';
    document.getElementById('groupA').textContent = emoji.repeat(Math.max(1, k.angka_a));
    document.getElementById('groupB').textContent = emoji.repeat(Math.max(1, k.angka_b));

    const options = new Set([k.jawaban]);
    while (options.size < 3) {
      const offset = Math.floor(Math.random() * 5) - 2;
      const candidate = Math.max(0, Math.min(12, k.jawaban + offset));
      options.add(candidate);
    }

    const shuffled = Array.from(options).sort(() => Math.random() - 0.5);
    document.getElementById('mathChoices').innerHTML = shuffled.map(num =>
      `<button onclick="checkMathTk(${num})" class="py-4 rounded-2xl bg-slate-700 hover:bg-purple-600 active:scale-95 text-3xl font-extrabold shadow transition">${num}</button>`
    ).join('');
  }
}

function speakMathQuestion() {
  if (!currentHitung) return;
  const k = currentHitung.konten_json;
  speak(activeJenjang === 'sd_4' ? k.soal_teks : k.cerita_singkat);
}

function checkMathTk(num) {
  if (!currentHitung || hitungSolved) return;
  const k = currentHitung.konten_json;
  speak(String(num));

  if (num === k.jawaban) {
    hitungSolved = true;
    document.getElementById('mathFeedback').textContent = `🎉 Benar Sakti! Jawabannya ${k.jawaban}`;
    recordAttempt(currentHitung, !hitungMistakeMade, `Hitung: ${k.angka_a} ${k.operator} ${k.angka_b} = ${k.jawaban}`, 1);
    setTimeout(loadNextHitung, 1500);
  } else {
    hitungMistakeMade = true;
    document.getElementById('mathFeedback').textContent = 'Yuk hitung lagi gambarnya pelan-pelan, Sakti!';
  }
}

function checkMathSd(selectedVal) {
  if (!currentHitung || hitungSolved) return;
  const k = currentHitung.konten_json;
  const isCorrect = String(selectedVal).trim() === String(k.jawaban).trim();

  if (isCorrect) {
    hitungSolved = true;
    document.getElementById('mathFeedback').textContent = `🎉 Tepat sekali Sofia! Jawabannya ${k.jawaban}`;
    if (k.pembahasan) {
      document.getElementById('mathPembahasanText').textContent = `💡 Pembahasan: ${k.pembahasan}`;
      document.getElementById('mathPembahasanBox').classList.remove('hidden');
    }
    speak(`Benar Sofia! Jawabannya ${k.jawaban}`);
    recordAttempt(currentHitung, !hitungMistakeMade, `Logika Sofia: ${(k.soal_teks || '').slice(0, 45)}...`, 1);
  } else {
    hitungMistakeMade = true;
    document.getElementById('mathFeedback').textContent = 'Belum tepat, coba hitung kembali langkahnya Sofia!';
    speak('Coba hitung lagi ya Sofia');
  }
}

initApp();
