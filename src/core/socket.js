import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidNewsletter,
  isJidStatusBroadcast,
  jidNormalizedUser,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import NodeCache from '@cacheable/node-cache';
import readline from 'node:readline/promises';
import qrcode from 'qrcode-terminal';
import config, { normalizePhone } from '../../config.js';
import { db } from './database.js';
import { loader } from './loader.js';
import logger from './logger.js';
import { createRouter } from './router.js';
import { jidToNumber } from './utils.js';

const GROUP_CACHE_TTL_MS = 5 * 60 * 1000;
const RECENT_MESSAGES_MAX = 500;

const msgRetryCounterCache = new NodeCache();
const groupCache = new Map();
const recentMessages = new Map();

let activeSock = null;
let starting = false;
let stopping = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let pairingRequested = false;
let pairingFailed = false;

function rememberMessage(key, message) {
  if (!key?.id) return;
  recentMessages.set(key.id, message);
  while (recentMessages.size > RECENT_MESSAGES_MAX) {
    const oldest = recentMessages.keys().next().value;
    recentMessages.delete(oldest);
  }
}

async function promptPhoneNumber() {
  if (!process.stdin.isTTY) return '';
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question('Masukkan nomor WhatsApp bot (contoh 6281234567890): ');
    return normalizePhone(answer);
  } finally {
    rl.close();
  }
}

function printQr(qr) {
  console.log('\n[socket] Scan QR berikut dengan WhatsApp (Perangkat Tertaut):\n');
  qrcode.generate(qr, { small: true });
}

function scheduleReconnect(delayMs, reason) {
  if (stopping) return;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectAttempts += 1;
  console.log(`[socket] Reconnect dalam ${Math.round(delayMs / 1000)}s (${reason})`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startSocket().catch((error) => {
      logger.error({ err: error }, '[socket] reconnect gagal');
      scheduleReconnect(Math.min(30_000, 2 ** reconnectAttempts * 1000), 'retry');
    });
  }, delayMs);
}

/**
 * Membuat koneksi WhatsApp baru (pairing code / QR), mendaftarkan event,
 * dan mengembalikan socket aktif.
 */
