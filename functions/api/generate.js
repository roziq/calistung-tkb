// functions/api/generate.js
export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { kategori, level, tema, jumlah = 5, pin } = body;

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

    // 3. Tentukan Skema & Instruksi Pedagogis per Kategori
    let promptInstruction = '';
    let itemSchema = {};

    if (kategori === 'baca') {
      promptInstruction = `Buat ${jumlah} materi belajar MEMBACA bahasa Indonesia untuk anak laki-laki TK B (usia 5-6 tahun) bertema "${tema}" pada tingkat kesulitan Level ${level} (1=suku kata terbuka sederhana seperti BO-LA, 2=suku kata dengan akhiran konsonan seperti MO-BIL, 3=kata 2-3 suku kata seperti TRAK-TOR atau PE-SA-WAT). Sertakan 2 suku kata pengecoh yang mirip bunyinya.`;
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
      promptInstruction = `Buat ${jumlah} soal cerita BERHITUNG sederhana untuk anak laki-laki TK B bertema "${tema}" pada Level ${level} (1=penjumlahan hasil maksimal 5, 2=penjumlahan hasil maksimal 10, 3=pengurangan atau penjumlahan hasil maksimal 10). Gunakan bahasa ceria dan objek konkret.`;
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

    // 4. Urutan model (prioritaskan model cepat agar tidak timeout 524)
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
      const timeoutId = setTimeout(() => controller.abort(), 18000); // Maksimal 18 detik per model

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

        // Lanjut ke model cadangan jika sibuk (503), timeout (524/504), limit (429), atau tidak ditemukan (404)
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
