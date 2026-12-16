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

/**
 * Stremio'nun en son indirdiği manifestin imzası (dil, kataloglar, platformlar, hesap).
 * Stremio katalog adlarını kurulumda saklar; ayarlar bundan farklıysa yeniden yüklemek gerekir.
 */
const INSTALLED_FILE = dataFile('installed.json');
let installed;
export function installedSignature() {
  if (installed === undefined) {
    try { installed = JSON.parse(fs.readFileSync(INSTALLED_FILE, 'utf8')).sig || null; } catch { installed = null; }
  }
  return installed;
}
export function recordInstalled(sig) {
  if (sig === installedSignature()) return;
  installed = sig;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(INSTALLED_FILE, JSON.stringify({ sig, at: new Date().toISOString() }));
  } catch { /* önemsiz */ }
}

/** Testler için. */
export function _setSettingsForTest(obj) {
  cache = obj;
  version++;
}
