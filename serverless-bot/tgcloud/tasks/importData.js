// One-off: loads the files made by scripts/export_sqlite.py. Safe to run twice: songs and settings that are
// already there are left as they are.
// input: { songs: [...] } or { settings: { key: value } }
import { importSetting, importSong } from '../lib/store.js';

export default async function ({ songs = [], settings = {} }) {
  const result = { songs: { added: 0, exists: 0, renumbered: 0 }, settings: { added: [], exists: [] } };
  for (const song of songs) result.songs[await importSong(song)] += 1;
  for (const [key, value] of Object.entries(settings)) {
    result.settings[(await importSetting(key, value)) ? 'added' : 'exists'].push(key);
  }
  console.log(JSON.stringify(result));
  return result;
}
