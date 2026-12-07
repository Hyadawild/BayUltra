import { createStickerBuffer, renderMeme } from '../../services/stickerEngine.js';

const pickImage = (msg) => {
  if (msg.quoted && ['image', 'sticker'].includes(msg.quoted.mediaType)) return msg.quoted;
  if (msg.isMedia && ['image', 'sticker'].includes(msg.mediaType)) return msg;
  return null;
};

export default {
  name: 'smeme',
  aliases: ['memesticker', 'stickermeme'],
  category: 'sticker',
  description: 'Menambahkan teks atas/bawah pada gambar lalu dijadikan stiker',
  usage: '<teks atas>|<teks bawah> (reply gambar/stiker)',

  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 4,

  async execute({ sock, msg, text, reply, prefix, command }) {
    const target = pickImage(msg);

    if (!target) {
      return reply(
        `Balas *gambar/stiker* dengan perintah *${prefix}${command} teks atas|teks bawah*.`
      );
    }

    if (!text.trim()) {
      return reply(
        `❌ Masukkan teks.\n\nContoh:\n• \`${prefix}${command} halo|dunia\`\n• \`${prefix}${command} hanya bawah\``
      );
    }

    const [top, bottom] =
      text.includes('|')
        ? text.split('|').map((part) => part.trim())
        : ['', text.trim()];

    if (!top && !bottom) return reply('❌ Teks tidak boleh kosong.');

    const buffer = await target.download();
    if (!buffer) return reply('❌ Gagal mengunduh gambar.');

    try {
      const memed = await renderMeme(buffer, { top, bottom });
      const sticker = await createStickerBuffer(memed, { emojis: ['😂'] });
      await sock.sendMessage(msg.chat, { sticker }, { quoted: msg.raw });
    } catch (error) {
      await reply(`❌ Gagal membuat meme: ${error.message}`);
    }
  }
};
