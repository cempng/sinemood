import {
  genreOptions, genreIdByName, genreNames, toTmdbType,
  PERSONAL_CATALOGS, GENERAL_CATALOGS, REGIONAL_CATALOGS,
} from './config.js';
import { tmdbGet, itemsToMetas, findAny, toMeta } from './tmdb.js';
import { getRecommendations, getBecause, getPeople, getContinue, getTonight } from './recommend.js';
import { hasPersonalSource } from './profile.js';
import { getTopCandidates, ensureImdbData } from './imdbData.js';
import { t } from './i18n.js';
import { VERSION } from './version.js';

const NO_GENRE = new Set(['trend', 'continue', 'tonight', 'imdb', 'because', 'people']);
const PAGE = 20; // TMDB sayfa boyutu
const LIST_PAGE = 40;

/** Stremio'nun sakladığı kısım: katalog türü, kimliği ve adı. Bu değişirse yeniden yüklemek gerekir. */
export function installSignature(cfg) {
  return JSON.stringify(buildManifest(cfg).catalogs.map((c) => [c.type, c.id, c.name]));
}

export function buildManifest(cfg) {
  const L = t(cfg.lang);
  const personal = hasPersonalSource(cfg);
  const catalogs = [];
  const add = (id, nameFor, withGenre) => {
    for (const type of ['movie', 'series']) {
      const extra = [{ name: 'skip', isRequired: false }];
      const c = { type, id, name: nameFor(type), extra };
      if (withGenre) {
        const genres = genreOptions(toTmdbType(type), cfg.lang);
        extra.unshift({ name: 'genre', isRequired: false, options: genres });
        c.genres = genres;
      }
      catalogs.push(c);
    }
  };
  const addKey = (key) => {
    if (cfg.catalogs.includes(key)) add(`ir.${key}`, (type) => L.catalogs[key][type], !NO_GENRE.has(key));
  };

  if (personal) {
    for (const key of PERSONAL_CATALOGS) {
      if (key === 'continue' && !cfg.authKey) continue; // Stremio izleme durumunu kullanır
      addKey(key);
    }
  }
  for (const p of cfg.providers) add(`ir.prov.${p.id}`, (type) => L.provider(p.name, type), true);
  for (const key of [...GENERAL_CATALOGS, ...REGIONAL_CATALOGS]) addKey(key);

  return {
    id: 'community.izleme-rehberi', // eski ad; değişirse Stremio eskisinin yerine koymaz, ikinci eklenti olur
    version: VERSION,
    name: 'Sinemood',
    description: L.addonDescription,
    resources: ['catalog'],
    types: ['movie', 'series'],
    idPrefixes: ['tt'],
    catalogs,
    behaviorHints: { configurable: true, configurationRequired: !cfg.tmdbKey },
  };
}

const isoDate = (d) => d.toISOString().slice(0, 10);
const daysFromNow = (n) => isoDate(new Date(Date.now() + n * 86400_000));

/** TMDB tabanlı katalogların sorgusu: [yol, parametreler] */
function tmdbQuery(kind, tmdbType, genreId, page, cfg) {
  const base = { language: cfg.lang, page, include_adult: false };
  const g = genreId ? { with_genres: genreId } : {};
  const isTv = tmdbType === 'tv';
  // Belgesel/TV filmi, haber/talk show gibi içerikler listeleri bozmasın.
  const junk = isTv ? [10763, 10764, 10767, 10766] : [99, 10770];
  const without = junk.filter((id) => id !== genreId).join(',');
  const dateField = isTv ? 'first_air_date' : 'primary_release_date';
  const disc = `/discover/${tmdbType}`;

  if (kind.startsWith('prov.')) {
    return [disc, {
      ...base, ...g,
      with_watch_providers: Number(kind.slice(5)),
      watch_region: cfg.region,
      sort_by: 'popularity.desc',
      'vote_count.gte': isTv ? 20 : 50,
      without_genres: without,
    }];
  }
  switch (kind) {
    case 'trend':
      return [`/trending/${tmdbType}/week`, base];
    case 'top':
      return [disc, {
        ...base, ...g,
        sort_by: 'vote_average.desc',
        'vote_count.gte': isTv ? (genreId ? 400 : 1200) : (genreId ? 1500 : 5000),
        without_genres: without,
      }];
    case 'popular':
      return [disc, { ...base, ...g, sort_by: 'popularity.desc', 'vote_count.gte': isTv ? 100 : 200, without_genres: without }];
    case 'new':
      return [disc, {
        ...base, ...g,
        sort_by: 'vote_average.desc',
        [`${dateField}.gte`]: daysFromNow(-365),
        [`${dateField}.lte`]: daysFromNow(0),
        'vote_count.gte': isTv ? 80 : 250,
        without_genres: without,
      }];
    case 'upcoming':
      return isTv
        ? [disc, { ...base, ...g, sort_by: 'popularity.desc', 'first_air_date.gte': daysFromNow(-60), 'first_air_date.lte': daysFromNow(0), without_genres: without }]
        : [disc, { ...base, ...g, sort_by: 'popularity.desc', 'primary_release_date.gte': daysFromNow(1), 'primary_release_date.lte': daysFromNow(120), without_genres: without }];
    case 'turkish':
      return [disc, { ...base, ...g, with_origin_country: 'TR', sort_by: 'popularity.desc', 'vote_count.gte': isTv ? 10 : 30, without_genres: without }];
    case 'korean':
      return [disc, { ...base, ...g, with_origin_country: 'KR', sort_by: 'popularity.desc', 'vote_count.gte': isTv ? 50 : 100, without_genres: without }];
    case 'anime':
      return [disc, {
        ...base,
        with_genres: genreId && genreId !== 16 ? `16,${genreId}` : 16,
        with_original_language: 'ja',
        sort_by: 'popularity.desc',
        'vote_count.gte': isTv ? 50 : 100,
      }];
    default:
      return null;
  }
}

