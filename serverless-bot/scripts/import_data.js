// Loads the files made by export_sqlite.py into the bot's database:
//
//   node scripts/import_data.js import-data
//
// It runs `tgcloud run tasks/importData` once per file, on the real platform. Calling the CLI from here instead of
// the shell avoids quoting problems and the short command-line limit of npx on Windows.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node scripts/import_data.js <folder>');
  process.exit(1);
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'node_modules', '@tgcloud', 'cli', 'bin', 'tgcloud.js');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
if (!files.length) {
  console.error(`No .json files in ${dir}`);
  process.exit(1);
}
for (const file of files) {
  console.log(`\n== ${file}`);
  const json = fs.readFileSync(path.join(dir, file), 'utf-8');
  const { status } = spawnSync(process.execPath, [cli, 'run', 'tasks/importData', json], { cwd: root, stdio: 'inherit' });
  if (status !== 0) {
    console.error(`\nStopped at ${file}. After fixing the problem, run the same command again: nothing is added twice.`);
    process.exit(1);
  }
}
