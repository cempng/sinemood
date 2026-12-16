import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'izleme-rehberi-test-'));
delete process.env.TMDB_API_KEY;

// --- Sahte TMDB + Stremio API ---
const DAY = 86400_000;
const now = Date.now();
const iso = (d) => new Date(d).toISOString();
const movie = (id, extra = {}) => ({
  id, title: `Film ${id}`, overview: '', genre_ids: [878], vote_average: 8, vote_count: 5000,
  release_date: '2020-01-01', poster_path: `/p${id}.jpg`, media_type: 'movie', ...extra,
});
const tt = (n) => `tt${String(n).padStart(7, '0')}`;

const library = [
  // bitirilmiş bilim kurgu filmi (tmdb 1)
  { _id: tt(1), type: 'movie', name: 'Başlangıç', state: { timesWatched: 1, lastWatched: iso(now - 5 * DAY) } },
  // 50 dk izlenmiş (tmdb 2), yarım kalan: %56
  { _id: tt(2), type: 'movie', name: 'Yıldızlararası', state: { overallTimeWatched: 50 * 60_000, timeWatched: 50 * 60_000, duration: 90 * 60_000, lastWatched: iso(now - 30 * DAY) } },
  // kütüphanede ama izlenmemiş: önerilmemeli
  { _id: tt(10), type: 'movie', name: 'İzlenecek', state: {} },
  // 5 dk açılıp bırakılmış, kütüphanede değil: beğenmedin (tmdb 3)
  { _id: tt(3), type: 'movie', name: 'Sıkıcı Film', temp: true, state: { overallTimeWatched: 5 * 60_000, duration: 120 * 60_000, lastWatched: iso(now - 20 * DAY) } },
  // dizi: 2. sezon 3. bölümde kalmış (tmdb 100)
  { _id: tt(100), type: 'series', name: 'Dizi', state: { overallTimeWatched: 10 * 3_600_000, video_id: `${tt(100)}:2:3`, lastWatched: iso(now - 2 * DAY) } },
  { _id: 'local:abc', type: 'movie', name: 'x', state: {} },
];

const traktCalls = [];
function traktMock(pathname, body, headers) {
  const json = (status, b) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  traktCalls.push({ pathname, body, headers });
  if (pathname === '/oauth/device/code') return json(200, { device_code: 'DEV', user_code: 'ABCD1234', verification_url: 'https://auth.trakt.tv/activate', expires_in: 600, interval: 5 });
  if (pathname === '/oauth/device/token') {
    if (traktCalls.filter((c) => c.pathname === pathname).length === 1) return json(400, { error: 'authorization_pending' });
    return json(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 604800, created_at: Math.floor(Date.now() / 1000) });
  }
  return json(404, {});
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const ok = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

  if (url.host === 'auth.trakt.tv') return traktMock(url.pathname, JSON.parse(init.body), init.headers);

  if (url.host === 'api.strem.io') {
    const body = JSON.parse(init.body);
    if (url.pathname.endsWith('/datastoreGet')) {
      assert.equal(body.authKey, 'AUTH');
      return ok({ result: library });
    }
    return ok({ error: { message: 'bilinmiyor' } });
  }

  assert.equal(url.searchParams.get('api_key'), 'KEY');
  const p = url.pathname.replace('/3', '');
  let m;
  if ((m = p.match(/^\/find\/tt0*(\d+)$/))) {
    const n = Number(m[1]);
    if (n >= 100 && n < 500) return ok({ movie_results: [], tv_results: [{ id: n, name: n === 100 ? 'Dizi' : `Dizi ${n}`, genre_ids: [18], vote_average: 8, vote_count: 900 }] });
    return ok({ movie_results: [movie(n, n === 3 ? { genre_ids: [27] } : {})], tv_results: [] });
  }
  if ((m = p.match(/^\/(movie|tv)\/(\d+)\/external_ids$/))) {
    const n = Number(m[2]);
    if (n === 99) return ok({ imdb_id: null }); // IMDb'siz öğe atılmalı
    return ok({ imdb_id: tt(n) });
  }
  if ((m = p.match(/^\/movie\/(\d+)\/recommendations$/))) {
    const seed = Number(m[1]);
    if (url.searchParams.get('page') === '2') return ok({ results: [] });
    const lists = {
      // 11 iki tohumda ortak -> üstte; 10 kütüphanede, 2 tohum -> çıkmalı; 14 ile 11 aynı seri
      1: [movie(10), movie(12, { genre_ids: [27] }), movie(11), movie(2), movie(99), movie(14)],
      2: [movie(11), movie(13, { vote_count: 5 }), movie(15)],
      10: [movie(11)],
      3: [movie(15), movie(15)], // beğenilmeyen filmin benzeri -> aşağı inmeli
    };
    return ok({ results: lists[seed] || [] });
  }
  if ((m = p.match(/^\/movie\/(\d+)\/credits$/))) {
    return ok({ crew: [{ id: 900, name: 'Yönetmen Y', job: 'Director' }], cast: [{ id: 901, name: 'Oyuncu O', order: 0 }] });
  }
  if (p === '/person/900/movie_credits') return ok({ crew: [movie(20, { job: 'Director' }), movie(1, { job: 'Director' })], cast: [] });
  if (p === '/person/901/movie_credits') return ok({ cast: [movie(21)], crew: [] });
  if ((m = p.match(/^\/movie\/(\d+)$/))) {
    const n = Number(m[1]);
    return ok({ id: n, belongs_to_collection: n === 11 || n === 14 ? { id: 777 } : null });
  }
  if (p === '/tv/100') {
    return ok({ id: 100, name: 'Dizi', genres: [{ id: 18 }], last_episode_to_air: { season_number: 2, episode_number: 5, air_date: iso(now - 3 * DAY).slice(0, 10) } });
  }
  if (p.startsWith('/tv/') && p.endsWith('/recommendations')) return ok({ results: [] });
  if (p.startsWith('/tv/') && p.endsWith('/aggregate_credits')) return ok({ cast: [] });
  if (p === '/discover/movie') {
    if (url.searchParams.get('with_watch_providers')) {
      assert.equal(url.searchParams.get('watch_region'), 'TR');
      return ok({ results: [movie(600)] });
    }
    if (url.searchParams.get('with_origin_country') === 'TR') return ok({ results: [movie(700)] });
    return ok({ results: [movie(500), movie(99), movie(501)] });
  }
  if (p === '/discover/tv') return ok({ results: [] });
  if (p === '/trending/tv/week') return ok({ results: [{ id: 700, name: 'Trend Dizi', genre_ids: [18], vote_average: 7, vote_count: 100 }] });
  return new Response('not found', { status: 404 });
};

