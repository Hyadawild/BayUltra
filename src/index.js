import fs from 'node:fs';
import config from '../config.js';
import { db } from './core/database.js';
import { loader } from './core/loader.js';
import logger from './core/logger.js';
import { startSocket, stopSocket } from './core/socket.js';

const banner = `
==========================================
   ${config.botName} - WhatsApp Bot (ESM)
==========================================
`;

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`\n[index] ${signal} diterima, mematikan bot...`);
  const forceExit = setTimeout(() => process.exit(0), 8000);
  forceExit.unref();

  try {
    await stopSocket();
  } catch (error) {
    logger.warn({ err: error }, '[index] stopSocket error');
  }

  try {
    await loader.close();
  } catch (error) {
    logger.warn({ err: error }, '[index] loader.close error');
  }

  db.flush();
  console.log('[index] Database tersimpan. Bye!');
  process.exit(0);
}

async function main() {
  for (const dir of [config.paths.data, config.paths.temp, config.paths.auth]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  await db.init();
  const result = await loader.loadAll();
  loader.watch();

  console.log(banner);
  console.log(`[index] Command dimuat: ${result.loaded} (gagal: ${result.failed})`);
  console.log(`[index] Owner: ${config.owners.length ? config.owners.join(', ') : '(belum diisi di .env)'}`);
  console.log(`[index] Prefix default: ${db.settings.prefixes.join(' ')} | Mode: ${db.settings.publicMode ? 'public' : 'self'}`);
  console.log('[index] Menghubungkan ke WhatsApp...\n');

  if (!config.owners.length) {
    console.warn('[index] ⚠️  OWNER_NUMBERS belum diisi. Perintah owner tidak bisa dipakai.\n');
  }

  await startSocket();
}

main().catch((error) => {
  logger.error({ err: error }, '[index] gagal menjalankan bot');
  console.error('[index] Fatal:', error?.stack || error);
  db.flush();
  process.exit(1);
});

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('uncaughtException', (error) => {
  logger.error({ err: error }, '[index] uncaughtException');
  console.error('[index] uncaughtException:', error?.stack || error);
  db.flush();
});

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, '[index] unhandledRejection');
  console.error('[index] unhandledRejection:', reason?.stack || reason);
});
