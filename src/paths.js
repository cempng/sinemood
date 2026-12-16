import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSea } from 'node:sea';

/** Uygulama kökü: .exe olarak çalışırken exe'nin klasörü, aksi hâlde proje klasörü. */
export const ROOT = isSea()
  ? path.dirname(process.execPath)
  : path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
export const dataFile = (name) => path.join(DATA_DIR, name);
