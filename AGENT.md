# AGENT.md — Spesifikasi Pengembangan Bot WhatsApp Multi-Device (Clean-Room Architecture)

Dokumen ini adalah cetak biru teknis bagi **AI Coding Agent** untuk membangun Bot WhatsApp Multi-Device dari nol (*clean-room design*) menggunakan **Node.js (ES Modules)** dan **`@whiskeysockets/baileys`**. 

Proyek ini dirancang dengan arsitektur modern, bersih, dan terstruktur tanpa terikat pada base code lama mana pun, namun mencakup seluruh kapabilitas fitur populer (Downloader, AI, Manajemen Grup, Game & RPG, Tools, Stiker) ditambah fitur khusus **Stiker Bersuara**.

---

## 1. Filosofi & Prinsip Arsitektur (Clean-Room Design)

1. **Pure ES Modules (`"type": "module"`)**: Seluruh kode wajib menggunakan `import`/`export` modern tanpa `require()`.
2. **Event-Driven & Command Router**:
   - Pemisahan tegas antara lapisan koneksi (`src/core/socket.js`), lapisan abstraksi pesan (`src/core/serializer.js`), pemuat fitur (`src/core/loader.js`), dan lapisan fitur (`src/commands/`).
3. **Dynamic Hot-Reload Command Loader**:
   - Setiap fitur ditempatkan sebagai modul mandiri di dalam `src/commands/<kategori>/<nama>.js`.
   - Menggunakan `chokidar` untuk memantau perubahan file dan memperbarui registri perintah di memori secara *real-time* tanpa memutus koneksi WhatsApp.
4. **Resilient Connection & Graceful Shutdown**:
   - Menggunakan *Pairing Code* (8 digit) sebagai metode autentikasi utama dengan fallback QR Code.
   - Penanganan *auto-reconnect* menggunakan `@hapi/boom` serta penyimpanan database berkala secara atomik agar data tidak korup saat proses berhenti.

---

## 2. Tech Stack & Dependensi

* **Runtime**: Node.js v20+
* **WhatsApp Engine**: `@whiskeysockets/baileys`, `@hapi/boom`, `pino`, `qrcode-terminal`
* **Media & Audio Processing**: `fluent-ffmpeg`, `node-webpmux`, `sharp`, `wa-sticker-formatter`
* **File Watching & Validation**: `chokidar`, `acorn` (untuk validasi sintaks plugin dinamis)
* **HTTP & Scraping**: `axios`, `cheerio`, `form-data`, `yt-search`, `dotenv`
* **System Binary**: `ffmpeg` (wajib terinstal di OS untuk konversi WebP animasi dan audio Opus PTT).

---

## 3. Struktur Direktori Proyek

Bangun proyek menggunakan struktur folder yang bersih dan terisolasi berikut:

```text
wa-multidevice-bot/
├── .env.example             # Template konfigurasi sensitif (API keys, nomor pairing)
├── .gitignore               # Abaikan node_modules/, auth_session/, data/, temp/
├── package.json             # Dependensi & script ("start": "node src/index.js")
├── config.js                # Pengaturan global bot (nama, prefix, owner, limit)
├── auth_session/            # Penyimpanan sesi kredensial Baileys (auto-generated)
├── data/
│   └── db.json              # Penyimpanan persisten user, grup, ekonomi RPG, & statistik
├── temp/                    # Direktori pemrosesan file sementara ffmpeg (auto-cleanup)
└── src/
    ├── index.js             # Entry point utama & process error handler
    ├── core/
    │   ├── socket.js        # Konfigurasi koneksi Baileys, Pairing Code, & event binding
    │   ├── serializer.js    # Normalisasi objek pesan Baileys & helper pengiriman media
    │   ├── router.js        # Eksekusi middleware (permission, cooldown, limit) & command
    │   ├── loader.js        # Pemindai & hot-reloader modul di src/commands/
    │   └── database.js      # Manajemen read/write db.json dengan debounce
    ├── services/
    │   ├── stickerEngine.js # Pemrosesan gambar/video ke WebP EXIF & audio ke OGG Opus PTT
    │   └── mediaFetcher.js  # Layanan ekstraksi media sosial & API eksternal
    └── commands/
        ├── general/         # menu.js, ping.js, info.js
        ├── sticker/         # sticker.js, toimage.js, smeme.js, stikersuara.js
        ├── downloader/      # tiktok.js, instagram.js, youtube.js, play.js
        ├── ai/              # chat.js, imagegen.js, upscale.js
        ├── group/           # tagall.js, hidetag.js, kick.js, promote.js, demote.js, settings.js
        ├── game/            # tebakkata.js, suit.js, kuis.js
        ├── rpg/             # profile.js, daily.js, mining.js, inventory.js, shop.js
        ├── audio/           # bassboost.js, slow.js, nightcore.js, tovn.js
        ├── tools/           # tourl.js, qrcode.js, translate.js, screenshot.js
        └── owner/           # addcommand.js, setprefix.js, eval.js, broadcast.js
```

