import { participantMentionJid } from '../../core/groupUtils.js';

export default {
  name: 'hidetag',
  aliases: ['ht'],
  category: 'group',
  description: 'Beri tahu seluruh anggota tanpa menampilkan tag',
  usage: '<teks>',

  permissions: {
    ownerOnly: false,
    groupOnly: true,
    privateOnly: false,
    adminOnly: true,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 10,

  async execute({ sock, msg, text, reply, groupMetadata }) {
    const participants = (groupMetadata?.participants || []).filter((participant) => participant?.id);

    if (!participants.length) {
      return reply('❌ Data anggota grup tidak tersedia. Coba lagi sebentar.');
    }

    const body = text.trim() || '📢 *Pemberitahuan*';
    const mentions = participants.map(participantMentionJid).filter(Boolean);

    await sock.sendMessage(msg.chat, { text: body, mentions }, { quoted: msg.raw });
  }
};
