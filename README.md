# 🚀 Misi Calistung TK B (Play & Learn)

Aplikasi web interaktif berbasis permainan multisensori untuk mendampingi anak usia TK B (5–6 tahun) belajar **Membaca (Fonik & Suku Kata)**, **Menulis (Papan Pasir Taktil)**, dan **Berhitung (Objek Konkret)**.

Dibangun dengan arsitektur ringan (*zero build-step*) menggunakan **HTML5, Tailwind CSS, Vanilla JavaScript**, **Supabase** sebagai database dinamis, serta **Cloudflare Pages Functions** untuk menjalankan **AI Generator Materi Otomatis** berbasis Gemini API secara aman.

---

## 🧠 Landasan Pedagogis & Desain UX

1. **Berpikir Konkret (Jean Piaget):** Angka dan kata selalu dipasangkan dengan representasi visual benda nyata serta suara pelafalan Bahasa Indonesia (*Web Speech API*).
2. **ZPD & Sesi Singkat (Lev Vygotsky):** Dilengkapi *timer* fokus 10–15 menit per sesi dan tingkat kesulitan berjenjang (Level 1–3) agar anak tidak cepat lelah atau frustrasi.
3. **Embodied Cognition & Taktil (Maria Montessori):** Latihan menulis menggunakan kanvas papan pasir digital berukuran besar untuk melatih arah goresan jari sebelum memegang pensil tipis.
4. **Spaced Repetition Sederhana:** Materi yang masih sering salah otomatis mendapat prioritas lebih tinggi untuk dimunculkan kembali pada sesi berikutnya.

---

## 📁 Struktur Proyek

```text
calistung-tkb/
├── index.html                  # Antarmuka bermain anak (Baca, Tulis, Hitung + Timer Fokus)
├── admin.html                  # Dashboard orang tua ber-PIN (AI Generator, kelola bank soal, & rekap)
├── css/
│   └── custom.css              # Gaya tambahan (anti-zoom layar sentuh, tekstur papan pasir)
├── js/
│   ├── config.js               # Inisialisasi client Supabase (URL & Anon Key)
│   ├── game-engine.js          # Logika penarikan soal dinamis, bobot pengulangan, & audio fonik
│   ├── canvas-tactile.js       # Modul kanvas layar sentuh untuk latihan menulis huruf/angka
│   └── admin-panel.js          # Logika PIN, request AI Generator, kurasi preview, & statistik
├── functions/                  # Cloudflare Pages Functions (Serverless Backend)
│   └── api/
│       └── generate.js         # Endpoint POST /api/generate pemanggil Gemini API
├── supabase/
│   └── schema.sql              # Skema tabel SQL, RLS policy, dan seed data awal
└── README.md                   # Dokumentasi arsitektur & panduan deployment
