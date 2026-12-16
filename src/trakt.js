import fs from 'node:fs';
import { dataFile, DATA_DIR } from './paths.js';
import { VERSION } from './version.js';

/**
 * Trakt bağlantısı (isteğe bağlı). Kullanıcı kendi Trakt uygulamasını açar (Client ID + Secret),
 * "cihaz kodu" ile giriş yapar. Erişim anahtarları yalnızca bu bilgisayarda data/trakt-token.json'da durur.
 */
const API = 'https://api.trakt.tv';
const TOKEN_FILE = dataFile('trakt-token.json');

function headers(clientId, token) {
  const h = {
    'content-type': 'application/json',
    'trakt-api-version': '2',
    'trakt-api-key': clientId,
    'user-agent': `IzlemeRehberi/${VERSION}`,
  };
  if (token) h.authorization = `Bearer ${token}`;
  return h;
}

async function post(path, body, clientId) {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: headers(clientId),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function readToken() {
  try {
    return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeToken(tok) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const value = {
    access_token: tok.access_token,
    refresh_token: tok.refresh_token,
    expires_at: (tok.created_at ? tok.created_at * 1000 : Date.now()) + tok.expires_in * 1000,
  };
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(value));
  return value;
}

export function traktConnected() {
  return Boolean(readToken()?.refresh_token);
}

export function traktDisconnect() {
  try { fs.unlinkSync(TOKEN_FILE); } catch { /* yok */ }
}

/** 1. adım: kullanıcıya gösterilecek kodu alır. */
export async function startDeviceAuth(trakt) {
  const { status, data } = await post('/oauth/device/code', { client_id: trakt.clientId }, trakt.clientId);
  if (status !== 200 || !data?.device_code) throw new Error(`Trakt: Client ID geçersiz olabilir (HTTP ${status})`);
  return data; // { device_code, user_code, verification_url, expires_in, interval }
}

/** 2. adım: kullanıcı kodu girdi mi? 'pending' | 'slow' | 'ok' | hata */
export async function pollDeviceAuth(trakt, deviceCode) {
  const { status, data } = await post(
    '/oauth/device/token',
    { code: deviceCode, client_id: trakt.clientId, client_secret: trakt.clientSecret },
    trakt.clientId,
  );
  if (status === 200 && data?.access_token) {
    writeToken(data);
    return 'ok';
  }
  if (status === 400) return 'pending';
  if (status === 429) return 'slow';
  const reasons = { 404: 'kod geçersiz', 409: 'kod zaten kullanıldı', 410: 'kodun süresi doldu', 418: 'reddedildi', 401: 'Client Secret yanlış' };
  throw new Error(`Trakt: ${reasons[status] || `HTTP ${status}`}`);
}

async function accessToken(trakt) {
  let tok = readToken();
  if (!tok?.refresh_token) return null;
  if (Date.now() > tok.expires_at - 3600_000) {
    const { status, data } = await post(
      '/oauth/token',
      {
        refresh_token: tok.refresh_token,
        client_id: trakt.clientId,
        client_secret: trakt.clientSecret,
        redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
        grant_type: 'refresh_token',
      },
      trakt.clientId,
    );
    if (status !== 200 || !data?.access_token) {
      if (status === 400 || status === 401) traktDisconnect();
      throw new Error(`Trakt oturumu yenilenemedi (HTTP ${status}); ayar sayfasından tekrar bağlan.`);
    }
    tok = writeToken(data);
  }
  return tok.access_token;
}

async function get(trakt, token, path) {
  const res = await fetch(API + path, { headers: headers(trakt.clientId, token), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Trakt ${path}: HTTP ${res.status}`);
  return res.json();
}

/**
 * Trakt'tan izlenenler, puanlar ve izleme listesi.
 * Dönen kayıtlar: { imdb, type: 'movie'|'series', name, weight, last, explicit, seenOnly }
 */
export async function traktSignals(trakt) {
  if (!trakt?.clientId) return [];
  const token = await accessToken(trakt);
  if (!token) return [];
  const [wm, ws, rm, rs, lm, ls] = await Promise.all([
    get(trakt, token, '/sync/watched/movies'),
    get(trakt, token, '/sync/watched/shows'),
    get(trakt, token, '/sync/ratings/movies'),
    get(trakt, token, '/sync/ratings/shows'),
    get(trakt, token, '/sync/watchlist/movies'),
    get(trakt, token, '/sync/watchlist/shows'),
  ]);
  const out = [];
  const add = (obj, type, extra) => {
    const imdb = obj?.ids?.imdb;
    if (typeof imdb === 'string' && /^tt\d+$/.test(imdb)) out.push({ imdb, type, name: obj.title || imdb, ...extra });
  };
  for (const w of wm) add(w.movie, 'movie', { weight: w.plays > 1 ? 1.2 : 1, last: Date.parse(w.last_watched_at) });
  for (const w of ws) {
    const eps = (w.seasons || []).reduce((a, s) => a + (s.episodes?.length || 0), 0);
    add(w.show, 'series', { weight: Math.min(1.6, 0.5 + eps / 15), last: Date.parse(w.last_watched_at) });
  }
  // Puan: 10 → 1.8, 8 → 1.0, 6 → 0.2, 5 → -0.2, 1 → -1.8
  for (const r of rm) add(r.movie, 'movie', { weight: (r.rating - 5.5) / 2.5, last: Date.parse(r.rated_at), explicit: true });
  for (const r of rs) add(r.show, 'series', { weight: (r.rating - 5.5) / 2.5, last: Date.parse(r.rated_at), explicit: true });
  for (const l of lm) add(l.movie, 'movie', { weight: 0.25, last: Date.parse(l.listed_at), seenOnly: false });
  for (const l of ls) add(l.show, 'series', { weight: 0.25, last: Date.parse(l.listed_at), seenOnly: false });
  return out;
}
