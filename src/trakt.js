import fs from 'node:fs';
import crypto from 'node:crypto';
import { dataFile, DATA_DIR } from './paths.js';
import { VERSION } from './version.js';

/**
 * Trakt bağlantısı (isteğe bağlı). Kullanıcı kendi Trakt uygulamasını açar ve "cihaz kodu" ile giriş yapar.
 * Yeni Trakt uygulamaları Client Secret vermiyor: bu durumda PKCE (code_challenge / code_verifier) kullanılır.
 * Eski uygulamalarda Secret girilmişse o da gönderilir. Giriş uç noktaları auth.trakt.tv, veriler api.trakt.tv.
 * Erişim anahtarları yalnızca bu bilgisayarda data/trakt-token.json'da durur.
 */
const API = 'https://api.trakt.tv';
const AUTH = 'https://auth.trakt.tv';
const TOKEN_FILE = dataFile('trakt-token.json');
const WEEK = 7 * 86400;

/** device_code -> code_verifier (giriş sırasında bellekte tutulur, 15 dk) */
const verifiers = new Map();

function pkcePair() {
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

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
  const res = await fetch(AUTH + path, {
    method: 'POST',
    headers: headers(clientId),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

/** Secret yalnızca girilmişse gönderilir. */
const withSecret = (trakt, body) => (trakt.clientSecret ? { ...body, client_secret: trakt.clientSecret } : body);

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
    expires_at: (tok.created_at ? tok.created_at * 1000 : Date.now()) + (Number(tok.expires_in) || WEEK) * 1000,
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
  const { verifier, challenge } = pkcePair();
  const { status, data } = await post(
    '/oauth/device/code',
    { client_id: trakt.clientId, code_challenge: challenge, code_challenge_method: 'S256' },
    trakt.clientId,
  );
  if (status !== 200 || !data?.device_code) throw new Error(`Trakt: Client ID geçersiz olabilir (HTTP ${status})`);
  verifiers.set(data.device_code, verifier);
  setTimeout(() => verifiers.delete(data.device_code), 15 * 60_000).unref();
  return data; // { device_code, user_code, verification_url, expires_in, interval }
}

/** 2. adım: kullanıcı kodu girdi mi? 'pending' | 'slow' | 'ok' | hata */
export async function pollDeviceAuth(trakt, deviceCode) {
  const body = { code: deviceCode, client_id: trakt.clientId };
  const verifier = verifiers.get(deviceCode);
  if (verifier) body.code_verifier = verifier;
  const { status, data } = await post('/oauth/device/token', withSecret(trakt, body), trakt.clientId);
  if (status === 200 && data?.access_token) {
    verifiers.delete(deviceCode);
    writeToken(data);
    return 'ok';
  }
  if (status === 400 && (!data?.error || data.error === 'authorization_pending')) return 'pending';
  if (status === 429 || data?.error === 'slow_down') return 'slow';
  const reasons = {
    404: 'kod geçersiz', 409: 'kod zaten kullanıldı', 410: 'kodun süresi doldu', 418: 'reddedildi',
    401: 'Client Secret yanlış (yeni Trakt uygulamalarında Secret alanını boş bırak)',
  };
  const detail = data?.error_description || data?.error;
  throw new Error(`Trakt: ${reasons[status] || `HTTP ${status}`}${detail ? ` (${detail})` : ''}`);
}

async function accessToken(trakt) {
  let tok = readToken();
  if (!tok?.refresh_token) return null;
  if (Date.now() > tok.expires_at - 3600_000) {
    // Yenileme anahtarı tek kullanımlıktır; başarılı yanıttaki yenisi hemen kaydedilir.
    const { status, data } = await post(
      '/oauth/token',
      withSecret(trakt, { refresh_token: tok.refresh_token, client_id: trakt.clientId, grant_type: 'refresh_token' }),
      trakt.clientId,
    );
    if (status !== 200 || !data?.access_token) {
      if (data?.error === 'invalid_grant' || status === 401) traktDisconnect();
      throw new Error(`Trakt oturumu yenilenemedi (HTTP ${status}${data?.error ? `, ${data.error}` : ''}); ayar sayfasından tekrar bağlan.`);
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
