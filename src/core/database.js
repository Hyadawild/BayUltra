import fs from 'node:fs';
import path from 'node:path';
import config from '../../config.js';
import logger from './logger.js';
import { todayInTz } from './utils.js';

const SAVE_DEBOUNCE_MS = 3000;

const createDefaultUser = () => ({
  name: 'User',
  exp: 0,
  level: 1,
  money: 1000,
  limit: config.limitDefault,
  premium: false,
  banned: false,
  lastDaily: 0,
  lastMining: 0,
  inventory: {
    iron: 0,
    gold: 0,
    diamond: 0,
    potion: 1
  },
  registeredAt: Date.now()
});

const createDefaultGroup = () => ({
  welcome: true,
  goodbye: true,
  welcomeText: 'Selamat datang @user di grup @subject!',
  goodbyeText: 'Selamat tinggal @user.',
  antilink: false,
  mute: false
});

const createDefaultSettings = () => ({
  prefixes: [...new Set([...config.defaultPrefix])],
  noPrefix: false,
  publicMode: config.publicModeDefault,
  lastResetDate: todayInTz(config.timezone)
});

/**
 * Database JSON sederhana:
 * - seluruh data dimuat ke memori saat init
 * - penulisan dilakukan debounce + atomic (tmp -> rename)
 */
export class Database {
  constructor(filePath = config.paths.db) {
    this.filePath = filePath;
    this.data = {
      settings: createDefaultSettings(),
      users: {},
      groups: {}
    };
    this.dirty = false;
    this.timer = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return this;

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

    if (fs.existsSync(this.filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        this.data = this.normalize(parsed);
      } catch (error) {
        const backup = `${this.filePath}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(this.filePath, backup);
        } catch {
          // biarkan; file akan ditimpa saat flush
        }
        logger.error({ err: error }, `db.json rusak, backup dibuat di ${backup}`);
        this.data = this.normalize({});
      }
    } else {
      this.data = this.normalize({});
    }

    this.initialized = true;
    this.checkDailyReset();
    this.dirty = true;
    this.flush();
    return this;
  }

  normalize(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const settings = { ...createDefaultSettings(), ...(data.settings || {}) };

    if (!Array.isArray(settings.prefixes) || settings.prefixes.length === 0) {
      settings.prefixes = createDefaultSettings().prefixes;
    }
    settings.prefixes = [...new Set(settings.prefixes.map((prefix) => String(prefix)).filter(Boolean))];
    settings.noPrefix = Boolean(settings.noPrefix);
    settings.publicMode = Boolean(settings.publicMode);

    return {
      settings,
      users: { ...(data.users || {}) },
      groups: { ...(data.groups || {}) }
    };
  }

  get settings() {
    return this.data.settings;
  }

  get users() {
    return this.data.users;
  }

  get groups() {
    return this.data.groups;
  }

  /** Pastikan user terdaftar, sekaligus migrasi field yang belum ada. */
  ensureUser(jid, name) {
    if (!jid) return createDefaultUser();

    this.checkDailyReset();

    let user = this.data.users[jid];
    if (!user) {
      user = createDefaultUser();
      this.data.users[jid] = user;
      this.markDirty();
    } else {
      let changed = false;
      const defaults = createDefaultUser();
      for (const [key, value] of Object.entries(defaults)) {
        if (user[key] === undefined) {
          user[key] = value;
          changed = true;
        }
      }
      if (!user.inventory || typeof user.inventory !== 'object' || Array.isArray(user.inventory)) {
        user.inventory = { ...defaults.inventory };
        changed = true;
      } else {
        for (const [key, value] of Object.entries(defaults.inventory)) {
          if (user.inventory[key] === undefined) {
            user.inventory[key] = value;
            changed = true;
          }
        }
      }
      if (changed) this.markDirty();
    }

    const cleanName = String(name || '').trim().slice(0, 64);
    if (cleanName && user.name !== cleanName) {
      user.name = cleanName;
      this.markDirty();
    }

    return user;
  }

  /** Pastikan grup terdaftar. */
  ensureGroup(jid) {
    if (!jid) return createDefaultGroup();

    let group = this.data.groups[jid];
    if (!group) {
      group = createDefaultGroup();
      this.data.groups[jid] = group;
      this.markDirty();
    } else {
      let changed = false;
      const defaults = createDefaultGroup();
      for (const [key, value] of Object.entries(defaults)) {
        if (group[key] === undefined) {
          group[key] = value;
          changed = true;
        }
      }
      if (changed) this.markDirty();
    }
    return group;
  }

  /** Reset limit seluruh user jika tanggal (zona waktu bot) berubah. */
  checkDailyReset() {
    const today = todayInTz(config.timezone);
    if (this.settings.lastResetDate === today) return;

    this.settings.lastResetDate = today;
    for (const user of Object.values(this.data.users)) {
      user.limit = config.limitDefault;
    }
    this.markDirty();
    logger.info(`[db] Limit harian direset untuk ${today}`);
  }

  markDirty() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, SAVE_DEBOUNCE_MS);
  }

  /** Tulis data ke disk secara atomic. */
  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty) return;

    const payload = JSON.stringify(this.data, null, 2);
    const tmpPath = `${this.filePath}.tmp`;

    try {
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, this.filePath);
      this.dirty = false;
    } catch (error) {
      logger.error({ err: error }, '[db] gagal menyimpan database');
      try {
        fs.writeFileSync(this.filePath, payload, 'utf8');
        this.dirty = false;
      } catch (fallbackError) {
        logger.error({ err: fallbackError }, '[db] fallback save juga gagal');
      }
    }
  }

  stats() {
    return {
      users: Object.keys(this.data.users).length,
      groups: Object.keys(this.data.groups).length,
      prefix: this.settings.noPrefix ? 'noprefix' : this.settings.prefixes.join(' '),
      publicMode: this.settings.publicMode,
      lastResetDate: this.settings.lastResetDate
    };
  }
}

export const db = new Database();
export default db;
