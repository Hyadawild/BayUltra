import pino from 'pino';
import config from '../../config.js';

/**
 * Logger bersama untuk Baileys dan modul internal.
 * Level diatur lewat LOG_LEVEL di .env.
 */
export const logger = pino({
  level: config.logLevel,
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime
});

export default logger;
