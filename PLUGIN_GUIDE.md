# PLUGIN_GUIDE.md — Standar Pembuatan Modul Perintah (Command)

Setiap fitur baru di dalam folder `src/commands/<kategori>/` wajib mengikuti standar struktur, penamaan, dan pemanggilan helper di bawah ini agar dapat dimuat otomatis oleh `loader.js`.

---

## 1. Template Dasar Modul Perintah

Buat file baru di `src/commands/<kategori>/<namafitur>.js` dengan format ES Module berikut:

```javascript
export default {
  name: 'namafitur',
  aliases: ['alias1', 'alias2'],
  category: 'tools', // Harus sesuai dengan nama folder induknya
  description: 'Penjelasan singkat fungsi perintah ini',
  usage: '<teks atau reply media>',

  // Aturan pembatasan akses (Middleware)
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },

  limitCost: 1, // 0 jika gratis, >= 1 untuk memotong limit harian user
  cooldown: 3,  // Jeda waktu dalam detik per pengguna

  /**
   * Fungsi utama yang dijalankan saat perintah dipanggil
   * @param {object} ctx - Objek konteks lengkap dari router.js
   */
  async execute(ctx) {
    const {
      sock,       // Instance socket Baileys aktif
      msg,        // Objek pesan yang sudah dinormalisasi (serializer)
      args,       // Array kata setelah command (misal: ['halo', 'dunia'])
      text,       // String gabungan argumen (misal: 'halo dunia')
      prefix,     // Prefix yang digunakan user saat memanggil command
      command,    // Nama command yang dipanggil
      user,       // Objek data user dari database (db.users[msg.sender])
      group,      // Objek data grup dari database (jika di dalam grup)
      isOwner,    // Boolean status apakah pengirim adalah owner
      isAdmin,    // Boolean status apakah pengirim adalah admin grup
      isBotAdmin, // Boolean status apakah bot adalah admin grup
      reply       // Helper cepat untuk membalas teks: await reply('Halo!')
    } = ctx;

    // Contoh validasi input
    if (!text) {
      return reply(`Contoh penggunaan:\n*${prefix + command} halo dunia*`);
    }

    // Logika fitur di sini
    await reply(`Anda mengetik: ${text}`);
  }
};
```

---

## 2. Daftar Kategori Resmi

Tempatkan file fitur ke dalam folder kategori yang sesuai agar menu terkelompokkan secara otomatis:
* `general` — Informasi dasar bot, menu, ping.
* `sticker` — Pembuatan & konversi stiker (termasuk stiker bersuara).
* `downloader` — Pengunduh media sosial (TikTok, IG, YouTube).
* `ai` — Kecerdasan buatan (chat, pemrosesan gambar).
* `group` — Moderasi dan administrasi grup WhatsApp.
* `audio` — Efek dan konversi suara/voice note.
* `tools` — Utilitas umum (QR, upload URL, terjemahan).
* `game` — Permainan interaktif berbasis sesi obrolan.
* `rpg` — Profil, ekonomi, inventaris, dan aktivitas harian.
* `owner` — Kontrol sistem khusus pemilik bot.

---

## 3. Panduan Menangani Media (Gambar, Video, Audio, Stiker)

Gunakan helper bawaan dari `serializer.js` untuk memeriksa dan mengunduh media baik dari pesan langsung maupun dari pesan yang dibalas (`quoted`):

```javascript
// Cek apakah pesan saat ini atau pesan yang dibalas adalah gambar
const targetMsg = msg.quoted ? msg.quoted : msg;

if (targetMsg.type !== 'imageMessage') {
  return reply('Kirim atau balas sebuah gambar dengan perintah ini!');
}

// Unduh media menjadi Buffer
const mediaBuffer = await targetMsg.download();
if (!mediaBuffer) {
  return reply('Gagal mengunduh media. Silakan coba lagi.');
}
```

---

## 4. Panduan Fitur Interaktif Tanpa Prefix (`onMessage`)

Untuk fitur permainan seperti tebak kata atau kuis yang menunggu jawaban pengguna tanpa prefix, tambahkan fungsi `onMessage(ctx)` di dalam ekspor modul:

```javascript
// Simpan sesi aktif di memori berdasarkan ID obrolan
const activeSessions = new Map();

export default {
  name: 'tebakkata',
  category: 'game',
  description: 'Permainan menebak kata',
  limitCost: 0,
  cooldown: 5,

  async execute(ctx) {
    const { msg, reply } = ctx;
    if (activeSessions.has(msg.chat)) {
      return reply('Masih ada permainan yang berlangsung di obrolan ini!');
    }

    activeSessions.set(msg.chat, {
      answer: 'komputer',
      timeout: setTimeout(() => activeSessions.delete(msg.chat), 60000)
    });

    await reply('Tebak kata: Alat elektronik untuk mengetik dan mengolah data? (Waktu 60 detik)');
  },

  // Dipanggil otomatis pada setiap pesan masuk sebelum pengecekan command
  async onMessage(ctx) {
    const { msg, user, reply } = ctx;
    const session = activeSessions.get(msg.chat);
    if (!session || !msg.body) return;

    if (msg.body.trim().toLowerCase() === session.answer) {
      clearTimeout(session.timeout);
      activeSessions.delete(msg.chat);
      user.money += 500;
      await reply(`🎉 Benar! Jawabannya adalah *${session.answer}*.\nAnda mendapatkan +500 Money!`);
    }
  }
};
```

---

## 5. Aturan Wajib Sebelum Menyimpan Plugin
1. **Ekstensi Impor**: Selalu sertakan ekstensi `.js` saat mengimpor file lokal (contoh: `import { createSticker } from '../../services/stickerEngine.js';`).
2. **Penanganan Error**: Gunakan blok `try ... catch` untuk panggilan jaringan (`axios`) atau pemrosesan `ffmpeg` agar error tidak membuat proses Node.js berhenti.
3. **File Sementara**: Jangan pernah menyimpan file hasil unduhan atau konversi di root folder; selalu gunakan folder `temp/` dan hapus setelah selesai digunakan.