import {
  ITEMS,
  formatMoney,
  inventoryValue,
  itemCount
} from '../../services/rpgEngine.js';

export default {
  name: 'inventory',
  aliases: ['inv', 'tas', 'bag'],
  category: 'rpg',
  description: 'Lihat isi tas dan nilai jualnya',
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

  async execute({ reply, user }) {
    const items = Object.entries(ITEMS).map(([key, item]) => ({
      item,
      count: itemCount(user, key)
    }));

    const owned = items.filter((entry) => entry.count > 0);

    if (!owned.length) {
      return reply('🎒 Tas kamu kosong.\nCoba `.mining` atau beli di `.shop`.');
    }

    return reply(
      [
        '🎒 *ISI TAS*',
        '',
        ...owned.map(
          ({ item, count }) =>
            `${item.emoji} *${item.name}* x${count}\n   ↳ jual ${formatMoney(item.sell)}/item`
        ),
        '',
        `💰 Total nilai jual: *${formatMoney(inventoryValue(user))}*`
      ].join('\n')
    );
  }
};
