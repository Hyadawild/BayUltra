import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from 'fluent-ffmpeg';
import config from '../../config.js';

ffmpeg.setFfmpegPath(config.ffmpegPath);
ffmpeg.setFfprobePath(config.ffprobePath);

const TEMP_DIR = config.paths.temp;
const MAX_AUDIO_SECONDS = 600;

const FILTERS = {
  bassboost: 'bass=g=12:f=110:w=0.8,alimiter=limit=0.95',
  slow: 'atempo=0.82',
  nightcore: 'asetrate=60000,aresample=48000'
};

/** Nama filter yang didukung. */
export const AUDIO_FILTERS = Object.freeze(Object.keys(FILTERS));

/** Tebak ekstensi dari magic bytes agar ffmpeg mudah mendeteksi format. */
function guessExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return 'bin';
  const head = buffer.subarray(0, 12).toString('latin1');

  if (head.startsWith('GIF8')) return 'gif';
  if (buffer[0] === 0x89 && head.slice(1, 4) === 'PNG') return 'png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'webp';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE') return 'wav';
  if (head.startsWith('OggS')) return 'ogg';
  if (head.startsWith('ID3')) return 'mp3';
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return 'mp3';
  if (head.slice(4, 8) === 'ftyp') return 'mp4';
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'webm';
  return 'bin';
}

async function writeTemp(buffer, extension = guessExtension(buffer)) {
  await fs.mkdir(TEMP_DIR, { recursive: true });
  const filePath = path.join(TEMP_DIR, `${crypto.randomUUID()}.${extension}`);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

function runFfmpeg(inputPath, outputPath, audioFilter) {
  return new Promise((resolve, reject) => {
    const options = [
      '-vn',
      '-map',
      '0:a:0',
      '-t',
      String(MAX_AUDIO_SECONDS),
      '-c:a',
      'libopus',
      '-b:a',
      '64k',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-avoid_negative_ts',
      'make_zero'
    ];

    if (audioFilter) options.unshift('-af', audioFilter);

    ffmpeg(inputPath)
      .setFfmpegPath(config.ffmpegPath)
      .outputOptions(options)
      .toFormat('ogg')
      .on('end', () => resolve())
      .on('error', (error) => reject(new Error(`ffmpeg: ${error.message}`)))
      .save(outputPath);
  });
}

/** Cek trek audio pada media. true/false, atau null jika ffprobe gagal. */
export async function hasAudioStream(input) {
  const inputPath = await writeTemp(input);
  try {
    const info = await new Promise((resolve, reject) => {
      ffmpeg.ffprobe(inputPath, (error, data) => (error ? reject(error) : resolve(data)));
    });
    return (info.streams || []).some((stream) => stream.codec_type === 'audio');
  } catch {
    return null;
  } finally {
    await fs.rm(inputPath, { force: true }).catch(() => undefined);
  }
}

/**
 * Terapkan filter audio lalu encode ke Voice Note OGG Opus (mono 48 kHz).
 * `filterName` null berarti hanya konversi ke Voice Note.
 */
export async function applyAudioFilter(input, filterName = null) {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer audio kosong');
  }
  if (filterName && !FILTERS[filterName]) {
    throw new Error(`Filter audio tidak dikenal: ${filterName}`);
  }

  const inputPath = await writeTemp(input);
  await fs.mkdir(TEMP_DIR, { recursive: true });
  const outputPath = path.join(TEMP_DIR, `${crypto.randomUUID()}.ogg`);

  try {
    await runFfmpeg(inputPath, outputPath, filterName ? FILTERS[filterName] : null);
    return await fs.readFile(outputPath);
  } finally {
    await Promise.all([
      fs.rm(inputPath, { force: true }).catch(() => undefined),
      fs.rm(outputPath, { force: true }).catch(() => undefined)
    ]);
  }
}

/** Konversi audio/video apa pun menjadi Voice Note OGG Opus (PTT). */
export const createVoiceNote = (input) => applyAudioFilter(input, null);

/** Konversi audio/video menjadi MP3 (untuk command .play). */
export async function convertToMp3(input, bitrate = '128k') {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer audio kosong');
  }

  const inputPath = await writeTemp(input);
  await fs.mkdir(TEMP_DIR, { recursive: true });
  const outputPath = path.join(TEMP_DIR, `${crypto.randomUUID()}.mp3`);

  try {
    await new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .setFfmpegPath(config.ffmpegPath)
        .outputOptions([
          '-vn',
          '-map',
          '0:a:0',
          '-c:a',
          'libmp3lame',
          '-b:a',
          bitrate,
          '-ar',
          '44100'
        ])
        .toFormat('mp3')
        .on('end', () => resolve())
        .on('error', (error) => reject(new Error(`ffmpeg: ${error.message}`)))
        .save(outputPath);
    });

    return await fs.readFile(outputPath);
  } finally {
    await Promise.all([
      fs.rm(inputPath, { force: true }).catch(() => undefined),
      fs.rm(outputPath, { force: true }).catch(() => undefined)
    ]);
  }
}
