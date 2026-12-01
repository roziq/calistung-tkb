// js/admin-panel.js
let activePin = sessionStorage.getItem('calistung_admin_pin') || '';
let previewList = [];

// --- AUTENTIKASI PIN SEDERHANA ---
function checkInitialAuth() {
  if (activePin) {
    document.getElementById('pinOverlay').classList.add('hidden');
    document.getElementById('adminMain').classList.remove('hidden');
    loadAdminDashboard();
  }
}

function submitPin(e) {
  e.preventDefault();
  const inputPin = document.getElementById('pinInput').value.trim();
  if (!inputPin) return;

  activePin = inputPin;
  sessionStorage.setItem('calistung_admin_pin', activePin);
  document.getElementById('pinOverlay').classList.add('hidden');
  document.getElementById('adminMain').classList.remove('hidden');
  loadAdminDashboard();
}

function lockAdmin() {
  sessionStorage.removeItem('calistung_admin_pin');
  location.reload();
}

// --- TAB NAVIGASI ADMIN ---
function switchAdminTab(tab) {
  ['generator', 'bank', 'progres'].forEach(t => {
    document.getElementById(`panel-${t}`).classList.add('hidden');
    const btn = document.getElementById(`nav-${t}`);
    btn.className = 'px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-slate-800 text-slate-300 transition';
  });
  document.getElementById(`panel-${tab}`).classList.remove('hidden');
  document.getElementById(`nav-${tab}`).className =
    'px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-emerald-600 text-white shadow transition';

  if (tab === 'bank') loadBankSoal();
  if (tab === 'progres') loadProgresAnak();
}

// --- AI GENERATOR ---
async function generateWithAI(e) {
  e.preventDefault();
  const kategori = document.getElementById('genKategori').value;
  const level = Number(document.getElementById('genLevel').value);
  const tema = document.getElementById('genTema').value.trim() || 'Kendaraan';
  const jumlah = Number(document.getElementById('genJumlah').value);

  const btn = document.getElementById('btnGenerate');
  const statusEl = document.getElementById('genStatus');

  btn.disabled = true;
  btn.textContent = '⏳ Meracik soal dengan Gemini...';
  statusEl.textContent = '';

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kategori, level, tema, jumlah, pin: activePin })
    });

    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) {
        sessionStorage.removeItem('calistung_admin_pin');
        alert(data.error);
        location.reload();
        return;
      }
      throw new Error(data.error || 'Gagal generate materi');
    }

    previewList = (data.items || []).map(item => ({
      kategori,
      level,
      tema,
      konten_json: item,
      aktif: true
    }));

    renderPreviewList();
    statusEl.innerHTML = `<span class="text-emerald-400">✅ Berhasil membuat ${previewList.length} pratinjau soal. Silakan kurasi lalu simpan.</span>`;
  } catch (err) {
    statusEl.innerHTML = `<span class="text-rose-400">❌ ${err.message}</span>`;
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Buat Materi Baru Sekarang';
  }
}

function renderPreviewList() {
  const container = document.getElementById('previewContainer');
  const saveBar = document.getElementById('savePreviewBar');

  if (previewList.length === 0) {
    container.innerHTML = '';
    saveBar.classList.add('hidden');
    return;
  }

  saveBar.classList.remove('hidden');
  container.innerHTML = previewList.map((row, idx) => {
    const k = row.konten_json;
    let ringkasan = '';
    if (row.kategori === 'baca') {
      ringkasan = `${k.emoji} <b>${k.kata_utuh}</b> → [${k.suku_kata.join(' - ')}] <span class="text-slate-400">(Pengecoh: ${k.pengecoh.join(', ')})</span>`;
    } else if (row.kategori === 'tulis') {
      ringkasan = `Karakter: <b class="text-amber-400 text-base">${k.karakter}</b> — <span class="text-slate-300">${k.petunjuk}</span>`;
    } else {
      ringkasan = `${k.emoji} ${k.cerita_singkat} <b>(${k.angka_a} ${k.operator} ${k.angka_b} = ${k.jawaban})</b>`;
    }

    return `
      <div class="flex items-center justify-between gap-3 bg-slate-900 p-3.5 rounded-2xl border border-slate-700 text-xs sm:text-sm">
        <div>
          <span class="inline-block px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold uppercase text-emerald-400 mr-1.5">
            ${row.kategori} • Lvl ${row.level}
          </span>
          <p class="mt-1">${ringkasan}</p>
        </div>
        <button onclick="removePreviewItem(${idx})" title="Hapus item ini" class="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white font-bold text-xs">
          ✕
        </button>
      </div>
    `;
  }).join('');
}

function removePreviewItem(idx) {
  previewList.splice(idx, 1);
  renderPreviewList();
}

async function savePreviewToSupabase() {
  if (previewList.length === 0) return;
  const btn = document.getElementById('btnSaveDb');
  btn.disabled = true;
  btn.textContent = 'Menyimpan ke Supabase...';

  const { error } = await supabaseClient
    .from('materi_calistung')
    .insert(previewList);

  btn.disabled = false;
  btn.textContent = '💾 Simpan Semua ke Bank Soal';

  if (error) {
    alert('Gagal menyimpan: ' + error.message);
    return;
  }

  alert(`🎉 ${previewList.length} materi baru berhasil masuk ke database!`);
  previewList = [];
  renderPreviewList();
  document.getElementById('genStatus').textContent = '';
}

