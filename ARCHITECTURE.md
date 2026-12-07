# ARCHITECTURE.md — Peta Sistem, Siklus Hidup Pesan, dan Skema Data

Dokumen ini menjelaskan struktur internal, alur pemrosesan pesan (*message lifecycle*), antarmuka objek konteks (`ctx`), serta skema penyimpanan data untuk proyek **Bot WhatsApp Multi-Device**.

---

## 1. Diagram Alur Sistem (Message Lifecycle)

Setiap peristiwa yang masuk dari server WhatsApp melalui WebSocket Baileys diproses secara berurutan melalui lapisan-lapisan berikut:

```
[WhatsApp Server]
       │
       ▼ (WebSocket Event: messages.upsert / group-participants.update)
[src/core/socket.js] ──► Menangani koneksi, Pairing Code, auto-reconnect, & event grup
       │
       ▼
[src/core/serializer.js] ──► Normalisasi pesan mentah Baileys menjadi objek `msg` seragam
       │
       ▼
[src/core/database.js] ──► Inisialisasi / pembaruan data profil user & grup di memori
       │
       ▼
[src/core/router.js]
  ├──► 1. Jalankan hook `onMessage(ctx)` untuk semua command aktif (sesi game/interaktif)
  ├──► 2. Deteksi prefix & ekstrak nama command + argumen
  ├──► 3. Validasi Middleware (Owner, Group, Admin, BotAdmin, Cooldown, Limit)
  └──► 4. Eksekusi `command.execute(ctx)` ──► [src/services/*] (FFmpeg, API, Media)
```

---

## 2. Tanggung Jawab Tiap Modul Inti (`src/core/`)

### A. `src/core/socket.js` (Lapisan Koneksi)
* Menginisialisasi `makeWASocket` dengan `useMultiFileAuthState('auth_session')`.
* Mengelola autentikasi **8-Digit Pairing Code** melalui `readline` saat kredensial belum terdaftar (`!sock.authState.creds.registered`), dengan opsi *fallback* ke QR Code terminal.
* Menangani pemulihan koneksi otomatis menggunakan kode status `@hapi/boom` (membedakan antara koneksi terputus sementara vs `DisconnectReason.loggedOut`).
* Mendengarkan event `group-participants.update` untuk memicu pesan *Welcome* dan *Goodbye* berdasarkan pengaturan grup di database.

### B. `src/core/serializer.js` (Lapisan Abstraksi Pesan)
Membungkus objek `WAMessage` bawaan Baileys yang kompleks menjadi properti yang mudah diakses oleh seluruh fitur:
* `msg.id`: ID unik pesan.
* `msg.chat`: JID obrolan (`@s.whatsapp.net` untuk privat, `@g.us` untuk grup).
* `msg.sender`: JID pengirim asli (menangani perbedaan antara pesan grup dan pesan privat).
* `msg.isGroup`: Boolean status apakah pesan berasal dari grup.
* `msg.type`: Tipe konten utama (`conversation`, `imageMessage`, `videoMessage`, `audioMessage`, `stickerMessage`, dll.).
* `msg.body`: Teks bersih dari pesan maupun *caption* media.
* `msg.quoted`: Objek pesan yang dibalas (*reply*), sudah dinormalisasi dengan struktur yang sama dan dilengkapi method `msg.quoted.download()`.
* `msg.download()`: Method pembantu untuk mengunduh media pesan menjadi `Buffer`.

### C. `src/core/loader.js` (Dynamic Hot-Reloader)
* Memindai seluruh file `.js` di dalam `src/commands/<kategori>/` secara rekursif saat bot menyala.
* Menyimpan modul perintah ke dalam struktur `Map` (`commands` dan `aliases`).
* Menggunakan `chokidar` untuk memantau perubahan file (`add`, `change`, `unlink`). Jika file diubah atau ditambahkan, modul diimpor ulang menggunakan *cache-busting query* (`import(\`${fileUrl}?update=${Date.now()}\`)`) tanpa mematikan bot.

### D. `src/core/router.js` (Middleware & Dispatcher)
* **Anti-Spam / Cooldown**: Menggunakan `Map` berbasis `${sender}_${commandName}` untuk mencegah eksekusi berulang dalam jeda waktu singkat.
* **Pemeriksaan Izin**: Mengevaluasi `permissions` pada modul perintah (`ownerOnly`, `groupOnly`, `adminOnly`, `botAdminRequired`) sebelum menjalankan logika utama.
* **Manajemen Limit**: Memeriksa dan mengurangi `user.limit` sesuai nilai `limitCost` (kecuali untuk Owner atau pengguna Premium).

### E. `src/core/database.js` (Persistensi Data)
* Memuat `data/db.json` ke memori RAM saat startup agar operasi baca/tulis berlangsung instan.
* Menerapkan mekanisme *debounced atomic write* (menulis ke file sementara `db.json.tmp` lalu me-*rename* ke `db.json` setiap beberapa detik jika ada perubahan) untuk mencegah file korup jika proses berhenti mendadak.

---

## 3. Skema Database (`data/db.json`)

Struktur JSON standar yang dikelola oleh `database.js`:

```json
{
  "settings": {
    "prefixes": ["."],
    "noPrefix": false,
    "publicMode": true,
    "lastResetDate": "2026-11-26"
  },
  "users": {
    "6281234567890@s.whatsapp.net": {
      "name": "User",
      "exp": 0,
      "level": 1,
      "money": 1000,
      "limit": 25,
      "premium": false,
      "banned": false,
      "lastDaily": 0,
      "lastMining": 0,
      "inventory": {
        "iron": 0,
        "gold": 0,
        "diamond": 0,
        "potion": 1
      }
    }
  },
  "groups": {
    "120363000000000000@g.us": {
      "welcome": true,
      "welcomeText": "Selamat datang @user di grup @subject!",
      "goodbyeText": "Selamat tinggal @user.",
      "antilink": false,
      "mute": false
    }
  }
}
```

---

## 4. Arsitektur Layanan Media & Stiker Bersuara (`src/services/stickerEngine.js`)

Pemrosesan media diisolasi dari file perintah agar dapat digunakan ulang oleh berbagai fitur:

1. **Manajemen File Sementara (`temp/`)**:
   * Setiap proses `ffmpeg` menggunakan nama file unik berbasis `crypto.randomUUID()` (contoh: `temp/in_9b1deb4d.mp4`).
   * Penghapusan file dilakukan di blok `try ... finally` menggunakan `fs.promises.unlink()` agar penyimpanan tidak penuh.
2. **Alur Stiker Bersuara (*Paired Response*)**:
   * **Input Video**: `ffmpeg` memisahkan aliran visual menjadi `.webp` (512x512, 15fps, loop 0) dan aliran audio menjadi `.ogg` (`libopus`, 48kHz, mono).
   * **Input Gambar + Audio/TTS**: Gambar diubah ke `.webp` ber-EXIF menggunakan `sharp`/`ffmpeg` + `node-webpmux`; audio/TTS diubah ke `.ogg` Opus.
   * **Pengiriman**: Bot mengirimkan `webpBuffer` terlebih dahulu, menangkap `MessageKey` responsnya, lalu mengirimkan `oggBuffer` dengan `ptt: true` dan `quoted: sentSticker`.