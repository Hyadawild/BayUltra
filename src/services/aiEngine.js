import config from '../../config.js';
import { postJson } from './mediaFetcher.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_HISTORY = 8;
const HISTORY_TTL_MS = 30 * 60 * 1000;

const histories = new Map();

/** Apakah GEMINI_API_KEY sudah diisi di .env. */
export const isAiConfigured = () => Boolean(config.geminiApiKey);

/** Riwayat percakapan singkat per user (in-memory, maksimal 8 pesan). */
export function getHistory(userId) {
  const entry = histories.get(userId);
  if (!entry) return [];

  if (Date.now() - entry.updatedAt > HISTORY_TTL_MS) {
    histories.delete(userId);
    return [];
  }

  return entry.messages;
}

export function pushHistory(userId, role, text) {
  const messages = getHistory(userId);
  messages.push({ role: role === 'assistant' ? 'assistant' : 'user', text: String(text || '') });

  while (messages.length > MAX_HISTORY) messages.shift();
  histories.set(userId, { messages, updatedAt: Date.now() });
}

export function resetHistory(userId) {
  return histories.delete(userId);
}

/**
 * Kirim percakapan ke Gemini dan kembalikan teks jawabannya.
 * `messages` berisi objek { role: 'user' | 'assistant', text }.
 */
export async function chatWithGemini(messages, { system, temperature = 0.85, maxOutputTokens = 900 } = {}) {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY belum diisi di file .env');
  }

  const url = `${API_BASE}/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const contents = messages
    .filter((message) => String(message?.text || '').trim())
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(message.text) }]
    }));

  const body = {
    contents,
    generationConfig: { temperature, maxOutputTokens }
  };
  if (system) body.systemInstruction = { parts: [{ text: String(system) }] };

  const data = await postJson(url, body, { timeout: 60_000 });
  const candidate = data?.candidates?.[0];
  const answer = (candidate?.content?.parts || [])
    .map((part) => part?.text || '')
    .join('')
    .trim();

  if (!answer) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason;
    throw new Error(reason ? `Gemini tidak memberi jawaban (${reason})` : 'Gemini mengembalikan jawaban kosong');
  }

  return answer;
}