---

## 4. Kontrak Modul Perintah (`src/commands/`)

Setiap file di dalam `src/commands/<kategori>/<nama>.js` harus mengikuti antarmuka standar berikut agar dapat dibaca oleh `loader.js` dan dieksekusi oleh `router.js`:

```javascript
export default {
  name: 'namafitur',
  aliases: ['alias1', 'alias2'],
  category: 'kategori',
  description: 'Deskripsi singkat cara penggunaan fitur',
  usage: '<argumen>',
  
  // Aturan Akses & Batasan (Middleware Rules)
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,      // Jumlah limit harian yang dikurangi (0 = gratis)
  cooldown: 3,       // Jeda waktu dalam detik per user

  // Eksekusi Utama
  async execute(ctx) {
    const { sock, msg, args, text, prefix, command, db, reply } = ctx;
    // Logika fitur di sini
  },

  // Opsional: Dijalankan pada setiap pesan masuk sebelum command (untuk sesi game interaktif)
  async onMessage(ctx) {
    // Logika deteksi jawaban game
  }
};
```

---

## 5. Rincian Fitur Fungsional yang Harus Dibangun

### A. Inti & Utilitas Umum (`general` & `owner`)
* **Menu Dinamis (`menu.js`)**: Mengelompokkan perintah secara otomatis berdasarkan folder/properti `category`, menampilkan profil pengguna (Limit, Level, Saldo), serta mendukung filter kategori (misal: `.menu sticker`).
* **Manajemen Prefix Dinamis (`setprefix.js`)**: Mendukung single prefix (`.`), multi-prefix (`.!#`), atau mode tanpa prefix (*noprefix*).
* **Manajemen Perintah Live (`addcommand.js`)**: Owner dapat membalas (*reply*) blok kode JavaScript dengan perintah `.addcommand <kategori>/<nama>.js`. Sistem memvalidasi sintaks menggunakan `acorn` sebelum menyimpannya ke disk agar langsung dimuat oleh *hot-reloader*.

### B. Downloader & Media (`downloader`)
* **TikTok (`tiktok.js`)**: Mengunduh video tanpa watermark sekaligus mendukung *TikTok Photo Slide* (mengirim gambar secara berurutan + audio latar).
* **Instagram (`instagram.js`)**: Mengunduh Reels, Post foto/carousel, dan video.
* **YouTube & Audio (`play.js`, `youtube.js`)**: Pencarian lagu berdasarkan judul (`yt-search`), lalu mengunduh audio (MP3) atau video (MP4).

### C. Kecerdasan Buatan (`ai`)
* **AI Conversational (`chat.js`)**: Asisten AI berbasis teks yang menyimpan riwayat percakapan singkat per pengguna di memori agar respons nyambung secara kontekstual.
* **Image Enhancer (`upscale.js`)**: Meningkatkan resolusi foto yang dikirim/dibalas oleh pengguna.

### D. Manajemen Grup (`group`)
* **Moderasi & Kontrol**: `.kick`, `.promote`, `.demote`, `.settings open/close` (buka/tutup grup), `.tagall`, dan `.hidetag`.
* **Otomatisasi Event**: Listener pada `group-participants.update` di `socket.js` untuk mengirim pesan sambutan (*Welcome*) saat anggota baru masuk dan perpisahan (*Goodbye*) saat keluar.

### E. Permainan Interaktif & Sistem RPG (`game` & `rpg`)
* **Sesi Game Interaktif**: Permainan tebak-tebakan (`.tebakkata`, `.kuis`) yang menyimpan status soal aktif per `chatId`. Jawaban pengguna dideteksi otomatis melalui hook `onMessage` tanpa perlu mengetik prefix lagi.
* **Ekonomi & RPG**: Penyimpanan data di `data/db.json` mencakup `exp`, `level`, `money`, `limit`, dan `inventory`. Fitur meliputi `.profile`, `.daily` (klaim harian), `.mining` (menambang item acak), dan `.shop` (beli/jual item & tukar limit).

### F. Pengolah Audio & Tools (`audio` & `tools`)
* **Filter Audio (`bassboost.js`, `slow.js`, `nightcore.js`, `tovn.js`)**: Memodifikasi audio/voice note yang dibalas menggunakan filter `ffmpeg` (`bass`, `asetrate`, `atempo`) dan mengirimkannya kembali.
* **Alat Bantu (`tourl.js`, `qrcode.js`, `translate.js`)**: Mengunggah media ke layanan hosting sementara untuk mendapatkan tautan publik, membuat gambar QR Code dari teks, serta menerjemahkan bahasa.

