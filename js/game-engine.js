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

    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400';
    dot.title = `Terhubung (${allMaterials.length} soal ${activeJenjang === 'sd_4' ? 'Sofia' : 'Sakti'})`;
  } catch (err) {
    console.error('Supabase error:', err);
    dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
  }
}

async function initApp() {
  updateStarsDisplay();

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
      const tkDb = logData.filter(r => (r.jenjang || 'tk_b') === 'tk_b').reduce((s, r) => s + (r.bintang || 0), 0);
      const sdDb = logData.filter(r => r.jenjang === 'sd_4').reduce((s, r) => s + (r.bintang || 0), 0);

      starsByJenjang.tk_b = Math.max(starsByJenjang.tk_b, tkDb);
      starsByJenjang.sd_4 = Math.max(starsByJenjang.sd_4, sdDb);

      localStorage.setItem('calistung_stars_tk_b', starsByJenjang.tk_b);
      localStorage.setItem('calistung_stars_sd_4', starsByJenjang.sd_4);
      updateStarsDisplay();
    }
  } catch (err) {
    console.error('Init error:', err);
  }

  applyProfileUI(activeJenjang);
  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}

async function selectProfile(jenjang) {
  activeJenjang = jenjang;
  localStorage.setItem('active_jenjang', jenjang);
  document.getElementById('profileOverlay').classList.add('hidden');
  applyProfileUI(jenjang);
  speak(jenjang === 'sd_4' ? 'Halo Sofia! Ayo mulai tantangan kelas 4.' : 'Halo Sakti! Ayo mulai bermain dan belajar.');

  await loadMaterialsForActiveJenjang();
  loadNextBaca();
  loadNextTulis();
  loadNextHitung();
}
