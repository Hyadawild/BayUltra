import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import axios from 'axios';
import ffmpeg from 'fluent-ffmpeg';
import sharp from 'sharp';
import webpmux from 'node-webpmux';
import config from '../../config.js';

const { Image: WebPImage } = webpmux;

ffmpeg.setFfmpegPath(config.ffmpegPath);
ffmpeg.setFfprobePath(config.ffprobePath);

const TEMP_DIR = config.paths.temp;
const MAX_VIDEO_SECONDS = 10;
const TTS_MAX_CHARS = 300;
const TTS_CHUNK_SIZE = 180;
const TTS_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/* ------------------------------------------------------------------ */
/* Helper file sementara                                              */
/* ------------------------------------------------------------------ */

async function ensureTempDir() {
  await fs.mkdir(TEMP_DIR, { recursive: true });
}

function tempPath(extension) {
  return path.join(TEMP_DIR, `${crypto.randomUUID()}.${extension}`);
}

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
  await ensureTempDir();
  const filePath = tempPath(extension);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

async function removeFiles(...files) {
  await Promise.all(
    files.filter(Boolean).map((file) => fs.rm(file, { force: true }).catch(() => undefined))
  );
}

function runFfmpeg(inputPath, outputPath, outputOptions, format, inputOptions = []) {
  return new Promise((resolve, reject) => {
    const command = ffmpeg(inputPath).setFfmpegPath(config.ffmpegPath);

    if (inputOptions.length) command.inputOptions(inputOptions);
    command.outputOptions(outputOptions);

    if (format) command.toFormat(format);

    command
      .on('end', () => resolve())
      .on('error', (error) => reject(new Error(`ffmpeg: ${error.message}`)))
      .save(outputPath);
  });
}

/* ------------------------------------------------------------------ */
/* EXIF stiker                                                        */
/* ------------------------------------------------------------------ */

async function addStickerExif(webpBuffer, packName, packAuthor, emojis = ['🎵'], extraMeta = {}) {
  const image = new WebPImage();
  await image.load(webpBuffer);

  const metadata = {
    'sticker-pack-id': crypto.randomUUID(),
    'sticker-pack-name': packName,
    'sticker-pack-publisher': packAuthor,
    emojis,
    'android-app-store-link': '',
    'ios-app-store-link': '',
    ...extraMeta
  };

  // TIFF header WhatsApp (22 byte). Byte 14-17 = panjang JSON,
  // byte 18-21 = offset data JSON (0x16 = 22).
  const exifHeader = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);
  const jsonBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
  const exif = Buffer.concat([exifHeader, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);

  image.exif = exif;
  const output = await image.save(null);
  if (!Buffer.isBuffer(output) || !output.length) throw new Error('Gagal menyimpan EXIF stiker');
  return output;
}

/* ------------------------------------------------------------------ */
/* Konversi WebP                                                      */
/* ------------------------------------------------------------------ */

async function imageToWebp(input) {
  return sharp(input, { animated: false })
    .rotate()
    .resize(512, 512, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .webp({ quality: 85, effort: 4 })
    .toBuffer();
}

async function videoToWebp(input) {
  const inputPath = await writeTemp(input);
  const outputPath = tempPath('webp');

  try {
    await runFfmpeg(
      inputPath,
      outputPath,
      [
        '-t',
        String(MAX_VIDEO_SECONDS),
        '-vf',
        'fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1',
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-q:v',
        '60',
        '-loop',
        '0',
        '-an',
        '-vsync',
        '0',
        '-pix_fmt',
        'yuva420p'
      ],
      'webp'
    );

    return await fs.readFile(outputPath);
  } finally {
    await removeFiles(inputPath, outputPath);
  }
}

/**
 * Membuat buffer stiker WebP 512x512 + metadata EXIF.
 * @param {Buffer} input
 * @param {{ packName?: string, packAuthor?: string, isVideo?: boolean, isSticker?: boolean, emojis?: string[] }} options
 */
export async function createStickerBuffer(input, options = {}) {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer media kosong');
  }

  const {
    packName = config.packName,
    packAuthor = config.packAuthor,
    isVideo = false,
    isSticker = false,
    emojis = ['🎵']
  } = options;

  let webp;
  if (isSticker) webp = input;
  else if (isVideo) webp = await videoToWebp(input);
  else webp = await imageToWebp(input);

  return addStickerExif(webp, packName, packAuthor, emojis);
}

