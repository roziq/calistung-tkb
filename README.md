Berikut pembaruan lengkap file **`README.md`** untuk repositori `roziq/calistung-tkb` agar mencerminkan arsitektur terbaru **Misi Belajar Sakti & Sofia** (2 profil jenjang: **Adik Sakti — TK B** dan **Kakak Sofia — Kelas 4 SD**), dukungan AI Generator multi-jenjang, serta kredit lengkap.

Silakan timpa file **`README.md`** di GitHub dengan teks berikut:

```markdown
# 🚀 Misi Belajar Sakti & Sofia (TK B & Kelas 4 SD)

Aplikasi web edukasi interaktif berbasis **Progressive Web App (PWA)** yang dirancang khusus untuk mendampingi sesi belajar harian dua jenjang dalam satu aplikasi:
* **👦 Adik Sakti (TK B):** Fokus pada pengenalan fonik suku kata, latihan menulis taktil (*papan pasir*), dan berhitung konkret berbasis visual.
* **👧 Kakak Sofia (Kelas 4 SD):** Fokus pada penyusunan kalimat efektif berpola S-P-O-K, Detektif EYD & kata baku (KBBI), serta soal cerita logika matematika Kurikulum Merdeka Fase B.

---

## ✨ Fitur Utama

1. **Pemilih Profil Pemain (`Sakti` vs `Sofia`)**
   * Satu ikon aplikasi di layar utama HP/laptop dengan pemisahan otomatis untuk bank soal, tingkat kesulitan (*Level 1–3*), riwayat sesi, dan perolehan bintang (`⭐`).
2. **Tiga Misi Belajar Adaptif per Jenjang**
   * **Misi 1 — Membaca / Kalimat:** Merangkai suku kata dengan umpan balik suara (Sakti) & menyusun potongan kata acak menjadi kalimat efektif S-P-O-K (Sofia).
   * **Misi 2 — Menulis / Ejaan EYD:** Papan pasir digital sentuh layar untuk menulis huruf & angka (Sakti) & Detektif EYD untuk menemukan serta memperbaiki kata tidak baku/kapitalisasi (Sofia).
   * **Misi 3 — Berhitung / Logika:** Penjumlahan & pengurangan berbasis objek konkret (Sakti) & perkalian, pembagian, pecahan senilai, bangun datar, serta soal cerita 2 langkah lengkap dengan pembahasan (Sofia).
3. **Pengulangan Berjarak (*Spaced Repetition*)**
   * Soal yang belum dikuasai otomatis muncul lebih sering dibandingkan soal yang sudah berstatus **Lancar**.
4. **Suara Bahasa Indonesia Natural & Cadangan Offline**
   * Menggunakan proxy `/api/tts` untuk pelafalan bahasa Indonesia yang jernih di berbagai perangkat, lengkap dengan cadangan *Web Speech API* saat luring (*offline*).
5. **Panel Orang Tua & AI Generator (`admin.html`)**
   * Dilindungi PIN orang tua untuk memantau statistik penguasaan anak dan membuat soal baru otomatis sesuai tema kesukaan menggunakan **Google Gemini API**.
6. **PWA Installable & Offline-Ready**
   * Dapat dipasang langsung ke *Home Screen* Android, iOS, maupun desktop tanpa bilah peramban.

---

## 🛠️ Arsitektur & Teknologi

* **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript, HTML5 Canvas
* **Hosting & Serverless Functions:** Cloudflare Pages (`/api/generate` & `/api/tts`)
* **Database:** Supabase PostgreSQL (`materi_calistung`, `progres_penguasaan`, `log_sesi`)
* **AI Engine:** Google Gemini REST API (`gemini-3.8-flash-lite` dengan `thinkingBudget: 0`)

---

## 📂 Struktur Proyek

```text
calistung-tkb/
├── index.html                 # Layar utama pemain (Pemilih Profil Sakti & Sofia)
├── admin.html                 # Dashboard orang tua & AI Content Generator
├── manifest.json              # Konfigurasi Progressive Web App (PWA)
├── sw.js                      # Service Worker untuk caching & dukungan offline
├── README.md                  # Dokumentasi proyek
├── css/
│   └── custom.css             # Gaya papan pasir taktil & animasi antarmuka
├── icons/
│   └── icon.svg               # Ikon vektor aplikasi PWA
├── js/
│   ├── config.js              # Koneksi Supabase Client
│   ├── canvas-tactile.js      # Mesin kanvas menulis jari untuk papan pasir
│   ├── game-engine.js         # Logika permainan dual-profil & Spaced Repetition
│   └── admin-panel.js         # Logika panel admin, filter jenjang, & AI Generator
└── functions/
    └── api/
        ├── generate.js        # Cloudflare Function proxy ke Gemini API (TK B & SD 4)
        └── tts.js             # Cloudflare Function proxy Text-to-Speech Indonesia

```

---

## ⚙️ Pengaturan Deployment (Cloudflare Pages & Supabase)

1. **Database Supabase:**
Pastikan tabel `materi_calistung` dan `log_sesi` memiliki kolom `jenjang` (`'tk_b'` untuk Sakti, `'sd_4'` untuk Sofia) serta kebijakan *Row Level Security (RLS)* yang sesuai.
2. **Environment Variables di Cloudflare Pages:**
Masuk ke **Settings → Environment variables (Production)** pada proyek Cloudflare Pages dan tambahkan:
* `GEMINI_API_KEY`: API Key dari Google AI Studio.
* `ADMIN_PIN`: PIN angka untuk membuka `admin.html`.



---

## ❤️ Kredit

Didedikasikan khusus untuk menemani perjalanan belajar **Adik Sakti** dan **Kakak Sofia**.

**Created with ❤️ by Roziq**

```

```
