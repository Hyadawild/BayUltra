import os from 'node:os';
import config from '../../../config.js';
import { formatBytes, formatDuration } from '../../core/utils.js';

export default {
  name: 'info',
  aliases: ['botinfo', 'runtime'],
  category: 'general',
  description: 'Informasi runtime, sistem, dan statistik bot',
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

  async execute({ reply, db, loader, isOwner }) {
    const memory = process.memoryUsage();
    const stats = db.stats();
    const cpu = os.cpus()?.[0]?.model || 'Unknown CPU';
    const ownerLine = isOwner
      ? config.owners.length
        ? config.owners.map((number) => `+${number}`).join(', ')
        : '-'
      : 'tersembunyi';

    const lines = [
      '🤖 *INFORMASI BOT*',
      '',
      `• Nama      : *${config.botName}*`,
      `• Versi     : *v${config.version}*`,
      `• Runtime   : *Node ${process.version}*`,
      `• Platform  : *${process.platform} ${process.arch}*`,
      `• CPU       : ${cpu}`,
      `• Uptime    : *${formatDuration(process.uptime() * 1000)}*`,
      `• RAM       : *${formatBytes(memory.rss)}* (heap ${formatBytes(memory.heapUsed)})`,
      `• PID       : ${process.pid}`,
      '',
      '📊 *STATISTIK*',
      `• Command   : *${loader.list().length}*`,
      `• User      : *${stats.users}*`,
      `• Grup      : *${stats.groups}*`,
      `• Prefix    : *${stats.prefix}*`,
      `• Mode      : *${stats.publicMode ? 'public' : 'self'}*`,
      `• Owner     : ${ownerLine}`,
      `• Reset     : ${stats.lastResetDate}`
    ];

    return reply(lines.join('\n'));
  }
};
