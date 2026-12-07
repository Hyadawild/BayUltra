import { areJidsSameUser } from '@whiskeysockets/baileys';

/** Jeda sederhana. */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tanggal hari ini (YYYY-MM-DD) pada zona waktu tertentu. */
export const todayInTz = (timeZone = 'Asia/Jakarta') =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

/** Format durasi milidetik menjadi teks Indonesia. */
export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (days) parts.push(`${days} hari`);
  if (hours) parts.push(`${hours} jam`);
  if (minutes) parts.push(`${minutes} menit`);
  if (!days && !hours && !minutes) parts.push(`${seconds} detik`);
  return parts.join(' ');
}

/** Format ukuran byte menjadi teks ringkas. */
export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[index]}`;
}

/** Ambil bagian nomor dari sebuah JID. */
export const jidToNumber = (jid) => String(jid || '').split('@')[0].split(':')[0];

/** Apakah dua JID merujuk ke user yang sama (device suffix diabaikan). */
export function sameUser(a, b) {
  if (!a || !b) return false;
  try {
    if (areJidsSameUser(a, b)) return true;
  } catch {
    // abaikan, lanjut ke perbandingan manual
  }
  const [userA, domainA] = String(a).split('@');
  const [userB, domainB] = String(b).split('@');
  return Boolean(domainA && domainA === domainB && userA.split(':')[0] === userB.split(':')[0]);
}

/** Potong teks agar tidak melebihi batas. */
export function truncate(text, max = 3500) {
  const value = String(text ?? '');
  if (value.length <= max) return value;
  return `${value.slice(0, max)}\n... (dipotong)`;
}

/** Hapus pembungkus blok kode markdown dari sebuah teks. */
export function stripCodeFences(text) {
  return String(text || '')
    .replace(/^\s*```[a-zA-Z0-9_+-]*\s*\r?\n?/, '')
    .replace(/\r?\n?\s*```\s*$/, '')
    .trim();
}
