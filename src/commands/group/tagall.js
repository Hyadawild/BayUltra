import { participantMention, participantMentionJid } from '../../core/groupUtils.js';

export default {
  name: 'tagall',
  aliases: ['everyone'],
  category: 'group',
  description: 'Menyebut seluruh anggota grup',
  usage: '[teks]',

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

    const header = text.trim() || '📢 *Pemberitahuan*';
    const body = [header, '', ...participants.map(participantMention)].join('\n');
    const mentions = participants.map(participantMentionJid).filter(Boolean);

    await sock.sendMessage(msg.chat, { text: body, mentions }, { quoted: msg.raw });
  }
};
