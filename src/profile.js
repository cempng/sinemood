import { TtlCache } from './cache.js';
import { getLibrary } from './stremioApi.js';
import { traktSignals, traktConnected } from './trakt.js';
import { settingsVersion } from './settings.js';

const DAY = 86400_000;
const profileCache = new TtlCache(15 * 60_000, 50);

const decay = (last, now) => {
  const days = Number.isFinite(last) ? Math.max(0, (now - last) / DAY) : 365;
  return 0.5 ** (days / 120);
};

/**
 * Stremio kütüphane kaydını "ne kadar sevdin" sinyaline çevirir.
 *  - bitirilen film 1.0, yarım bırakılan 0.3–0.75, sadece eklenen 0.35
 *  - dizi: izlenen toplam saate göre 0.5–1.6
 *  - kısa sürede bırakılıp bir daha açılmayan: negatif (beğenmedin)
 *  - son izlenenler daha ağır basar (yarı ömür ~120 gün)
 */
export function analyzeLibrary(items, stremioType, now = Date.now()) {
  const seen = new Set();
  const seeds = [];
  const negatives = [];
  const inProgress = [];
  for (const it of items) {
    if (!it || typeof it._id !== 'string' || !/^tt\d+$/.test(it._id)) continue;
    if (it.type !== stremioType) continue;
    seen.add(it._id);

    const st = it.state || {};
    const inLibrary = !it.removed && !it.temp;
    const watchedMs = Number(st.overallTimeWatched) || 0;
    const timeWatched = Number(st.timeWatched) || 0;
    const dur = Number(st.duration) || 0;
    const finished =
      (Number(st.timesWatched) || 0) > 0 ||
      (Number(st.flaggedWatched) || 0) > 0 ||
      (dur > 0 && timeWatched >= dur * 0.7);
    const last = Date.parse(st.lastWatched || it._mtime || '');
    const days = Number.isNaN(last) ? 365 : (now - last) / DAY;

    let w = 0;
    let negative = 0;
    if (stremioType === 'series') {
      const hours = watchedMs / 3_600_000;
      if (hours >= 0.25) w = Math.min(1.6, 0.5 + hours / 8);
      else if (finished) w = 0.6;
      else if (hours > 0 && !inLibrary && days > 7) negative = -0.5;
      else if (inLibrary) w = 0.35;
    } else if (finished) w = 1;
    else if (watchedMs > 40 * 60_000) w = 0.75;
    else if (watchedMs > 15 * 60_000) w = 0.3;
    else if (watchedMs > 0 && !inLibrary && days > 3 && (dur === 0 || dur > 45 * 60_000)) negative = -0.6;
    else if (inLibrary) w = 0.35;

    // Yarım kalan film (devam et kataloğu için)
    if (stremioType === 'movie' && !finished && !it.removed && dur > 0 && timeWatched > 5 * 60_000 && timeWatched < dur * 0.9 && days < 180) {
      inProgress.push({ imdb: it._id, name: it.name, pct: Math.round((timeWatched / dur) * 100), last });
    }
    // Takip edilen dizi (yeni bölüm kataloğu için)
    if (stremioType === 'series' && !it.removed && watchedMs > 30 * 60_000 && typeof st.video_id === 'string') {
      const [, s, e] = st.video_id.split(':').map(Number);
      if (Number.isInteger(s) && Number.isInteger(e)) inProgress.push({ imdb: it._id, name: it.name, season: s, episode: e, last });
    }

    const name = it.name || it._id;
    if (negative < 0) {
      negatives.push({ imdb: it._id, name, weight: negative, last });
      continue;
    }
    if (w <= 0) continue;
    w *= 0.35 + 0.65 * decay(Number.isNaN(last) ? NaN : last, now);
    seeds.push({ imdb: it._id, name, weight: w, last: Number.isNaN(last) ? 0 : last });
  }
  seeds.sort((a, b) => b.weight - a.weight);
  inProgress.sort((a, b) => (b.last || 0) - (a.last || 0));
  return { seeds, seen, negatives, inProgress };
}

/** Bütün kaynakları (Stremio, Trakt, elle beğeniler) tek profilde birleştirir. */
export function mergeProfile(stremioType, { library = [], trakt = [], likes = [], dislikes = [] }, now = Date.now()) {
  const lib = analyzeLibrary(library, stremioType, now);
  const seen = new Set(lib.seen);
  const entries = new Map();
  const put = (e) => {
    const cur = entries.get(e.imdb);
    if (!cur) return entries.set(e.imdb, { ...e });
    cur.last = Math.max(cur.last || 0, e.last || 0);
    if (e.explicit || e.manual) {
      if (!cur.manual) Object.assign(cur, { weight: e.weight, explicit: true, manual: e.manual });
    } else if (!cur.explicit && !cur.manual) {
      cur.weight = cur.weight < 0 || e.weight < 0 ? Math.min(cur.weight, e.weight) : Math.max(cur.weight, e.weight);
    }
  };

  for (const s of lib.seeds) put(s);
  for (const n of lib.negatives) put(n);
  for (const s of trakt) {
    if (s.type !== stremioType) continue;
    seen.add(s.imdb);
    const d = decay(s.last, now);
    const weight = s.explicit ? s.weight * (0.7 + 0.3 * d) : s.weight * (0.35 + 0.65 * d);
    put({ imdb: s.imdb, name: s.name, weight, last: s.last || 0, explicit: s.explicit });
  }
  for (const l of likes) {
    if (l.type !== stremioType) continue;
    seen.add(l.id);
    put({ imdb: l.id, name: l.name, weight: 1.5, last: 0, manual: true, liked: true });
  }
  for (const l of dislikes) {
    if (l.type !== stremioType) continue;
    seen.add(l.id);
    put({ imdb: l.id, name: l.name, weight: -1.2, last: 0, manual: true });
  }

  const all = [...entries.values()];
  const seeds = all.filter((e) => e.weight > 0).sort((a, b) => b.weight - a.weight);
  const negatives = all.filter((e) => e.weight < 0).sort((a, b) => a.weight - b.weight);
  let recent = seeds.filter((e) => e.last > 0 && e.weight >= 0.5).sort((a, b) => b.last - a.last);
  if (recent.length === 0) recent = seeds.filter((e) => e.liked);
  return { seeds, negatives, seen, recent, inProgress: lib.inProgress };
}

/** Kişisel veri kaynağı var mı? */
export const hasPersonalSource = (cfg) =>
  Boolean(cfg.authKey || cfg.likes.length || (cfg.trakt && traktConnected()));

export async function loadSources(cfg) {
  const key = `${settingsVersion()}:${cfg.authKey}:${cfg.trakt?.clientId || ''}:${cfg.likes.length}:${cfg.dislikes.length}`;
  return profileCache.wrap(key, async () => {
    const errors = [];
    const [library, trakt] = await Promise.all([
      cfg.authKey ? getLibrary(cfg.authKey).catch((e) => (errors.push(e.message), [])) : [],
      cfg.trakt && traktConnected() ? traktSignals(cfg.trakt).catch((e) => (errors.push(e.message), [])) : [],
    ]);
    if (errors.length) console.error('Profil kaynakları:', errors.join(' | '));
    return { library, trakt, likes: cfg.likes, dislikes: cfg.dislikes, errors };
  });
}

export async function getProfile(cfg, stremioType) {
  const sources = await loadSources(cfg);
  return mergeProfile(stremioType, sources);
}

export function clearProfileCache() {
  profileCache.map.clear();
}