/* ------------------------------------------------------------------ */
/* Stiker bersuara (sound sticker)                                    */
/* ------------------------------------------------------------------ */

const MAX_SOUND_STICKER_BYTES = 950_000;
const MAX_SOUND_SECONDS = 9.9;

// WhatsApp mensyaratkan kanvas 512x512 untuk stiker, jadi ukuran tetap 512
// dan yang diturunkan adalah kualitas/fps agar tetap di bawah batas 1 MB.
const SOUND_WEBP_LADDER = [
  [512, 60, 15],
  [512, 50, 12],
  [512, 40, 12],
  [512, 30, 10],
  [512, 20, 10],
  [512, 15, 8],
  [512, 10, 8]
];

/**
 * WebP untuk stiker bersuara: persegi penuh (crop, tanpa sudut membulat).
 * @param {Buffer} input
 * @param {{ isVideo?: boolean, maxSeconds?: number, maxBytes?: number, soundSha256?: string,
 *           packName?: string, packAuthor?: string, emojis?: string[] }} options
 * @returns {Promise<{ buffer: Buffer, size: number, animated: boolean }>}
 */
export async function createSoundStickerWebp(input, options = {}) {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer media kosong');
  }

  const {
    isVideo = false,
    maxSeconds = MAX_VIDEO_SECONDS,
    maxBytes = MAX_SOUND_STICKER_BYTES,
    soundSha256 = null,
    packName = config.packName,
    packAuthor = config.packAuthor,
    emojis = ['🔊']
  } = options;

  const extraMeta = soundSha256 ? { 'sound-sha256': soundSha256 } : {};

  // WhatsApp butuh stiker bersuara dalam bentuk animasi, termasuk gambar statis
  // (dibungkus sebagai animasi 1 frame dengan ANIM/ANMF).
  if (!isVideo) {
    const inputPath = await writeTemp(input);
    const outputPath = tempPath('webp');

    try {
      await runFfmpeg(
        inputPath,
        outputPath,
        [
          '-t',
          '0.4',
          '-vf',
          'fps=10,scale=512:512:force_original_aspect_ratio=increase,crop=512:512,setsar=1',
          '-c:v',
          'libwebp',
          '-lossless',
          '0',
          '-q:v',
          '70',
          '-loop',
          '0',
          '-an',
          '-pix_fmt',
          'yuva420p'
        ],
        'webp',
        ['-loop', '1']
      );

      const raw = await fs.readFile(outputPath);
      return {
        buffer: await addStickerExif(raw, packName, packAuthor, emojis, extraMeta),
        size: 512,
        animated: true
      };
    } finally {
      await removeFiles(inputPath, outputPath);
    }
  }

  const inputPath = await writeTemp(input);
  const outputPath = tempPath('webp');

  try {
    for (const [size, quality, fps] of SOUND_WEBP_LADDER) {
      await runFfmpeg(
        inputPath,
        outputPath,
        [
          '-t',
          String(maxSeconds),
          '-vf',
          `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size},setsar=1`,
          '-c:v',
          'libwebp',
          '-lossless',
          '0',
          '-q:v',
          String(quality),
          '-loop',
          '0',
          '-an',
          '-vsync',
          '0',
          '-pix_fmt',
          'yuva420p'
        ],
        'webp'
      );

      const raw = await fs.readFile(outputPath);
      const stamped = await addStickerExif(raw, packName, packAuthor, emojis, extraMeta);
      if (stamped.length <= maxBytes) {
        return { buffer: stamped, size, animated: true };
      }
    }

    throw new Error('Stiker animasi melebihi batas ukuran 1 MB WhatsApp');
  } finally {
    await removeFiles(inputPath, outputPath);
  }
}

