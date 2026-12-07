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

const WORDS = [
  { word: 'matahari', hint: 'Sumber energi utama di tata surya' },
  { word: 'gunung', hint: 'Tempat yang tinggi dan sering didaki' },
  { word: 'sepatu', hint: 'Dipakai di kaki saat bepergian' },
  { word: 'komputer', hint: 'Alat elektronik untuk mengolah data' },
  { word: 'pelangi', hint: 'Muncul di langit setelah hujan' },
  { word: 'perpustakaan', hint: 'Tempat menyimpan dan membaca buku' },
  { word: 'keju', hint: 'Makanan olahan susu, sering di pizza' },
  { word: 'jendela', hint: 'Bagian rumah untuk melihat keluar' },
  { word: 'ikan', hint: 'Hewan yang hidup di air' },
  { word: 'teleskop', hint: 'Alat untuk melihat bintang' },
  { word: 'semangka', hint: 'Buah besar berwarna hijau, dalamnya merah' },
  { word: 'sepeda', hint: 'Kendaraan roda dua tanpa mesin' },
  { word: 'gajah', hint: 'Hewan besar berbelalai' },
  { word: 'pulau', hint: 'Daratan yang dikelilingi air' },
  { word: 'obat', hint: 'Diminum saat sedang sakit' }
];

function scramble(word) {
  const letters = [...word];

  for (let index = letters.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [letters[index], letters[swap]] = [letters[swap], letters[index]];
  }

  const result = letters.join('');
  return result === word ? scramble(word) : result;
}

const normalize = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export default {
  name: 'tebakkata',
  aliases: ['tebak', 'scramble'],
  category: 'game',
  description: 'Tebak kata dari huruf yang diacak',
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

  async execute({ msg, reply, prefix, command }) {
    const existing = readSession({ msg }, 'tebakkata');
    if (existing && !existing.expired) {
      return reply('❗ Masih ada soal aktif. Jawab dulu, atau tunggu 90 detik.');
    }

    const entry = pick(WORDS);
    startSession({ msg }, 'tebakkata', { answer: entry.word });

    return reply(
      [
        '🔤 *TEBAK KATA*',
        '',
        `Kata acak: *${scramble(entry.word).toUpperCase()}*`,
        `Petunjuk: ${entry.hint}`,
        '',
        `Ketik jawaban langsung (tanpa prefix) dalam 90 detik.`,
        `Contoh perintah: ${prefix}${command}`
      ].join('\n')
    );
  },

  async onMessage(ctx) {
    const session = readSession(ctx, 'tebakkata');
    if (!session) return;

    if (session.expired) {
      const prefix = activePrefix(ctx);
      return ctx.reply(`⏰ Waktu menebak habis. Mulai lagi dengan \`${prefix}tebakkata\`.`).catch(() => {});
    }

    if (looksLikeCommand(ctx.text, ctx.db)) return;

    const guess = normalize(ctx.text);
    if (!guess || guess !== normalize(session.answer)) return;

    endSession(ctx, 'tebakkata');

    const money = 400 + (Number(ctx.user.level) || 1) * 30;
    const info = rewardUser(ctx, { money, exp: 25 });

    return ctx
      .reply(
        `✅ *Benar!* Jawabannya *${session.answer}*.\n` +
          `💰 +${formatMoney(money)} uang\n` +
          `⭐ +25 exp${info.levels ? `\n🎉 Naik ke level *${info.level}*!` : ''}`
      )
      .catch(() => {});
  }
};
