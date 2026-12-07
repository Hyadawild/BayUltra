import { runAudioEffect } from './_shared.js';

export default {
  name: 'slow',
  aliases: ['pelan', 'slowmo'],
  category: 'audio',
  description: 'Memperlambat audio tanpa mengubah nada',
  usage: 'kirim atau reply audio/video',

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

  async execute(ctx) {
    await runAudioEffect(ctx, 'slow');
  }
};
