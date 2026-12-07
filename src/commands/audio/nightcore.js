import { runAudioEffect } from './_shared.js';

export default {
  name: 'nightcore',
  aliases: ['nc'],
  category: 'audio',
  description: 'Mempercepat audio dengan nada lebih tinggi (nightcore)',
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
    await runAudioEffect(ctx, 'nightcore');
  }
};
