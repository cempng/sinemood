import { TtlCache } from './cache.js';
import { toTmdbType, mapGenre, genreNames } from './config.js';
import { tmdbGet, findByImdb, tmdbToImdb, toMeta, details, idStore } from './tmdb.js';
import { getProfile, loadSources, mergeProfile } from './profile.js';
import { settingsVersion } from './settings.js';
import { t } from './i18n.js';

export { analyzeLibrary } from './profile.js';

const recCache = new TtlCache(3 * 3600_000, 200);
const MAX_SEEDS = 30;
const MAX_NEG = 10;

const cacheKey = (cfg, type, kind) =>
  `${kind}:${type}:${cfg.lang}:${settingsVersion()}:${cfg.authKey.slice(-8)}:${cfg.likes.length}:${cfg.dislikes.length}`;

/** Bayes ortalamalı kalite çarpanı: az oylu yüksek puanları dengeler. */
function quality(item) {
  const v = item.vote_count || 0;
  const R = item.vote_average || 0;
  const m = 400;
  const C = 6.3;
  const bayes = (v * R + m * C) / (v + m);
  return (bayes / 7) ** 2.5;
}

/**
 * Saf sıralama fonksiyonu (test edilebilir).
 * seedResults: [{ name, weight (negatif olabilir), tmdbId, results: [tmdb item] }]
 */
export function rankCandidates(seedResults, genreWeights) {
  const maxG = Math.max(1e-9, ...genreWeights.values());
  const cands = new Map();
  const seedIds = new Set(seedResults.map((s) => s.tmdbId));

  for (const s of seedResults) {
    s.results.forEach((it, rank) => {
      if (seedIds.has(it.id)) return;
      const contrib = s.weight / (1 + rank * 0.07);
      let c = cands.get(it.id);
      if (!c) {
        c = { item: it, score: 0, sources: new Map() };
        cands.set(it.id, c);
      }
      // Beğenmediklerinin benzerleri puan kaybeder.
      c.score += s.weight < 0 ? contrib * 0.6 : contrib;
      if (s.weight > 0) c.sources.set(s.name, (c.sources.get(s.name) || 0) + contrib);
    });
  }

  return [...cands.values()]
    .filter((c) => (c.item.vote_count || 0) >= 30 && c.score > 0 && c.sources.size > 0)
    .map((c) => {
      const gids = c.item.genre_ids || [];
      const aff = gids.length
        ? gids.reduce((a, g) => a + Math.max(0, genreWeights.get(g) || 0) / maxG, 0) / gids.length
        : 0.3;
      const breadth = 1 + 0.15 * Math.min(c.sources.size - 1, 5);
      return { ...c, final: c.score * (0.6 + 0.8 * aff) * quality(c.item) * breadth };
    })
    .sort((a, b) => b.final - a.final);
}

async function resolveSeeds(cfg, list, tmdbType) {
  return (
    await Promise.all(
      list.map(async (s) => {
        const f = await findByImdb(cfg.tmdbKey, s.imdb, tmdbType, cfg.lang).catch(() => null);
        return f ? { ...s, tmdbId: f.id, genre_ids: f.genre_ids || [] } : null;
      }),
    )
  ).filter(Boolean);
}

async function recommendationsOf(cfg, tmdbType, tmdbId, pages) {
  const out = [];
  for (const page of pages) {
    try {
      const r = await tmdbGet(cfg.tmdbKey, `/${tmdbType}/${tmdbId}/recommendations`, { language: cfg.lang, page });
      out.push(...(r.results || []).filter((x) => !x.media_type || x.media_type === tmdbType));
    } catch {
      break;
    }
  }
  return out;
}

/** Aynı film serisinden (koleksiyon) en fazla 1 film kalsın. */
async function diversify(cfg, tmdbType, ranked) {
  if (tmdbType !== 'movie') return ranked;
  const cols = await Promise.all(
    ranked.map(async (c) => {
      const k = `col:${c.item.id}`;
      if (idStore.has(k)) return idStore.get(k);
      const d = await details(cfg.tmdbKey, 'movie', c.item.id, cfg.lang).catch(() => null);
      if (!d) return null;
      const col = d.belongs_to_collection?.id ?? null;
      idStore.set(k, col);
      return col;
    }),
  );
  const used = new Set();
  return ranked.filter((c, i) => {
    const col = cols[i];
    if (col == null) return true;
    if (used.has(col)) return false;
    used.add(col);
    return true;
  });
}

