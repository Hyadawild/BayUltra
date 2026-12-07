import crypto from 'node:crypto';
import {
  extensionForMime,
  sniffMime,
  uploadToCatbox
} from '../../services/mediaFetcher.js';

const pickMedia = (msg) => {
  if (msg.quoted?.isMedia) return msg.quoted;
  if (msg.isMedia) return msg;
  return null;
};

const MAX_BYTES = 100 * 1024 * 1024;

export default {
  name: 'tourl',
  aliases: ['upload', 'url'],
  category: 'tools',
  description: 'Unggah media ke catbox.moe dan dapatkan link publik',
  usage: '(kirim atau balas media)',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 10,

  async execute({ msg, reply }) {
    const target = pickMedia(msg);
    if (!target) {
      return reply('Kirim atau balas *media* (gambar, video, audio, stiker, dokumen) dengan perintah ini.');
    }

    const buffer = await target.download();
    if (!buffer) return reply('❌ Gagal mengunduh media. Coba kirim ulang.');
    if (buffer.length > MAX_BYTES) return reply('❌ File terlalu besar (maksimal 100 MB).');

    await reply('⏳ Mengunggah media...');

    const mime = sniffMime(buffer);
    const filename = `${crypto.randomUUID()}.${extensionForMime(mime)}`;
    const url = await uploadToCatbox(buffer, filename, mime);

    return reply(`🔗 *Link publik:*\n${url}\n\n📦 ${mime}`);
  }
};
