const TRUE_VALUES = new Set(['on', 'aktif', 'enable', 'enabled', '1', 'true', 'ya']);
const FALSE_VALUES = new Set(['off', 'nonaktif', 'disable', 'disabled', '0', 'false', 'tidak']);

const parseToggle = (value) => {
  const key = String(value || '').toLowerCase();
  if (TRUE_VALUES.has(key)) return true;
  if (FALSE_VALUES.has(key)) return false;
  return null;
};

const onOff = (value) => (value ? '✅ Aktif' : '❌ Nonaktif');

const statusText = (group, groupMetadata, prefix, command) =>
  [
    '⚙️ *PENGATURAN GRUP*',
    `• Welcome  : ${onOff(group.welcome)}`,
    `• Goodbye  : ${onOff(group.goodbye)}`,
    `• Antilink : ${onOff(group.antilink)}`,
    `• Mute     : ${onOff(group.mute)}`,
    `• Status   : ${groupMetadata?.announce ? '🔒 Tertutup (admin saja)' : '🔓 Terbuka'}`,
    '',
    'Ubah dengan:',
    `• \`${prefix}${command} open\` / \`${prefix}${command} close\``,
    `• \`${prefix}${command} welcome|goodbye|antilink|mute on|off\``,
    `• \`${prefix}${command} welcome set <teks>\``,
    `• \`${prefix}${command} goodbye set <teks>\``
  ].join('\n');

export default {
  name: 'settings',
  aliases: ['groupset', 'setgrup'],
  category: 'group',
  description: 'Buka/tutup grup dan atur welcome, goodbye, antilink, serta mute',
  usage: '[open|close|welcome|goodbye|antilink|mute] [on|off|set <teks>]',

  permissions: {
    ownerOnly: false,
    groupOnly: true,
    privateOnly: false,
    adminOnly: true,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 3,

  async execute({ sock, msg, text, reply, group, groupMetadata, db, isBotAdmin, prefix, command }) {
    if (!group) return reply('❌ Perintah ini hanya bisa dipakai di grup.');

    const [actionRaw, ...rest] = text.trim().split(/\s+/);
    const action = (actionRaw || '').toLowerCase();

    if (!action) {
      return reply(statusText(group, groupMetadata, prefix, command));
    }

    if (action === 'open' || action === 'buka') {
      if (!isBotAdmin) return reply('❌ Bot harus menjadi admin grup untuk membuka grup.');
      await sock.groupSettingUpdate(msg.chat, 'not_announcement');
      return reply('🔓 Grup dibuka. Semua anggota bisa mengirim pesan.');
    }

    if (action === 'close' || action === 'tutup') {
      if (!isBotAdmin) return reply('❌ Bot harus menjadi admin grup untuk menutup grup.');
      await sock.groupSettingUpdate(msg.chat, 'announcement');
      return reply('🔒 Grup ditutup. Hanya admin yang bisa mengirim pesan.');
    }

    if (['welcome', 'goodbye', 'antilink', 'mute'].includes(action)) {
      const sub = (rest[0] || '').toLowerCase();

      if ((action === 'welcome' || action === 'goodbye') && sub === 'set') {
        const template = rest.slice(1).join(' ').trim();
        if (!template) {
          return reply(
            `❌ Contoh:\n\`${prefix}${command} ${action} set Halo @user, selamat datang di @subject\``
          );
        }

        group[`${action}Text`] = template.slice(0, 300);
        db.markDirty();
        return reply(`✅ Template *${action}* diperbarui.`);
      }

      const value = parseToggle(sub);
      if (value === null) {
        return reply(
          `❌ Gunakan \`${prefix}${command} ${action} on\` atau \`${prefix}${command} ${action} off\`.\n` +
            `Status sekarang: ${onOff(group[action])}`
        );
      }

      group[action] = value;
      db.markDirty();
      return reply(`✅ *${action}* ${value ? 'diaktifkan' : 'dinonaktifkan'}.`);
    }

    return reply(`❌ Sub-perintah tidak dikenal.\n\n${statusText(group, groupMetadata, prefix, command)}`);
  }
};