/** Diğer türdeki (film ↔ dizi) zevkten aday üretir: az geçmiş olan tarafı doldurur. */
async function crossTypeCandidates(cfg, tmdbType, otherProfile) {
  const otherType = tmdbType === 'tv' ? 'movie' : 'tv';
  const resolved = await resolveSeeds(cfg, otherProfile.seeds.slice(0, 15), otherType);
  const gw = new Map();
  for (const s of resolved) {
    for (const g of s.genre_ids) {
      const m = mapGenre(g, tmdbType);
      if (m) gw.set(m, (gw.get(m) || 0) + s.weight);
    }
  }
  const topGenres = [...gw.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!topGenres.length) return { results: [], genreWeights: gw };
  const total = topGenres.reduce((a, [, w]) => a + w, 0);
  const label = genreNames(tmdbType, topGenres.map(([g]) => g), cfg.lang).join(', ');
  const results = [];
  for (const [g, w] of topGenres) {
    const r = await tmdbGet(cfg.tmdbKey, `/discover/${tmdbType}`, {
      language: cfg.lang,
      with_genres: g,
      sort_by: 'vote_average.desc',
      'vote_count.gte': tmdbType === 'tv' ? 300 : 1000,
    }).catch(() => ({ results: [] }));
    results.push({ name: label, weight: (w / total) * 0.8, tmdbId: -g, results: r.results || [], cross: true });
  }
  return { results, genreWeights: gw };
}

