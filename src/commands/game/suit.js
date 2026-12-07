import { formatMoney } from '../../services/rpgEngine.js';
import { pick, rewardUser } from './_shared.js';

const CHOICES = {
  batu: '🪨 Batu',
  gunting: '✂️ Gunting',
  kertas: '📄 Kertas'
};

const ALIASES = {
  batu: 'batu',
  rock: 'batu',
  r: 'batu',
  gunting: 'gunting',
  scissors: 'gunting',
  s: 'gunting',
  kertas: 'kertas',
  paper: 'kertas',
  p: 'kertas'
};

const BEATS = {
  batu: 'gunting',
  gunting: 'kertas',
  kertas: 'batu'
};

export default {
  name: 'suit',
  aliases: ['suten', 'rps'],
  category: 'game',
  description: 'Main batu-gunting-kertas melawan bot',
  usage: '<batu|gunting|kertas>',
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

  async execute({ user, db, text, reply, prefix, command }) {
    const choice = ALIASES[String(text || '').trim().toLowerCase()];

    if (!choice) {
      return reply(`Pilih: \`${prefix}${command} batu\`, \`gunting\`, atau \`kertas\`.`);
    }

    const bot = pick(Object.keys(CHOICES));
    const lines = [`Kamu: ${CHOICES[choice]}`, `Bot: ${CHOICES[bot]}`];

    if (choice === bot) {
      lines.push('', '🤝 Seri! Tidak ada hadiah.');
      return reply(lines.join('\n'));
    }

    if (BEATS[choice] === bot) {
      const money = 200;
      const info = rewardUser({ user, db }, { money, exp: 10 });
      lines.push(
        '',
        '🎉 Kamu menang!',
        `💰 +${formatMoney(money)} uang`,
        `⭐ +10 exp${info.levels ? `\n🎉 Naik ke level *${info.level}*!` : ''}`
      );
      return reply(lines.join('\n'));
    }

    lines.push('', '😅 Kamu kalah. Coba lagi!');
    return reply(lines.join('\n'));
  }
};
