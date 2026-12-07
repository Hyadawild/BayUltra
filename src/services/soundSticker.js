import pino from 'pino';
import { generateWAMessage, prepareWAMessageMedia, proto } from '@whiskeysockets/baileys';

const silentLogger = pino({ level: 'silent' });

let codecInstalled = false;

/**
 * Cek apakah WAProto Baileys sudah ditambal oleh `scripts/patch-baileys.mjs`.
 * Tanpa tambalan ini, field audioMessage tidak akan ikut ter-encode.
 */
export function isSoundStickerSupported() {
  try {
    return (
      'audioStickerMessage' in proto.Message.prototype &&
      'audioMessage' in proto.Message.StickerMessage.prototype
    );
  } catch {
    return false;
  }
}

/**
 * Hook runtime pada `proto.Message.encode`.
 *
 * Baileys mengirim media berdasarkan tipe konten tingkat atas. Supaya stanza
 * berisi `<enc mediatype="sticker">` (wajib agar penerima bisa mengunduh media),
 * pesan tetap dibentuk dengan `stickerMessage` di tingkat atas, lalu saat
 * di-encode dibungkus menjadi:
 *   Message.audioStickerMessage (134) -> FutureProofMessage -> stickerMessage
 */
export function installSoundStickerCodec() {
  if (codecInstalled) return;
  codecInstalled = true;

  const originalEncode = proto.Message.encode;

  proto.Message.encode = function encodeWithSoundSticker(message, writer) {
    if (message && typeof message === 'object' && message.stickerMessage?.audioMessage) {
      const rest = {};
      for (const key of Object.keys(message)) {
        if (key !== 'stickerMessage' && key !== 'audioStickerMessage') rest[key] = message[key];
      }

      const output = originalEncode.call(this, rest, writer);
      output.uint32((134 << 3) | 2).fork();
      output.uint32((1 << 3) | 2).fork();
      originalEncode.call(this, { stickerMessage: message.stickerMessage }, output);
      output.ldelim();
      output.ldelim();
      return output;
    }

    return originalEncode.call(this, message, writer);
  };
}

/**
 * Kirim satu pesan stiker bersuara natif WhatsApp.
 *
 * @param {import('@whiskeysockets/baileys').WASocket} sock
 * @param {string} jid
 * @param {{ webp: Buffer, audio: Buffer, size?: number, animated?: boolean, emojis?: string[] }} media
 */
export async function sendSoundSticker(sock, jid, { webp, audio, size = 512, animated = true, emojis = ['🔊'] }) {
  if (!isSoundStickerSupported()) {
    throw new Error(
      'Protobuf Baileys belum mendukung stiker bersuara. Jalankan "npm install" lalu restart bot.'
    );
  }

  installSoundStickerCodec();

  const userJid = sock.authState?.creds?.me?.id || sock.user?.id;
  if (!userJid) throw new Error('Socket belum terautentikasi (userJid tidak ditemukan)');

  const uploadOptions = { upload: sock.waUploadToServer, logger: silentLogger, jid };

  const fullMessage = await generateWAMessage(
    jid,
    {
      sticker: webp,
      mimetype: 'image/webp',
      width: size,
      height: size,
      isAnimated: animated
    },
    { userJid, upload: sock.waUploadToServer, logger: silentLogger }
  );

  const stickerMessage = fullMessage.message?.stickerMessage;
  if (!stickerMessage) throw new Error('Gagal menyiapkan pesan stiker');

  stickerMessage.stickerSentTs = Date.now();
  stickerMessage.isAnimated = animated;

  const prepared = await prepareWAMessageMedia(
    { audio, mimetype: 'audio/ogg; codecs=opus', ptt: false },
    uploadOptions
  );
  stickerMessage.audioMessage = prepared.audioMessage;

  await sock.relayMessage(jid, fullMessage.message, { messageId: fullMessage.key.id });

  return fullMessage;
}
