// js/game-engine.js
let allMaterials = [];
let progressMap = {}; // { materi_id: { percobaan, benar, salah, status } }
let activeLevel = 1;
let totalStars = Number(localStorage.getItem('calistung_stars') || 0);

// Timer Sesi 10 Menit
let timerSeconds = 600;
let timerInterval = null;

// State Audio
let currentAudio = null;

// State Soal Aktif
let currentBaca = null;
let selectedSyllables = [];
let bacaMistakeMade = false;
let bacaSolved = false;

let currentTulis = null;

let currentHitung = null;
let hitungMistakeMade = false;
let hitungSolved = false;

// --- SUARA BAHASA INDONESIA (/api/tts + FALLBACK OFFLINE) ---
function speak(text) {
  if (!text) return;

  // Hentikan audio sebelumnya jika anak mengetuk tombol dengan cepat
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  // Prioritaskan endpoint /api/tts agar pasti logat Bahasa Indonesia natural di semua HP/PC
  const audio = new Audio(`/api/tts?q=${encodeURIComponent(text)}`);
  currentAudio = audio;

  audio.play().catch(() => {
    // Cadangan offline: gunakan Web Speech bawaan perangkat jika sedang tanpa internet
    if ('speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices();
      const idVoice =
        voices.find((v) => v.lang.toLowerCase().includes('id-id')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        voices.find((v) => v.name.toLowerCase().includes('indonesia'));

      const utter = new SpeechSynthesisUtterance(text);
      if (idVoice) utter.voice = idVoice;
      utter.lang = 'id-ID';
      utter.rate = 0.85;
      window.speechSynthesis.speak(utter);
    }
  });
}

// --- INISIALISASI & SINKRONISASI SUPABASE ---
async function initApp() {
  document.getElementById('starCount').textContent = `⭐ ${totalStars}`;
  const dot = document.getElementById('syncDot');

  try {
    // 1. Ambil seluruh materi aktif
    const { data: materiData, error: errMateri } = await supabaseClient
      .from('materi_calistung')
      .select('*')
      .eq('aktif', true);

    if (errMateri) throw errMateri;
    allMaterials = materiData || [];

    // 2. Ambil status penguasaan
    const { data: progData } = await supabaseClient
      .from('progres_penguasaan')
      .select('*');

    progressMap = {};
    (progData || []).forEach(row => {
      progressMap[row.materi_id] = row;
    });

    // 3. Sinkron total bintang dari log_sesi
    const { data: logData } = await supabaseClient
      .from('log_sesi')
      .select('bintang');

    if (logData) {
      const dbStars = logData.reduce((sum, r) => sum + (r.bintang || 0), 0);
      totalStars = Math.max(totalStars, dbStars);
      localStorage.setItem('calistung_stars', totalStars);
      document.getElementById('starCount').textContent = `⭐ ${totalStars}`;
    }

    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400';
    dot.title = `Terhubung (${allMaterials.length} materi siap)`;
  } catch (err) {
    console.error('Supabase error:', err);
    dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
    dot.title = 'Gagal memuat data dari Supabase';
  }

  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}

// --- ALGORITMA PEMILIHAN SOAL BERBOBOT (SPACED REPETITION) ---
function pickWeightedMaterial(kategori, excludeId = null) {
  // Filter sesuai kategori dan level (atau fallback semua level jika level terpilih kosong)
  let pool = allMaterials.filter(m => m.kategori === kategori && m.level === activeLevel);
  if (pool.length === 0) {
    pool = allMaterials.filter(m => m.kategori === kategori);
  }
  if (pool.length === 0) return null;

  // Hindari soal yang persis sama berturut-turut jika opsi > 1
  if (pool.length > 1 && excludeId) {
    pool = pool.filter(m => m.id !== excludeId);
  }

  // Beri bobot: 'latih_lagi' = 5x, 'baru' = 3x, 'lancar' = 1x
  const weightedBag = [];
  pool.forEach(item => {
    const prog = progressMap[item.id];
    let weight = 3; // status 'baru'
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
    totalStars += starsReward;
    localStorage.setItem('calistung_stars', totalStars);
    document.getElementById('starCount').textContent = `⭐ ${totalStars}`;
  }

  const prev = progressMap[materi.id] || { percobaan: 0, benar: 0, salah: 0, status: 'baru' };
  const percobaan = prev.percobaan + 1;
  const benar = prev.benar + (isCorrect ? 1 : 0);
  const salah = prev.salah + (isCorrect ? 0 : 1);

  // Aturan status penguasaan
  let status = 'baru';
  if (!isCorrect) {
    status = 'latih_lagi';
  } else if (benar >= 3 && benar > salah) {
    status = 'lancar';
  } else {
    status = 'latih_lagi';
  }

  const updatedProg = {
    materi_id: materi.id,
    percobaan,
    benar,
    salah,
    status,
    terakhir_main: new Date().toISOString()
  };
  progressMap[materi.id] = updatedProg;

  // Simpan ke Supabase secara asynchronous (non-blocking UI)
  supabaseClient.from('progres_penguasaan').upsert(updatedProg).then();

  if (isCorrect) {
    supabaseClient.from('log_sesi').insert([{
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
        totalStars += 3;
        localStorage.setItem('calistung_stars', totalStars);
        document.getElementById('starCount').textContent = `⭐ ${totalStars}`;
        supabaseClient.from('log_sesi').insert([{
          kategori: 'sesi_selesai',
          detail_soal: 'Fokus 10 Menit Penuh',
          bintang: 3,
          durasi_detik: 600
        }]).then();
        speak('Hebat sekali! Waktu bermain 10 menit sudah selesai.');
        alert('🎉 Misi 10 menit selesai! Kamu dapat bonus +3 Bintang.');
      }
    }, 1000);
  }
}

// --- NAVIGASI TAB ---
function switchTab(tab) {
  ['baca', 'tulis', 'hitung'].forEach(t => {
    document.getElementById(`sec-${t}`).classList.add('hidden');
    const btn = document.getElementById(`tab-${t}`);
    btn.className = 'tab-btn bg-slate-800 text-slate-300 py-3 rounded-2xl font-bold text-sm transition';
  });

  document.getElementById(`sec-${tab}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`tab-${tab}`);
  const colorMap = { baca: 'bg-blue-600', tulis: 'bg-amber-600', hitung: 'bg-purple-600' };
  activeBtn.className = `tab-btn ${colorMap[tab]} text-white py-3 rounded-2xl font-bold text-sm shadow-lg transition`;

  if (tab === 'tulis' && currentTulis) {
    setTimeout(() => TactileBoard.loadCharacter(currentTulis.konten_json.karakter), 50);
  }
}

// ==============================================================================
// MODUL 1: MEMBACA (FONIK & RANGKAI SUKU KATA)
// ==============================================================================
function loadNextBaca() {
  const item = pickWeightedMaterial('baca', currentBaca?.id);
  if (!item) return;

  currentBaca = item;
  selectedSyllables = [];
  bacaMistakeMade = false;
  bacaSolved = false;

  const k = item.konten_json;
  document.getElementById('bacaTemaBadge').textContent = `${item.tema} • Level ${item.level}`;
  document.getElementById('wordEmoji').textContent = k.emoji || '📘';
  document.getElementById('bacaFeedback').textContent = '';

  const slotsDiv = document.getElementById('syllableSlots');
  slotsDiv.innerHTML = k.suku_kata.map((_, i) =>
    `<div id="slot-${i}" class="min-w-[4.5rem] px-3 h-16 rounded-2xl border-2 border-dashed border-blue-400/60 flex items-center justify-center text-2xl font-extrabold bg-slate-950">?</div>`
  ).join('');

  const pool = [...k.suku_kata, ...(k.pengecoh || [])].sort(() => Math.random() - 0.5);
  document.getElementById('syllableChoices').innerHTML = pool.map(syl =>
    `<button onclick="pickSyllable('${syl}')" class="py-4 rounded-2xl bg-slate-700 hover:bg-blue-600 active:scale-95 text-2xl font-extrabold tracking-wider shadow transition">${syl}</button>`
  ).join('');
}

function pickSyllable(syl) {
  if (!currentBaca || bacaSolved) return;
  const k = currentBaca.konten_json;
  speak(syl.toLowerCase());

  const expected = k.suku_kata[selectedSyllables.length];
  if (syl === expected) {
    const slot = document.getElementById(`slot-${selectedSyllables.length}`);
    slot.textContent = syl;
    slot.classList.remove('border-dashed', 'border-blue-400/60');
    slot.classList.add('bg-blue-600', 'border-blue-400', 'text-white', 'animate-pop');
    selectedSyllables.push(syl);

    if (selectedSyllables.length === k.suku_kata.length) {
      bacaSolved = true;
      document.getElementById('bacaFeedback').textContent = `🎉 Hebat! Ini kata "${k.kata_utuh}"`;
      recordAttempt(currentBaca, !bacaMistakeMade, `Baca: ${k.kata_utuh}`, 1);
      setTimeout(() => speak(k.kata_utuh.toLowerCase()), 550);
    }
  } else {
    bacaMistakeMade = true;
    document.getElementById('bacaFeedback').textContent = 'Yuk dengarkan lagi bunyi suku katanya!';
  }
}

function speakCurrentWord() {
  if (currentBaca) speak(currentBaca.konten_json.kata_utuh.toLowerCase());
}

// ==============================================================================
// MODUL 2: MENULIS (PAPAN PASIR TAKTIL)
// ==============================================================================
function loadNextTulis() {
  const item = pickWeightedMaterial('tulis', currentTulis?.id);
  if (!item) return;

  currentTulis = item;
  const k = item.konten_json;
  document.getElementById('tulisBadge').textContent = `Level ${item.level} • ${k.karakter}`;
  document.getElementById('tulisPetunjuk').textContent = k.petunjuk || 'Ikuti bentuk garis dengan jarimu';
  TactileBoard.loadCharacter(k.karakter);
}

function speakTulisHint() {
  if (currentTulis) {
    const k = currentTulis.konten_json;
    speak(`Ayo tulis ${k.karakter}. ${k.petunjuk}`);
  }
}

function finishTracing() {
  if (!currentTulis) return;
  if (!TactileBoard.hasStrokes()) {
    alert('Tulis dulu huruf atau angkanya di papan pasir ya!');
    return;
  }
  const karakter = currentTulis.konten_json.karakter;
  speak(`Bagus sekali! Ini ${karakter}`);
  recordAttempt(currentTulis, true, `Tulis: ${karakter}`, 1);
  loadNextTulis();
}

// ==============================================================================
// MODUL 3: BERHITUNG (OBJEK KONKRET)
// ==============================================================================
function loadNextHitung() {
  const item = pickWeightedMaterial('hitung', currentHitung?.id);
  if (!item) return;

  currentHitung = item;
  hitungMistakeMade = false;
  hitungSolved = false;

  const k = item.konten_json;
  document.getElementById('hitungBadge').textContent = `${item.tema} • Level ${item.level}`;
  document.getElementById('mathQuestionText').textContent = k.cerita_singkat;
  document.getElementById('mathOperator').textContent = k.operator;
  document.getElementById('mathFeedback').textContent = '';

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
    `<button onclick="checkMath(${num})" class="py-4 rounded-2xl bg-slate-700 hover:bg-purple-600 active:scale-95 text-3xl font-extrabold shadow transition">${num}</button>`
  ).join('');
}

function speakMathQuestion() {
  if (currentHitung) speak(currentHitung.konten_json.cerita_singkat);
}

function checkMath(num) {
  if (!currentHitung || hitungSolved) return;
  const k = currentHitung.konten_json;
  speak(String(num));

  if (num === k.jawaban) {
    hitungSolved = true;
    document.getElementById('mathFeedback').textContent = `🎉 Benar! Jawabannya ${k.jawaban}`;
    recordAttempt(currentHitung, !hitungMistakeMade, `Hitung: ${k.angka_a} ${k.operator} ${k.angka_b} = ${k.jawaban}`, 1);
    setTimeout(loadNextHitung, 1500);
  } else {
    hitungMistakeMade = true;
    document.getElementById('mathFeedback').textContent = 'Yuk hitung lagi gambarnya pelan-pelan!';
  }
}

// Jalankan aplikasi saat halaman dimuat
initApp();
