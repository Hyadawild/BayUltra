import { formatDuration } from '../../core/utils.js';
import {
  DAILY_COOLDOWN_MS,
  ITEMS,
  MINING_COOLDOWN_MS,
  expToNext,
  formatMoney,
  inventoryValue,
  itemCount
} from '../../services/rpgEngine.js';

const remaining = (last, cooldown) => {
  const wait = (Number(last) || 0) + cooldown - Date.now();
  return wait > 0 ? wait : 0;
};

export default {
  name: 'profile',
  aliases: ['me', 'profil'],
  category: 'rpg',
  description: 'Lihat profil, level, saldo, dan isi tas kamu',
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

  async execute({ reply, user, isOwner, isPremium }) {
    const level = Math.max(1, Number(user.level) || 1);
    const exp = Math.max(0, Number(user.exp) || 0);
    const needed = expToNext(level);
    const percent = Math.min(100, Math.floor((exp / needed) * 100));

    const items = Object.entries(ITEMS)
      .map(([key, item]) => ({ key, item, count: itemCount(user, key) }))
      .filter((entry) => entry.count > 0);

    const bag = items.length
      ? items.map(({ item, count }) => `• ${item.emoji} ${item.name} x${count}`).join('\n')
      : '_(kosong)_';

    const status = isOwner ? 'Owner' : isPremium || user.premium ? 'Premium' : 'User';
    const dailyWait = remaining(user.lastDaily, DAILY_COOLDOWN_MS);
    const miningWait = remaining(user.lastMining, MINING_COOLDOWN_MS);

    return reply(
      [
        '👤 *PROFIL*',
        `• Nama   : *${user.name || 'User'}*`,
        `• Status : ${status}`,
        '',
        `⭐ Level *${level}* — ${exp}/${needed} exp (${percent}%)`,
        `💰 Uang  : *${formatMoney(user.money)}*`,
        `🎟️ Limit : *${user.limit || 0}*`,
        '',
        '🎒 *Tas*',
        bag,
        `📦 Nilai tas: *${formatMoney(inventoryValue(user))}*`,
        '',
        '⏳ *Waktu tunggu*',
        `• Daily  : ${dailyWait ? formatDuration(dailyWait) : 'siap diklaim'}`,
        `• Mining : ${miningWait ? formatDuration(miningWait) : 'siap dipakai'}`
      ].join('\n')
    );
  }
};
