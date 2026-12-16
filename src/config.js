import { loadSettings } from './settings.js';

/**
 * Ayarlar data/settings.json dosyasından okunur (ayar sayfası yazar).
 * Eski sürümlerle uyumluluk için eklenti adresinde base64url JSON ayar da kabul edilir:
 *   http://127.0.0.1:7000/<ayarlar>/manifest.json  (adresdeki değerler dosyadakileri ezer)
 */

export const PERSONAL_CATALOGS = ['rec', 'because', 'people', 'continue', 'tonight'];
export const GENERAL_CATALOGS = ['imdb', 'top', 'trend', 'popular', 'new', 'upcoming'];
export const REGIONAL_CATALOGS = ['turkish', 'korean', 'anime'];
export const ALL_CATALOGS = [...PERSONAL_CATALOGS, ...GENERAL_CATALOGS, ...REGIONAL_CATALOGS];

export const DEFAULTS = Object.freeze({
  lang: 'tr-TR',
  region: 'TR',
  catalogs: ['rec', 'because', 'people', 'continue', 'tonight', 'imdb', 'top', 'trend', 'popular', 'new', 'upcoming', 'turkish'],
  providers: [],
  tmdbKey: '',
  authKey: '',
  likes: [],
  dislikes: [],
  trakt: null,
});

export function encodeConfig(cfg) {
  return Buffer.from(JSON.stringify(cfg), 'utf8').toString('base64url');
}

export function decodeConfig(str) {
  if (!str) return {};
  try {
    const obj = JSON.parse(Buffer.from(str, 'base64url').toString('utf8'));
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

const isStr = (v) => typeof v === 'string';
const cleanTitles = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .filter((x) => x && isStr(x.id) && /^tt\d+$/.test(x.id) && (x.type === 'movie' || x.type === 'series'))
    .map((x) => ({ id: x.id, type: x.type, name: isStr(x.name) ? x.name.slice(0, 200) : x.id }))
    .slice(0, 500);

/** Ham ayar nesnesini doğrular ve varsayılanlarla birleştirir. */
export function normalizeSettings(user = {}) {
  const cfg = { ...DEFAULTS };
  if (isStr(user.lang) && /^[a-z]{2}(-[A-Z]{2})?$/.test(user.lang)) cfg.lang = user.lang;
  if (isStr(user.region) && /^[A-Z]{2}$/.test(user.region)) cfg.region = user.region;
  if (Array.isArray(user.catalogs)) cfg.catalogs = user.catalogs.filter((c) => ALL_CATALOGS.includes(c));
  if (Array.isArray(user.providers)) {
    cfg.providers = user.providers
      .filter((p) => p && Number.isInteger(p.id) && isStr(p.name))
      .map((p) => ({ id: p.id, name: p.name.slice(0, 60) }))
      .slice(0, 20);
  }
  if (isStr(user.tmdbKey)) cfg.tmdbKey = user.tmdbKey.trim();
  if (isStr(user.authKey)) cfg.authKey = user.authKey.trim();
  cfg.likes = cleanTitles(user.likes);
  cfg.dislikes = cleanTitles(user.dislikes);
  // Yeni Trakt uygulamaları Secret vermez (PKCE); Secret isteğe bağlı.
  if (user.trakt && isStr(user.trakt.clientId) && user.trakt.clientId.trim()) {
    cfg.trakt = { clientId: user.trakt.clientId.trim(), clientSecret: isStr(user.trakt.clientSecret) ? user.trakt.clientSecret.trim() : '' };
  }
  return cfg;
}

export function resolveConfig(str) {
  const fromUrl = decodeConfig(str);
  // Ayar sayfasında kaydedilenler, eski kurulumların adresine gömülü ayarlardan önce gelir.
  const cfg = normalizeSettings({ ...fromUrl, ...loadSettings() });
  // .env içinde ortak bir TMDB anahtarı tanımlanabilir.
  if (!cfg.tmdbKey) cfg.tmdbKey = process.env.TMDB_API_KEY || '';
  return cfg;
}

/** TMDB tür kimlikleri (sabittir): [Türkçe, İngilizce]. Film ve dizi türleri kısmen farklıdır. */
export const GENRES = {
  movie: {
    28: ['Aksiyon', 'Action'], 12: ['Macera', 'Adventure'], 16: ['Animasyon', 'Animation'],
    35: ['Komedi', 'Comedy'], 80: ['Suç', 'Crime'], 99: ['Belgesel', 'Documentary'],
    18: ['Dram', 'Drama'], 10751: ['Aile', 'Family'], 14: ['Fantastik', 'Fantasy'],
    36: ['Tarih', 'History'], 27: ['Korku', 'Horror'], 10402: ['Müzik', 'Music'],
    9648: ['Gizem', 'Mystery'], 10749: ['Romantik', 'Romance'], 878: ['Bilim Kurgu', 'Science Fiction'],
    53: ['Gerilim', 'Thriller'], 10752: ['Savaş', 'War'], 37: ['Vahşi Batı', 'Western'],
  },
  tv: {
    10759: ['Aksiyon & Macera', 'Action & Adventure'], 16: ['Animasyon', 'Animation'],
    35: ['Komedi', 'Comedy'], 80: ['Suç', 'Crime'], 99: ['Belgesel', 'Documentary'],
    18: ['Dram', 'Drama'], 10751: ['Aile', 'Family'], 10762: ['Çocuk', 'Kids'],
    9648: ['Gizem', 'Mystery'], 10765: ['Bilim Kurgu & Fantastik', 'Sci-Fi & Fantasy'],
    10768: ['Savaş & Politika', 'War & Politics'], 37: ['Vahşi Batı', 'Western'],
    10764: ['Reality', 'Reality'], 10766: ['Pembe Dizi', 'Soap'],
  },
};

const langIdx = (lang) => (String(lang).startsWith('tr') ? 0 : 1);

export function genreOptions(tmdbType, lang) {
  return Object.values(GENRES[tmdbType]).map((n) => n[langIdx(lang)]);
}

/** Her iki dildeki adı da kabul eder (dil değiştirilip eklenti yeniden yüklenmemişse de çalışsın). */
export function genreIdByName(tmdbType, name) {
  for (const [id, names] of Object.entries(GENRES[tmdbType])) if (names.includes(name)) return Number(id);
  return undefined;
}

export function genreNames(tmdbType, ids = [], lang) {
  return ids.map((id) => GENRES[tmdbType][id]?.[langIdx(lang)]).filter(Boolean);
}

/** Film türünü dizi türüne (ve tersine) çevirir: çapraz öneriler için. */
const MOVIE_TO_TV = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768, 53: 9648, 27: 9648, 36: 10768 };
export function mapGenre(id, toTmdbTypeName) {
  if (toTmdbTypeName === 'tv') return MOVIE_TO_TV[id] ?? (GENRES.tv[id] ? id : undefined);
  for (const [m, t] of Object.entries(MOVIE_TO_TV)) if (t === id) return Number(m);
  return GENRES.movie[id] ? id : undefined;
}

export const toTmdbType = (stremioType) => (stremioType === 'series' ? 'tv' : 'movie');
