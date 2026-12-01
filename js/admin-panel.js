// js/admin-panel.js
let adminPin = sessionStorage.getItem('calistung_admin_pin') || '';
let materialsCache = [];
let progressCache = {};

if (adminPin) {
  document.getElementById('pinModal').classList.add('hidden');
  loadAdminData();
}

function unlockAdmin() {
  const input = document.getElementById('pinInput').value.trim();
  if (!input) return alert('Masukkan PIN terlebih dahulu.');
  adminPin = input;
  sessionStorage.setItem('calistung_admin_pin', adminPin);
  document.getElementById('pinModal').classList.add('hidden');
  loadAdminData();
}

function lockAdmin() {
  sessionStorage.removeItem('calistung_admin_pin');
  location.reload();
}

async function loadAdminData() {
  const { data: materi } = await supabaseClient
    .from('materi_calistung')
    .select('*')
    .order('created_at', { ascending: false });

  const { data: prog } = await supabaseClient
    .from('progres_penguasaan')
    .select('*');

  materialsCache = materi || [];
  progressCache = {};
  (prog || []).forEach(p => { progressCache[p.materi_id] = p; });

  const lancarCount = Object.values(progressCache).filter(p => p.status === 'lancar').length;
  const latihCount = Object.values(progressCache).filter(p => p.status === 'latih_lagi').length;

  document.getElementById('statTotal').textContent = materialsCache.length;
  document.getElementById('statLancar').textContent = lancarCount;
  document.getElementById('statLatih').textContent = latihCount;

  renderMaterialList();
}

function renderMaterialList() {
  const jenjangFilter = document.getElementById('filterJenjang').value;
  const katFilter = document.getElementById('filterKategori').value;
  const container = document.getElementById('materialList');

  const filtered = materialsCache.filter(m => {
    const matchJenjang = jenjangFilter === 'all' || (m.jenjang || 'tk_b') === jenjangFilter;
    const matchKat = katFilter === 'all' || m.kategori === katFilter;
    return matchJenjang && matchKat;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<p class="text-xs text-slate-500 text-center py-6">Belum ada materi pada filter ini.</p>';
    return;
  }

  container.innerHTML = filtered.slice(0, 100).map(m => {
    const k = m.konten_json;
    const isSd = m.jenjang === 'sd_4';
    let label = '';

    if (m.kategori === 'baca') {
      label = isSd ? `${k.emoji || '📖'} ${k.kalimat_utuh}` : `${k.emoji || '📘'} ${k.kata_utuh} (${(k.suku_kata || []).join('-')})`;
    } else if (m.kategori === 'tulis') {
      label = isSd ? `✍️ EYD: "${k.kata_salah}" → "${k.kata_benar}"` : `✍️ Karakter "${k.karakter}" (${k.tipe})`;
    } else {
      label = isSd ? `${k.emoji || '🧮'} ${k.soal_teks}` : `${k.emoji || '🔢'} ${k.angka_a} ${k.operator} ${k.angka_b} = ${k.jawaban}`;
    }

    const prog = progressCache[m.id];
    const statusBadge = !prog
      ? '<span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px]">Baru</span>'
      : prog.status === 'lancar'
        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px]">Lancar (${prog.benar}x)</span>`
        : `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[10px]">Latih Lagi (${prog.salah}x salah)</span>`;

    const jenjangTag = isSd
      ? '<span class="text-emerald-400 font-bold">Sofia (SD 4)</span>'
      : '<span class="text-blue-400 font-bold">Sakti (TK B)</span>';

    return `
      <div class="flex items-center justify-between gap-2 bg-slate-950 p-3 rounded-xl border border-slate-800">
        <div class="min-w-0">
          <p class="text-xs sm:text-sm font-bold text-slate-200 truncate">${label}</p>
          <p class="text-[11px] text-slate-500">${jenjangTag} • ${m.tema} • Level ${m.level}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${statusBadge}
          <button onclick="deleteMaterial('${m.id}')" class="text-rose-400 hover:text-rose-300 text-xs px-2 py-1 rounded-lg bg-rose-500/10" title="Hapus">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

async function generateWithAI() {
  const jenjang = document.getElementById('genJenjang').value;
  const kategori = document.getElementById('genKategori').value;
  const level = Number(document.getElementById('genLevel').value);
  const jumlah = Number(document.getElementById('genJumlah').value);
  const tema = document.getElementById('genTema').value.trim() || 'Umum';

  const btn = document.getElementById('btnGenerate');
  const statusEl = document.getElementById('genStatus');

  btn.disabled = true;
  btn.textContent = '⏳ Meracik soal dengan Gemini...';
  statusEl.textContent = '';

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jenjang, kategori, level, tema, jumlah, pin: adminPin })
    });

    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Gagal menghasilkan materi');

    const rowsToInsert = result.items.map(item => ({
      jenjang,
      kategori,
      level,
      tema,
      konten_json: item,
      aktif: true
    }));

    const { error: dbErr } = await supabaseClient
      .from('materi_calistung')
      .insert(rowsToInsert);

    if (dbErr) throw dbErr;

    const childName = jenjang === 'sd_4' ? 'Sofia (Kelas 4 SD)' : 'Sakti (TK B)';
    statusEl.className = 'text-xs text-center text-emerald-400 font-semibold';
    statusEl.textContent = `✅ Berhasil menambahkan ${rowsToInsert.length} soal untuk ${childName} bertema "${tema}"!`;
    await loadAdminData();
  } catch (err) {
    statusEl.className = 'text-xs text-center text-rose-400 font-semibold';
    statusEl.textContent = `❌ ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Buat Materi Baru Sekarang';
  }
}

async function deleteMaterial(id) {
  if (!confirm('Hapus soal ini dari bank soal?')) return;
  await supabaseClient.from('materi_calistung').delete().eq('id', id);
  await loadAdminData();
}
