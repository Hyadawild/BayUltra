import { sleep } from '../../core/utils.js';

export default {
  name: 'broadcast',
  aliases: ['bc'],
  category: 'owner',
  description: 'Mengirim pesan broadcast ke seluruh grup',
  usage: '<teks>',

  permissions: {
    ownerOnly: true,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 15,

  async execute({ sock, text, reply, db, config, prefix, command }) {
    if (!text.trim()) {
      return reply(`❌ Penggunaan: \`${prefix}${command} <teks pesan>\``);
    }

    const targets = new Set(Object.keys(db.groups));

    try {
      const participating = await sock.groupFetchAllParticipating();
      for (const jid of Object.keys(participating || {})) {
        if (jid.endsWith('@g.us')) targets.add(jid);
      }
    } catch {
      // gunakan daftar dari database saja
    }

    const groups = [...targets].filter((jid) => jid.endsWith('@g.us'));
    if (!groups.length) return reply('❌ Belum ada grup yang terdaftar.');

    await reply(`📣 Mengirim broadcast ke *${groups.length} grup*...`);

    let success = 0;
    let failed = 0;

    for (const jid of groups) {
      try {
        await sock.sendMessage(jid, { text });
        success += 1;
      } catch {
        failed += 1;
      }
      await sleep(config.broadcastDelayMs);
    }

    return reply(
      [
        '✅ *Broadcast selesai*',
        `• Berhasil : ${success}`,
        `• Gagal    : ${failed}`,
        `• Total    : ${groups.length}`
      ].join('\n')
    );
  }
};
