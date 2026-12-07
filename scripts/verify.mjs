import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as acorn from 'acorn';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const commandsDir = path.join(root, 'src', 'commands');

const errors = [];
let parsed = 0;
let imported = 0;

async function walk(dir) {
  const files = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(fullPath)));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files;
}

const relative = (file) => path.relative(root, file).replaceAll('\\', '/');

async function checkSyntax(files) {
  for (const file of files) {
    const source = await fs.readFile(file, 'utf8');
    try {
      acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
      parsed += 1;
    } catch (error) {
      errors.push(`${relative(file)}: syntax error -> ${error.message}`);
    }
  }
}

async function checkImports(files) {
  for (const file of files) {
    try {
      await import(`${pathToFileURL(file).href}?verify=${Date.now()}`);
      imported += 1;
    } catch (error) {
      errors.push(`${relative(file)}: import gagal -> ${error.message}`);
    }
  }
}

async function checkCommands() {
  const files = (await walk(commandsDir)).filter((file) => file.endsWith('.js') && !path.basename(file).startsWith('_'));
  const names = new Map();

  for (const file of files) {
    const folder = path.basename(path.dirname(file));
    let module;
    try {
      module = await import(`${pathToFileURL(file).href}?verify=${Date.now()}`);
    } catch (error) {
      errors.push(`${relative(file)}: import gagal -> ${error.message}`);
      continue;
    }

    const command = module.default;
    const where = relative(file);

    if (!command || typeof command !== 'object') {
      errors.push(`${where}: tidak mengekspor default objek`);
      continue;
    }
    if (typeof command.name !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(command.name)) {
      errors.push(`${where}: properti "name" tidak valid`);
    }
    if (typeof command.execute !== 'function') {
      errors.push(`${where}: "execute" harus berupa function`);
    }
    if (command.category !== folder) {
      errors.push(`${where}: category "${command.category}" != folder "${folder}"`);
    }
    if (command.onMessage !== undefined && typeof command.onMessage !== 'function') {
      errors.push(`${where}: "onMessage" harus berupa function`);
    }
    if (!Array.isArray(command.aliases)) {
      errors.push(`${where}: "aliases" harus array`);
    }
    if (command.permissions && typeof command.permissions !== 'object') {
      errors.push(`${where}: "permissions" harus objek`);
    }

    if (typeof command.name === 'string') {
      if (names.has(command.name)) {
        errors.push(`${where}: nama "${command.name}" duplikat dengan ${names.get(command.name)}`);
      } else {
        names.set(command.name, where);
      }
    }
  }

  return { files, names };
}

async function main() {
  console.log('🔍 Memeriksa sintaks seluruh file .js di src/...');
  const srcFiles = (await walk(path.join(root, 'src'))).filter((file) => file.endsWith('.js'));
  await checkSyntax(srcFiles);

  console.log('🔍 Memeriksa import modul core...');
  const coreFiles = ['logger', 'utils', 'groupUtils', 'database', 'serializer', 'loader', 'router', 'socket'].map((name) =>
    path.join(root, 'src', 'core', `${name}.js`)
  );
  await checkImports(coreFiles);

  console.log('🔍 Memeriksa struktur command...');
  const { files, names } = await checkCommands();

  console.log('');
  console.log('──────────────────────────────────────────');
  console.log(`File .js diperiksa : ${srcFiles.length}`);
  console.log(`Sintaks valid      : ${parsed}`);
  console.log(`Modul core OK      : ${imported}`);
  console.log(`Command ditemukan  : ${files.length} (${names.size} nama unik)`);
  console.log('──────────────────────────────────────────');

  if (errors.length) {
    console.error(`\n❌ ${errors.length} masalah ditemukan:\n`);
    for (const error of errors) console.error(` - ${error}`);
    process.exit(1);
  }

  console.log('\n✅ Semua pemeriksaan lolos.');
}

main().catch((error) => {
  console.error('Verifikasi gagal:', error);
  process.exit(1);
});
