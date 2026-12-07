import { jidToNumber } from '../../core/utils.js';
import { participantNumber, resolveGroupTargets } from '../../core/groupUtils.js';

export default {
  name: 'demote',
  aliases: ['turunkan', 'cabutadmin'],
  category: 'group',
  description: 'Mencabut status admin anggota grup',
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
      return reply('❌ Tag, balas pesan, atau tulis nomor admin yang ingin diturunkan.');
    }

    const demotable = targets.filter((participant) => participant.admin === 'admin');
    const notAdmin = targets.filter((participant) => !participant.admin);
    const owner = targets.filter((participant) => participant.admin === 'superadmin');

    if (!demotable.length) {
      const notes = [];
      if (notAdmin.length) notes.push('bukan admin');
      if (owner.length) notes.push('pemilik grup');
      return reply(`ℹ️ Tidak ada admin yang bisa diturunkan${notes.length ? ` (${notes.join(', ')})` : ''}.`);
    }

    try {
      await sock.groupParticipantsUpdate(
        msg.chat,
        demotable.map((participant) => participant.id),
        'demote'
      );
    } catch (error) {
      return reply(`❌ Gagal menurunkan admin: ${error.message}`);
    }

    const lines = ['✅ *Status admin dicabut*', ...demotable.map((participant) => `• ${participantNumber(participant)}`)];

    if (owner.length) {
      lines.push('', '⚠️ Pemilik grup tidak bisa diturunkan:', ...owner.map((participant) => `• ${participantNumber(participant)}`));
    }
    if (missing.length) {
      lines.push('', `ℹ️ Tidak ditemukan di grup: ${missing.map((jid) => jidToNumber(jid)).join(', ')}`);
    }

    return reply(lines.join('\n'));
  }
};
