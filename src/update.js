import { VERSION, UPDATE_REPO } from './version.js';

/** GitHub'daki son sürümü günde bir kontrol eder. UPDATE_REPO boşsa hiçbir şey yapmaz. */
let latest = null;
let checkedAt = 0;

const parse = (v) => String(v).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
export function isNewer(a, b) {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

export async function checkUpdate() {
  if (!UPDATE_REPO || Date.now() - checkedAt < 24 * 3600_000) return latest;
  checkedAt = Date.now();
  try {
    const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': `IzlemeRehberi/${VERSION}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return latest;
    const r = await res.json();
    latest = isNewer(r.tag_name, VERSION) ? { version: String(r.tag_name).replace(/^v/i, ''), url: r.html_url } : null;
  } catch {
    /* çevrimdışı olabilir */
  }
  return latest;
}

export const updateInfo = () => latest;
