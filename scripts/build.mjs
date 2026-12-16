/**
 * Paylaşılacak paketi üretir:
 *   dist/Izleme Rehberi/  → IzlemeRehberi.exe (Node gömülü), KUR.bat, KALDIR.bat, tools/, BENIOKU.md
 *   dist/izleme-rehberi-<sürüm>.zip
 * Kullanım: npm run build
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { VERSION } from '../src/version.js';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const out = path.join(dist, 'Izleme Rehberi');
const work = path.join(dist, '.work');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(work, { recursive: true });

// 1) Tek JS dosyası
await build({
  entryPoints: [path.join(root, 'src/server.js')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: path.join(work, 'bundle.mjs'),
  logLevel: 'warning',
});

// 2) Tek çalıştırılabilir dosya (Node.js'in kendi SEA özelliği; bu bilgisayardaki node.exe kullanılır)
const seaConfig = path.join(work, 'sea.json');
fs.writeFileSync(seaConfig, JSON.stringify({
  main: path.join(work, 'bundle.mjs'),
  mainFormat: 'module',
  output: path.join(out, 'IzlemeRehberi.exe'),
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
}));
execFileSync(process.execPath, ['--build-sea', seaConfig], { stdio: 'inherit' });

// 3) Yardımcı dosyalar
for (const f of ['KUR.bat', 'KALDIR.bat']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'tools'), path.join(out, 'tools'), { recursive: true });
fs.copyFileSync(path.join(root, 'README.md'), path.join(out, 'BENIOKU.md'));

// 4) Zip (Windows'un kendi aracıyla)
const zip = path.join(dist, `izleme-rehberi-${VERSION}.zip`);
execFileSync('powershell.exe', [
  '-NoProfile', '-Command',
  `Compress-Archive -Path '${out.replace(/'/g, "''")}' -DestinationPath '${zip.replace(/'/g, "''")}' -Force`,
], { stdio: 'inherit' });
fs.rmSync(work, { recursive: true, force: true });

const mb = (f) => (fs.statSync(f).size / 1024 / 1024).toFixed(1) + ' MB';
console.log(`\nHazır: ${path.relative(root, zip)} (${mb(zip)})  exe: ${mb(path.join(out, 'IzlemeRehberi.exe'))}`);
