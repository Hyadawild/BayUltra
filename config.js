import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

const toBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on', 'y'].includes(String(value).trim().toLowerCase());
};

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toList = (value) =>
  String(value || '')
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Normalisasi nomor telepon ke format WhatsApp (62xxx).
 * Menerima input dengan +, spasi, strip, atau awalan 0.
 */
export const normalizePhone = (input) => {
  const digits = String(input || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
};

const ownerNumbers = [...new Set(
  [...toList(process.env.OWNER_NUMBERS), ...toList(process.env.OWNER_NUMBER)]
    .map(normalizePhone)
    .filter(Boolean)
)];

const defaultPrefix = String(process.env.DEFAULT_PREFIX || '.').trim() || '.';

export const config = {
  botName: String(process.env.BOT_NAME || 'Baileys Ultra').trim(),
  version: '1.0.0',

  // Identitas owner (nomor tanpa @s.whatsapp.net)
  owners: ownerNumbers,

  // Nomor untuk pairing code. Fallback ke owner pertama.
  pairingNumber: normalizePhone(process.env.PAIRING_NUMBER) || ownerNumbers[0] || '',
  useQr: toBool(process.env.USE_QR, false),

  // Default global
  defaultPrefix,
  limitDefault: Math.max(0, toInt(process.env.LIMIT_DEFAULT, 25)),
  publicModeDefault: toBool(process.env.PUBLIC_MODE, true),

  // Stiker
  packName: String(process.env.PACK_NAME || 'Baileys Ultra').trim(),
  packAuthor: String(process.env.PACK_AUTHOR || 'Baileys Ultra').trim(),

  // Media / sistem
  ffmpegPath: String(process.env.FFMPEG_PATH || 'ffmpeg').trim(),
  ffprobePath: String(process.env.FFPROBE_PATH || 'ffprobe').trim(),
  timezone: String(process.env.TZ || 'Asia/Jakarta').trim(),

  // Logging
  logLevel: String(process.env.LOG_LEVEL || 'error').trim(),

  // AI (Gemini)
  geminiApiKey: String(process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: String(process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim(),

  // Batasan internal
  maxEvalOutput: Math.max(500, toInt(process.env.MAX_EVAL_OUTPUT, 3500)),
  broadcastDelayMs: Math.max(0, toInt(process.env.BROADCAST_DELAY_MS, 1500)),

  paths: {
    root: ROOT_DIR,
    auth: path.join(ROOT_DIR, 'auth_session'),
    data: path.join(ROOT_DIR, 'data'),
    db: path.join(ROOT_DIR, 'data', 'db.json'),
    temp: path.join(ROOT_DIR, 'temp'),
    commands: path.join(ROOT_DIR, 'src', 'commands')
  }
};

/** Cek apakah JID/nomor termasuk owner. */
export const isOwnerNumber = (jid) => {
  const number = String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return Boolean(number) && config.owners.includes(number);
};

export default config;
