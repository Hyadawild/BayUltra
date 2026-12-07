const CATEGORY_LABELS = {
  general: 'Umum',
  sticker: 'Stiker',
  downloader: 'Downloader',
  ai: 'Kecerdasan Buatan',
  group: 'Manajemen Grup',
  audio: 'Pengolah Audio',
  tools: 'Tools',
  game: 'Game',
  rpg: 'RPG & Ekonomi',
  owner: 'Owner'
};

const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS);

const money = (value) => new Intl.NumberFormat('id-ID').format(Number(value) || 0);

export default {
  name: 'menu',
  aliases: ['help', 'commands'],
  category: 'general',
  description: 'Menampilkan daftar perintah per kategori',
  usage: '[kategori]',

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

  async execute({ reply, text, user, db, loader, config, prefix, isOwner, isPremium }) {
    const requested = text.trim().toLowerCase();
    const byCategory = loader.byCategory();
    const activePrefix = prefix || (db.settings.noPrefix ? '' : db.settings.prefixes[0] || '.');

    const visibleCategories = [...byCategory.keys()]
      .filter((category) => category !== 'owner' || isOwner)
      .sort((a, b) => {
        const indexA = CATEGORY_ORDER.indexOf(a);
        const indexB = CATEGORY_ORDER.indexOf(b);
        return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB) || a.localeCompare(b);
      });

    if (requested && !visibleCategories.includes(requested)) {
      return reply(
        `❌ Kategori *${requested}* tidak ditemukan.\n\nKategori tersedia:\n${visibleCategories
          .map((category) => `• ${category}`)
          .join('\n')}`
      );
    }

    const shownCategories = requested ? [requested] : visibleCategories;
    const status = isOwner ? 'Owner' : isPremium ? 'Premium' : 'User';

    const lines = [
      `╭─「 *${config.botName}* 」`,
      `│ 👤 Nama   : ${user.name || 'User'}`,
      `│ ⭐ Level  : ${user.level || 1} (${user.exp || 0} exp)`,
      `│ 💰 Saldo  : ${money(user.money)}`,
      `│ 🎟️ Limit  : ${user.limit || 0}`,
      `│ 🏅 Status : ${status}`,
      '╰────────────',
      ''
    ];

    for (const category of shownCategories) {
      const commands = byCategory.get(category) || [];
      if (!commands.length) continue;

      lines.push(`╭─「 *${(CATEGORY_LABELS[category] || category).toUpperCase()}* 」`);
      for (const command of commands) {
        lines.push(`│ • *${activePrefix}${command.name}* — ${command.description}`);
      }
      lines.push('╰────────────', '');
    }

    const total = loader.list().length;
    lines.push(`📊 Total: *${total} command*`);
    lines.push(`🔤 Prefix: *${db.settings.noPrefix ? 'noprefix' : db.settings.prefixes.join(' ')}*`);
    lines.push(`🌐 Mode: *${db.settings.publicMode ? 'public' : 'self'}*`);

    return reply(lines.join('\n'));
  }
};
