import { formatDuration } from '../../core/utils.js';
import {
  ITEMS,
  MINING_COOLDOWN_MS,
  addExp,
  addItem,
  addMoney,
  formatMoney,
  rollMining
} from '../../services/rpgEngine.js';

export default {
  name: 'mining',
  aliases: ['mine', 'tambang'],
  category: 'rpg',
  description: 'Menambang untuk mencari besi, emas, diamond, atau potion',
  usage: '',
  permissions: {
    ownerOnly: false,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 1,
  cooldown: 1,

  async execute({ reply, user, db }) {
    const now = Date.now();
    const last = Number(user.lastMining) || 0;
    const wait = last + MINING_COOLDOWN_MS - now;

    if (last && wait > 0) {
      return reply(`⛏️ Kamu masih lelah.\nIstirahat *${formatDuration(wait)}* lagi.`);
    }

    user.lastMining = now;

    const result = rollMining();
    const exp = 8 + Math.floor(Math.random() * 8);
    const info = addExp(user, exp);
    const lines = ['⛏️ *MENAMBANG*', ''];

    let bonus = 0;
    if (result.item) {
      const item = ITEMS[result.item];
      addItem(user, result.item, result.quantity);
      bonus = 25 * result.quantity;
      addMoney(user, bonus);
      lines.push(`📦 Menemukan ${item.emoji} *${item.name}* x${result.quantity}`);
      lines.push(`💰 +${formatMoney(bonus)} uang`);
    } else {
      lines.push('🪨 Hanya menemukan batu kosong...');
    }

    lines.push(`⭐ +${exp} exp`);
    if (info.levels) lines.push(`🎉 Naik ke level *${info.level}*!`);

    db.markDirty();
    return reply(lines.join('\n'));
  }
};