---

## 6. Spesifikasi Fitur Khusus: Pembuatan Stiker Bersuara (`stikersuara.js`)

Karena format `.webp` pada protokol WhatsApp tidak mendukung pemutaran audio secara langsung di dalam gelembung stiker, fitur **Stiker Bersuara** diimplementasikan menggunakan teknik **Paired Sticker-Voice Response** (mengirim stiker WebP yang langsung diikuti oleh Voice Note / PTT berformat `audio/ogg; codecs=opus` yang me-reply stiker tersebut secara berpasangan).

### Komponen Teknis (`src/services/stickerEngine.js`):
1. **Konversi ke WebP (`createStickerBuffer`)**:
   - Mengonversi gambar statis maupun video pendek (maks. 10 detik) menggunakan `fluent-ffmpeg` ke ukuran `512x512` (menjaga rasio aspek dengan padding transparan, `15 fps` untuk animasi).
   - Menyuntikkan metadata EXIF (`packname` dan `author`) menggunakan `node-webpmux`.
2. **Konversi ke Voice Note Natif (`createVoiceNoteBuffer`)**:
   - Mengonversi sumber audio apa pun menggunakan `ffmpeg` dengan parameter `-vn -c:a libopus -b:a 64k -ar 48000 -ac 1` ke format `.ogg` agar muncul sebagai Voice Note asli lengkap dengan grafik gelombang suara (*waveform*) di WhatsApp.
3. **Pembersihan Otomatis**:
   - Seluruh file sementara di folder `temp/` wajib dihapus di dalam blok `finally` segera setelah buffer selesai dibaca.

### Tiga Mode Input (`src/commands/sticker/stikersuara.js`):
Perintah `.stikersuara` (alias: `.ssound`, `.svoice`, `.stickersound`) harus mampu mendeteksi konteks pesan dan menjalankan salah satu dari tiga alur berikut:

1. **Mode 1 — Ekstraksi Video Pendek**:
   - **Pemicu**: Pengguna mengirim atau membalas video pendek dengan perintah `.stikersuara`.
   - **Aksi**: `stickerEngine` membuat stiker animasi dari visual video sekaligus mengekstrak trek suaranya menjadi OGG Opus PTT. Jika video tidak memiliki trek suara, kirim pesan peringatan yang jelas.
2. **Mode 2 — Penggabungan Gambar/Stiker + Audio/VN**:
   - **Pemicu**: Pengguna mengirim gambar dengan caption `.stikersuara` sambil membalas pesan Audio/Voice Note (atau sebaliknya: membalas gambar/stiker dengan caption `.stikersuara` pada pesan audio).
   - **Aksi**: Mengubah gambar menjadi stiker WebP ber-EXIF dan mengonversi audio menjadi OGG Opus PTT.
3. **Mode 3 — Gambar/Stiker + Teks (Text-to-Speech)**:
   - **Pemicu**: Pengguna membalas gambar atau stiker yang sudah ada dengan perintah `.stikersuara <teks>` (contoh: `.stikersuara halo selamat pagi semuanya`).
   - **Aksi**: Menghasilkan audio ucapan (TTS bahasa Indonesia) dari `<teks>`, mengonversinya ke OGG Opus PTT, dan memasangkannya dengan stiker tersebut.

### Urutan Pengiriman Output:
1. Kirim stiker WebP terlebih dahulu dan tangkap objek pesan terkirim: `const sentSticker = await sock.sendMessage(chatId, { sticker: webpBuffer }, { quoted: msg })`.
2. Langsung kirim audio OGG sebagai Voice Note dengan me-reply stiker tersebut: `await sock.sendMessage(chatId, { audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: sentSticker })`.

---

## 7. Urutan Eksekusi Pembangunan untuk AI Agent

1. **Fondasi Proyek**: Buat `package.json`, `config.js`, `.env.example`, `.gitignore`, dan folder `temp/`, `data/`, `auth_session/`.
2. **Core Engine**: Bangun `src/core/database.js`, `src/core/serializer.js`, `src/core/loader.js`, `src/core/router.js`, dan `src/core/socket.js` (pastikan koneksi Baileys stabil dengan Pairing Code).
3. **Media & Sticker Engine**: Bangun `src/services/stickerEngine.js` dan `src/services/mediaFetcher.js`.
4. **Implementasi Fitur**: Bangun modul-modul perintah di `src/commands/` secara bertahap dimulai dari `general`, `sticker` (termasuk `stikersuara.js`), `owner`, `downloader`, `group`, `ai`, `game`, `rpg`, `audio`, dan `tools`.
5. **Verifikasi**: Pastikan seluruh impor antar-file menggunakan ekstensi `.js` (wajib pada Node.js ESM) dan tidak ada sintaks yang error sebelum selesai.