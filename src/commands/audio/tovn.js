import { runAudioEffect } from './_shared.js';

export default {
  name: 'tovn',
  aliases: ['tovoice', 'vn'],
  category: 'audio',
  description: 'Mengubah audio/video menjadi Voice Note natif',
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
    await runAudioEffect(ctx, null);
  }
};
