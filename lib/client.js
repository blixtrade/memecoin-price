// Tiny client for https://memecoinapi.com — zero dependencies, Node 18+.
export const API = (process.env.MEMECOINAPI_URL || 'https://api.memecoinapi.com').replace(/\/$/, '');
export const KEY_URL = 'https://memecoinapi.com/keys';

export class MemecoinApiError extends Error {
  constructor(message, status, code, retryAfter) {
    super(message);
    this.name = 'MemecoinApiError';
    this.status = status;
    this.code = code;
    if (retryAfter != null) this.retryAfter = retryAfter;
  }
  toJSON() {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      code: this.code,
      ...(this.retryAfter != null ? { retryAfter: this.retryAfter } : {}),
    };
  }
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, Math.max(0, ms));
    const onAbort = () => { clearTimeout(timer); reject(signal.reason); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(res) {
  const header = res?.headers?.get?.('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/** Call one memecoinapi.com endpoint and return its `data`. */
export async function call(path, { key = process.env.MEMECOINAPI_KEY, query, body, timeoutMs = 30000, signal, baseUrl, retry, baseDelayMs = 250 } = {}) {
  if (!key) throw new MemecoinApiError(`No API key. Make one at ${KEY_URL}, then: export MEMECOINAPI_KEY=c2a_...`, 401, 'missing_api_key');
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const qs = q.toString();
  const base = (baseUrl || process.env.MEMECOINAPI_URL || API).replace(/\/$/, '');
  const method = body ? 'POST' : 'GET';
  const retries = method === 'GET' && retry ? (retry === true ? 2 : Math.max(0, Math.floor(retry) || 0)) : 0;

  for (let attempt = 0; ; attempt++) {
    try {
      const reqSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
      const res = await fetch(base + path + (qs ? '?' + qs : ''), {
        method,
        headers: { authorization: `Bearer ${key}`, accept: 'application/json', 'user-agent': 'memecoinapi-oss', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: reqSignal,
      });
      let json = null;
      try { json = await res.json(); } catch { /* not JSON */ }
      if (!res.ok) {
        const retryMs = parseRetryAfterMs(res);
        const err = new MemecoinApiError(json?.error?.message || `HTTP ${res.status}`, res.status, json?.error?.code, retryMs != null ? Math.ceil(retryMs / 1000) : undefined);
        if (attempt < retries && (res.status === 429 || res.status >= 500)) {
          await sleep(retryMs != null ? retryMs : baseDelayMs * 2 ** attempt, signal);
          continue;
        }
        throw err;
      }
      return json?.data;
    } catch (error) {
      if (error instanceof MemecoinApiError) throw error;
      if (attempt >= retries || signal?.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
      await sleep(baseDelayMs * 2 ** attempt, signal);
    }
  }
}

/** Path segment for an address, checked so a typo fails before it costs a call. */
export function addr(s, what = 'address') {
  if (typeof s !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) throw new MemecoinApiError(`That doesn't look like a Solana ${what}: ${s}`, 400, 'bad_address');
  return encodeURIComponent(s);
}
