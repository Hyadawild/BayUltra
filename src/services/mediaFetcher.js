import axios from 'axios';

const DEFAULT_TIMEOUT = 20_000;
const MAX_BYTES = 100 * 1024 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /\.local$/i,
  /^f[cd][0-9a-f]{2}:/i,
  /^fe[89ab][0-9a-f]:/i
];

const http = axios.create({
  timeout: DEFAULT_TIMEOUT,
  maxContentLength: MAX_BYTES,
  maxBodyLength: MAX_BYTES,
  headers: {
    'user-agent': USER_AGENT,
    accept: 'application/json,text/plain,*/*'
  }
});

function describeError(error, context) {
  const status = error?.response?.status;
  const data = error?.response?.data;
  let detail = '';

  if (typeof data === 'string') detail = data.slice(0, 200);
  else if (data && typeof data === 'object') {
    detail = data.message || data.error || JSON.stringify(data).slice(0, 200);
  }

  const message = [context, status ? `HTTP ${status}` : '', detail || error?.message || 'gagal']
    .filter(Boolean)
    .join(' - ');

  const wrapped = new Error(message);
  wrapped.cause = error;
  return wrapped;
}

/** Apakah string berupa URL http/https yang valid. */
export function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Validasi URL http/https. */
export function assertHttpUrl(value) {
  if (!isHttpUrl(value)) throw new Error('URL tidak valid (harus http/https)');
  return new URL(String(value));
}

/** Tolak host lokal/private agar bot tidak bisa dijadikan proxy ke jaringan internal. */
export function assertPublicUrl(value) {
  const url = assertHttpUrl(value);
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(url.hostname))) {
    throw new Error('URL privat/localhost tidak diizinkan');
  }
  return url;
}

/** Batasi URL ke domain tertentu (termasuk subdomain). */
export function assertAllowedHost(value, allowedDomains) {
  const url = assertPublicUrl(value);
  const host = url.hostname.toLowerCase();
  const allowed = (allowedDomains || []).some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
  if (!allowed) throw new Error(`Domain tidak didukung: ${host}`);
  return url;
}

/** Ambil JSON dari URL. */
export async function fetchJson(url, options = {}) {
  try {
    const response = await http.get(url, { ...options, responseType: 'json' });
    return response.data;
  } catch (error) {
    throw describeError(error, 'Gagal mengambil data');
  }
}

/** Kirim JSON dan ambil respons JSON. */
export async function postJson(url, body, options = {}) {
  try {
    const response = await http.post(url, body, { ...options, responseType: 'json' });
    return response.data;
  } catch (error) {
    throw describeError(error, 'Gagal mengirim data');
  }
}

/** Ambil teks biasa dari URL. */
export async function fetchText(url, options = {}) {
  try {
    const response = await http.get(url, {
      ...options,
      responseType: 'text',
      transformResponse: [(data) => data]
    });
    return String(response.data);
  } catch (error) {
    throw describeError(error, 'Gagal mengambil teks');
  }
}

/** Unduh isi URL menjadi Buffer dengan batas ukuran. */
export async function fetchBuffer(url, options = {}) {
  const maxBytes = Math.max(1, Number(options.maxBytes) || MAX_BYTES);

  try {
    const response = await http.get(url, {
      ...options,
      responseType: 'arraybuffer',
      maxContentLength: maxBytes
    });
    const buffer = Buffer.from(response.data);

    if (!buffer.length) throw new Error('Respons kosong');
    if (buffer.length > maxBytes) throw new Error('Ukuran file melebihi batas');

    return buffer;
  } catch (error) {
    if (error?.message === 'Respons kosong' || error?.message === 'Ukuran file melebihi batas') {
      throw error;
    }
    throw describeError(error, 'Gagal mengunduh file');
  }
}

/** Selesaikan URL relatif terhadap base. */
export function resolveUrl(base, value) {
  try {
    return new URL(String(value), base).toString();
  } catch {
    return String(value || '');
  }
}

/** Deteksi MIME dari magic bytes. */
export function sniffMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return 'application/octet-stream';
  const head = buffer.subarray(0, 12);

  if (head[0] === 0x89 && head.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (head.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif';
  if (head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  if (head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WAVE') {
    return 'audio/wav';
  }
  if (head.subarray(0, 4).toString('latin1') === 'OggS') return 'audio/ogg';
  if (head.subarray(0, 4).toString('latin1') === 'fLaC') return 'audio/flac';
  if (head.subarray(0, 3).toString('latin1') === 'ID3') return 'audio/mpeg';
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return 'audio/mpeg';
  if (head.subarray(4, 8).toString('latin1') === 'ftyp') return 'video/mp4';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm';
  if (head.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (head.subarray(0, 4).toString('latin1') === 'PK\x03\x04') return 'application/zip';
  if (head.subarray(0, 4).toString('latin1') === 'Rar!') return 'application/vnd.rar';

  return 'application/octet-stream';
}

/** Ekstensi file yang cocok untuk MIME. */
export function extensionForMime(mime) {
  const map = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'audio/wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/flac': 'flac',
    'audio/mpeg': 'mp3',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'application/pdf': 'pdf',
    'application/zip': 'zip',
    'application/vnd.rar': 'rar'
  };
  return map[mime] || 'bin';
}

/** Unggah file ke catbox.moe (tanpa API key) dan kembalikan URL publik. */
export async function uploadToCatbox(buffer, filename = 'file.bin', mimeType = 'application/octet-stream') {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('File kosong');

  const form = new FormData();
  form.append('reqtype', 'fileupload');
  form.append('fileToUpload', new Blob([buffer], { type: mimeType }), filename);

  let response;
  try {
    response = await fetch('https://catbox.moe/user/api.php', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120_000)
    });
  } catch (error) {
    throw new Error(`Gagal mengunggah ke catbox: ${error.message}`);
  }

  const text = (await response.text()).trim();
  if (!response.ok || !/^https?:\/\//i.test(text)) {
    throw new Error(`Catbox menolak unggahan: ${text.slice(0, 200) || response.status}`);
  }

  return text;
}
