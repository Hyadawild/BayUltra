import { formatBytes, formatDuration } from '../../core/utils.js';

export default {
  name: 'ping',
  aliases: ['p'],
  category: 'general',
  description: 'Cek latensi respon dan penggunaan RAM bot',
  usage: '',

  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 3,

  async execute({ sock, msg, reply }) {
    const startedAt = Date.now();
    const sent = await reply('🏓 *Pong!*');
    const latency = Date.now() - startedAt;
    const memory = process.memoryUsage();

    const text = [
      '🏓 *PONG*',
      '',
      `• Latensi : *${latency} ms*`,
      `• Uptime  : *${formatDuration(process.uptime() * 1000)}*`,
      `• RAM     : *${formatBytes(memory.rss)}*`,
      `• Heap    : *${formatBytes(memory.heapUsed)}*`
    ].join('\n');

    try {
      await sock.sendMessage(msg.chat, { text, edit: sent.key });
    } catch {
      await reply(text);
    }
  }
};
