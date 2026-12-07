# Baileys Ultra

Bot WhatsApp Multi-Device berbasis **Node.js (ES Modules)** + **`@whiskeysockets/baileys` v7**.
Dibangun mengikuti `AGENT.md`, `ARCHITECTURE.md`, `TASKS.md`, dan `PLUGIN_GUIDE.md`.

## Status Implementasi

| Fase | Isi | Status |
|------|-----|--------|
| 1 | Fondasi + Core Engine (database, serializer, loader, router, socket) | ✅ Selesai |
| 2 | General & Owner (`ping`, `menu`, `info`, `setprefix`, `addcommand`, `eval`, `broadcast`) | ✅ Selesai |
| 3 | Sticker Engine + Stiker Bersuara (sound sticker natif) | ✅ Selesai |
| 4 | Manajemen Grup + Pengolah Audio | ✅ Selesai |
| 5 | Downloader, AI, Tools, Game, RPG | ✅ Selesai |

## Kebutuhan

- Node.js **v20+**
- **ffmpeg** di `PATH` (dibutuhkan mulai Fase 3)
- **yt-dlp** — dipasang otomatis oleh `youtube-dl-exec` saat `npm install`
- Nomor WhatsApp untuk bot

## Menjalankan

```bash
# 1. Install dependensi
npm install

# 2. Siapkan konfigurasi
copy .env.example .env      # Windows
# cp .env.example .env      # Linux/macOS

# 3. Edit .env -> isi OWNER_NUMBERS (format 628xxx)

# 4. Jalankan
npm start
```

Saat pertama kali dijalankan:

- Jika `PAIRING_NUMBER`/`OWNER_NUMBERS` terisi dan `USE_QR=false`, bot menampilkan **8 digit pairing code**.
  Buka WhatsApp → **Perangkat Tertaut** → **Tautkan perangkat** → **Tautkan dengan nomor telepon**.
- Jika tidak ada nomor atau `USE_QR=true`, bot menampilkan **QR Code** di terminal.
- Sesi tersimpan di `auth_session/`. Hapus folder itu jika ingin pairing ulang.

## Perintah yang Tersedia

| Perintah | Fungsi |
|----------|--------|
| `.ping` | Latensi, uptime, RAM |
| `.menu [kategori]` | Daftar perintah per kategori + profil user |
| `.info` | Runtime, sistem, statistik bot |
| `.setprefix .!#` | Ubah prefix / `noprefix` / `reset` (owner) |
| `.addcommand kategori/nama.js` | Tambah command via reply kode JS (owner) |
| `.eval <kode>` | Eksekusi JS cepat (owner) |
| `.broadcast <teks>` | Broadcast ke semua grup (owner) |
| `.sticker` / `.s` | Gambar/video/GIF → stiker WebP |
| `.toimage` / `.toimg` | Stiker → PNG (statis) atau MP4 (animasi) |
| `.smeme atas\|bawah` | Teks pada gambar → stiker meme |
| `.stikersuara` | Stiker bersuara natif WhatsApp: satu pesan, audio menempel di stiker |
| `.tagall [teks]` | Sebut seluruh anggota grup (admin) |
| `.hidetag <teks>` | Beri tahu seluruh anggota tanpa tag terlihat (admin) |
| `.kick @tag/reply/nomor` | Keluarkan anggota (admin, bot harus admin) |
| `.promote @tag/reply/nomor` | Jadikan anggota sebagai admin (admin, bot harus admin) |
| `.demote @tag/reply/nomor` | Cabut status admin (admin, bot harus admin) |
| `.settings open\|close` | Buka/tutup grup (admin, bot harus admin) |
| `.settings welcome\|goodbye\|antilink\|mute on\|off` | Atur fitur grup (admin) |
| `.bassboost` / `.bass` | Perkuat bass audio/voice note |
| `.slow` / `.pelan` | Perlambat audio tanpa mengubah nada |
| `.nightcore` / `.nc` | Percepat audio dengan nada lebih tinggi |
| `.tovn` / `.tovoice` | Ubah audio/video menjadi Voice Note |
| `.tiktok <link>` | Unduh video atau slide foto TikTok tanpa watermark |
| `.instagram <link>` | Unduh video, reel, atau foto Instagram |
| `.youtube <link\|kata kunci>` | Unduh video YouTube maksimal 720p/15 menit |
| `.play <judul\|link>` | Cari dan unduh audio YouTube sebagai MP3 |
| `.chat <pertanyaan>` / `.ai` | Ngobrol dengan Gemini (butuh `GEMINI_API_KEY`) |
| `.chat reset` | Hapus riwayat percakapan AI |
| `.upscale [2\|4]` | Perbesar dan pertajam gambar/stiker |
| `.tourl` | Unggah media ke catbox.moe, dapatkan link publik |
| `.qrcode <teks>` | Buat gambar QR code |
| `.translate [kode] <teks>` | Terjemahkan teks dengan deteksi bahasa otomatis |
| `.tebakkata` | Game tebak kata dari huruf acak |
| `.kuis` | Game kuis pilihan ganda |
| `.suit <batu\|gunting\|kertas>` | Batu-gunting-kertas melawan bot |
| `.profile` / `.me` | Profil, level, saldo, dan isi tas |
| `.daily` / `.harian` | Klaim hadiah harian (uang, exp, limit) |
| `.mining` / `.mine` | Menambang item (cooldown 5 menit) |
| `.inventory` / `.inv` | Lihat isi tas dan nilai jual |
| `.shop [buy\|sell] <item\|limit> [jumlah]` | Beli/jual item RPG dan tukar limit |

