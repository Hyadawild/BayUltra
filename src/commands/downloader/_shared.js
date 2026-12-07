import ytSearch from 'yt-search';
import { formatDuration } from '../../core/utils.js';

export const YOUTUBE_HOSTS = ['youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com'];
export const TIKTOK_HOSTS = ['tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com'];
export const INSTAGRAM_HOSTS = ['instagram.com', 'instagr.am'];

/** Ambil URL pertama dari teks atau pesan yang dibalas. */
export function extractUrl(text, msg) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  if (match) return match[0];
  const quotedMatch = String(msg?.quoted?.body || '').match(/https?:\/\/[^\s]+/i);
  return quotedMatch ? quotedMatch[0] : '';
}

/** Cari video YouTube pertama dari kata kunci. */
export async function searchVideo(query) {
  const result = await ytSearch(query);
  const video = result?.videos?.[0];
  if (!video) throw new Error('Video tidak ditemukan');
  return video;
}

/** Ringkas metadata video menjadi caption. */
export function videoCaption(meta, extra = []) {
  const lines = [`🎬 *${String(meta?.title || 'Tanpa judul').slice(0, 180)}*`];

  const uploader = meta?.uploader || meta?.channel || meta?.author;
  if (uploader) lines.push(`👤 ${String(uploader).slice(0, 80)}`);

  const duration = Number(meta?.duration) || 0;
  if (duration > 0) lines.push(`⏱️ ${formatDuration(duration * 1000)}`);

  for (const line of extra) if (line) lines.push(line);

  return lines.join('\n');
}

/** Batas durasi media yang boleh diunduh (detik). */
export const MAX_MEDIA_SECONDS = 15 * 60;
