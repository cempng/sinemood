import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { dataFile, DATA_DIR } from './paths.js';

/**
 * IMDb'nin resmî veri setinden (kişisel, ticari olmayan kullanım için serbest) puan ve oy sayıları.
 * https://datasets.imdbws.com/title.ratings.tsv.gz (~8 MB), haftada bir yenilenir.
 */
const URL_RATINGS = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const FILE = dataFile('title.ratings.tsv.gz');
const MAX_AGE = 7 * 86400_000;
const MIN_VOTES_KEEP = 1000; // puanı gösterilecek en az oy
const MIN_VOTES_TOP = 25000; // IMDb Top 250 kuralı

let ratings = new Map();
let top = [];
let loadedAt = 0;
let loading = null;
let lastError = null;

export const getImdbRating = (id) => ratings.get(id);
export const getTopCandidates = () => top;
export const imdbStatus = () => ({ loaded: ratings.size > 0, titles: ratings.size, loadedAt, error: lastError });

async function download() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const res = await fetch(URL_RATINGS, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`IMDb veri seti indirilemedi: HTTP ${res.status}`);
  const tmp = FILE + '.tmp';
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  fs.renameSync(tmp, FILE);
}

async function parse() {
  const map = new Map();
  const cands = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(FILE).pipe(zlib.createGunzip()),
    crlfDelay: Infinity,
  });
  let first = true;
  for await (const line of rl) {
    if (first) { first = false; continue; }
    const [id, r, v] = line.split('\t');
    const votes = Number(v);
    if (votes < MIN_VOTES_KEEP) continue;
    const rating = Number(r);
    map.set(id, { rating, votes });
    if (votes >= MIN_VOTES_TOP) cands.push({ id, rating, votes });
  }
  // IMDb'nin ağırlıklı formülü: WR = v/(v+m)·R + m/(v+m)·C
  const m = MIN_VOTES_TOP;
  const C = 7.0;
  for (const c of cands) c.wr = (c.votes / (c.votes + m)) * c.rating + (m / (c.votes + m)) * C;
  cands.sort((a, b) => b.wr - a.wr);
  ratings = map;
  top = cands.slice(0, 2500);
  loadedAt = Date.now();
}

/** Veriyi yükler; dosya yoksa veya eskiyse indirir. Hata olursa eski veriyle devam eder. */
export function ensureImdbData({ force = false } = {}) {
  if (loading) return loading;
  loading = (async () => {
    try {
      let stale = true;
      try { stale = Date.now() - fs.statSync(FILE).mtimeMs > MAX_AGE; } catch { /* yok */ }
      if (stale || force) {
        try {
          await download();
        } catch (err) {
          if (!fs.existsSync(FILE)) throw err;
          console.error(err.message, '(eski veri kullanılıyor)');
        }
      }
      if (stale || force || ratings.size === 0) await parse();
      lastError = null;
    } catch (err) {
      lastError = err.message;
      console.error('IMDb verisi yüklenemedi:', err.message);
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** Testler için. */
export function _setImdbForTest(entries) {
  ratings = new Map(entries.map((e) => [e.id, { rating: e.rating, votes: e.votes }]));
  top = entries.filter((e) => e.votes >= MIN_VOTES_TOP).map((e) => ({ ...e, wr: e.rating }));
  top.sort((a, b) => b.wr - a.wr);
}