> **Catatan sound sticker:** Baileys `7.0.0-rc14` belum mengenal field protobuf
> `Message.audioStickerMessage` (134) dan `StickerMessage.audioMessage` (26).
> `scripts/patch-baileys.mjs` menambal WAProto secara otomatis saat `npm install`
> dan sebelum `npm start`/`npm run dev`. Jika Baileys di-upgrade, jalankan ulang
> `node scripts/patch-baileys.mjs` (atau `npm install`).

> **Catatan antilink:** saat `.settings antilink on`, tautan dari non-admin akan
> dihapus dan diberi peringatan. Penghapusan pesan memerlukan bot sebagai admin
> grup; jika bot bukan admin, peringatan tetap dikirim. Pesan command yang dikenal
> (mis. `.menu`) tidak diblokir agar tautan sebagai argumen tetap bisa dipakai.

> **Catatan AI:** isi `GEMINI_API_KEY` di `.env` untuk mengaktifkan `.chat`.
> Model dapat diganti lewat `GEMINI_MODEL` (default `gemini-2.0-flash`).
> Dapatkan API key di https://aistudio.google.com/apikey.

> **Catatan downloader:** `.instagram`, `.youtube`, dan `.play` memakai `yt-dlp`
> dari `youtube-dl-exec`. Jika unduhan tiba-tiba gagal, perbarui binary dengan
> `npx youtube-dl-exec --update` atau jalankan ulang `npm install`.
> `.tiktok` memakai API publik tikwm.com tanpa perlu API key.

## Verifikasi

```bash
npm run verify
```

Skrip ini memeriksa sintaks seluruh file `.js`, mengimpor modul core, dan memvalidasi struktur setiap command.

## Struktur

```text
config.js               # Konfigurasi global (dari .env)
src/index.js            # Entry point + error handler + graceful shutdown
src/core/
  socket.js             # Koneksi Baileys, pairing code/QR, auto-reconnect, welcome/goodbye
  serializer.js         # Normalisasi pesan + quoted + download media (LID-aware)
  loader.js             # Pemindai + hot-reload command (chokidar + acorn)
  router.js             # Prefix, permission, cooldown, limit, onMessage hook
  database.js           # db.json atomic + debounced save
  utils.js              # Helper umum
  groupUtils.js         # Resolusi target grup (PN/LID), mention, admin
  logger.js             # Pino logger
src/commands/<kategori>/<nama>.js
src/services/stickerEngine.js  # WebP + EXIF, VN Opus, TTS, meme, konversi stiker
src/services/soundSticker.js   # Upload + relay audioStickerMessage (stiker bersuara)
src/services/audioEngine.js    # Filter ffmpeg (bassboost/slow/nightcore) + VN/MP3
src/services/mediaFetcher.js   # HTTP aman: timeout, batas ukuran, validasi host, catbox
src/services/downloadEngine.js # Wrapper yt-dlp: probe metadata + unduh ke temp/
src/services/translateEngine.js# Google Translate + fallback MyMemory
src/services/aiEngine.js       # Gemini chat + riwayat singkat per user
src/services/rpgEngine.js      # Item, ekonomi, exp/level, daily, mining
scripts/patch-baileys.mjs      # Tambalan WAProto untuk sound sticker (auto postinstall)
scripts/verify.mjs      # Pemeriksaan struktur & sintaks
data/db.json            # Database runtime (auto-generated)
temp/                   # File sementara ffmpeg
auth_session/           # Sesi WhatsApp (jangan di-commit)
```

## Menambah Command Baru

Ikuti `PLUGIN_GUIDE.md`. Contoh minimal:

```javascript
export default {
  name: 'hello',
  aliases: ['hi'],
  category: 'general',
  description: 'Sapa bot',
  usage: '<nama>',
  permissions: { ownerOnly: false },
  limitCost: 0,
  cooldown: 3,
  async execute({ text, reply }) {
    await reply(`Halo ${text || 'kamu'}!`);
  }
};
```

Simpan di `src/commands/general/hello.js` — loader akan memuatnya otomatis tanpa restart.
