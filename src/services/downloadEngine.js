import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import youtubedl from 'youtube-dl-exec';
import config from '../../config.js';

const TEMP_DIR = config.paths.temp;
const MAX_BYTES = 100 * 1024 * 1024;

const BASE_OPTIONS = {
  noWarnings: true,
  noCallHome: true,
  noCheckCertificates: true,
  noProgress: true,
  restrictFilenames: true,
  socketTimeout: 30,
  retries: 3,
  fragmentRetries: 3
};

const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mkv', 'mov']);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function cleanError(error) {
  return String(error?.message || error)
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/** Ambil metadata tanpa mengunduh file. */
export async function probeMedia(url, { playlist = false } = {}) {
  const options = {
    ...BASE_OPTIONS,
    dumpSingleJson: true,
    skipDownload: true
  };
  if (!playlist) options.noPlaylist = true;

  try {
    return await youtubedl(url, options);
  } catch (error) {
    throw new Error(`Gagal membaca media: ${cleanError(error)}`);
  }
}

/**
 * Unduh media dengan yt-dlp ke folder sementara, lalu kembalikan file sebagai
 * Buffer. Folder selalu dihapus di blok finally.
 */
export async function downloadMedia(
  url,
  {
    format = 'best',
    mergeOutputFormat,
    playlist = false,
    maxFiles = 10,
    maxBytes = MAX_BYTES
  } = {}
) {
  const id = crypto.randomUUID();
  const dir = path.join(TEMP_DIR, `ytdl-${id}`);

  await fs.mkdir(dir, { recursive: true });

  try {
    const options = {
      ...BASE_OPTIONS,
      output: path.join(dir, '%(id)s.%(ext)s'),
      format
    };
    if (!playlist) options.noPlaylist = true;
    if (mergeOutputFormat) options.mergeOutputFormat = mergeOutputFormat;

    try {
      await youtubedl(url, options);
    } catch (error) {
      throw new Error(`Gagal mengunduh media: ${cleanError(error)}`);
    }

    const names = (await fs.readdir(dir)).filter(
      (name) =>
        !name.endsWith('.part') &&
        !name.endsWith('.ytdl') &&
        !name.endsWith('.temp') &&
        !name.endsWith('.json')
    );

    if (!names.length) throw new Error('Tidak ada file yang berhasil diunduh');

    const files = [];
    let total = 0;

    for (const name of names.slice(0, maxFiles)) {
      const filePath = path.join(dir, name);
      const stat = await fs.stat(filePath);
      if (!stat.isFile() || !stat.size) continue;

      total += stat.size;
      if (total > maxBytes) {
        throw new Error(`Hasil unduhan melebihi batas ${Math.round(maxBytes / 1024 / 1024)} MB`);
      }

      files.push({
        buffer: await fs.readFile(filePath),
        filename: name,
        extension: path.extname(name).slice(1).toLowerCase(),
        size: stat.size
      });
    }

    if (!files.length) throw new Error('File hasil unduhan kosong');

    return files;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Ekstensi video yang bisa dikirim sebagai video WhatsApp. */
export const isVideoFile = (extension) => VIDEO_EXTENSIONS.has(String(extension).toLowerCase());

/** Ekstensi gambar yang bisa dikirim sebagai gambar WhatsApp. */
export const isImageFile = (extension) => IMAGE_EXTENSIONS.has(String(extension).toLowerCase());
