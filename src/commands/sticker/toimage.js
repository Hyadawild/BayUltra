import {
  isAnimatedSticker,
  stickerToMp4,
  stickerToPng
} from '../../services/stickerEngine.js';

const pickSticker = (msg) => {
  if (msg.quoted?.mediaType === 'sticker') return msg.quoted;
  if (msg.mediaType === 'sticker') return msg;
  return null;
};

export default {
  name: 'toimage',
  aliases: ['toimg', 'stickertoimage'],
  category: 'sticker',
  description: 'Mengubah stiker kembali menjadi gambar PNG atau video MP4',
  usage: 'reply stiker',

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
    const target = pickSticker(msg);

    if (!target) {
      return reply(`Balas sebuah *stiker* dengan perintah *${prefix}${command}*.`);
    }

    const buffer = await target.download();
    if (!buffer) return reply('❌ Gagal mengunduh stiker.');

    try {
      const animated = await isAnimatedSticker(buffer);

      if (animated) {
        const video = await stickerToMp4(buffer);
        await sock.sendMessage(
          msg.chat,
          { video, gifPlayback: true, caption: '✅ Stiker animasi diubah ke video.' },
          { quoted: msg.raw }
        );
      } else {
        const image = await stickerToPng(buffer);
        await sock.sendMessage(
          msg.chat,
          { image, caption: '✅ Stiker diubah ke gambar.' },
          { quoted: msg.raw }
        );
      }
    } catch (error) {
      await reply(`❌ Gagal mengonversi stiker: ${error.message}`);
    }
  }
};
