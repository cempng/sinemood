import fs from 'node:fs';
import { DATA_DIR, dataFile } from './paths.js';

/** Konsol çıktısını data/sunucu.log dosyasına da yazar (arka planda çalışırken hata bulmak için). */
const FILE = dataFile('sunucu.log');
const MAX = 1024 * 1024;

export function setupLogFile() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(FILE) && fs.statSync(FILE).size > MAX) fs.renameSync(FILE, FILE + '.old');
  } catch {
    return;
  }
  for (const level of ['log', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      orig(...args);
      const line = args.map((a) => (a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
      try {
        fs.appendFileSync(FILE, `${new Date().toISOString()} ${level === 'error' ? 'HATA ' : ''}${line}\n`);
      } catch { /* disk dolu vb. */ }
    };
  }
}
