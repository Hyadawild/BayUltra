import { inspect } from 'node:util';
import { stripCodeFences, truncate } from '../../core/utils.js';

export default {
  name: 'eval',
  aliases: ['ev', '>'],
  category: 'owner',
  description: 'Eksekusi kode JavaScript cepat (khusus owner)',
  usage: '<kode javascript>',

  permissions: {
    ownerOnly: true,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 0,

  async execute(ctx) {
    const { text, reply, sock, msg, db, config, loader } = ctx;
    const code = stripCodeFences(text);

    if (!code) {
      return reply(
        [
          '❌ Masukkan kode yang ingin dieksekusi.',
          '',
          'Contoh:',
          '`.eval return Object.keys(db.users).length`',
          '`.eval return loader.list().map(c => c.name).join(", ")`'
        ].join('\n')
      );
    }

    try {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const runner = new AsyncFunction(
        'sock',
        'msg',
        'ctx',
        'db',
        'config',
        'loader',
        'reply',
        'console',
        `"use strict";\n${code}`
      );

      const result = await runner(sock, msg, ctx, db, config, loader, reply, console);
      const output =
        typeof result === 'string'
          ? result
          : inspect(result, { depth: 2, colors: false, maxArrayLength: 50, breakLength: 120 });

      return reply(`\`\`\`\n${truncate(output === undefined ? 'undefined' : output, config.maxEvalOutput)}\n\`\`\``);
    } catch (error) {
      return reply(`❌ *Error:*\n\`\`\`\n${truncate(error?.stack || String(error), config.maxEvalOutput)}\n\`\`\``);
    }
  }
};
