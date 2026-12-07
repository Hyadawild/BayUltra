import { applyAudioFilter, hasAudioStream } from '../../services/audioEngine.js';

const pickMedia = (msg) => {
  if (msg.quoted?.isMedia) return msg.quoted;
  if (msg.isMedia) return msg;
  return null;
};

/**
 * Alur bersama command audio: ambil audio/video (langsung atau balasan),
 * terapkan filter, lalu kirim sebagai Voice Note.
 */
export async function runAudioEffect({ sock, msg, reply, prefix, command }, filter) {
  const target = pickMedia(msg);

  if (!target) {
    return reply(`Kirim atau balas *audio/video* dengan perintah *${prefix}${command}*.`);
  }

  if (!['audio', 'video'].includes(target.mediaType)) {
    return reply('❌ Media harus berupa audio atau video.');
  }

  const buffer = await target.download();
  if (!buffer) return reply('❌ Gagal mengunduh media. Coba kirim ulang.');

  const hasAudio = await hasAudioStream(buffer);
  if (hasAudio === false) {
    return reply('❌ Media tersebut tidak memiliki trek audio.');
  }

  const output = await applyAudioFilter(buffer, filter);

  await sock.sendMessage(
    msg.chat,
    { audio: output, mimetype: 'audio/ogg; codecs=opus', ptt: true },
    { quoted: msg.raw }
  );

  return null;
}