export async function startSocket() {
  if (starting || stopping) return activeSock;
  starting = true;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(config.paths.auth);

    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch (error) {
      logger.warn({ err: error }, '[socket] gagal mengambil versi WA terbaru, memakai default');
    }

    let pairingPhone = config.pairingNumber;
    if (!state.creds.registered && !config.useQr && !pairingPhone) {
      pairingPhone = await promptPhoneNumber();
      if (!pairingPhone) {
        console.log('[socket] Nomor pairing kosong -> fallback ke QR Code.');
      }
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      logger,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, logger)
      },
      msgRetryCounterCache,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      shouldIgnoreJid: (jid) => isJidNewsletter(jid) || isJidStatusBroadcast(jid),
      getMessage: async (key) => recentMessages.get(key?.id)
    });

    activeSock = sock;

    const getGroupMetadata = async (jid, force = false) => {
      const cached = groupCache.get(jid);
      if (!force && cached && cached.expires > Date.now()) return cached.data;
      const data = await sock.groupMetadata(jid);
      groupCache.set(jid, { data, expires: Date.now() + GROUP_CACHE_TTL_MS });
      return data;
    };

    const router = createRouter({ sock, loader, db, getGroupMetadata });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        const canPair =
          !config.useQr && !pairingFailed && Boolean(pairingPhone) && !sock.authState.creds.registered;

        if (canPair && !pairingRequested) {
          pairingRequested = true;
          try {
            const code = await sock.requestPairingCode(pairingPhone);
            console.log('\n========================================');
            console.log(`  PAIRING CODE : ${code}`);
            console.log('  Buka WhatsApp > Perangkat Tertaut >');
            console.log('  Tautkan dengan nomor telepon.');
            console.log('========================================\n');
          } catch (error) {
            pairingRequested = false;
            pairingFailed = true;
            logger.error({ err: error }, '[socket] gagal meminta pairing code');
            console.error(`[socket] Pairing code gagal: ${error?.message || error}`);
            printQr(qr);
          }
        } else if (!canPair && !pairingRequested) {
          printQr(qr);
        }
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        pairingRequested = false;
        const botJid = sock.user?.id ? jidNormalizedUser(sock.user.id) : 'unknown';
        console.log(`[socket] ✅ Terhubung sebagai ${jidToNumber(botJid)} (${sock.user?.name || config.botName})`);
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'unknown';

        if (stopping) return;

        if (statusCode === DisconnectReason.loggedOut) {
          console.error('[socket] ❌ Sesi logout. Hapus folder auth_session/ lalu pairing ulang.');
          db.flush();
          process.exit(0);
        }

        if (statusCode === DisconnectReason.connectionReplaced) {
          console.error('[socket] ❌ Koneksi digantikan sesi lain. Bot berhenti.');
          db.flush();
          process.exit(0);
        }

        if (statusCode === DisconnectReason.restartRequired) {
          scheduleReconnect(1000, 'restart required');
          return;
        }

        const delay = Math.min(30_000, 2 ** Math.min(reconnectAttempts, 5) * 1000);
        scheduleReconnect(delay, `status ${statusCode ?? 'n/a'}: ${reason}`);
      }
    });

    sock.ev.on('messages.upsert', async (event) => {
      if (event?.type !== 'notify' || event?.requestId) return;
      for (const raw of event.messages || []) {
        if (!raw?.message) continue;
        rememberMessage(raw.key, raw.message);
        try {
          await router.handle(raw);
        } catch (error) {
          logger.error({ err: error }, '[socket] router error');
        }
      }
    });

    sock.ev.on('group-participants.update', async (event) => {
      groupCache.delete(event?.id);
      try {
        await handleParticipantsUpdate(sock, event, getGroupMetadata);
      } catch (error) {
        logger.error({ err: error }, '[socket] gagal memproses group-participants.update');
      }
    });

    const invalidateGroups = (events) => {
      for (const item of events || []) {
        if (item?.id) groupCache.delete(item.id);
      }
    };
    sock.ev.on('groups.update', invalidateGroups);
    sock.ev.on('groups.upsert', invalidateGroups);

    return sock;
  } finally {
    starting = false;
  }
}

async function handleParticipantsUpdate(sock, event, getGroupMetadata) {
  const { id, participants = [], action } = event || {};
  if (!id || !participants.length) return;
  if (action !== 'add' && action !== 'remove') return;

  const group = db.ensureGroup(id);
  const isAdd = action === 'add';
  if (isAdd ? !group.welcome : !group.goodbye) return;

  const metadata = await getGroupMetadata(id, true).catch(() => null);
  if (!metadata) return;

  const subject = metadata.subject || 'grup';
  const botId = sock.user?.id ? jidNormalizedUser(sock.user.id) : null;

  for (const participant of participants) {
    const jid = jidNormalizedUser(participant);
    if (botId && jid === botId) continue;

    const template = isAdd ? group.welcomeText : group.goodbyeText;
    const text = String(template || '')
      .replaceAll('@user', `@${jidToNumber(jid)}`)
      .replaceAll('@subject', subject);

    await sock
      .sendMessage(id, { text, mentions: [jid] })
      .catch((error) => logger.warn({ err: error?.message }, '[socket] gagal kirim welcome/goodbye'));
  }
}

/** Tutup koneksi dengan rapi. */
export async function stopSocket() {
  stopping = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const sock = activeSock;
  activeSock = null;
  if (!sock) return;
  try {
    await sock.end(undefined);
  } catch (error) {
    logger.warn({ err: error }, '[socket] gagal menutup socket');
  }
}

export const getSocket = () => activeSock;