/** IMDb Top 250: IMDb'nin kendi puan/oy verisi, TMDB'den afiş ve özet. */
async function imdbTop(cfg, type, skip) {
  await ensureImdbData();
  const want = toTmdbType(type);
  const need = Math.min(250, skip + LIST_PAGE);
  if (skip >= need) return [];
  const out = [];
  const cands = getTopCandidates();
  // Sırayla, gerekeni bulana kadar çöz (sonuçlar kalıcı önbellekte, sonraki açılışlar hızlı).
  for (let i = 0; i < cands.length && out.length < need; i += 40) {
    const batch = cands.slice(i, i + 40);
    const found = await Promise.all(batch.map((c) => findAny(cfg.tmdbKey, c.id, cfg.lang).catch(() => null)));
    batch.forEach((c, j) => {
      const item = found[j]?.[want];
      if (item && out.length < need) out.push({ c, item });
    });
  }
  const L = t(cfg.lang);
  return out.slice(skip, need).map(({ c, item }, i) => toMeta(item, type, want, c.id, L.imdbRank(skip + i + 1), cfg.lang));
}

function filterByGenre(metas, tmdbType, genreName, lang) {
  if (!genreName) return metas;
  // Tür adı, eklenti başka dilde yüklenmiş olsa da kimlik üzerinden eşleşsin.
  const gid = genreIdByName(tmdbType, genreName);
  const localName = gid ? genreNames(tmdbType, [gid], lang)[0] : undefined;
  if (!localName) return [];
  return metas.filter((m) => m.genres?.includes(localName));
}

export async function handleCatalog(cfg, type, id, extra) {
  if (type !== 'movie' && type !== 'series') return [];
  if (!cfg.tmdbKey) return [];
  const kind = id.replace(/^ir\./, '');
  const tmdbType = toTmdbType(type);
  const skip = Math.max(0, Number.parseInt(extra.skip, 10) || 0);
  const genreName = extra.genre || '';
  const slice = (list) => list.slice(skip, skip + LIST_PAGE);

  if (PERSONAL_CATALOGS.includes(kind)) {
    if (!hasPersonalSource(cfg)) return [];
    switch (kind) {
      case 'rec': {
        const { metas, empty } = await getRecommendations(cfg, type);
        if (empty) return handleCatalog(cfg, type, 'ir.top', extra); // geçmiş boşsa
        return slice(filterByGenre(metas, tmdbType, genreName, cfg.lang));
      }
      case 'because':
        return slice(await getBecause(cfg, type));
      case 'people':
        return slice(await getPeople(cfg, type));
      case 'continue':
        return cfg.authKey ? slice(await getContinue(cfg, type)) : [];
      case 'tonight':
        return skip ? [] : getTonight(cfg, type);
      default:
        return [];
    }
  }

  if (kind === 'imdb') return imdbTop(cfg, type, skip);

  const genreId = genreName ? genreIdByName(tmdbType, genreName) : undefined;
  if (genreName && !genreId) return [];
  // Stremio skip = elindeki öğe sayısı. IMDb'siz öğeler atıldığında birkaç eksik
  // gelebilir; yuvarlama sayesinde yine bir sonraki sayfaya geçilir.
  const page = Math.round(skip / PAGE) + 1;
  if (page > 500) return [];
  const q = tmdbQuery(kind, tmdbType, genreId, page, cfg);
  if (!q) return [];
  const data = await tmdbGet(cfg.tmdbKey, q[0], q[1], kind === 'trend' ? 3600_000 : undefined);
  const L = t(cfg.lang);
  const note = kind === 'upcoming' && tmdbType === 'movie'
    ? (it) => (it.release_date ? L.releases(it.release_date) : '')
    : undefined;
  return itemsToMetas(cfg.tmdbKey, data.results || [], type, tmdbType, cfg.lang, note);
}
