export const ITEMS = {
  iron: {
    name: 'Besi',
    emoji: '⛏️',
    buy: 800,
    sell: 300,
    description: 'Material tambang dasar'
  },
  gold: {
    name: 'Emas',
    emoji: '🪙',
    buy: 2200,
    sell: 900,
    description: 'Logam berharga'
  },
  diamond: {
    name: 'Diamond',
    emoji: '💎',
    buy: 7000,
    sell: 3000,
    description: 'Kristal langka'
  },
  potion: {
    name: 'Potion',
    emoji: '🧪',
    buy: 600,
    sell: 250,
    description: 'Ramuan tambang'
  }
};

export const LIMIT_PRICE = 1500;
export const MINING_COOLDOWN_MS = 5 * 60 * 1000;
export const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const ITEM_ALIASES = {
  iron: 'iron',
  besi: 'iron',
  gold: 'gold',
  emas: 'gold',
  diamond: 'diamond',
  permata: 'diamond',
  potion: 'potion',
  ramuan: 'potion'
};

export const formatMoney = (value) =>
  new Intl.NumberFormat('id-ID').format(Math.max(0, Math.floor(Number(value) || 0)));

export const expToNext = (level) => 100 + (Math.max(1, Math.floor(Number(level) || 1)) - 1) * 50;

export function resolveItemKey(input) {
  return ITEM_ALIASES[String(input || '').toLowerCase()] || null;
}

export function itemCount(user, key) {
  return Math.max(0, Math.floor(Number(user?.inventory?.[key]) || 0));
}

export function inventoryValue(user) {
  return Object.keys(ITEMS).reduce(
    (total, key) => total + itemCount(user, key) * ITEMS[key].sell,
    0
  );
}

/**
 * Tambah exp dan proses kenaikan level. Setiap level memberi bonus money dan
 * limit. Mengembalikan ringkasan agar command bisa menampilkannya.
 */
export function addExp(user, amount) {
  const gained = Math.max(0, Math.floor(Number(amount) || 0));
  user.exp = Math.max(0, Number(user.exp) || 0) + gained;
  user.level = Math.max(1, Math.floor(Number(user.level) || 1));
  user.money = Math.max(0, Number(user.money) || 0);

  let levels = 0;
  while (user.exp >= expToNext(user.level)) {
    user.exp -= expToNext(user.level);
    user.level += 1;
    user.money += user.level * 250;
    user.limit = Math.max(0, Number(user.limit) || 0) + 1;
    levels += 1;
  }

  return { gained, levels, level: user.level };
}

export function addMoney(user, amount) {
  const value = Math.floor(Number(amount) || 0);
  user.money = Math.max(0, (Number(user.money) || 0) + value);
  return user.money;
}

export function addItem(user, key, quantity = 1) {
  if (!ITEMS[key]) throw new Error(`Item tidak dikenal: ${key}`);
  const amount = Math.max(1, Math.floor(Number(quantity) || 1));
  if (!user.inventory || typeof user.inventory !== 'object') user.inventory = {};
  user.inventory[key] = itemCount(user, key) + amount;
  return user.inventory[key];
}

export function removeItem(user, key, quantity = 1) {
  const amount = Math.max(1, Math.floor(Number(quantity) || 1));
  if (itemCount(user, key) < amount) return false;
  user.inventory[key] = itemCount(user, key) - amount;
  return true;
}

export function dailyReward(user) {
  const level = Math.max(1, Math.floor(Number(user?.level) || 1));
  return {
    money: 1000 + level * 150,
    exp: 40 + level * 10,
    limit: 5
  };
}

/** Hasil tambang acak. */
export function rollMining() {
  const roll = Math.random() * 100;

  if (roll < 8) return { item: 'diamond', quantity: 1 };
  if (roll < 33) return { item: 'gold', quantity: 1 };
  if (roll < 78) return { item: 'iron', quantity: 1 + Math.floor(Math.random() * 3) };
  if (roll < 90) return { item: 'potion', quantity: 1 };
  return { item: null, quantity: 0 };
}
