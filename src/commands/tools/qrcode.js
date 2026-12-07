import { fetchBuffer } from '../../services/mediaFetcher.js';
import { truncate } from '../../core/utils.js';

const MAX_LENGTH = 1200;

export default {
  name: 'qrcode',
  aliases: ['qr', 'qrcode'],
  category: 'tools',
  description: 'Buat gambar QR code dari teks atau link',
  usage: '<teks atau link>',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 5,

  async execute({ sock, msg, text, reply }) {
    const value = (text || msg.quoted?.body || '').trim();

    if (!value) return reply('Contoh: `qrcode https://example.com`');
    if (value.length > MAX_LENGTH) {
      return reply(`❌ Teks terlalu panjang (maksimal ${MAX_LENGTH} karakter).`);
    }

    const endpoint = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=10&data=${encodeURIComponent(value)}`;
    const image = await fetchBuffer(endpoint, { maxBytes: 5 * 1024 * 1024 });

    await sock.sendMessage(
      msg.chat,
      {
        image,
        mimetype: 'image/png',
        caption: `🔳 *QR Code*\n${truncate(value, 300)}`
      },
      { quoted: msg.raw }
    );
    return null;
  }
};
