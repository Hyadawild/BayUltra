import {
  downloadMedia,
  isVideoFile,
  probeMedia
} from '../../services/downloadEngine.js';
import {
  extractUrl,
  MAX_MEDIA_SECONDS,
  searchVideo,
  videoCaption,
  YOUTUBE_HOSTS
} from './_shared.js';

const MAX_BYTES = 64 * 1024 * 1024;
const VIDEO_FORMAT =
  'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b[ext=mp4]';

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

async function resolveTarget(rawUrl, text) {
  if (rawUrl) return { url: assertYouTubeUrl(rawUrl), meta: null };

  const query = text.replace(rawUrl, '').trim();
  if (!query) throw new Error('Kirim link YouTube atau kata kunci pencarian');

  const video = await searchVideo(query);
  const url = video.url || `https://www.youtube.com/watch?v=${video.videoId}`;
  return {
    url,
    meta: {
      title: video.title,
      uploader: video.author?.name,
      duration: video.seconds
    }
  };
}

export default {
  name: 'youtube',
  aliases: ['yt', 'ytmp4', 'ytvideo'],
  category: 'downloader',
  description: 'Unduh video YouTube (maksimal 720p, 15 menit)',
  usage: '<link YouTube | kata kunci>',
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
    let target;
    try {
      target = await resolveTarget(extractUrl(text, msg), text);
    } catch (error) {
      return reply(`❌ ${error.message}`);
    }

    await reply('⏳ Mengambil info video YouTube...');

    const meta = target.meta || (await probeMedia(target.url, { playlist: false }));
    const duration = Number(meta?.duration) || 0;

    if (duration > MAX_MEDIA_SECONDS) {
      return reply(
        `❌ Video terlalu panjang (${Math.round(duration / 60)} menit). ` +
          `Batas unduhan ${Math.round(MAX_MEDIA_SECONDS / 60)} menit.`
      );
    }

    const files = await downloadMedia(target.url, {
      format: VIDEO_FORMAT,
      mergeOutputFormat: 'mp4',
      maxFiles: 1,
      maxBytes: MAX_BYTES
    });

    const file = files.find((item) => isVideoFile(item.extension)) || files[0];
    const caption = videoCaption(meta);

    await sock.sendMessage(
      msg.chat,
      { video: file.buffer, mimetype: 'video/mp4', caption },
      { quoted: msg.raw }
    );
    return null;
  }
};
