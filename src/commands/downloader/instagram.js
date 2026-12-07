import { assertAllowedHost } from '../../services/mediaFetcher.js';
import {
  downloadMedia,
  isImageFile,
  isVideoFile,
  probeMedia
} from '../../services/downloadEngine.js';
import { extractUrl, INSTAGRAM_HOSTS } from './_shared.js';

const MAX_BYTES = 64 * 1024 * 1024;

const short = (value, max = 280) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

export default {
  name: 'instagram',
  aliases: ['ig', 'igdl', 'reels'],
  category: 'downloader',
  description: 'Unduh video, reel, atau foto Instagram',
  usage: '<link Instagram>',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 12,

  async execute({ sock, msg, text, reply }) {
    const rawUrl = extractUrl(text, msg);
    if (!rawUrl) return reply('Kirim atau balas *link Instagram* yang ingin diunduh.');

    let url;
    try {
      url = assertAllowedHost(rawUrl, INSTAGRAM_HOSTS).toString();
    } catch (error) {
      return reply(`❌ ${error.message}`);
    }

    await reply('⏳ Mengunduh media Instagram...');

    let title = '';
    try {
      const meta = await probeMedia(url, { playlist: true });
      title = short(meta?.description || meta?.title || '', 240);
    } catch {
      // Metadata opsional; unduhan tetap dicoba.
    }

    const files = await downloadMedia(url, {
      format: 'best[ext=mp4]/best',
      playlist: true,
      maxFiles: 5,
      maxBytes: MAX_BYTES
    });

    const caption = title ? `📸 *${title}*` : '📸 *Instagram*';
    let sent = 0;

    for (const file of files) {
      if (isVideoFile(file.extension)) {
        await sock.sendMessage(
          msg.chat,
          { video: file.buffer, mimetype: 'video/mp4', caption: sent === 0 ? caption : undefined },
          { quoted: msg.raw }
        );
        sent += 1;
      } else if (isImageFile(file.extension)) {
        await sock.sendMessage(
          msg.chat,
          { image: file.buffer, caption: sent === 0 ? caption : undefined },
          { quoted: msg.raw }
        );
        sent += 1;
      }
    }

    if (!sent) return reply('❌ Tidak ada media yang bisa dikirim.');
    return null;
  }
};