async function computeForYou(cfg, stremioType) {
  const tmdbType = toTmdbType(stremioType);
  const sources = await loadSources(cfg);
  const profile = mergeProfile(stremioType, sources);
  const other = mergeProfile(stremioType === 'movie' ? 'series' : 'movie', sources);

  const resolved = await resolveSeeds(cfg, profile.seeds.slice(0, MAX_SEEDS), tmdbType);
  const negs = await resolveSeeds(cfg, profile.negatives.slice(0, MAX_NEG), tmdbType);

  const genreWeights = new Map();
  for (const s of resolved) for (const g of s.genre_ids) genreWeights.set(g, (genreWeights.get(g) || 0) + s.weight);
  for (const s of negs) for (const g of s.genre_ids) genreWeights.set(g, (genreWeights.get(g) || 0) + s.weight * 0.5);

  const seedResults = await Promise.all(
    [...resolved, ...negs].map(async (s, idx) => ({
      ...s,
      results: await recommendationsOf(cfg, tmdbType, s.tmdbId, s.weight > 0 && idx < 10 ? [1, 2] : [1]),
    })),
  );

  // Bu türde az geçmiş varsa diğer türdeki zevkle destekle.
  if (resolved.length < 5 && other.seeds.length > 0) {
    const cross = await crossTypeCandidates(cfg, tmdbType, other);
    seedResults.push(...cross.results);
    for (const [g, w] of cross.genreWeights) genreWeights.set(g, (genreWeights.get(g) || 0) + w * 0.5);
  }
  if (seedResults.length === 0) return { entries: [], empty: true };

  const ranked = await diversify(cfg, tmdbType, rankCandidates(seedResults, genreWeights).slice(0, 180));
  const L = t(cfg.lang);
  const likedNames = new Set(profile.seeds.filter((s) => s.liked).map((s) => s.name));
  const crossLabels = new Set(seedResults.filter((s) => s.cross).map((s) => s.name));

  const entries = (
    await Promise.all(
      ranked.map(async (c) => {
        const imdb = await tmdbToImdb(cfg.tmdbKey, tmdbType, c.item.id).catch(() => null);
        if (!imdb || profile.seen.has(imdb)) return null;
        const top = [...c.sources.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
        let note;
        if (crossLabels.has(top[0])) note = L.crossType(top[0]);
        else if (top.every((n) => likedNames.has(n))) note = L.liked(top);
        else note = L.because(top.filter((n) => !crossLabels.has(n)));
        return { meta: toMeta(c.item, stremioType, tmdbType, imdb, note, cfg.lang), score: c.final };
      }),
    )
  )
    .filter(Boolean)
    .slice(0, 150);

  return { entries, empty: entries.length === 0 };
}

export async function getRecommendations(cfg, stremioType) {
  const r = await recCache.wrap(cacheKey(cfg, stremioType, 'rec'), () => computeForYou(cfg, stremioType));
  return { metas: r.entries.map((e) => e.meta), entries: r.entries, empty: r.empty };
}

/** "Son izlediklerine benzer": en son izlenen 3 yapımın önerileri sırayla karıştırılır. */
export function getBecause(cfg, stremioType) {
  return recCache.wrap(cacheKey(cfg, stremioType, 'because'), async () => {
    const tmdbType = toTmdbType(stremioType);
    const profile = await getProfile(cfg, stremioType);
    const recent = await resolveSeeds(cfg, profile.recent.slice(0, 3), tmdbType);
    // Önce izlenmişleri ele, sonra listeleri sırayla karıştır (her tohum eşit yer alsın).
    const lists = await Promise.all(
      recent.map(async (s) => {
        const raw = (await recommendationsOf(cfg, tmdbType, s.tmdbId, [1, 2])).filter((it) => (it.vote_count || 0) >= 30);
        const imdbs = await Promise.all(raw.map((it) => tmdbToImdb(cfg.tmdbKey, tmdbType, it.id).catch(() => null)));
        return { s, items: raw.map((it, i) => ({ it, imdb: imdbs[i] })).filter((x) => x.imdb && !profile.seen.has(x.imdb)) };
      }),
    );
    const L = t(cfg.lang);
    const out = [];
    const used = new Set();
    for (let i = 0; i < 40; i++) {
      for (const { s, items } of lists) {
        const x = items[i];
        if (!x || used.has(x.imdb)) continue;
        used.add(x.imdb);
        out.push(toMeta(x.it, stremioType, tmdbType, x.imdb, L.becauseOne(s.name), cfg.lang));
      }
    }
    return out.slice(0, 100);
  });
}

/** Sık izlediğin yönetmen ve oyuncuların izlemediğin işleri. */
export function getPeople(cfg, stremioType) {
  return recCache.wrap(cacheKey(cfg, stremioType, 'people'), async () => {
    const tmdbType = toTmdbType(stremioType);
    const profile = await getProfile(cfg, stremioType);
    const seeds = await resolveSeeds(cfg, profile.seeds.slice(0, 20), tmdbType);

    const people = new Map(); // id -> { name, role, score, seeds:Set }
    const bump = (p, role, w, seedName) => {
      const cur = people.get(p.id) || { id: p.id, name: p.name, role, score: 0, seeds: new Set() };
      if (role === 'director') cur.role = 'director';
      cur.score += w;
      cur.seeds.add(seedName);
      people.set(p.id, cur);
    };
    await Promise.all(
      seeds.map(async (s) => {
        if (tmdbType === 'movie') {
          const c = await tmdbGet(cfg.tmdbKey, `/movie/${s.tmdbId}/credits`, {}).catch(() => null);
          if (!c) return;
          for (const p of c.crew || []) if (p.job === 'Director') bump(p, 'director', s.weight * 1.5, s.name);
          for (const p of (c.cast || []).slice(0, 5)) bump(p, 'actor', s.weight * (1 - p.order * 0.15), s.name);
        } else {
          const c = await tmdbGet(cfg.tmdbKey, `/tv/${s.tmdbId}/aggregate_credits`, {}).catch(() => null);
          if (!c) return;
          for (const p of (c.cast || []).slice(0, 5)) bump(p, 'actor', s.weight * (1 - (p.order || 0) * 0.15), s.name);
        }
      }),
    );
    // Birden fazla izlediğinde karşına çıkan kişiler öne geçer.
    const top = [...people.values()]
      .map((p) => ({ ...p, score: p.score * (p.seeds.size > 1 ? 1 + 0.5 * (p.seeds.size - 1) : 0.6) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    const L = t(cfg.lang);
    const lists = await Promise.all(
      top.map(async (p) => {
        const cr = await tmdbGet(cfg.tmdbKey, `/person/${p.id}/${tmdbType === 'movie' ? 'movie' : 'tv'}_credits`, {
          language: cfg.lang,
        }).catch(() => null);
        if (!cr) return { p, items: [] };
        const pool = p.role === 'director' && tmdbType === 'movie'
          ? (cr.crew || []).filter((x) => x.job === 'Director')
          : (cr.cast || []);
        const minVotes = tmdbType === 'movie' ? 150 : 50;
        const items = pool
          .filter((x) => (x.vote_count || 0) >= minVotes && !(tmdbType === 'tv' && (x.genre_ids || []).some((g) => [10763, 10767, 10764].includes(g))))
          .sort((a, b) => quality(b) * Math.log10(10 + b.vote_count) - quality(a) * Math.log10(10 + a.vote_count));
        return { p, items };
      }),
    );
    const out = [];
    const used = new Set();
    for (let i = 0; i < 15; i++) {
      for (const { p, items } of lists) {
        const it = items[i];
        if (!it || used.has(it.id)) continue;
        used.add(it.id);
        out.push({ it, note: L.person(p.name, p.role) });
      }
    }
    const metas = await Promise.all(
      out.map(async ({ it, note }) => {
        const imdb = await tmdbToImdb(cfg.tmdbKey, tmdbType, it.id).catch(() => null);
        return imdb && !profile.seen.has(imdb) ? toMeta(it, stremioType, tmdbType, imdb, note, cfg.lang) : null;
      }),
    );
    return metas.filter(Boolean).slice(0, 100);
  });
}

/** Yarım kalan filmler / yeni bölümü çıkmış takip ettiğin diziler. */
export function getContinue(cfg, stremioType) {
  return recCache.wrap(cacheKey(cfg, stremioType, 'continue'), async () => {
    const tmdbType = toTmdbType(stremioType);
    const profile = await getProfile(cfg, stremioType);
    const L = t(cfg.lang);
    const now = Date.now();
    const rows = await Promise.all(
      profile.inProgress.slice(0, 60).map(async (p) => {
        const f = await findByImdb(cfg.tmdbKey, p.imdb, tmdbType, cfg.lang).catch(() => null);
        if (!f) return null;
        if (stremioType === 'movie') {
          return { meta: toMeta(f, stremioType, tmdbType, p.imdb, L.resume(p.pct), cfg.lang), sort: p.last || 0 };
        }
        const d = await details(cfg.tmdbKey, 'tv', f.id, cfg.lang).catch(() => null);
        const ep = d?.last_episode_to_air;
        if (!ep?.air_date) return null;
        const aired = Date.parse(ep.air_date);
        const newer = ep.season_number > p.season || (ep.season_number === p.season && ep.episode_number > p.episode);
        if (!newer || now - aired > 90 * 86400_000) return null;
        return {
          meta: toMeta(d, stremioType, tmdbType, p.imdb, L.newEpisode(ep.season_number, ep.episode_number, ep.air_date), cfg.lang),
          sort: aired,
        };
      }),
    );
    return rows.filter(Boolean).sort((a, b) => b.sort - a.sort).map((r) => r.meta);
  });
}

/** Her gün değişen, kişisel önerilerden seçilmiş 12 yapım. */
export async function getTonight(cfg, stremioType, date = new Date()) {
  const { entries } = await getRecommendations(cfg, stremioType);
  const pool = entries.slice(0, 80);
  const day = date.toISOString().slice(0, 10);
  let seed = [...`${day}:${stremioType}`].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, 12).map((e) => e.meta);
}

export function clearRecCache() {
  recCache.map.clear();
}

/** Hata ayıklama: profilin nasıl görüldüğünü özetler. */
export async function describeProfile(cfg) {
  const sources = await loadSources(cfg);
  const out = { libraryItems: sources.library.length, traktItems: sources.trakt.length, errors: sources.errors };
  for (const type of ['movie', 'series']) {
    const p = mergeProfile(type, sources);
    const fmt = (s) => ({ name: s.name, imdb: s.imdb, weight: +s.weight.toFixed(3) });
    out[type] = {
      seen: p.seen.size,
      likes: p.seeds.slice(0, MAX_SEEDS).map(fmt),
      dislikes: p.negatives.slice(0, MAX_NEG).map(fmt),
      recent: p.recent.slice(0, 3).map((s) => s.name),
    };
  }
  return out;
}