const { resolveConfig, encodeConfig, normalizeSettings } = await import('../src/config.js');
const { _setSettingsForTest } = await import('../src/settings.js');
const { buildManifest, handleCatalog } = await import('../src/catalogs.js');
const { analyzeLibrary, mergeProfile } = await import('../src/profile.js');
const { getTonight } = await import('../src/recommend.js');
const { _setImdbForTest } = await import('../src/imdbData.js');
const { isNewer } = await import('../src/update.js');

_setSettingsForTest({});
const cfg = resolveConfig(encodeConfig({ tmdbKey: 'KEY', authKey: 'AUTH' }));
const ids = (metas) => metas.map((m) => m.id);

test('manifest: kişisel kaynak yoksa kişisel kataloglar gizlenir', () => {
  const withAuth = buildManifest(cfg);
  assert.ok(withAuth.catalogs.some((c) => c.id === 'ir.rec'));
  assert.ok(withAuth.catalogs.some((c) => c.id === 'ir.continue'));
  const noAuth = buildManifest(resolveConfig(encodeConfig({ tmdbKey: 'KEY' })));
  assert.ok(!noAuth.catalogs.some((c) => c.id === 'ir.rec'));
  assert.ok(noAuth.catalogs.some((c) => c.id === 'ir.imdb'));
  // sadece elle beğeni: kişisel var ama "yarım kalanlar" (Stremio gerekir) yok
  const likesOnly = buildManifest(resolveConfig(encodeConfig({ tmdbKey: 'KEY', likes: [{ id: tt(1), type: 'movie', name: 'A' }] })));
  assert.ok(likesOnly.catalogs.some((c) => c.id === 'ir.rec'));
  assert.ok(!likesOnly.catalogs.some((c) => c.id === 'ir.continue'));
  assert.equal(buildManifest(resolveConfig('')).behaviorHints.configurationRequired, true);
});

test('platform katalogları manifestte ve bölgeye göre sorgulanır', async () => {
  const c = resolveConfig(encodeConfig({ tmdbKey: 'KEY', providers: [{ id: 8, name: 'Netflix' }] }));
  const m = buildManifest(c);
  const prov = m.catalogs.find((x) => x.id === 'ir.prov.8' && x.type === 'movie');
  assert.equal(prov.name, 'Netflix: Popüler Filmler');
  assert.deepEqual(ids(await handleCatalog(c, 'movie', 'ir.prov.8', {})), [tt(600)]);
});

