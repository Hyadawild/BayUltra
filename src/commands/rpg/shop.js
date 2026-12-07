import {
  ITEMS,
  LIMIT_PRICE,
  addItem,
  addMoney,
  formatMoney,
  itemCount,
  removeItem,
  resolveItemKey
} from '../../services/rpgEngine.js';

const LIMIT_SELL_PRICE = Math.floor(LIMIT_PRICE / 2);

const catalog = () =>
  [
    ...Object.entries(ITEMS).map(
      ([key, item]) =>
        `${item.emoji} *${key}* (${item.name})\n` +
        `   beli ${formatMoney(item.buy)} • jual ${formatMoney(item.sell)}`
    ),
    `🎟️ *limit* (limit harian)\n   beli ${formatMoney(LIMIT_PRICE)} • jual ${formatMoney(LIMIT_SELL_PRICE)}`
  ].join('\n');

const parseQuantity = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(99, Math.max(1, parsed));
};

export default {
  name: 'shop',
  aliases: ['toko', 'store'],
  category: 'rpg',
  description: 'Toko RPG: beli/jual item tambang dan tukar limit harian',
  usage: '[buy|sell] <item|limit> [jumlah]',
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

  async execute({ text, reply, user, db, prefix, command }) {
    const [actionRaw, itemRaw, qtyRaw] = text.trim().split(/\s+/);
    const action = (actionRaw || '').toLowerCase();

    if (!action) {
      return reply(
        [
          '🏪 *TOKO ITEM*',
          '',
          catalog(),
          '',
          `Beli: \`${prefix}${command} buy iron 2\``,
          `Jual: \`${prefix}${command} sell gold 1\``
        ].join('\n')
      );
    }

    if (!['buy', 'sell', 'beli', 'jual'].includes(action)) {
      return reply(`❌ Gunakan \`${prefix}${command} buy\` atau \`${prefix}${command} sell\`.`);
    }

    const quantity = parseQuantity(qtyRaw);
    const buying = action === 'buy' || action === 'beli';
    const itemKey = String(itemRaw || '').toLowerCase();

    if (['limit', 'limits', 'tiket', 'ticket'].includes(itemKey)) {
      if (buying) {
        const total = LIMIT_PRICE * quantity;
        if (Number(user.money) < total) {
          return reply(
            `❌ Uang tidak cukup.\nButuh *${formatMoney(total)}*, saldo kamu *${formatMoney(user.money)}*.`
          );
        }

        addMoney(user, -total);
        user.limit = Math.max(0, Number(user.limit) || 0) + quantity;
        db.markDirty();

        return reply(
          `✅ Membeli 🎟️ *limit* x${quantity}\n` +
            `💰 -${formatMoney(total)} uang\n` +
            `🎟️ Limit sekarang: ${user.limit}`
        );
      }

      const ownedLimit = Math.max(0, Number(user.limit) || 0);
      if (ownedLimit < quantity) {
        return reply(`❌ Limit kamu hanya ${ownedLimit}, tidak cukup untuk dijual.`);
      }

      const total = LIMIT_SELL_PRICE * quantity;
      user.limit = ownedLimit - quantity;
      addMoney(user, total);
      db.markDirty();

      return reply(
        `✅ Menjual 🎟️ *limit* x${quantity}\n` +
          `💰 +${formatMoney(total)} uang\n` +
          `🎟️ Limit sekarang: ${user.limit}`
      );
    }

    const key = resolveItemKey(itemRaw);
    if (!key) {
      return reply(
        `❌ Item *${itemRaw || '-'}* tidak dikenal.\nItem tersedia: ${Object.keys(ITEMS).join(', ')}`
      );
    }

    const item = ITEMS[key];

    if (buying) {
      const total = item.buy * quantity;
      if (Number(user.money) < total) {
        return reply(
          `❌ Uang tidak cukup.\nButuh *${formatMoney(total)}*, saldo kamu *${formatMoney(user.money)}*.`
        );
      }

      addMoney(user, -total);
      const owned = addItem(user, key, quantity);
      db.markDirty();

      return reply(
        `✅ Membeli ${item.emoji} *${item.name}* x${quantity}\n` +
          `💰 -${formatMoney(total)} uang\n` +
          `📦 Dimiliki: ${owned}`
      );
    }

    const owned = itemCount(user, key);
    if (owned < quantity) {
      return reply(`❌ ${item.emoji} *${item.name}* kamu hanya ${owned}.`);
    }

    removeItem(user, key, quantity);
    const total = item.sell * quantity;
    addMoney(user, total);
    db.markDirty();

    return reply(
      `✅ Menjual ${item.emoji} *${item.name}* x${quantity}\n` +
        `💰 +${formatMoney(total)} uang`
    );
  }
};
