import { TtlCache, PersistentMap, limiter } from './cache.js';
import { genreNames } from './config.js';
import { t, formatCount } from './i18n.js';
import { dataFile } from './paths.js';
import { getImdbRating } from './imdbData.js';

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';
const HOUR = 3600_000;

const responseCache = new TtlCache(6 * HOUR, 20_000);
const limit = limiter(10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** TMDB <-> IMDb eşleşmeleri değişmez; diske kaydedilir ki her açılışta tekrar sorulmasın. */
export const idStore = new PersistentMap(dataFile('id-map.json'));

export class TmdbError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function fetchJson(key, url, attempt = 0) {
  const u = new URL(url);
  const headers = { accept: 'application/json' };
  // v4 "Read Access Token" (eyJ... ile başlar) veya v3 "API Key" kabul edilir.
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
  else u.searchParams.set('api_key', key);

  let res;
  try {
    res = await fetch(u, { headers, signal: AbortSignal.timeout(15_000) });
  } catch (err) {
    if (attempt < 2) {
      await sleep(500 * (attempt + 1));
      return fetchJson(key, url, attempt + 1);
    }
    throw new TmdbError(`TMDB'ye ulaşılamadı: ${err.message}`);
  }
  if (res.status === 429 && attempt < 3) {
    await sleep(Number(res.headers.get('retry-after') || 1) * 1000);
    return fetchJson(key, url, attempt + 1);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new TmdbError(`TMDB ${res.status}: ${body.slice(0, 200)}`, res.status);
  }
  return res.json();
}

export function tmdbGet(key, path, params = {}, ttl) {
  if (!key) return Promise.reject(new TmdbError('TMDB API anahtarı tanımlı değil', 401));
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  // Önbellek anahtarına API anahtarı girmez: yanıtlar herkes için aynıdır.
  return responseCache.wrap(url.toString(), () => limit(() => fetchJson(key, url)), ttl);
}

export async function tmdbToImdb(key, tmdbType, tmdbId) {
  const k = `${tmdbType}:${tmdbId}`;
  if (idStore.has(k)) return idStore.get(k);
  const ext = await tmdbGet(key, `/${tmdbType}/${tmdbId}/external_ids`, {}, 24 * HOUR);
  const imdb = typeof ext.imdb_id === 'string' && /^tt\d+$/.test(ext.imdb_id) ? ext.imdb_id : null;
  idStore.set(k, imdb);
  return imdb;
}

const KEEP = ['id', 'title', 'name', 'overview', 'poster_path', 'backdrop_path', 'genre_ids',
  'vote_average', 'vote_count', 'release_date', 'first_air_date', 'original_language'];
const slim = (it) => (it ? Object.fromEntries(KEEP.filter((k) => it[k] !== undefined).map((k) => [k, it[k]])) : null);

/** IMDb kimliğinden hem film hem dizi kaydını bulur (dile göre başlık/özet). Kalıcı önbellekli. */
export async function findAny(key, imdbId, lang = 'en-US') {
  const k = `find:${lang}:${imdbId}`;
  if (idStore.has(k)) return idStore.get(k);
  const r = await tmdbGet(key, `/find/${imdbId}`, { external_source: 'imdb_id', language: lang }, 24 * HOUR);
  const val = { movie: slim(r.movie_results?.[0]), tv: slim(r.tv_results?.[0]) };
  idStore.set(k, val);
  if (val.movie) idStore.set(`movie:${val.movie.id}`, imdbId);
  if (val.tv) idStore.set(`tv:${val.tv.id}`, imdbId);
  return val;
}

/** IMDb kimliğinden tek türdeki TMDB kaydı (id, genre_ids, title, ...) veya null. */
export async function findByImdb(key, imdbId, tmdbType, lang) {
  const r = await findAny(key, imdbId, lang);
  return r[tmdbType] || null;
}

/** Ayrıntı isteği (koleksiyon, son bölüm vb.) */
export function details(key, tmdbType, id, lang, append) {
  return tmdbGet(key, `/${tmdbType}/${id}`, { language: lang, append_to_response: append });
}

export function toMeta(item, stremioType, tmdbType, imdbId, note, lang) {
  const year = (item.release_date || item.first_air_date || '').slice(0, 4);
  const imdb = getImdbRating(imdbId);
  const L = t(lang);
  const rating = imdb
    ? L.imdbRating(imdb.rating.toFixed(1), formatCount(imdb.votes, lang))
    : item.vote_average
      ? L.rating(item.vote_average.toFixed(1), formatCount(item.vote_count, lang))
      : '';
  return {
    id: imdbId,
    type: stremioType,
    name: item.title || item.name,
    poster: item.poster_path ? `${IMG}w500${item.poster_path}` : undefined,
    background: item.backdrop_path ? `${IMG}w1280${item.backdrop_path}` : undefined,
    posterShape: 'poster',
    releaseInfo: year || undefined,
    imdbRating: imdb ? imdb.rating.toFixed(1) : undefined,
    genres: genreNames(tmdbType, item.genre_ids || (item.genres || []).map((g) => g.id), lang),
    description: [note, rating, item.overview].filter(Boolean).join('\n'),
  };
}

/** TMDB sonuçlarını Stremio meta nesnelerine çevirir; IMDb kimliği olmayanları atar. */
export async function itemsToMetas(key, items, stremioType, tmdbType, lang, noteFn) {
  const metas = await Promise.all(
    items.map(async (it) => {
      try {
        const imdb = await tmdbToImdb(key, tmdbType, it.id);
        if (!imdb) return null;
        return toMeta(it, stremioType, tmdbType, imdb, noteFn?.(it), lang);
      } catch {
        return null;
      }
    }),
  );
  const seen = new Set();
  return metas.filter((m) => m && !seen.has(m.id) && seen.add(m.id));
}
