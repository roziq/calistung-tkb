// functions/api/generate.js
export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { jenjang = 'tk_b', kategori, level, tema, jumlah = 5, pin } = body;

    // 1. Validasi PIN Orang Tua
    const validPin = env.ADMIN_PIN || '1234';
    if (String(pin) !== String(validPin)) {
      return new Response(
        JSON.stringify({ error: 'PIN Admin salah! Periksa pengaturan Environment Variables di Cloudflare.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 2. Pastikan API Key Gemini tersedia
    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY belum dipasang di Cloudflare Pages Environment Variables.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 3. Skema & Instruksi Pedagogis Berdasarkan Jenjang (TK B vs SD Kelas 4)
    let promptInstruction = '';
    let itemSchema = {};

    if (jenjang === 'sd_4') {
      if (kategori === 'baca') {
        promptInstruction = `Buat ${jumlah} soal menyusun kalimat efektif bahasa Indonesia (pola S-P-O-K) untuk siswa Kelas 4 SD bertema "${tema}" pada Level ${level} (1=kalimat tunggal 4 potongan kata, 2=kalimat 5 potongan kata dengan keterangan, 3=kalimat majemuk/sains 5-6 potongan kata). Sertakan 2 kata pengecoh yang tidak termasuk kalimat.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            kalimat_utuh: { type: 'STRING', description: 'Kalimat utuh huruf kapital tanpa tanda titik di akhir' },
            emoji: { type: 'STRING', description: 'Satu emoji yang sesuai konteks kalimat' },
            potongan_kata: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Urutan potongan kata/frasa kapital' },
            pengecoh: { type: 'ARRAY', items: { type: 'STRING' }, description: '2 kata pengecoh kapital' }
          },
          required: ['kalimat_utuh', 'emoji', 'potongan_kata', 'pengecoh']
        };
      } else if (kategori === 'tulis') {
        promptInstruction = `Buat ${jumlah} soal Detektif EYD / Kata Baku untuk siswa Kelas 4 SD bertema "${tema}" pada Level ${level} (1=kesalahan huruf kapital nama hari/bulan/kota, 2=kata tidak baku seperti apotik/atlit/ijin, 3=penulisan kata depan di-/ke- atau tanda baca). Setiap soal berisi 1 kalimat yang mengandung TEPAT SATU kata salah ejaan.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            kalimat_salah: { type: 'STRING', description: 'Kalimat pendek yang mengandung tepat 1 kata salah ejaan' },
            kata_salah: { type: 'STRING', description: 'Persis 1 kata/frasa dari kalimat_salah yang salah ejaannya' },
            kata_benar: { type: 'STRING', description: 'Perbaikan ejaan yang baku dan benar' },
            penjelasan: { type: 'STRING', description: 'Alasan singkat aturan EYD/KBBI untuk anak SD kelas 4' }
          },
          required: ['kalimat_salah', 'kata_salah', 'kata_benar', 'penjelasan']
        };
      } else {
        promptInstruction = `Buat ${jumlah} soal cerita Matematika Kelas 4 SD (Kurikulum Merdeka Fase B) bertema "${tema}" pada Level ${level} (1=perkalian atau pembagian dasar 1-100, 2=keliling/luas persegi & persegi panjang atau pecahan sederhana, 3=soal cerita 2 langkah hitung atau uang rupiah). Berikan 4 pilihan jawaban (1 benar, 3 pengecoh masuk akal) beserta pembahasan singkat.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            soal_teks: { type: 'STRING', description: 'Teks soal cerita matematika jelas dan menarik' },
            emoji: { type: 'STRING', description: 'Satu emoji ilustrasi soal' },
            opsi: { type: 'ARRAY', items: { type: 'STRING' }, description: '4 pilihan jawaban dalam bentuk string' },
            jawaban: { type: 'STRING', description: 'Jawaban benar yang persis sama dengan salah satu elemen di opsi' },
            pembahasan: { type: 'STRING', description: 'Langkah penyelesaian singkat 1 kalimat' }
          },
          required: ['soal_teks', 'emoji', 'opsi', 'jawaban', 'pembahasan']
        };
      }
    } else {
      // JENJANG TK B (Default)
      if (kategori === 'baca') {
        promptInstruction = `Buat ${jumlah} materi belajar MEMBACA bahasa Indonesia untuk anak TK B (usia 5-6 tahun) bertema "${tema}" pada tingkat kesulitan Level ${level} (1=suku kata terbuka sederhana seperti BO-LA, 2=suku kata dengan akhiran konsonan seperti MO-BIL, 3=kata 2-3 suku kata seperti TRAK-TOR atau PE-SA-WAT). Sertakan 2 suku kata pengecoh yang mirip bunyinya.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            kata_utuh: { type: 'STRING', description: 'Kata dalam huruf kapital, contoh: TRAKTOR' },
            emoji: { type: 'STRING', description: 'Satu emoji yang paling menggambarkan kata tersebut' },
            suku_kata: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Pemenggalan suku kata kapital' },
            pengecoh: { type: 'ARRAY', items: { type: 'STRING' }, description: '2 suku kata pengecoh kapital' }
          },
          required: ['kata_utuh', 'emoji', 'suku_kata', 'pengecoh']
        };
      } else if (kategori === 'tulis') {
        promptInstruction = `Buat ${jumlah} materi latihan MENULIS karakter tunggal (huruf kapital A-Z, huruf kecil a-z, atau angka 0-9) untuk anak TK B bertema "${tema}" pada Level ${level} (1=angka/garis lurus, 2=huruf kapital sederhana, 3=huruf kapital/kecil lengkung). Sertakan petunjuk cara menulis singkat yang ramah anak.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            karakter: { type: 'STRING', description: 'Satu karakter huruf atau angka saja' },
            tipe: { type: 'STRING', description: 'angka, huruf_kapital, atau huruf_kecil' },
            petunjuk: { type: 'STRING', description: 'Instruksi singkat arah goresan jari' }
          },
          required: ['karakter', 'tipe', 'petunjuk']
        };
      } else {
        promptInstruction = `Buat ${jumlah} soal cerita BERHITUNG sederhana untuk anak TK B bertema "${tema}" pada Level ${level} (1=penjumlahan hasil maksimal 5, 2=penjumlahan hasil maksimal 10, 3=pengurangan atau penjumlahan hasil maksimal 10). Gunakan bahasa ceria dan objek konkret.`;
        itemSchema = {
          type: 'OBJECT',
          properties: {
            cerita_singkat: { type: 'STRING', description: 'Soal cerita pendek 1-2 kalimat' },
            emoji: { type: 'STRING', description: 'Satu emoji objek yang dihitung' },
            angka_a: { type: 'INTEGER' },
            angka_b: { type: 'INTEGER' },
            operator: { type: 'STRING', description: '+ atau -' },
            jawaban: { type: 'INTEGER' }
          },
          required: ['cerita_singkat', 'emoji', 'angka_a', 'angka_b', 'operator', 'jawaban']
        };
      }
    }

    const requestPayload = JSON.stringify({
      contents: [{ parts: [{ text: promptInstruction }] }],
      generationConfig: {
        temperature: 0.7,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          items: itemSchema
        }
      }
    });

    // 4. Urutan model cepat anti-timeout 524
    const candidateModels = [
      'gemini-3.8-flash-lite',
      'gemini-3.8-flash',
      'gemini-2.5-flash-lite'
    ];

    let lastErrorText = '';
    let lastStatus = 502;

    for (const model of candidateModels) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 18000);

      try {
        const geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestPayload,
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const rawJsonText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
          const items = JSON.parse(rawJsonText);

          return new Response(JSON.stringify({ items, model_used: model }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        lastStatus = geminiRes.status;
        lastErrorText = await geminiRes.text();

        if (![503, 524, 504, 429, 404].includes(lastStatus)) {
          break;
        }
      } catch (fetchErr) {
        clearTimeout(timeoutId);
        lastStatus = 524;
        lastErrorText = `Timeout pada ${model}: ${fetchErr.message}`;
      }
    }

    return new Response(
      JSON.stringify({ error: `Gagal meracik soal (${lastStatus}). Coba klik lagi dalam beberapa detik. Detail: ${lastErrorText}` }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `Server Error: ${err.message}` }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
