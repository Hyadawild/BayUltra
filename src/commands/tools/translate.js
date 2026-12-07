import { truncate } from '../../core/utils.js';
import { LANGUAGES, translateText } from '../../services/translateEngine.js';

const MAX_INPUT = 2500;

const languageList = () =>
  Object.entries(LANGUAGES)
    .map(([code, name]) => `${code}=${name}`)
    .join(', ');

export default {
  name: 'translate',
  aliases: ['tr', 'terjemah'],
  category: 'tools',
  description: 'Terjemahkan teks ke bahasa lain (deteksi otomatis)',
  usage: '[kode-bahasa] <teks> (atau balas pesan)',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 5,

  async execute({ text, reply, msg, prefix, command }) {
    const parts = text.trim().split(/\s+/);
    const first = (parts[0] || '').toLowerCase();

    let target = 'id';
    let sourceText = text.trim();

    if (first && LANGUAGES[first] && (parts.length > 1 || msg.quoted?.body)) {
      target = first;
      sourceText = text.trim().slice(parts[0].length).trim();
    }

    if (!sourceText) sourceText = String(msg.quoted?.body || '').trim();

    if (!sourceText) {
      return reply(
        `Contoh: \`${prefix}${command} en halo dunia\`\n` +
          `Atau balas pesan dengan \`${prefix}${command} ja\`.\n\n` +
          `Bahasa: ${languageList()}`
      );
    }

    if (sourceText.length > MAX_INPUT) {
      return reply(`❌ Teks terlalu panjang (maksimal ${MAX_INPUT} karakter).`);
    }

    const result = await translateText(sourceText, target);

    if (result.sameLanguage) {
      return reply('ℹ️ Teks sudah dalam bahasa target.');
    }

    const sourceName = LANGUAGES[result.source] || result.source;
    const targetName = LANGUAGES[target] || target;

    return reply(
      [
        `🌐 *${sourceName} → ${targetName}*`,
        '',
        truncate(result.text, 3200),
        '',
        `— asli: ${truncate(sourceText, 300)}`
      ].join('\n')
    );
  }
};