/**
 * Audio stiker bersuara: Ogg Opus mono 32 kbps lewat dua tahap
 * (stereo 64k -> mono 32k) agar bisa diputar di aplikasi WhatsApp mobile.
 * @param {Buffer} input
 * @param {{ maxSeconds?: number }} options
 */
export async function createStickerAudioBuffer(input, options = {}) {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer audio kosong');
  }

  const { maxSeconds = MAX_SOUND_SECONDS } = options;
  const inputPath = await writeTemp(input);
  const firstPath = tempPath('ogg');
  const outputPath = tempPath('ogg');

  try {
    await runFfmpeg(
      inputPath,
      firstPath,
      ['-vn', '-map', '0:a:0', '-t', String(maxSeconds), '-c:a', 'libopus', '-b:a', '64k'],
      'ogg'
    );

    await runFfmpeg(
      firstPath,
      outputPath,
      ['-ac', '1', '-c:a', 'libopus', '-b:a', '32k'],
      'ogg'
    );

    return await fs.readFile(outputPath);
  } finally {
    await removeFiles(inputPath, firstPath, outputPath);
  }
}

/** SHA-256 (base64) audio Ogg/Opus untuk metadata EXIF `sound-sha256`. */
export function computeSoundSha256(audioBuffer) {
  return crypto.createHash('sha256').update(audioBuffer).digest('base64');
}

/* ------------------------------------------------------------------ */
/* Audio / Voice Note                                                 */
/* ------------------------------------------------------------------ */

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
    await removeFiles(inputPath);
  }
}

/** Konversi audio/video apa pun menjadi Voice Note OGG Opus (PTT). */
export async function createVoiceNoteBuffer(input) {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Buffer audio kosong');
  }

  const inputPath = await writeTemp(input);
  const outputPath = tempPath('ogg');

  try {
    await runFfmpeg(
      inputPath,
      outputPath,
      [
        '-vn',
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
      ],
      'ogg'
    );

    return await fs.readFile(outputPath);
  } finally {
    await removeFiles(inputPath, outputPath);
  }
}

/* ------------------------------------------------------------------ */
/* Text-to-Speech                                                     */
/* ------------------------------------------------------------------ */

