import config, { isOwnerNumber } from '../../config.js';
import logger from './logger.js';
import { serializeMessage } from './serializer.js';
import { sameUser, sleep } from './utils.js';

const SEEN_TTL_MS = 10 * 60 * 1000;
const SEEN_MAX = 3000;
const ANTILINK_PATTERN = /(https?:\/\/|www\.|wa\.me\/|chat\.whatsapp\.com|t\.me\/)/i;

/** Token setelah prefix, atau token pertama pada mode noprefix. */
function commandTokenOf(body, prefixes, noPrefix) {
  if (noPrefix) return String(body).trim().split(/\s+/)[0] || '';
  const prefix = prefixes.find((item) => body.startsWith(item));
  if (!prefix) return '';
  return body.slice(prefix.length).trim().split(/\s+/)[0] || '';
}

function collectSenderCandidates(msg) {
  return [msg.sender, msg.senderPn, msg.senderLid, msg.senderJid, msg.key?.participant, msg.key?.participantAlt]
    .filter(Boolean);
}

function isOwnerMessage(msg) {
  return collectSenderCandidates(msg).some(isOwnerNumber);
}

function findParticipant(metadata, candidates) {
  if (!metadata?.participants?.length) return null;
  return (
    metadata.participants.find((participant) =>
      candidates.some((candidate) => sameUser(participant.id, candidate))
    ) || null
  );
}

/**
 * Middleware + dispatcher pesan.
 * Urutan: onMessage hooks -> prefix -> permission -> cooldown -> limit -> execute.
 */
