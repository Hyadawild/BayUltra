import { fetchBuffer, fetchJson, resolveUrl, sniffMime } from '../../services/mediaFetcher.js';
import { extractUrl, TIKTOK_HOSTS } from './_shared.js';

const API = 'https://www.tikwm.com/api/';
const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function assertTikTokUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Link tidak valid');
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = TIKTOK_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  if (!allowed) throw new Error('Link bukan dari TikTok');
  return url;
}

const short = (value, max = 280) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

export default {
  name: 'tiktok',
  aliases: ['tt', 'ttdl'],
  category: 'downloader',
  description: 'Unduh video atau slide foto TikTok tanpa watermark',
  usage: '<link TikTok>',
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

  async execute({ sock, msg, text, reply }) {
    const rawUrl = extractUrl(text, msg);
    if (!rawUrl) return reply('Kirim atau balas *link TikTok* yang ingin diunduh.');

    let url;
    try {
      url = assertTikTokUrl(rawUrl);
    } catch (error) {
      return reply(`❌ ${error.message}`);
    }

    await reply('⏳ Mengambil media TikTok...');

    const data = await fetchJson(`${API}?url=${encodeURIComponent(url)}&hd=1`);
    if (!data || Number(data.code) !== 0 || !data.data) {
      throw new Error(data?.msg || 'TikTok tidak mengembalikan data');
    }

    const media = data.data;
    const title = short(media.title || 'TikTok');
    const author = short(media.author?.nickname || media.author?.unique_id || '', 60);
    const caption = [`🎵 *${title}*`, author ? `👤 ${author}` : ''].filter(Boolean).join('\n');

    const images = Array.isArray(media.images) ? media.images.filter(Boolean) : [];
    if (images.length) {
      let sent = 0;
      for (const image of images.slice(0, 10)) {
        const buffer = await fetchBuffer(resolveUrl('https://www.tikwm.com', image), {
          maxBytes: MAX_IMAGE_BYTES
        });
        await sock.sendMessage(
          msg.chat,
          { image: buffer, caption: sent === 0 ? `${caption}\n🖼️ Slide ${images.length}` : undefined },
          { quoted: msg.raw }
        );
        sent += 1;
      }

      // Audio latar slide (opsional; jangan gagalkan seluruh unduhan).
      const musicUrl = media.music_info?.play || media.music;
      if (musicUrl) {
        try {
          const audio = await fetchBuffer(resolveUrl('https://www.tikwm.com', musicUrl), {
            maxBytes: MAX_AUDIO_BYTES
          });
          const mime = sniffMime(audio);
          if (mime.startsWith('audio/')) {
            await sock.sendMessage(
              msg.chat,
              { audio, mimetype: mime, fileName: 'tiktok-audio.mp3' },
              { quoted: msg.raw }
            );
          }
        } catch {
          // Audio latar hanya bonus.
        }
      }

      return null;
    }

    const playUrl = media.hdplay || media.play || media.wmplay;
    if (!playUrl) throw new Error('Video TikTok tidak tersedia');

    const video = await fetchBuffer(resolveUrl('https://www.tikwm.com', playUrl), {
      maxBytes: MAX_VIDEO_BYTES
    });

    await sock.sendMessage(
      msg.chat,
      { video, mimetype: 'video/mp4', caption },
      { quoted: msg.raw }
    );
    return null;
  }
};
