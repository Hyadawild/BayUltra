import { createStickerBuffer } from '../../services/stickerEngine.js';

const pickMedia = (msg) => {
  if (msg.quoted?.isMedia) return msg.quoted;
  if (msg.isMedia) return msg;
  return null;
};

export default {
  name: 'sticker',
  aliases: ['s', 'stiker'],
  category: 'sticker',
  description: 'Mengubah gambar/video/GIF menjadi stiker WebP',
  usage: 'kirim atau reply gambar/video',

  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 3,

  async execute({ sock, msg, reply, prefix, command }) {
    const target = pickMedia(msg);

    if (!target) {
      return reply(`Kirim atau balas *gambar/video* dengan perintah *${prefix}${command}*.`);
    }

    if (target.mediaType === 'sticker') {
      return reply('Media tersebut sudah berupa stiker. Kirim gambar atau video.');
    }

    if (!['image', 'video'].includes(target.mediaType)) {
      return reply('❌ Format tidak didukung. Gunakan gambar, video, atau GIF.');
    }

    const buffer = await target.download();
    if (!buffer) return reply('❌ Gagal mengunduh media. Coba kirim ulang.');

    try {
      const sticker = await createStickerBuffer(buffer, {
        isVideo: target.mediaType === 'video'
      });
      await sock.sendMessage(msg.chat, { sticker }, { quoted: msg.raw });
    } catch (error) {
      await reply(`❌ Gagal membuat stiker: ${error.message}`);
    }
  }
};
