import fs from 'node:fs';
import path from 'node:path';

/** Basit TTL önbelleği. Promise saklayarak aynı anda gelen istekleri tek isteğe indirir. */
export class TtlCache {
  constructor(ttlMs, max = 5000) {
    this.ttl = ttlMs;
    this.max = max;
    this.map = new Map();
  }

  get(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.exp < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return e.v;
  }

  set(key, value, ttl = this.ttl) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { v: value, exp: Date.now() + ttl });
  }

  delete(key) {
    this.map.delete(key);
  }

  async wrap(key, fn, ttl) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const p = Promise.resolve().then(fn);
    this.set(key, p, ttl);
    try {
      return await p;
    } catch (err) {
      this.delete(key);
      throw err;
    }
  }
}

/** Diske yazılan anahtar/değer haritası (TMDB <-> IMDb kimlik eşleşmeleri için). */
export class PersistentMap {
  constructor(file) {
    this.file = file;
    this.map = new Map();
    this.dirty = false;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const [k, v] of Object.entries(raw)) this.map.set(k, v);
    } catch {
      /* dosya yoksa boş başla */
    }
    this.timer = setInterval(() => this.flush(), 30_000);
    this.timer.unref();
  }

  has(k) { return this.map.has(k); }
  get(k) { return this.map.get(k); }
  set(k, v) {
    this.map.set(k, v);
    this.dirty = true;
  }

  flush() {
    if (!this.dirty) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.map)));
      fs.renameSync(tmp, this.file);
      this.dirty = false;
    } catch (err) {
      console.error('Önbellek diske yazılamadı:', err.message);
    }
  }
}

/** Aynı anda en fazla n işin çalışmasına izin verir. */
export function limiter(n) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= n || queue.length === 0) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        active--;
        next();
      });
  };
  return (fn) => new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    next();
  });
}