// --- KELOLA BANK SOAL ---
async function loadBankSoal() {
  const filterKat = document.getElementById('filterBankKategori').value;
  const listEl = document.getElementById('bankSoalList');
  listEl.innerHTML = '<p class="text-slate-400 text-center py-6 text-xs">Memuat bank soal...</p>';

  let query = supabaseClient
    .from('materi_calistung')
    .select('*')
    .order('id', { ascending: false });

  if (filterKat !== 'semua') {
    query = query.eq('kategori', filterKat);
  }

  const { data, error } = await query;
  if (error) {
    listEl.innerHTML = `<p class="text-rose-400 text-center py-4 text-xs">${error.message}</p>`;
    return;
  }

  if (!data || data.length === 0) {
    listEl.innerHTML = '<p class="text-slate-400 text-center py-6 text-xs">Belum ada materi pada kategori ini.</p>';
    return;
  }

  listEl.innerHTML = data.map(row => {
    const k = row.konten_json;
    const judul = k.kata_utuh || k.karakter || `${k.angka_a} ${k.operator} ${k.angka_b} = ${k.jawaban}`;
    const sub = k.cerita_singkat || k.petunjuk || (k.suku_kata ? k.suku_kata.join('-') : '');
    return `
      <div class="flex items-center justify-between gap-3 bg-slate-900 p-3 rounded-xl border ${row.aktif ? 'border-slate-700' : 'border-slate-800 opacity-50'}">
        <div class="text-xs">
          <div class="flex items-center gap-2">
            <span class="font-bold uppercase text-amber-400">${row.kategori} Lvl ${row.level}</span>
            <span class="text-slate-500">• ${row.tema}</span>
          </div>
          <p class="font-bold text-slate-200 text-sm mt-0.5">${k.emoji || ''} ${judul}</p>
          <p class="text-slate-400 text-[11px]">${sub}</p>
        </div>
        <button onclick="toggleMateriAktif(${row.id}, ${!row.aktif})" class="px-3 py-1.5 rounded-lg text-xs font-bold ${row.aktif ? 'bg-emerald-600/20 text-emerald-400' : 'bg-slate-700 text-slate-300'}">
          ${row.aktif ? 'Aktif' : 'Nonaktif'}
        </button>
      </div>
    `;
  }).join('');
}

async function toggleMateriAktif(id, nextState) {
  await supabaseClient
    .from('materi_calistung')
    .update({ aktif: nextState })
    .eq('id', id);
  loadBankSoal();
}

// --- PROGRES & MATERI PERLU LATIHAN ---
async function loadProgresAnak() {
  const perluEl = document.getElementById('perluLatihanList');
  const logEl = document.getElementById('logSesiList');

  // 1. Ambil materi yang statusnya 'latih_lagi'
  const { data: progresData } = await supabaseClient
    .from('progres_penguasaan')
    .select('status, benar, salah, materi_calistung(kategori, level, konten_json)')
    .eq('status', 'latih_lagi');

  if (!progresData || progresData.length === 0) {
    perluEl.innerHTML = '<p class="text-slate-400 text-xs">Belum ada materi yang ditandai perlu pengulangan khusus.</p>';
  } else {
    perluEl.innerHTML = progresData.map(p => {
      const m = p.materi_calistung;
      const k = m?.konten_json || {};
      const label = k.kata_utuh || k.karakter || `${k.angka_a} ${k.operator} ${k.angka_b}`;
      return `
        <div class="flex justify-between items-center bg-amber-950/30 border border-amber-500/30 px-3 py-2 rounded-xl text-xs">
          <span><b class="uppercase text-amber-400">${m.kategori}:</b> ${label}</span>
          <span class="text-slate-300">Benar ${p.benar}x • Salah ${p.salah}x</span>
        </div>
      `;
    }).join('');
  }

  // 2. Ambil 20 log aktivitas terakhir
  const { data: logs } = await supabaseClient
    .from('log_sesi')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);

  if (!logs || logs.length === 0) {
    logEl.innerHTML = '<p class="text-slate-400 text-xs">Belum ada riwayat sesi bermain.</p>';
  } else {
    logEl.innerHTML = logs.map(l => {
      const tgl = new Date(l.created_at).toLocaleString('id-ID', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      return `
        <div class="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-xl border border-slate-800 text-xs">
          <div>
            <span class="uppercase font-bold text-blue-400 mr-1.5">[${l.kategori}]</span>
            <span class="text-slate-200">${l.detail_soal}</span>
            <span class="block text-[10px] text-slate-500">${tgl}</span>
          </div>
          <span class="font-bold text-amber-400">+${l.bintang} ⭐</span>
        </div>
      `;
    }).join('');
  }
}

function loadAdminDashboard() {
  loadBankSoal();
}

checkInitialAuth();
