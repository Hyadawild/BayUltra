import config from '../../../config.js';

const usageText = (prefix, command) =>
  [
    `❌ *Penggunaan salah.*`,
    '',
    `• \`${prefix}${command} .!#\` → set prefix (maks. 5 karakter)`,
    `• \`${prefix}${command} noprefix\` → aktifkan mode tanpa prefix`,
    `• \`${prefix}${command} noprefix off\` → kembali ke mode prefix`,
    `• \`${prefix}${command} reset\` → kembalikan prefix default`
  ].join('\n');

export default {
  name: 'setprefix',
  aliases: ['prefix'],
  category: 'owner',
  description: 'Mengubah prefix perintah atau mengaktifkan mode noprefix',
  usage: '.<prefix> | noprefix | reset',

  permissions: {
    ownerOnly: true,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 2,

  async execute({ text, reply, db, prefix, command }) {
    const input = text.trim();
    const lowered = input.toLowerCase();
    const usage = usageText(prefix || db.settings.prefixes[0] || '.', command);

    if (!input) return reply(usage);

    if (lowered === 'noprefix' || lowered === 'noprefix on') {
      db.settings.noPrefix = true;
      db.markDirty();
      return reply('✅ Mode *noprefix* diaktifkan. Command bisa dipanggil tanpa prefix.');
    }

    if (lowered === 'noprefix off' || lowered === 'prefix') {
      db.settings.noPrefix = false;
      db.markDirty();
      return reply(
        `✅ Mode *noprefix* dimatikan.\nPrefix aktif: *${db.settings.prefixes.join(' ')}*`
      );
    }

    if (lowered === 'reset' || lowered === 'default') {
      db.settings.prefixes = [...new Set([...config.defaultPrefix])];
      db.settings.noPrefix = false;
      db.markDirty();
      return reply(`✅ Prefix direset ke default: *${db.settings.prefixes.join(' ')}*`);
    }

    if (/\s/.test(input)) return reply(usage);

    const characters = [...new Set([...input])];
    if (characters.some((char) => /[a-zA-Z0-9]/.test(char))) {
      return reply('❌ Prefix tidak boleh berupa huruf atau angka.');
    }
    if (characters.length > 5) {
      return reply('❌ Maksimal *5 prefix* berbeda.');
    }

    db.settings.prefixes = characters;
    db.settings.noPrefix = false;
    db.markDirty();

    return reply(`✅ Prefix diperbarui: *${characters.join(' ')}*\nMode noprefix: *nonaktif*`);
  }
};