test('ayarlar doğrulanır, bozuk değerler atılır', () => {
  const s = normalizeSettings({ lang: 'xx yy', catalogs: ['rec', 'bogus'], likes: [{ id: 'kötü', type: 'movie' }, { id: tt(5), type: 'series', name: 'D' }] });
  assert.equal(s.lang, 'tr-TR');
  assert.deepEqual(s.catalogs, ['rec']);
  assert.deepEqual(s.likes, [{ id: tt(5), type: 'series', name: 'D' }]);
  assert.equal(resolveConfig('%%%bozuk').authKey, '');
});

test('kütüphane analizi: ağırlık, beğenmeme ve yarım kalanlar', () => {
  const { seeds, seen, negatives, inProgress } = analyzeLibrary(library, 'movie', now);
  assert.deepEqual([...seen].sort(), [tt(1), tt(10), tt(2), tt(3)].sort());
  assert.equal(seeds[0].imdb, tt(1));
  assert.deepEqual(negatives.map((n) => n.imdb), [tt(3)]);
  assert.deepEqual(inProgress.map((p) => [p.imdb, p.pct]), [[tt(2), 56]]);
  const series = analyzeLibrary(library, 'series', now);
  assert.deepEqual(series.inProgress.map((p) => [p.season, p.episode]), [[2, 3]]);
});

test('profil birleştirme: Trakt puanı ve elle beğeni öncelikli', () => {
  const p = mergeProfile('movie', {
    library,
    trakt: [
      { imdb: tt(1), type: 'movie', name: 'Başlangıç', weight: -1.4, explicit: true, last: now }, // 2/10 verdi
      { imdb: tt(50), type: 'movie', name: 'Trakt Film', weight: 1, last: now - DAY },
    ],
    likes: [{ id: tt(60), type: 'movie', name: 'Sevdiğim' }],
    dislikes: [{ id: tt(2), type: 'movie', name: 'Yıldızlararası' }],
  }, now);
  assert.ok(p.negatives.some((n) => n.imdb === tt(1)), 'düşük Trakt puanı izlenme sinyalini ezer');
  assert.ok(p.negatives.some((n) => n.imdb === tt(2)), 'elle beğenmeme her şeyi ezer');
  assert.equal(p.seeds[0].imdb, tt(60));
  assert.ok(p.seen.has(tt(50)) && p.seen.has(tt(60)));
  assert.equal(p.recent[0].imdb, tt(50));
});

test('en yüksek puanlı katalog IMDb kimlikleri döndürür', async () => {
  const metas = await handleCatalog(cfg, 'movie', 'ir.top', {});
  assert.deepEqual(ids(metas), [tt(500), tt(501)]);
  assert.equal(metas[0].genres[0], 'Bilim Kurgu');
});

test('kişisel öneriler: görülenleri çıkarır, ortakları öne alır, seri tekrarını ve beğenilmeyen benzerlerini bastırır', async () => {
  const metas = await handleCatalog(cfg, 'movie', 'ir.rec', {});
  const list = ids(metas);
  assert.equal(list[0], tt(11), 'iki tohumun ortak önerisi ilk sırada olmalı');
  for (const id of [tt(10), tt(2), tt(13), tt(3)]) assert.ok(!list.includes(id), `${id} önerilmemeli`);
  assert.ok(!list.includes(tt(14)), 'aynı seriden ikinci film elenmeli');
  assert.match(metas[0].description, /izlediğin için/);
  const horror = await handleCatalog(cfg, 'movie', 'ir.rec', { genre: 'Korku' });
  assert.deepEqual(ids(horror), [tt(12)]);
});

test('son izlediklerine benzer: not ve sıralama', async () => {
  const metas = await handleCatalog(cfg, 'movie', 'ir.because', {});
  assert.ok(metas.length > 0);
  assert.match(metas[0].description, /Çünkü Başlangıç izledin/);
  assert.ok(!ids(metas).includes(tt(10)));
});

test('sevdiğin yönetmen ve oyuncular', async () => {
  const metas = await handleCatalog(cfg, 'movie', 'ir.people', {});
  assert.deepEqual(ids(metas).sort(), [tt(20), tt(21)]);
  assert.match(metas.find((m) => m.id === tt(20)).description, /🎬 Yönetmen Y/);
});

test('yarım kalan filmler ve yeni bölümü çıkan diziler', async () => {
  const movies = await handleCatalog(cfg, 'movie', 'ir.continue', {});
  assert.deepEqual(ids(movies), [tt(2)]);
  assert.match(movies[0].description, /%56 izlendi/);
  const series = await handleCatalog(cfg, 'series', 'ir.continue', {});
  assert.deepEqual(ids(series), [tt(100)]);
  assert.match(series[0].description, /2\. sezon 5\. bölüm/);
});

