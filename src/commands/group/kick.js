import { jidToNumber } from '../../core/utils.js';
import {
  matchesAnyJid,
  participantNumber,
  resolveGroupTargets
} from '../../core/groupUtils.js';

export default {
  name: 'kick',
  aliases: ['tendang', 'remove'],
  category: 'group',
  description: 'Mengeluarkan anggota dari grup',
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
      return reply('❌ Tag, balas pesan, atau tulis nomor anggota yang ingin dikeluarkan.');
    }

    const botJids = [sock.user?.id, sock.user?.lid].filter(Boolean);
    const removable = [];
    const skipped = [];

    for (const participant of targets) {
      if (matchesAnyJid(participant, botJids)) {
        skipped.push(`${participantNumber(participant)} (bot)`);
      } else if (participant.admin === 'superadmin') {
        skipped.push(`${participantNumber(participant)} (pemilik grup)`);
      } else {
        removable.push(participant);
      }
    }

    if (!removable.length) {
      const detail = skipped.length ? `\n\nDilewati:\n${skipped.map((item) => `• ${item}`).join('\n')}` : '';
      return reply(`❌ Tidak ada anggota yang bisa dikeluarkan.${detail}`);
    }

    try {
      await sock.groupParticipantsUpdate(
        msg.chat,
        removable.map((participant) => participant.id),
        'remove'
      );
    } catch (error) {
      return reply(`❌ Gagal mengeluarkan anggota: ${error.message}`);
    }

    const lines = ['✅ *Anggota dikeluarkan*', ...removable.map((participant) => `• ${participantNumber(participant)}`)];

    if (skipped.length) {
      lines.push('', '⚠️ Dilewati:', ...skipped.map((item) => `• ${item}`));
    }
    if (missing.length) {
      lines.push('', `ℹ️ Tidak ditemukan di grup: ${missing.map((jid) => jidToNumber(jid)).join(', ')}`);
    }

    return reply(lines.join('\n'));
  }
};
