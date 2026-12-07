import {
  downloadMediaMessage,
  getContentType,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  jidNormalizedUser
} from '@whiskeysockets/baileys';
import logger from './logger.js';
import { jidToNumber } from './utils.js';

const WRAPPER_KEYS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'deviceSentMessage',
  'audioStickerMessage'
];

export const MEDIA_TYPES = {
  imageMessage: 'image',
  videoMessage: 'video',
  ptvMessage: 'video',
  audioMessage: 'audio',
  stickerMessage: 'sticker',
  documentMessage: 'document'
};

const isPnJid = (jid) => Boolean(jid) && /@(s\.whatsapp\.net|hosted)$/.test(jid);
const isLidJid = (jid) => Boolean(jid) && /@(lid|hosted\.lid)$/.test(jid);
const toPnJid = (jid) => (jid && jid.endsWith('@hosted') ? jid.replace(/@hosted$/, '@s.whatsapp.net') : jid);
const toLidJid = (jid) => (jid && jid.endsWith('@hosted.lid') ? jid.replace(/@hosted\.lid$/, '@lid') : jid);

/** Buka pembungkus pesan (ephemeral, view once, document caption, dll). */
export function unwrapMessage(message) {
  let content = message;
  let depth = 0;

  while (content && depth < 6) {
    depth += 1;

    if (content.protocolMessage?.editedMessage) {
      content = content.protocolMessage.editedMessage;
      continue;
    }

    const wrapper = WRAPPER_KEYS.find((key) => content[key]?.message);
    if (wrapper) {
      content = content[wrapper].message;
      continue;
    }

    break;
  }

  return content;
}

/** Tipe konten utama pesan. */
export function getMessageType(content) {
  if (!content) return null;
  try {
    const type = getContentType({ message: content });
    if (type) return type;
  } catch {
    // fallback di bawah
  }
  return (
    Object.keys(content).find(
      (key) => !['senderKeyDistributionMessage', 'messageContextInfo'].includes(key)
    ) || null
  );
}

/** Ambil teks/caption dari konten pesan. */
export function extractBody(content) {
  if (!content) return '';

  const value =
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.ptvMessage?.caption ||
    content.documentMessage?.caption ||
    content.audioMessage?.caption ||
    content.buttonsResponseMessage?.selectedDisplayText ||
    content.templateButtonReplyMessage?.selectedDisplayText ||
    content.listResponseMessage?.title ||
    content.listResponseMessage?.singleSelectReply?.selectedRowId ||
    '';

  return String(value).trim();
}

async function downloadContent(sock, key, content) {
  try {
    return await downloadMediaMessage(
      { key, message: content },
      'buffer',
      {},
      {
        logger,
        reuploadRequest: sock?.updateMediaMessage ? sock.updateMediaMessage.bind(sock) : undefined
      }
    );
  } catch (error) {
    logger.error({ err: error?.message, type: getMessageType(content) }, 'gagal mengunduh media');
    return null;
  }
}

function buildQuoted(content, sock, chat) {
  const type = getMessageType(content);
  const contextInfo = content?.[type]?.contextInfo;
  if (!contextInfo?.quotedMessage) return null;

  const quotedContent = unwrapMessage(contextInfo.quotedMessage);
  const quotedType = getMessageType(quotedContent);
  const participant = contextInfo.participant ? jidNormalizedUser(contextInfo.participant) : null;
  const quotedKey = {
    remoteJid: chat,
    fromMe: false,
    id: contextInfo.stanzaId,
    participant: contextInfo.participant
  };

  return {
    key: quotedKey,
    message: quotedContent,
    type: quotedType,
    body: extractBody(quotedContent),
    sender: participant,
    senderPn: isPnJid(participant) ? toPnJid(participant) : null,
    senderLid: isLidJid(participant) ? toLidJid(participant) : null,
    mentions: quotedContent?.[quotedType]?.contextInfo?.mentionedJid || [],
    isMedia: Boolean(MEDIA_TYPES[quotedType]),
    mediaType: MEDIA_TYPES[quotedType] || null,
    download: async () => {
      if (!MEDIA_TYPES[quotedType]) return null;
      return downloadContent(sock, quotedKey, quotedContent);
    }
  };
}

/**
 * Normalisasi WAMessage Baileys menjadi objek `msg` yang dipakai seluruh command.
 */
export function serializeMessage(sock, raw) {
  if (!raw?.message || !raw.key?.remoteJid) return null;

  const content = unwrapMessage(raw.message);
  if (!content) return null;

  const type = getMessageType(content);
  if (!type) return null;

  const chat = raw.key.remoteJid;
  const isGroup = isJidGroup(chat);
  const isNewsletter = isJidNewsletter(chat);
  const isStatus = isJidStatusBroadcast(chat) || chat === 'status@broadcast';
  const fromMe = Boolean(raw.key.fromMe);

  const meId = sock.user?.id ? jidNormalizedUser(sock.user.id) : null;
  const meLid = sock.user?.lid ? jidNormalizedUser(sock.user.lid) : null;

  const rawSender = isGroup
    ? raw.key.participant || raw.key.participantAlt
    : fromMe
      ? meId
      : chat;
  const alt = isGroup ? raw.key.participantAlt : raw.key.remoteJidAlt;

  const senderJid = rawSender ? jidNormalizedUser(rawSender) : null;
  const altJid = alt ? jidNormalizedUser(alt) : null;

  const pnCandidate = [senderJid, altJid].find(isPnJid);
  const lidCandidate = [senderJid, altJid].find(isLidJid);
  const senderPn = pnCandidate ? toPnJid(pnCandidate) : null;
  const senderLid = lidCandidate ? toLidJid(lidCandidate) : null;

  // Identitas stabil untuk database: utamakan nomor telepon (PN), bukan LID.
  const sender = senderPn || senderJid || chat;

  const contextInfo = content[type]?.contextInfo;

  return {
    raw,
    key: raw.key,
    id: raw.key.id,
    chat,
    chatAlt: raw.key.remoteJidAlt ? jidNormalizedUser(raw.key.remoteJidAlt) : null,
    fromMe,
    isGroup,
    isNewsletter,
    isStatus,
    sender,
    senderJid,
    senderPn,
    senderLid,
    senderNumber: jidToNumber(sender),
    me: meId,
    meLid,
    pushName: String(raw.pushName || '').trim(),
    type,
    body: extractBody(content),
    content,
    mentions: contextInfo?.mentionedJid || [],
    isMedia: Boolean(MEDIA_TYPES[type]),
    mediaType: MEDIA_TYPES[type] || null,
    timestamp: Number(raw.messageTimestamp || 0) * 1000 || Date.now(),
    quoted: buildQuoted(content, sock, chat),
    download: () => (MEDIA_TYPES[type] ? downloadContent(sock, raw.key, content) : null)
  };
}

export default serializeMessage;