test('bu akşam ne izlesem: günlük sabit seçim', async () => {
  const a = await getTonight(cfg, 'movie', new Date('2026-12-16'));
  const b = await getTonight(cfg, 'movie', new Date('2026-12-16'));
  assert.deepEqual(ids(a), ids(b));
  assert.ok(a.length > 0 && a.length <= 12);
});

test('IMDb Top 250 ve IMDb puanı', async () => {
  _setImdbForTest([
    { id: tt(500), rating: 9.3, votes: 3_000_000 },
    { id: tt(100), rating: 9.5, votes: 2_000_000 }, // dizi: film listesine girmemeli
    { id: tt(501), rating: 9.0, votes: 2_000_000 },
  ]);
  const top = await handleCatalog(cfg, 'movie', 'ir.imdb', {});
  assert.deepEqual(ids(top), [tt(500), tt(501)]);
  assert.equal(top[0].imdbRating, '9.3');
  assert.match(top[0].description, /🏆 IMDb #1/);
  assert.match(top[0].description, /IMDb 9\.3 \(3\.000\.000 oy\)/);
  const series = await handleCatalog(cfg, 'series', 'ir.imdb', {});
  assert.deepEqual(ids(series), [tt(100)]);
});

test('Türk yapımları kataloğu', async () => {
  assert.deepEqual(ids(await handleCatalog(cfg, 'movie', 'ir.turkish', {})), [tt(700)]);
});

test('dizi trend kataloğu çalışır', async () => {
  const trend = await handleCatalog(cfg, 'series', 'ir.trend', {});
  assert.equal(trend[0].id, tt(700));
  assert.equal(trend[0].type, 'series');
});

test('İngilizce seçilince katalog, tür ve açıklamalar İngilizce olur', async () => {
  const en = resolveConfig(encodeConfig({ tmdbKey: 'KEY', authKey: 'AUTH', lang: 'en-US' }));
  const m = buildManifest(en);
  const names = m.catalogs.map((c) => c.name);
  assert.ok(names.includes('Top Rated Movies'));
  assert.ok(names.includes('Series For You'));
  assert.ok(!names.some((n) => /Film|Dizi|Özel/.test(n)), names.join(', '));
  assert.ok(m.catalogs.find((c) => c.id === 'ir.top').genres.includes('Science Fiction'));
  assert.match(m.description, /recommendations/);

  const top = await handleCatalog(en, 'movie', 'ir.top', { genre: 'Science Fiction' });
  assert.equal(top[0].genres[0], 'Science Fiction');

  const rec = await handleCatalog(en, 'movie', 'ir.rec', {});
  assert.match(rec[0].description, /Because you watched/);
  const horror = await handleCatalog(en, 'movie', 'ir.rec', { genre: 'Korku' });
  assert.deepEqual(ids(horror), [tt(12)]);
});

test('sürüm karşılaştırma', () => {
  assert.equal(isNewer('v1.10.0', '1.9.3'), true);
  assert.equal(isNewer('1.2.0', '1.2.0'), false);
  assert.equal(isNewer('1.1.9', '1.2.0'), false);
});

test('Trakt: Secret olmadan PKCE ile cihaz girişi', async () => {
  const { startDeviceAuth, pollDeviceAuth, traktConnected, traktDisconnect } = await import('../src/trakt.js');
  const crypto = await import('node:crypto');
  const trakt = { clientId: 'CID', clientSecret: '' };
  const code = await startDeviceAuth(trakt);
  assert.equal(code.user_code, 'ABCD1234');
  const start = traktCalls[0];
  assert.equal(start.body.code_challenge_method, 'S256');
  assert.equal(start.headers['trakt-api-key'], 'CID');
  assert.equal(await pollDeviceAuth(trakt, 'DEV'), 'pending');
  assert.equal(await pollDeviceAuth(trakt, 'DEV'), 'ok');
  const poll = traktCalls[2].body;
  assert.equal(poll.code, 'DEV');
  assert.ok(!('client_secret' in poll), 'boş Secret gönderilmemeli');
  const expected = crypto.createHash('sha256').update(poll.code_verifier).digest('base64url');
  assert.equal(expected, start.body.code_challenge, 'verifier, challenge ile eşleşmeli');
  assert.ok(traktConnected());
  traktDisconnect();
  assert.ok(!traktConnected());
});
