import { jidToNumber } from '../../core/utils.js';
import { participantNumber, resolveGroupTargets } from '../../core/groupUtils.js';

export default {
  name: 'promote',
  aliases: ['naikkan', 'jadikanadmin'],
  category: 'group',
  description: 'Menjadikan anggota sebagai admin grup',
  usage: '@tag / reply / <nomor>',

  permissions: {
    ownerOnly: false,
    groupOnly: true,
    privateOnly: false,
    adminOnly: true,
    botAdminRequired: true,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 3,

  async execute({ sock, msg, args, reply, groupMetadata }) {
    if (!groupMetadata?.participants?.length) {
      return reply('❌ Data anggota grup tidak tersedia. Coba lagi sebentar.');
    }

    const { targets, missing } = resolveGroupTargets(msg, args, groupMetadata);
    if (!targets.length && !missing.length) {
      return reply('❌ Tag, balas pesan, atau tulis nomor anggota yang ingin dijadikan admin.');
    }

    const promotable = targets.filter(
      (participant) => participant.admin !== 'admin' && participant.admin !== 'superadmin'
    );
    const alreadyAdmin = targets.filter(
      (participant) => participant.admin === 'admin' || participant.admin === 'superadmin'
    );

    if (!promotable.length) {
      return reply('ℹ️ Semua target sudah menjadi admin grup.');
    }

    try {
      await sock.groupParticipantsUpdate(
        msg.chat,
        promotable.map((participant) => participant.id),
        'promote'
      );
    } catch (error) {
      return reply(`❌ Gagal menjadikan admin: ${error.message}`);
    }

    const lines = ['✅ *Admin grup ditambahkan*', ...promotable.map((participant) => `• ${participantNumber(participant)}`)];

    if (alreadyAdmin.length) {
      lines.push('', 'ℹ️ Sudah admin:', ...alreadyAdmin.map((participant) => `• ${participantNumber(participant)}`));
    }
    if (missing.length) {
      lines.push('', `ℹ️ Tidak ditemukan di grup: ${missing.map((jid) => jidToNumber(jid)).join(', ')}`);
    }

    return reply(lines.join('\n'));
  }
};
