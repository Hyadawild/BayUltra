import {
  createSoundStickerWebp,
  createStickerAudioBuffer,
  createStickerBuffer,
  createTTSBuffer,
  computeSoundSha256,
  hasAudioStream
} from '../../services/stickerEngine.js';
import { sendSoundSticker } from '../../services/soundSticker.js';

const VISUAL_TYPES = new Set(['image', 'sticker']);

const findVideo = (msg) => {
  if (msg.mediaType === 'video') return msg;
  if (msg.quoted?.mediaType === 'video') return msg.quoted;
  return null;
};

const findVisual = (msg) => {
  if (msg.isMedia && VISUAL_TYPES.has(msg.mediaType)) return msg;
  if (msg.quoted?.isMedia && VISUAL_TYPES.has(msg.quoted.mediaType)) return msg.quoted;
  return null;
};

const findAudio = (msg) => {
  if (msg.mediaType === 'audio') return msg;
  if (msg.quoted?.mediaType === 'audio') return msg.quoted;
  return null;
};

export default {
  name: 'stikersuara',
  aliases: ['ssound', 'svoice', 'stickersound', 'soundsticker'],
  category: 'sticker',
  description: 'Membuat stiker bersuara natif WhatsApp (satu pesan, audio menempel di stiker)',
  usage: 'kirim/reply video, atau gambar + audio, atau gambar + teks',

  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 2,
  cooldown: 10,

  async execute({ sock, msg, text, reply, prefix, command }) {
    const usage = [
      '🔊 *STIKER BERSUARA*',
      '',
      'Stiker dan suara dikirim sebagai *satu pesan* (fitur sound sticker WhatsApp).',
      '',
      '1️⃣ *Video pendek* (maks. 10 detik)',
      `   Kirim/balas video dengan \`${prefix}${command}\``,
      '',
      '2️⃣ *Gambar/Stiker + Audio/VN*',
      `   Kirim gambar dengan caption \`${prefix}${command}\` sambil membalas audio,`,
      `   atau balas gambar dengan \`${prefix}${command}\` pada pesan audio.`,
      '',
      '3️⃣ *Gambar/Stiker + Teks (TTS)*',
      `   Balas gambar/stiker dengan \`${prefix}${command} halo selamat pagi\``
    ].join('\n');

    const video = findVideo(msg);
    const visual = findVisual(msg);
    const audio = findAudio(msg);
    const ttsText = text.trim();

    try {
      // Mode 1: video pendek -> stiker animasi + audio asli video
      if (video) {
        const buffer = await video.download();
        if (!buffer) return reply('❌ Gagal mengunduh video.');

        const hasAudio = await hasAudioStream(buffer);
        if (hasAudio === false) {
          const sticker = await createStickerBuffer(buffer, { isVideo: true, emojis: ['🔇'] });
          await sock.sendMessage(msg.chat, { sticker }, { quoted: msg.raw });
          return reply('⚠️ Video tidak punya trek suara, jadi dikirim sebagai stiker biasa.');
        }

        const voice = await createStickerAudioBuffer(buffer);
        const { buffer: webp, size, animated } = await createSoundStickerWebp(buffer, {
          isVideo: true,
          soundSha256: computeSoundSha256(voice)
        });

        await sendSoundSticker(sock, msg.chat, { webp, audio: voice, size, animated });
        return;
      }

      // Mode 2: gambar/stiker + audio/VN
      if (visual && audio) {
        const [visualBuffer, audioBuffer] = await Promise.all([visual.download(), audio.download()]);

        if (!visualBuffer) return reply('❌ Gagal mengunduh gambar/stiker.');
        if (!audioBuffer) return reply('❌ Gagal mengunduh audio.');

        const voice = await createStickerAudioBuffer(audioBuffer);
        const { buffer: webp, size, animated } = await createSoundStickerWebp(visualBuffer, {
          isVideo: false,
          soundSha256: computeSoundSha256(voice)
        });

        await sendSoundSticker(sock, msg.chat, { webp, audio: voice, size, animated });
        return;
      }

      // Mode 3: gambar/stiker + teks -> TTS
      if (visual && ttsText) {
        const visualBuffer = await visual.download();
        if (!visualBuffer) return reply('❌ Gagal mengunduh gambar/stiker.');

        const ttsBuffer = await createTTSBuffer(ttsText);
        const voice = await createStickerAudioBuffer(ttsBuffer);
        const { buffer: webp, size, animated } = await createSoundStickerWebp(visualBuffer, {
          isVideo: false,
          soundSha256: computeSoundSha256(voice)
        });

        await sendSoundSticker(sock, msg.chat, { webp, audio: voice, size, animated });
        return;
      }

      return reply(usage);
    } catch (error) {
      return reply(`❌ Gagal membuat stiker bersuara: ${error.message}`);
    }
  }
};
