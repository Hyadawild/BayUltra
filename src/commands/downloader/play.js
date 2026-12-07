import { convertToMp3 } from '../../services/audioEngine.js';
import { downloadMedia, probeMedia } from '../../services/downloadEngine.js';
import {
  extractUrl,
  MAX_MEDIA_SECONDS,
  searchVideo,
  videoCaption,
  YOUTUBE_HOSTS
} from './_shared.js';

const MAX_BYTES = 40 * 1024 * 1024;

function assertYouTubeUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Link tidak valid');
  }
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    throw new Error('Link bukan dari YouTube');
  }
  return url;
}

const safeName = (value) =>
  String(value || 'audio')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'audio';

export default {
  name: 'play',
  aliases: ['musik', 'song'],
  category: 'downloader',
  description: 'Cari dan unduh audio YouTube sebagai MP3',
  usage: '<judul lagu | link YouTube>',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 2,
  cooldown: 20,

  async execute({ sock, msg, text, reply }) {
    const rawUrl = extractUrl(text, msg);
    const query = text.trim();

    if (!rawUrl && !query) {
      return reply('Contoh: `play menghilang garasi 44` atau kirim link YouTube.');
    }

    let url;
    let meta = null;

    if (rawUrl) {
      try {
        url = assertYouTubeUrl(rawUrl);
      } catch (error) {
        return reply(`❌ ${error.message}`);
      }
    } else {
      await reply('🔎 Mencari lagu...');
      const video = await searchVideo(query);
      url = video.url || `https://www.youtube.com/watch?v=${video.videoId}`;
      meta = {
        title: video.title,
        uploader: video.author?.name,
        duration: video.seconds
      };
    }

    if (!meta) {
      await reply('⏳ Mengambil info audio...');
      meta = await probeMedia(url, { playlist: false });
    }

    const duration = Number(meta?.duration) || 0;
    if (duration > MAX_MEDIA_SECONDS) {
      return reply(
        `❌ Audio terlalu panjang (${Math.round(duration / 60)} menit). ` +
          `Batas ${Math.round(MAX_MEDIA_SECONDS / 60)} menit.`
      );
    }

    await reply('⏳ Mengunduh audio...');

    const files = await downloadMedia(url, {
      format: 'bestaudio[ext=m4a]/bestaudio',
      maxFiles: 1,
      maxBytes: MAX_BYTES
    });

    const mp3 = await convertToMp3(files[0].buffer);
    if (mp3.length > MAX_BYTES) {
      return reply('❌ Hasil audio terlalu besar untuk dikirim.');
    }

    await sock.sendMessage(
      msg.chat,
      {
        audio: mp3,
        mimetype: 'audio/mpeg',
        fileName: `${safeName(meta?.title)}.mp3`,
        ptt: false
      },
      { quoted: msg.raw }
    );

    await sock.sendMessage(
      msg.chat,
      { text: videoCaption(meta) },
      { quoted: msg.raw }
    ).catch(() => {});

    return null;
  }
};