export function createRouter({ sock, loader, db, getGroupMetadata }) {
  const cooldowns = new Map();
  const seen = new Map();

  const pruneSeen = () => {
    if (seen.size <= SEEN_MAX) return;
    const now = Date.now();
    for (const [key, timestamp] of seen) {
      if (now - timestamp > SEEN_TTL_MS) seen.delete(key);
    }
    while (seen.size > SEEN_MAX) {
      const oldest = seen.keys().next().value;
      seen.delete(oldest);
    }
  };

  const pruneCooldowns = () => {
    if (cooldowns.size <= 5000) return;
    const now = Date.now();
    for (const [key, until] of cooldowns) {
      if (until <= now) cooldowns.delete(key);
    }
  };

  async function handle(raw) {
    const key = raw?.key;
    if (!key?.remoteJid || !key.id) return;

    // Abaikan newsletter & status broadcast
    if (key.remoteJid === 'status@broadcast' || key.remoteJid.endsWith('@newsletter')) return;

    const seenKey = `${key.remoteJid}:${key.id}`;
    if (seen.has(seenKey)) return;
    seen.set(seenKey, Date.now());
    pruneSeen();

    let msg;
    try {
      msg = serializeMessage(sock, raw);
    } catch (error) {
      logger.error({ err: error }, '[router] gagal serialisasi pesan');
      return;
    }
    if (!msg || msg.isNewsletter || msg.isStatus) return;

    // Hanya pesan teks atau media yang diproses
    if (!msg.body && !msg.isMedia) return;

    const isOwner = isOwnerMessage(msg);
    if (msg.fromMe && !isOwner) return;

    const user = db.ensureUser(msg.sender, msg.pushName);
    if (user.banned && !isOwner) return;

    // Self mode: abaikan seluruh pesan selain owner
    if (!db.settings.publicMode && !isOwner) return;

    // Baileys v7 mewajibkan objek konten; string dinormalisasi menjadi { text }.
    const send = (content, options = {}) =>
      sock.sendMessage(msg.chat, typeof content === 'string' ? { text: content } : content, options);

    const group = msg.isGroup ? db.ensureGroup(msg.chat) : null;
    const groupMetadata = msg.isGroup
      ? await Promise.resolve(getGroupMetadata(msg.chat)).catch(() => null)
      : null;

    const senderCandidates = collectSenderCandidates(msg);
    const botCandidates = [sock.user?.id, sock.user?.lid].filter(Boolean);
    const senderParticipant = findParticipant(groupMetadata, senderCandidates);
    const botParticipant = findParticipant(groupMetadata, botCandidates);

    const isAdmin =
      isOwner ||
      senderParticipant?.admin === 'admin' ||
      senderParticipant?.admin === 'superadmin';
    const isBotAdmin =
      botParticipant?.admin === 'admin' || botParticipant?.admin === 'superadmin';

    // Grup dalam mode mute: hanya admin/owner yang dilayani
    if (group?.mute && !isAdmin) return;

    const settings = db.settings;
    const prefixes = settings.prefixes?.length ? settings.prefixes : [...new Set([...config.defaultPrefix])];
    const body = msg.body;

    // Antilink: hapus tautan dari non-admin. Pesan command berprefix tetap
    // diizinkan agar tautan sebagai argumen (mis. downloader) tidak ikut terhapus.
    if (
      group?.antilink &&
      !isAdmin &&
      body &&
      !loader.resolve(commandTokenOf(body, prefixes, settings.noPrefix)) &&
      ANTILINK_PATTERN.test(body)
    ) {
      if (isBotAdmin) {
        await sock.sendMessage(msg.chat, { delete: raw.key }).catch(() => {});
      }
      await sock
        .sendMessage(msg.chat, {
          text: `⚠️ ${msg.pushName || 'Anggota'}, tautan tidak diizinkan di grup ini.`
        })
        .catch(() => {});
      return;
    }

    const ctx = {
      sock,
      raw,
      msg,
      args: [],
      text: '',
      prefix: '',
      command: '',
      user,
      group,
      groupMetadata,
      isOwner,
      isAdmin,
      isBotAdmin,
      isPremium: Boolean(user.premium) || isOwner,
      db,
      config,
      loader,
      commands: loader.list(),
      reply: (content, options = {}) => send(content, { quoted: raw, ...options }),
      send,
      react: (emoji) => sock.sendMessage(msg.chat, { react: { text: emoji, key: raw.key } }),
      sleep
    };

    // 1. Hook interaktif (game/kuis) dijalankan sebelum parsing command.
    for (const command of loader.list()) {
      if (typeof command.onMessage !== 'function') continue;
      try {
        await command.onMessage({ ...ctx, command: command.name, text: msg.body });
      } catch (error) {
        logger.error({ err: error, command: command.name }, '[router] onMessage error');
      }
    }

    // 2. Deteksi prefix
    let usedPrefix = '';
    let rest = '';

    if (settings.noPrefix) {
      const firstToken = body.trim().split(/\s+/)[0] || '';
      if (!loader.resolve(firstToken)) return;
      rest = body.trim();
    } else {
      usedPrefix = prefixes.find((prefix) => body.startsWith(prefix)) || '';
      if (!usedPrefix) return;
      rest = body.slice(usedPrefix.length).trimStart();
      if (!rest) return;
    }

    const [token, ...argParts] = rest.split(/\s+/);
    const commandName = String(token || '').toLowerCase();
    if (!commandName) return;

    const command = loader.resolve(commandName);
    if (!command) {
      if (!msg.isGroup) {
        const shownPrefix = settings.noPrefix ? '' : usedPrefix;
        await ctx
          .reply(`❌ Perintah *${shownPrefix}${commandName}* tidak ditemukan.\nKetik *${shownPrefix}menu* untuk melihat daftar perintah.`)
          .catch(() => {});
      }
      return;
    }

    const args = argParts;
    const text = argParts.join(' ').trim();
    const permissions = command.permissions || {};
    const deny = (message) => ctx.reply(message).catch(() => {});

    // 3. Middleware izin akses
    if (permissions.ownerOnly && !isOwner) return deny('❌ Perintah ini khusus *owner* bot.');
    if (permissions.groupOnly && !msg.isGroup) return deny('❌ Perintah ini hanya bisa dipakai di *grup*.');
    if (permissions.privateOnly && msg.isGroup) return deny('❌ Perintah ini hanya bisa dipakai di *chat pribadi*.');
    if (permissions.premiumOnly && !ctx.isPremium) return deny('❌ Perintah ini khusus pengguna *premium*.');
    if (permissions.adminOnly && !(msg.isGroup && isAdmin)) return deny('❌ Perintah ini khusus *admin grup*.');
    if (permissions.botAdminRequired && !isBotAdmin) return deny('❌ *Bot harus menjadi admin* grup untuk memakai perintah ini.');

    // 4. Cooldown per user + command
    const now = Date.now();
    const cooldownKey = `${msg.sender}:${command.name}`;
    const cooldownUntil = cooldowns.get(cooldownKey) || 0;
    if (now < cooldownUntil) {
      const remaining = Math.ceil((cooldownUntil - now) / 1000);
      if (!msg.isGroup) await ctx.reply(`⏳ Tunggu *${remaining} detik* sebelum memakai *${command.name}* lagi.`).catch(() => {});
      return;
    }

    // 5. Limit harian
    const limitCost = Number(command.limitCost) || 0;
    if (limitCost > 0 && !ctx.isPremium) {
      if ((user.limit || 0) < limitCost) {
        return deny(
          `❌ *Limit harian habis.*\nLimit kamu: ${user.limit || 0}\nDibutuhkan: ${limitCost}\n\nLimit akan direset otomatis besok.`
        );
      }
      user.limit = (user.limit || 0) - limitCost;
      db.markDirty();
    }

    if (command.cooldown > 0) cooldowns.set(cooldownKey, now + command.cooldown * 1000);
    pruneCooldowns();

    // 6. Eksekusi command
    try {
      await command.execute({
        ...ctx,
        args,
        text,
        prefix: usedPrefix,
        command: command.name
      });
    } catch (error) {
      logger.error({ err: error, command: command.name, chat: msg.chat }, '[router] execute error');
      console.error(`[router] ${command.name} error: ${error?.stack || error}`);
      await ctx
        .reply(`❌ Terjadi kesalahan saat menjalankan *${command.name}*.\n\`${String(error?.message || error).slice(0, 200)}\``)
        .catch(() => {});
    }
  }

  return {
    handle,
    stats: () => ({ cooldowns: cooldowns.size, seen: seen.size })
  };
}

export default createRouter;
