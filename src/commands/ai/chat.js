import { truncate } from '../../core/utils.js';
import {
  chatWithGemini,
  getHistory,
  isAiConfigured,
  pushHistory,
  resetHistory
} from '../../services/aiEngine.js';

const SYSTEM_PROMPT = [
  'Kamu adalah asisten WhatsApp yang ramah dan membantu.',
  'Jawab dalam bahasa yang dipakai pengguna, utamakan bahasa Indonesia.',
  'Jawaban harus ringkas, jelas, dan langsung ke inti.',
  'Jangan memakai tabel markdown atau blok kode panjang kecuali diminta.'
].join(' ');

export default {
  name: 'chat',
  aliases: ['ai', 'gemini', 'ask'],
  category: 'ai',
  description: 'Ngobrol dengan AI Gemini (riwayat singkat per user)',
  usage: '<pertanyaan> | reset',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 5,

  async execute({ sock, msg, text, reply, prefix, command }) {
    const prompt = text.trim();

    if (!prompt) {
      return reply(
        `💬 Contoh: \`${prefix}${command} Apa itu fotosintesis?\`\n` +
          `Ketik *${prefix}${command} reset* untuk menghapus riwayat percakapan.`
      );
    }

    if (/^(reset|clear|hapus)$/i.test(prompt)) {
      resetHistory(msg.sender);
      return reply('🧹 Riwayat percakapan kamu sudah dihapus.');
    }

    if (!isAiConfigured()) {
      return reply(
        '❌ Fitur AI belum aktif.\n\n' +
          'Isi `GEMINI_API_KEY` di file `.env`, lalu restart bot:\n' +
          '`GEMINI_API_KEY=api-key-kamu`\n\n' +
          'Dapatkan API key gratis di https://aistudio.google.com/apikey'
      );
    }

    const history = getHistory(msg.sender);
    const messages = [...history, { role: 'user', text: prompt }];

    await sock.sendPresenceUpdate('composing', msg.chat).catch(() => {});

    const answer = await chatWithGemini(messages, { system: SYSTEM_PROMPT });

    pushHistory(msg.sender, 'user', prompt);
    pushHistory(msg.sender, 'assistant', answer);

    return reply(truncate(answer, 3500));
  }
};