function splitTtsText(text, max = TTS_CHUNK_SIZE) {
  const sentences = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/);
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    const pieces = sentence.length > max ? sentence.split(' ') : [sentence];
    for (const piece of pieces) {
      const candidate = current ? `${current} ${piece}` : piece;
      if (candidate.length > max && current) {
        chunks.push(current);
        current = piece;
      } else {
        current = candidate;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

async function fetchTtsChunk(text, lang) {
  const endpoints = [
    { url: 'https://translate.google.com/translate_tts', client: 'tw-ob' },
    { url: 'https://translate.googleapis.com/translate_tts', client: 'gtx' }
  ];

  let lastError = null;

  for (const endpoint of endpoints) {
    try {
      const response = await axios.get(endpoint.url, {
        params: {
          ie: 'UTF-8',
          q: text,
          tl: lang,
          client: endpoint.client,
          ttsspeed: '1'
        },
        headers: {
          'User-Agent': TTS_USER_AGENT,
          Accept: 'audio/mpeg,*/*'
        },
        responseType: 'arraybuffer',
        timeout: 15000,
        maxRedirects: 3,
        validateStatus: (status) => status === 200
      });

      const contentType = String(response.headers?.['content-type'] || '');
      const buffer = Buffer.from(response.data);
      if (!buffer.length || /text\/html/i.test(contentType)) {
        throw new Error('Respons TTS bukan audio');
      }
      return buffer;
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`TTS gagal: ${lastError?.message || 'tidak ada respons'}`);
}

/**
 * Buat audio TTS (MP3) dari teks. Bahasa default Indonesia.
 * @param {string} text
 * @param {{ lang?: string, maxChars?: number }} options
 */
export async function createTTSBuffer(text, options = {}) {
  const { lang = 'id', maxChars = TTS_MAX_CHARS } = options;
  const clean = String(text || '').replace(/\s+/g, ' ').trim();

  if (!clean) throw new Error('Teks untuk TTS kosong');

  const limited = clean.slice(0, maxChars);
  const chunks = splitTtsText(limited);
  const buffers = [];

  for (const chunk of chunks) {
    buffers.push(await fetchTtsChunk(chunk, lang));
  }

  return Buffer.concat(buffers);
}

/* ------------------------------------------------------------------ */
/* Utilitas stiker -> media & meme                                    */
/* ------------------------------------------------------------------ */

export async function isAnimatedSticker(input) {
  try {
    const image = new WebPImage();
    await image.load(input);
    return Boolean(image.hasAnim) || image.frameCount > 1;
  } catch {
    return false;
  }
}

export async function stickerToPng(input) {
  return sharp(input, { animated: false }).png().toBuffer();
}

/**
 * Stiker WebP (termasuk yang sudah diberi EXIF) tidak bisa dibaca langsung
 * oleh ffmpeg, jadi frame diekstrak dulu lewat sharp menjadi PNG berurutan.
 */
export async function stickerToMp4(input) {
  const workDir = path.join(TEMP_DIR, crypto.randomUUID());
  const outputPath = tempPath('mp4');

  try {
    await fs.mkdir(workDir, { recursive: true });

    const metadata = await sharp(input, { animated: true }).metadata();
    const totalFrames = metadata.pages && metadata.pages > 1 ? metadata.pages : 1;
    const delays = Array.isArray(metadata.delay) ? metadata.delay.filter(Number.isFinite) : [];
    const averageDelay = delays.length ? delays.reduce((sum, value) => sum + value, 0) / delays.length : 100;
    const fps = Math.min(50, Math.max(1, Math.round(1000 / (averageDelay || 100))));

    for (let index = 0; index < totalFrames; index += 1) {
      const frame = await sharp(input, { animated: true, page: index, pages: 1 })
        .png()
        .toBuffer();
      await fs.writeFile(path.join(workDir, `frame-${String(index).padStart(4, '0')}.png`), frame);
    }

    await runFfmpeg(
      path.join(workDir, 'frame-%04d.png'),
      outputPath,
      ['-r', String(fps), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an'],
      'mp4'
    );

    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    await removeFiles(outputPath);
  }
}

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, (character) => {
    switch (character) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      default:
        return '&quot;';
    }
  });
}

/** Tambahkan teks atas/bawah ke gambar, hasil berupa PNG. */
export async function renderMeme(input, { top = '', bottom = '' } = {}) {
  const base = sharp(input, { animated: false }).rotate();
  const metadata = await base.metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  const png = await base.png().toBuffer();

  const baseFont = Math.max(18, Math.round(Math.min(width, height) / 9));
  const stroke = Math.max(2, Math.round(baseFont / 12));
  const topText = escapeXml(String(top).slice(0, 90));
  const bottomText = escapeXml(String(bottom).slice(0, 90));

  const texts = [];
  if (topText) {
    texts.push(
      `<text x="50%" y="${baseFont + 10}" font-size="${baseFont}" text-anchor="middle" dominant-baseline="hanging">${topText}</text>`
    );
  }
  if (bottomText) {
    texts.push(
      `<text x="50%" y="${height - 16}" font-size="${baseFont}" text-anchor="middle" dominant-baseline="auto">${bottomText}</text>`
    );
  }

  if (!texts.length) return png;

  const svg = [
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`,
    '<style>text{font-family:Arial,Helvetica,sans-serif;font-weight:bold;fill:#ffffff;stroke:#000000;',
    `stroke-width:${stroke};paint-order:stroke;stroke-linejoin:round;}</style>`,
    ...texts,
    '</svg>'
  ].join('');

  return sharp(png)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .png()
    .toBuffer();
}
