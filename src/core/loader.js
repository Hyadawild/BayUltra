import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import chokidar from 'chokidar';
import * as acorn from 'acorn';
import config from '../../config.js';
import logger from './logger.js';

const PERMISSION_KEYS = [
  'ownerOnly',
  'groupOnly',
  'privateOnly',
  'adminOnly',
  'botAdminRequired',
  'premiumOnly'
];

const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const DEBOUNCE_MS = 200;

async function walk(dir) {
  const files = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Pemindai + hot-reloader modul command di src/commands/<kategori>/<nama>.js
 */
export class CommandLoader {
  constructor(dir = config.paths.commands) {
    this.dir = dir;
    this.commands = new Map();
    this.aliases = new Map();
    this.files = new Map();
    this.watcher = null;
    this.timers = new Map();
  }

  async loadAll() {
    const files = await walk(this.dir);
    const results = { loaded: 0, failed: 0 };

    for (const file of files) {
      try {
        await this.loadFile(file);
        results.loaded += 1;
      } catch (error) {
        results.failed += 1;
        logger.error({ err: error }, `[loader] gagal memuat ${file}`);
        console.error(`[loader] GAGAL: ${path.relative(config.paths.root, file)} -> ${error.message}`);
      }
    }

    return results;
  }

  async loadFile(file) {
    const absolute = path.resolve(file);
    const source = await fs.readFile(absolute, 'utf8');

    try {
      acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
    } catch (error) {
      throw new Error(`Syntax error: ${error.message}`);
    }

    const moduleUrl = `${pathToFileURL(absolute).href}?update=${Date.now()}`;
    const imported = await import(moduleUrl);
    const command = imported?.default;

    if (!command || typeof command !== 'object') {
      throw new Error('Module harus mengekspor default berupa objek command');
    }

    const category = path.basename(path.dirname(absolute));
    const normalized = this.validate(command, absolute, category);
    this.register(absolute, normalized);
    return normalized;
  }

  validate(command, file, category) {
    const name = String(command.name || '').trim().toLowerCase();
    if (!NAME_PATTERN.test(name)) {
      throw new Error(`Properti "name" tidak valid: "${command.name}"`);
    }
    if (typeof command.execute !== 'function') {
      throw new Error(`Command "${name}" tidak memiliki fungsi execute()`);
    }

    const aliases = Array.isArray(command.aliases)
      ? command.aliases
          .map((alias) => String(alias).trim().toLowerCase())
          .filter((alias) => NAME_PATTERN.test(alias) && alias !== name)
      : [];

    const permissions = {};
    for (const key of PERMISSION_KEYS) {
      permissions[key] = Boolean(command.permissions?.[key]);
    }

    return {
      ...command,
      name,
      aliases: [...new Set(aliases)],
      category,
      description: String(command.description || '').trim() || 'Tanpa deskripsi',
      usage: String(command.usage || '').trim(),
      permissions,
      limitCost: Number.isFinite(Number(command.limitCost)) ? Math.max(0, Number(command.limitCost)) : 0,
      cooldown: Number.isFinite(Number(command.cooldown)) ? Math.max(0, Number(command.cooldown)) : 3,
      execute: command.execute,
      onMessage: typeof command.onMessage === 'function' ? command.onMessage : undefined,
      __file: file
    };
  }

  register(file, command) {
    this.unloadFile(file, { silent: true });

    const existing = this.commands.get(command.name);
    if (existing && existing.__file !== file) {
      throw new Error(
        `Nama command "${command.name}" sudah dipakai oleh ${path.relative(config.paths.root, existing.__file)}`
      );
    }

    this.commands.set(command.name, command);
    this.files.set(file, command.name);

    for (const alias of command.aliases) {
      const owner = this.aliases.get(alias);
      if (owner && owner !== command.name) {
        logger.warn(`[loader] alias "${alias}" milik "${owner}", dilewati untuk "${command.name}"`);
        continue;
      }
      this.aliases.set(alias, command.name);
    }
  }

  unloadFile(file, { silent = false } = {}) {
    const absolute = path.resolve(file);
    const name = this.files.get(absolute);
    if (!name) return false;

    this.files.delete(absolute);
    this.commands.delete(name);
    for (const [alias, target] of this.aliases) {
      if (target === name) this.aliases.delete(alias);
    }

    if (!silent) console.log(`[loader] unload: ${name}`);
    return true;
  }

  resolve(token) {
    const key = String(token || '').trim().toLowerCase();
    if (!key) return null;
    if (this.commands.has(key)) return this.commands.get(key);
    const target = this.aliases.get(key);
    return target ? this.commands.get(target) || null : null;
  }

  get(name) {
    return this.commands.get(String(name || '').toLowerCase()) || null;
  }

  list() {
    return [...this.commands.values()];
  }

  byCategory() {
    const grouped = new Map();
    for (const command of this.list()) {
      if (!grouped.has(command.category)) grouped.set(command.category, []);
      grouped.get(command.category).push(command);
    }
    for (const commands of grouped.values()) {
      commands.sort((a, b) => a.name.localeCompare(b.name));
    }
    return grouped;
  }

  categories() {
    return [...this.byCategory().keys()];
  }

  watch() {
    if (this.watcher) return this.watcher;

    this.watcher = chokidar.watch(this.dir, {
      ignoreInitial: true,
      depth: 4,
      ignored: (target) => {
        const base = path.basename(target);
        return base.startsWith('_') || base.startsWith('.') || target.includes(`${path.sep}node_modules${path.sep}`);
      }
    });

    this.watcher.on('add', (file) => this.queue(file, 'add'));
    this.watcher.on('change', (file) => this.queue(file, 'change'));
    this.watcher.on('unlink', (file) => this.queue(file, 'unlink'));

    console.log('[loader] Hot-reload aktif (chokidar)');
    return this.watcher;
  }

  queue(file, event) {
    if (!file.endsWith('.js')) return;

    clearTimeout(this.timers.get(file));
    this.timers.set(
      file,
      setTimeout(async () => {
        this.timers.delete(file);
        try {
          if (event === 'unlink') {
            this.unloadFile(file);
            return;
          }
          const command = await this.loadFile(file);
          console.log(`[loader] ${event}: ${command.name}`);
        } catch (error) {
          logger.error({ err: error }, `[loader] gagal ${event} ${file}`);
          console.error(`[loader] GAGAL ${event}: ${path.basename(file)} -> ${error.message}`);
        }
      }, DEBOUNCE_MS)
    );
  }

  async close() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }
}

export const loader = new CommandLoader();
export default loader;
