import fs from 'node:fs/promises';
import path from 'node:path';
import * as acorn from 'acorn';
import config from '../../../config.js';
import { stripCodeFences } from '../../core/utils.js';

const OFFICIAL_CATEGORIES = new Set([
  'general',
  'sticker',
  'downloader',
  'ai',
  'group',
  'audio',
  'tools',
  'game',
  'rpg',
  'owner'
]);

const PATH_PATTERN = /^([a-z0-9_-]+)\/([a-z0-9_-]+)\.js$/i;
const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;

function getStringProperty(objectExpression, key) {
  if (objectExpression?.type !== 'ObjectExpression') return null;
  for (const property of objectExpression.properties) {
    if (property.type !== 'Property' || property.computed) continue;
    const propertyKey = property.key?.name ?? property.key?.value;
    if (propertyKey !== key) continue;
    if (property.value?.type === 'Literal' && typeof property.value.value === 'string') {
      return property.value.value;
    }
  }
  return null;
}

export default {
  name: 'addcommand',
  aliases: ['addcmd', 'newcommand'],
  category: 'owner',
  description: 'Menambah/menimpa command lewat reply blok kode JavaScript',
  usage: '<kategori>/<nama>.js (reply kode)',

  permissions: {
    ownerOnly: true,
    groupOnly: false,
    privateOnly: false,
    adminOnly: false,
    botAdminRequired: false,
    premiumOnly: false
  },
  limitCost: 0,
  cooldown: 2,

  async execute({ msg, text, reply, loader, prefix, command }) {
    const usage = [
      '❌ *Penggunaan salah.*',
      '',
      `1. Kirim/reply blok kode JavaScript (ESM) yang memiliki \`export default { ... }\`.`,
      `2. Panggil \`${prefix}${command} kategori/nama.js\``,
      '',
      `Contoh: \`${prefix}${command} tools/hello.js\``
    ].join('\n');

    const sourceMessage = msg.quoted || msg;
    const code = stripCodeFences(sourceMessage.body || '');
    const target = text.trim();

    if (!code || !target) return reply(usage);

    const match = target.match(PATH_PATTERN);
    if (!match) {
      return reply('❌ Format target harus *kategori/nama.js*, contoh: `tools/hello.js`');
    }

    const category = match[1].toLowerCase();
    const filename = `${match[2].toLowerCase()}.js`;

    if (!OFFICIAL_CATEGORIES.has(category)) {
      return reply(
        `❌ Kategori *${category}* tidak valid.\n\nKategori resmi:\n${[...OFFICIAL_CATEGORIES]
          .map((item) => `• ${item}`)
          .join('\n')}`
      );
    }

    let ast;
    try {
      ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    } catch (error) {
      return reply(`❌ *Syntax error:*\n${error.message}`);
    }

    const defaultExport = ast.body.find((node) => node.type === 'ExportDefaultDeclaration');
    if (!defaultExport) {
      return reply('❌ Kode wajib memiliki `export default { ... }`.');
    }

    const declaration = defaultExport.declaration;
    if (declaration?.type !== 'ObjectExpression') {
      return reply('❌ `export default` harus berupa objek literal `{ ... }`.');
    }

    const commandName = getStringProperty(declaration, 'name');
    const declaredCategory = getStringProperty(declaration, 'category');

    if (!commandName || !NAME_PATTERN.test(commandName)) {
      return reply('❌ Properti `name` wajib ada dan valid (huruf kecil, angka, `_`, `-`).');
    }

    if (declaredCategory && declaredCategory !== category) {
      return reply(
        `❌ Properti \`category\` (${declaredCategory}) harus sama dengan folder target (${category}).`
      );
    }

    const filePath = path.join(config.paths.commands, category, filename);
    let backup = null;

    try {
      backup = await fs.readFile(filePath, 'utf8');
    } catch {
      backup = null;
    }

    if (backup !== null) {
      try {
        await fs.writeFile(`${filePath}.bak`, backup, 'utf8');
      } catch {
        // backup di disk opsional; rollback tetap memakai isi di memori
      }
    }

    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, `${code.trimEnd()}\n`, 'utf8');

      const loaded = await loader.loadFile(filePath);
      const verb = backup === null ? 'ditambahkan' : 'diperbarui';

      return reply(
        [
          `✅ Command *${loaded.name}* berhasil ${verb}.`,
          `📁 File: \`${category}/${filename}\``,
          `⚡ Hot-reload aktif, coba sekarang: *${prefix}${loaded.name}*`
        ].join('\n')
      );
    } catch (error) {
      // Rollback jika gagal dimuat
      try {
        if (backup !== null) {
          await fs.writeFile(filePath, backup, 'utf8');
          await loader.loadFile(filePath);
        } else {
          await fs.rm(filePath, { force: true });
        }
      } catch {
        // abaikan error rollback
      }

      return reply(`❌ Gagal memuat command:\n${error.message}`);
    }
  }
};
