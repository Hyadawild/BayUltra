import { addExp, addMoney } from '../../services/rpgEngine.js';

const DEFAULT_TTL_MS = 90_000;

export const sessions = new Map();

export const sessionKey = (ctx, game) => `${ctx.msg.chat}:${ctx.msg.sender}:${game}`;

/**
 * Ambil sesi aktif. Mengembalikan null jika tidak ada, atau { expired: true }
 * jika sesi sudah kedaluwarsa (sesi langsung dihapus).
 */
export function readSession(ctx, game) {
  const key = sessionKey(ctx, game);
  const session = sessions.get(key);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    sessions.delete(key);
    return { expired: true };
  }

  return session;
}

export function startSession(ctx, game, data, ttlMs = DEFAULT_TTL_MS) {
  const session = { ...data, expiresAt: Date.now() + ttlMs };
  sessions.set(sessionKey(ctx, game), session);
  return session;
}

export function endSession(ctx, game) {
  return sessions.delete(sessionKey(ctx, game));
}

/** Apakah pesan terlihat seperti command berprefix (bukan jawaban game). */
export function looksLikeCommand(text, db) {
  const value = String(text || '').trim();
  if (!value) return false;
  if (db?.settings?.noPrefix) return false;
  return (db?.settings?.prefixes || []).some((prefix) => value.startsWith(prefix));
}

/** Prefix aktif untuk pesan bantuan. */
export function activePrefix(ctx) {
  if (ctx.db?.settings?.noPrefix) return '';
  return ctx.db?.settings?.prefixes?.[0] || '.';
}

/** Beri hadiah uang + exp, lalu tandai database berubah. */
export function rewardUser(ctx, { money = 0, exp = 0 }) {
  addMoney(ctx.user, money);
  const info = addExp(ctx.user, exp);
  ctx.db.markDirty();
  return info;
}

/** Acak satu elemen array. */
export const pick = (items) => items[Math.floor(Math.random() * items.length)];
