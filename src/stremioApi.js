/**
 * Stremio hesabının kütüphanesini / izleme geçmişini okur.
 * Stremio'nun web uygulamasının da kullandığı api.strem.io uç noktaları kullanılır.
 */
const API = 'https://api.strem.io/api/';

async function call(method, body) {
  const res = await fetch(API + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const msg = data.error?.message || data.error || `HTTP ${res.status}`;
    throw new Error(`Stremio API: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return data.result;
}

/** E-posta/şifre ile giriş yapar ve yalnızca authKey döndürür. Şifre saklanmaz. */
export async function stremioLogin(email, password) {
  const result = await call('login', { type: 'Login', email, password, facebook: false });
  if (!result?.authKey) throw new Error('Stremio girişi başarısız');
  return result.authKey;
}

/** Kütüphanedeki (izlenen + eklenen) tüm öğeleri döndürür. */
export async function getLibrary(authKey) {
  const result = await call('datastoreGet', {
    authKey,
    collection: 'libraryItem',
    ids: [],
    all: true,
  });
  return Array.isArray(result) ? result : [];
}
