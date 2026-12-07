import { formatDuration } from '../../core/utils.js';
import {
  DAILY_COOLDOWN_MS,
  addExp,
  addMoney,
  dailyReward,
  formatMoney
} from '../../services/rpgEngine.js';

export default {
  name: 'daily',
  aliases: ['harian', 'claim'],
  category: 'rpg',
  description: 'Klaim hadiah harian: uang, exp, dan limit',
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
  cooldown: 5,

  async execute({ reply, user, db }) {
    const now = Date.now();
    const last = Number(user.lastDaily) || 0;
    const wait = last + DAILY_COOLDOWN_MS - now;

    if (last && wait > 0) {
      return reply(`⏳ Hadiah harian sudah diklaim.\nCoba lagi dalam *${formatDuration(wait)}*.`);
    }

    const reward = dailyReward(user);
    addMoney(user, reward.money);
    const info = addExp(user, reward.exp);
    user.limit = Math.max(0, Number(user.limit) || 0) + reward.limit;
    user.lastDaily = now;
    db.markDirty();

    return reply(
      [
        '🎁 *HADIAH HARIAN*',
        '',
        `💰 +${formatMoney(reward.money)} uang`,
        `⭐ +${reward.exp} exp`,
        `🎟️ +${reward.limit} limit`,
        info.levels ? `\n🎉 Naik ke level *${info.level}*!` : '',
        '',
        'Kembali lagi besok ya.'
      ]
        .filter(Boolean)
        .join('\n')
    );
  }
};
