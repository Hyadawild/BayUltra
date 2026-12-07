import sharp from 'sharp';

const pickImage = (msg) => {
  if (msg.quoted?.mediaType === 'image' || msg.quoted?.mediaType === 'sticker') return msg.quoted;
  if (msg.mediaType === 'image' || msg.mediaType === 'sticker') return msg;
  return null;
};

const MAX_DIMENSION = 4096;

/** Perbesar gambar dengan lanczos + penajaman ringan. */
async function upscale(buffer, factor) {
  const metadata = await sharp(buffer, { failOn: 'none' }).metadata();
  const width = Math.min(MAX_DIMENSION, Math.max(1, Math.round((metadata.width || 512) * factor)));
  const height = Math.min(MAX_DIMENSION, Math.max(1, Math.round((metadata.height || 512) * factor)));

  return sharp(buffer, { failOn: 'none' })
    .resize({ width, height, fit: 'fill', kernel: 'lanczos3' })
    .sharpen({ sigma: 1 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export default {
  name: 'upscale',
  aliases: ['hd', 'enhance'],
  category: 'ai',
  description: 'Perbesar dan pertajam gambar/stiker (2x atau 4x)',
  usage: '[2|4] (kirim atau balas gambar)',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 8,

  async execute({ sock, msg, reply, text, prefix, command }) {
    const target = pickImage(msg);
    if (!target) {
      return reply(`Kirim atau balas *gambar/stiker* dengan \`${prefix}${command} 2\`.`);
    }

    const factor = Number(text.trim()) === 4 ? 4 : 2;
    const buffer = await target.download();
    if (!buffer) return reply('❌ Gagal mengunduh gambar. Coba kirim ulang.');

    try {
      const output = await upscale(buffer, factor);
      if (output.length > 5 * 1024 * 1024) {
        return reply('❌ Hasil upscale terlalu besar. Coba gambar dengan resolusi lebih kecil.');
      }

      await sock.sendMessage(
        msg.chat,
        { image: output, mimetype: 'image/png', caption: `✅ Diperbesar ${factor}x` },
        { quoted: msg.raw }
      );
    } catch (error) {
      await reply(`❌ Gagal memproses gambar: ${error.message}`);
    }
  }
};
