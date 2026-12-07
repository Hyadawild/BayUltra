import { fetchJson } from './mediaFetcher.js';

export const LANGUAGES = {
  id: 'Indonesia',
  en: 'Inggris',
  ms: 'Melayu',
  ja: 'Jepang',
  ko: 'Korea',
  zh: 'Mandarin',
  ar: 'Arab',
  es: 'Spanyol',
  fr: 'Prancis',
  de: 'Jerman',
  ru: 'Rusia',
  pt: 'Portugis',
  hi: 'Hindi',
  th: 'Thailand',
  vi: 'Vietnam',
  tr: 'Turki',
  it: 'Italia',
  nl: 'Belanda'
};

const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const CHUNK_SIZE = 450;

/** Tebak bahasa sumber dari aksara dan kata umum. */
export function detectSource(text) {
  const value = String(text || '');

  if (/[\u3040-\u30ff]/.test(value)) return 'ja';
  if (/[\uac00-\ud7af]/.test(value)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(value)) return 'zh';
  if (/[\u0600-\u06ff]/.test(value)) return 'ar';
  if (/[\u0400-\u04ff]/.test(value)) return 'ru';
  if (/[\u0900-\u097f]/.test(value)) return 'hi';
  if (/[\u0e00-\u0e7f]/.test(value)) return 'th';

  const padded = ` ${value.toLowerCase()} `;
  const indonesian = [
    ' yang ',
    ' dan ',
    ' di ',
    ' ke ',
    ' dari ',
    ' ini ',
    ' itu ',
    ' saya ',
    ' aku ',
    ' kamu ',
    ' anda ',
    ' kami ',
    ' kita ',
    ' mereka ',
    ' dia ',
    ' tidak ',
    ' bukan ',
    ' untuk ',
    ' dengan ',
    ' adalah ',
    ' apa ',
    ' bagaimana ',
    ' sudah ',
    ' belum ',
    ' bisa ',
    ' mau ',
    ' ingin ',
    ' juga ',
    ' karena ',
    ' tapi ',
    ' atau ',
    ' sangat ',
    ' sekali ',
    ' halo ',
    ' hai ',
    ' selamat ',
    ' terima ',
    ' kasih ',
    ' pagi ',
    ' siang ',
    ' malam ',
    ' nama ',
    ' dunia ',
    ' rumah ',
    ' sekolah ',
    ' makanan ',
    ' minuman ',
    ' uang ',
    ' waktu ',
    ' orang ',
    ' teman ',
    ' keluarga ',
    ' kerja ',
    ' belajar ',
    ' buku '
  ];

  if (indonesian.some((word) => padded.includes(word))) return 'id';
  return 'en';
}

function decodeHtml(text) {
  return String(text)
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&nbsp;', ' ');
}

function chunkText(text, max = CHUNK_SIZE) {
  const words = String(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const chunks = [];
  let current = '';

  for (const word of words) {
    if (word.length > max) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let index = 0; index < word.length; index += max) {
        chunks.push(word.slice(index, index + max));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > max && current) {
      chunks.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) chunks.push(current);
  return chunks.length ? chunks : [''];
}

async function googleChunk(text, target) {
  const url = `${GOOGLE_ENDPOINT}?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
  const data = await fetchJson(url, { timeout: 8_000 });

  if (!Array.isArray(data?.[0])) throw new Error('Format respons Google Translate tidak dikenal');
  const translated = data[0].map((part) => part?.[0] || '').join('').trim();
  if (!translated) throw new Error('Google Translate mengembalikan hasil kosong');
  return translated;
}

async function myMemoryChunk(text, source, target) {
  const url = `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${source}|${target}`)}`;
  const data = await fetchJson(url);

  const translated = data?.responseData?.translatedText;
  if (!translated || Number(data?.responseStatus) >= 400 || /MYMEMORY WARNING/i.test(translated)) {
    throw new Error(translated || 'MyMemory gagal menerjemahkan teks');
  }

  return decodeHtml(translated).trim();
}

/**
 * Terjemahkan teks. Google Translate dicoba dulu; jika diblokir/dibatasi,
 * fallback ke MyMemory dengan deteksi bahasa sumber sederhana.
 */
export async function translateText(text, targetLang = 'id') {
  const value = String(text || '').trim();
  if (!value) throw new Error('Teks kosong');

  const target = String(targetLang || 'id').toLowerCase();
  if (!LANGUAGES[target]) throw new Error(`Bahasa target tidak didukung: ${target}`);

  const source = detectSource(value);
  if (source === target) {
    return { text: value, source, target, sameLanguage: true };
  }

  const chunks = chunkText(value);
  const translatedParts = [];

  for (const chunk of chunks) {
    let translated;
    try {
      translated = await googleChunk(chunk, target);
    } catch {
      translated = await myMemoryChunk(chunk, source, target);
    }
    translatedParts.push(translated);
  }

  return {
    text: translatedParts.join(' ').replace(/\s+/g, ' ').trim(),
    source,
    target,
    sameLanguage: false
  };
}
