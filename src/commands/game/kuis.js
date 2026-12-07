import { formatMoney } from '../../services/rpgEngine.js';
import {
  activePrefix,
  endSession,
  looksLikeCommand,
  pick,
  readSession,
  rewardUser,
  startSession
} from './_shared.js';

const LETTERS = ['A', 'B', 'C', 'D'];

const QUESTIONS = [
  { q: 'Apa ibu kota Indonesia?', options: ['Bandung', 'Jakarta', 'Surabaya', 'Medan'], answer: 1 },
  { q: 'Planet terdekat dengan Matahari adalah?', options: ['Venus', 'Bumi', 'Merkurius', 'Mars'], answer: 2 },
  { q: 'Berapa hasil dari 12 × 8?', options: ['86', '96', '108', '92'], answer: 1 },
  { q: 'Hewan mamalia terbesar di dunia adalah?', options: ['Gajah', 'Paus biru', 'Jerapah', 'Badak'], answer: 1 },
  { q: 'Siapa penemu bola lampu pijar?', options: ['Nikola Tesla', 'Thomas Edison', 'Alexander Bell', 'Isaac Newton'], answer: 1 },
  { q: 'Air membeku pada suhu?', options: ['0°C', '10°C', '-10°C', '5°C'], answer: 0 },
  { q: 'Bahasa pemrograman yang dijalankan di browser adalah?', options: ['Python', 'JavaScript', 'C++', 'Rust'], answer: 1 },
  { q: 'Gunung tertinggi di dunia adalah?', options: ['Everest', 'K2', 'Kilimanjaro', 'Fuji'], answer: 0 },
  { q: 'Berapa jumlah pemain inti satu tim sepak bola?', options: ['9', '10', '11', '12'], answer: 2 },
  { q: 'Zat yang dihirup manusia untuk bernapas adalah?', options: ['Karbon dioksida', 'Oksigen', 'Nitrogen', 'Helium'], answer: 1 },
  { q: 'Mata uang Jepang adalah?', options: ['Won', 'Yuan', 'Yen', 'Ringgit'], answer: 2 },
  { q: 'Ibukota Australia adalah?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], answer: 2 }
];

const normalize = (value) => String(value || '').trim().toLowerCase();

function parseAnswer(value) {
  const answer = normalize(value);
  if (!answer) return -1;
  if (/^[a-d]$/.test(answer)) return LETTERS.indexOf(answer.toUpperCase());
  if (/^[1-4]$/.test(answer)) return Number(answer) - 1;
  return -1;
}

export default {
  name: 'kuis',
  aliases: ['quiz', 'trivia'],
  category: 'game',
  description: 'Jawab soal pilihan ganda dan dapatkan hadiah',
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
  cooldown: 10,

  async execute({ msg, reply }) {
    const existing = readSession({ msg }, 'kuis');
    if (existing && !existing.expired) {
      return reply('❗ Masih ada kuis aktif. Jawab dulu, atau tunggu 90 detik.');
    }

    const item = pick(QUESTIONS);
    startSession({ msg }, 'kuis', { answer: item.answer, question: item.q });

    return reply(
      [
        '🧠 *KUIS*',
        '',
        item.q,
        '',
        ...item.options.map((option, index) => `${LETTERS[index]}. ${option}`),
        '',
        'Jawab dengan huruf (A/B/C/D) atau angka (1-4) dalam 90 detik.'
      ].join('\n')
    );
  },

  async onMessage(ctx) {
    const session = readSession(ctx, 'kuis');
    if (!session) return;

    if (session.expired) {
      const prefix = activePrefix(ctx);
      return ctx.reply(`⏰ Waktu kuis habis. Mulai lagi dengan \`${prefix}kuis\`.`).catch(() => {});
    }

    if (looksLikeCommand(ctx.text, ctx.db)) return;

    const chosen = parseAnswer(ctx.text);
    if (chosen < 0) return;

    if (chosen !== session.answer) return;

    endSession(ctx, 'kuis');

    const money = 300 + (Number(ctx.user.level) || 1) * 25;
    const info = rewardUser(ctx, { money, exp: 20 });

    return ctx
      .reply(
        `✅ *Benar!* Jawabannya *${LETTERS[session.answer]}*.\n` +
          `💰 +${formatMoney(money)} uang\n` +
          `⭐ +20 exp${info.levels ? `\n🎉 Naik ke level *${info.level}*!` : ''}`
      )
      .catch(() => {});
  }
};
