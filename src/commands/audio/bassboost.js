import { runAudioEffect } from './_shared.js';

export default {
  name: 'bassboost',
  aliases: ['bass'],
  category: 'audio',
  description: 'Memperkuat bass pada audio/voice note',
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
    await runAudioEffect(ctx, 'bassboost');
  }
};
