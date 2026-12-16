import fs from 'node:fs';
import { dataFile, DATA_DIR } from './paths.js';

/**
 * Ayarlar bu bilgisayarda data/settings.json içinde tutulur. Eklenti yalnızca bu bilgisayardan
 * erişilebildiği için hesap anahtarları dışarı çıkmaz; Stremio'ya düz bir adres yüklenir.
 */
const FILE = dataFile('settings.json');

let cache = null;
let version = 0;

export function loadSettings() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!cache || typeof cache !== 'object') cache = {};
  } catch {
    cache = {};
  }
  return cache;
}

export function saveSettings(next) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, FILE);
  cache = next;
  version++;
}

/** Ayarlar her değiştiğinde artar; önbellek anahtarlarına eklenir. */
export const settingsVersion = () => version;

/** Testler için. */
export function _setSettingsForTest(obj) {
  cache = obj;
  version++;
}
