# TASKS.md — Rencana Implementasi Bertahap

Gunakan daftar tugas di bawah ini untuk membangun proyek secara bertahap dan terverifikasi. Kerjakan **satu fase per sesi** agar setiap lapisan dapat diuji sebelum melanjutkan ke lapisan berikutnya.

---

## Fase 1: Inisialisasi Proyek & Lapisan Inti (Core Engine)
- [x] Buat struktur direktori (`src/core`, `src/services`, `src/commands`, `data`, `temp`, `auth_session`).
- [x] Buat `package.json` dengan `"type": "module"` dan instal seluruh dependensi utama (`@whiskeysockets/baileys`, `@hapi/boom`, `pino`, `qrcode-terminal`, `fluent-ffmpeg`, `node-webpmux`, `sharp`, `chokidar`, `acorn`, `axios`, `yt-search`, `dotenv`).
- [x] Buat `config.js`, `.env.example`, dan `.gitignore`.
- [x] Implementasikan `src/core/database.js` (inisialisasi schema default, auto-register user/grup, dan *atomic debounced save*).
- [x] Implementasikan `src/core/serializer.js` (ekstraksi teks, deteksi tipe media, parsing pesan `quoted`, dan helper `download()`).
- [x] Implementasikan `src/core/loader.js` (pemindai folder `src/commands/` dan *hot-reload* via `chokidar`).
- [x] Implementasikan `src/core/router.js` (validasi prefix, middleware izin akses, *cooldown*, limit harian, dan eksekusi hook `onMessage`).
- [x] Implementasikan `src/core/socket.js` dan `src/index.js` (autentikasi Pairing Code & QR, auto-reconnect, serta listener pesan).
- [x] **Uji Fase 1**: Jalankan bot, lakukan tautan perangkat via Pairing Code, dan pastikan koneksi stabil.

## Fase 2: Perintah Dasar & Manajemen Owner
- [x] Buat `src/commands/general/ping.js` (cek latensi respon dan penggunaan RAM).
- [x] Buat `src/commands/general/menu.js` (daftar perintah dinamis per kategori + status user).
- [x] Buat `src/commands/general/info.js` (informasi runtime, sistem, dan statistik bot).
- [x] Buat `src/commands/owner/setprefix.js` (ubah prefix secara dinamis atau aktifkan mode *noprefix*).
- [x] Buat `src/commands/owner/addcommand.js` (tambah/timpa file command lewat reply pesan dengan validasi sintaks `acorn`).
- [x] Buat `src/commands/owner/eval.js` (eksekusi kode JS cepat khusus nomor owner untuk debugging).
- [x] **Uji Fase 2**: Tes perintah `.menu`, `.ping`, ubah prefix, dan uji penambahan command secara live.

## Fase 3: Sticker Engine & Fitur Stiker Bersuara
- [x] Implementasikan `src/services/stickerEngine.js`:
  - [x] Fungsi konversi gambar & video ke WebP 512x512 dengan metadata EXIF (`node-webpmux`).
  - [x] Fungsi konversi audio/video ke Voice Note natif `.ogg` (`libopus`, 48kHz, mono) via `ffmpeg`.
  - [x] Fungsi generator Text-to-Speech (TTS) ke buffer audio.
  - [x] Pembersihan otomatis seluruh file sementara di `temp/`.
- [x] Buat `src/commands/sticker/sticker.js` (stiker gambar & video/GIF standar).
- [x] Buat `src/commands/sticker/toimage.js` (ubah stiker kembali menjadi gambar PNG/video MP4).
- [x] Buat `src/commands/sticker/smeme.js` (tambahkan teks atas/bawah pada gambar sebelum dijadikan stiker).
- [x] Buat `src/commands/sticker/stikersuara.js` (sound sticker natif WhatsApp, satu pesan):
  - [x] Mode 1: Video pendek → Stiker animasi + audio asli video.
  - [x] Mode 2: Gambar/Stiker + Audio/VN → Stiker + audio.
  - [x] Mode 3: Gambar/Stiker + Teks → Stiker + audio TTS.
- [x] Tambal WAProto Baileys (`scripts/patch-baileys.mjs`) untuk `audioStickerMessage` (134) + `StickerMessage.audioMessage` (26).
- [x] **Uji Fase 3**: Uji ketiga mode `.stikersuara` di WhatsApp dan pastikan stiker & VN terkirim berpasangan tanpa menyisakan sampah di `temp/`. *(dikonfirmasi pengguna)*

## Fase 4: Manajemen Grup & Pengolah Audio
- [x] Buat fitur grup di `src/commands/group/`: `tagall.js`, `hidetag.js`, `kick.js`, `promote.js`, `demote.js`, dan `settings.js` (buka/tutup grup & toggle welcome/antilink).
- [x] Lengkapi event handler `group-participants.update` di `src/core/socket.js` untuk pesan sambutan otomatis.
- [x] Terapkan penegakan `antilink` di `src/core/router.js` (hapus tautan non-admin + peringatan).
- [x] Buat fitur pengolah audio di `src/commands/audio/`: `bassboost.js`, `slow.js`, `nightcore.js`, dan `tovn.js` menggunakan filter `ffmpeg`.
- [x] **Uji Fase 4**: Uji moderasi grup dan efek audio pada pesan suara. *(dikonfirmasi pengguna)*

## Fase 5: Downloader, AI, Tools, Game, & RPG
- [x] Implementasikan `src/services/mediaFetcher.js` untuk pengambilan data HTTP/API yang aman dengan timeout dan penanganan error.
- [x] Buat fitur downloader di `src/commands/downloader/`: `tiktok.js` (video & slide foto), `instagram.js`, `play.js`, dan `youtube.js`.
- [x] Buat fitur AI di `src/commands/ai/`: `chat.js` (dengan riwayat percakapan singkat per user) dan `upscale.js`.
- [x] Buat fitur utilitas di `src/commands/tools/`: `tourl.js`, `qrcode.js`, dan `translate.js`.
- [x] Buat permainan interaktif di `src/commands/game/`: `tebakkata.js`, `kuis.js`, dan `suit.js` menggunakan hook `onMessage`.
- [x] Buat sistem ekonomi & RPG di `src/commands/rpg/`: `profile.js`, `daily.js`, `mining.js`, `inventory.js`, dan `shop.js`.
- [ ] **Uji Akhir**: Lakukan pemeriksaan seluruh impor ESM (`.js`), uji alur harian RPG, dan verifikasi tidak ada *unhandled promise rejection*. *(otomatis 20/20 + verify; menunggu uji di WhatsApp)*
