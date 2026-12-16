import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.js';
import { setupLogFile } from './log.js';
import { resolveConfig, normalizeSettings } from './config.js';
import { buildManifest, handleCatalog, installSignature } from './catalogs.js';
import { describeProfile, clearRecCache } from './recommend.js';
import { clearProfileCache } from './profile.js';
import { stremioLogin } from './stremioApi.js';
import { tmdbGet, tmdbToImdb, idStore } from './tmdb.js';
import { loadSettings, saveSettings, installedSignature, recordInstalled } from './settings.js';
import { startDeviceAuth, pollDeviceAuth, traktConnected, traktDisconnect } from './trakt.js';
import { ensureImdbData, imdbStatus } from './imdbData.js';
import { checkUpdate, updateInfo } from './update.js';
import { VERSION } from './version.js';
import { configurePage } from './configurePage.js';

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
setupLogFile();

const PORT = Number(process.env.PORT) || 7000;
// Varsayılan olarak yalnızca bu bilgisayardan erişilebilir.
const HOST = process.env.HOST || '127.0.0.1';
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const RESERVED = new Set(['manifest.json', 'catalog', 'configure', 'api', 'debug']);
const IMG = 'https://image.tmdb.org/t/p/w185';

/** Stremio'nun okuduğu uç noktalar herkese açık CORS; ayar uç noktaları değil. */
function send(res, status, body, type, { cors = false, maxAge = 0 } = {}) {
  const h = { 'content-type': type, 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' };
  if (cors) {
    h['access-control-allow-origin'] = '*';
    h['access-control-allow-headers'] = '*';
  }
  res.writeHead(status, h);
  res.end(body);
}
const json = (res, obj, opts = {}, status = 200) =>
  send(res, opts.status || status, JSON.stringify(obj), 'application/json; charset=utf-8', opts);

async function readJsonBody(req, limit = 200_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('İstek çok büyük');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function invalidate() {
  clearProfileCache();
  clearRecCache();
}

/** Ayar sayfasının kullandığı özel uç noktalar. */
async function api(req, res, url) {
  const p = url.pathname;
  const cfg = resolveConfig('');
  const body = req.method === 'POST' ? await readJsonBody(req) : {};

  if (p === '/api/status') {
    return json(res, {
      version: VERSION,
      update: updateInfo(),
      imdb: imdbStatus(),
      trakt: { configured: Boolean(cfg.trakt), connected: traktConnected() },
      installed: Boolean(installedSignature()),
      needsReinstall: Boolean(installedSignature()) && installedSignature() !== installSignature(cfg),
    });
  }
  if (p === '/api/settings' && req.method === 'GET') {
    return json(res, { settings: normalizeSettings(loadSettings()), serverHasKey: Boolean(process.env.TMDB_API_KEY) });
  }
  if (p === '/api/settings' && req.method === 'POST') {
    const next = normalizeSettings({ ...loadSettings(), ...body });
    saveSettings(next);
    invalidate();
    return json(res, { ok: true, settings: next });
  }
  if (p === '/api/stremio-login') {
    if (!body.email || !body.password) return json(res, { error: 'E-posta ve şifre gerekli' }, {}, 400);
    try {
      return json(res, { authKey: await stremioLogin(String(body.email), String(body.password)) });
    } catch (err) {
      return json(res, { error: err.message }, {}, 401);
    }
  }
  if (p === '/api/check-tmdb') {
    try {
      await tmdbGet(String(body.key || '').trim(), '/configuration', { _k: String(body.key).slice(-6) });
      return json(res, { ok: true });
    } catch (err) {
      return json(res, { ok: false, error: err.message }, {}, 400);
    }
  }
  if (p === '/api/search') {
    const q = (url.searchParams.get('q') || '').trim();
    if (!q || !cfg.tmdbKey) return json(res, { results: [] });
    const r = await tmdbGet(cfg.tmdbKey, '/search/multi', { query: q, language: cfg.lang, include_adult: false });
    const results = (r.results || [])
      .filter((x) => x.media_type === 'movie' || x.media_type === 'tv')
      .slice(0, 12)
      .map((x) => ({
        tmdbId: x.id,
        tmdbType: x.media_type,
        type: x.media_type === 'tv' ? 'series' : 'movie',
        name: x.title || x.name,
        year: (x.release_date || x.first_air_date || '').slice(0, 4),
        poster: x.poster_path ? IMG + x.poster_path : null,
      }));
    return json(res, { results });
  }
  if (p === '/api/resolve') {
    const imdb = await tmdbToImdb(cfg.tmdbKey, body.tmdbType === 'tv' ? 'tv' : 'movie', Number(body.tmdbId));
    return json(res, { imdb });
  }
  if (p === '/api/providers') {
    const region = /^[A-Z]{2}$/.test(url.searchParams.get('region') || '') ? url.searchParams.get('region') : cfg.region;
    const [m, tv] = await Promise.all(['movie', 'tv'].map((t) =>
      tmdbGet(cfg.tmdbKey, `/watch/providers/${t}`, { watch_region: region, language: cfg.lang }).catch(() => ({ results: [] }))));
    const map = new Map();
    for (const x of [...m.results, ...tv.results]) {
      const prio = x.display_priorities?.[region] ?? x.display_priority ?? 999;
      const cur = map.get(x.provider_id);
      if (!cur || prio < cur.prio) map.set(x.provider_id, { id: x.provider_id, name: x.provider_name, logo: x.logo_path ? IMG + x.logo_path : null, prio });
    }
    return json(res, { providers: [...map.values()].sort((a, b) => a.prio - b.prio).slice(0, 40) });
  }
  if (p === '/api/trakt/start') {
    const trakt = { clientId: String(body.clientId || '').trim(), clientSecret: String(body.clientSecret || '').trim() };
    if (!trakt.clientId) return json(res, { error: 'Client ID gerekli' }, {}, 400);
    saveSettings(normalizeSettings({ ...loadSettings(), trakt }));
    try {
      return json(res, await startDeviceAuth(trakt));
    } catch (err) {
      return json(res, { error: err.message }, {}, 400);
    }
  }
  if (p === '/api/trakt/poll') {
    if (!cfg.trakt) return json(res, { error: 'Trakt ayarı yok' }, {}, 400);
    try {
      const state = await pollDeviceAuth(cfg.trakt, String(body.device_code || ''));
      if (state === 'ok') invalidate();
      return json(res, { state });
    } catch (err) {
      return json(res, { state: 'error', error: err.message });
    }
  }
  if (p === '/api/shutdown' && req.method === 'POST') {
    // Tepsi uygulaması Stremio kapanınca çağırır: önbelleği diske yazıp çık.
    json(res, { ok: true });
    idStore.flush();
    setTimeout(() => process.exit(0), 100);
    return undefined;
  }
  if (p === '/api/trakt/disconnect') {
    traktDisconnect();
    invalidate();
    return json(res, { ok: true });
  }
  return json(res, { error: 'Not found' }, {}, 404);
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  // DNS rebinding koruması: yalnızca 127.0.0.1 / localhost adıyla gelen istekler.
  if (HOST === '127.0.0.1' && !ALLOWED_HOSTS.has(req.headers.host || '')) {
    return send(res, 403, 'Forbidden', 'text/plain');
  }
  const isApi = url.pathname.startsWith('/api/');
  if (url.pathname === '/api/ping') return json(res, { ok: true, version: VERSION }, { cors: true });
  if (isApi) {
    // Özel başlık zorunlu: başka bir web sitesi tarayıcı üzerinden bu uç noktaları çağıramaz.
    if (req.method === 'OPTIONS' || req.headers['x-izleme'] !== '1') return send(res, 403, 'Forbidden', 'text/plain');
    return api(req, res, url);
  }
  if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain', { cors: true });
  if (req.method !== 'GET') return json(res, { error: 'Not found' }, {}, 404);

  // --- Stremio eklenti protokolü: /[ayarlar]/manifest.json, /[ayarlar]/catalog/... ---
  const parts = url.pathname.split('/').filter(Boolean);
  let cfgStr = '';
  if (parts.length && !RESERVED.has(parts[0])) cfgStr = parts.shift();
  const cfg = resolveConfig(cfgStr);

  if (parts.length === 0 || parts[0] === 'configure') {
    return send(res, 200, configurePage(), 'text/html; charset=utf-8');
  }
  if (parts[0] === 'manifest.json') {
    recordInstalled(installSignature(cfg)); // Stremio manifesti yalnızca kurarken indirir
    return json(res, buildManifest(cfg), { cors: true, maxAge: 0 });
  }

  if (parts[0] === 'catalog' && parts.length >= 3) {
    const type = parts[1];
    const last = parts.length === 3 ? parts[2] : parts[3];
    const id = parts.length === 3 ? parts[2].replace(/\.json$/, '') : parts[2];
    const extra = parts.length >= 4 ? Object.fromEntries(new URLSearchParams(last.replace(/\.json$/, ''))) : {};
    const metas = await handleCatalog(cfg, type, id, extra);
    const personal = /^ir\.(rec|because|people|continue|tonight)$/.test(id);
    const maxAge = personal ? 1800 : 6 * 3600;
    return json(res, { metas, cacheMaxAge: maxAge, staleRevalidate: 3600 }, { cors: true, maxAge });
  }

  if (parts[0] === 'debug' && parts[1] === 'profile.json') {
    return json(res, await describeProfile(cfg));
  }

  return json(res, { error: 'Not found' }, {}, 404);
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error(`[${req.method} ${req.url?.replace(/^\/[^/]{20,}\//, '/<ayarlar>/')}]`, err.message);
    if (!res.headersSent) json(res, { metas: [], error: err.message }, { cors: true }, 500);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`Sinemood zaten çalışıyor (port ${PORT}). Ayarlar: http://127.0.0.1:${PORT}/configure`);
    process.exit(3); // tepsi uygulaması bunu "başka bir kopya çalışıyor" olarak anlar
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log(`Sinemood ${VERSION} çalışıyor. Ayarlar: http://127.0.0.1:${PORT}/configure`);
  ensureImdbData();
  checkUpdate();
  setInterval(() => { ensureImdbData(); checkUpdate(); }, 12 * 3600_000).unref();
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    idStore.flush();
    process.exit(0);
  });
}
