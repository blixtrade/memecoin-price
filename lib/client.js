// Tiny client for https://memecoinapi.com — zero dependencies, Node 18+.
export const API = (process.env.MEMECOINAPI_URL || 'https://api.memecoinapi.com').replace(/\/$/, '');
export const KEY_URL = 'https://memecoinapi.com/keys';

export class MemecoinApiError extends Error {
  constructor(message, status, code) { super(message); this.name = 'MemecoinApiError'; this.status = status; this.code = code; }
}

/** Call one memecoinapi.com endpoint and return its `data`. */
export async function call(path, { key = process.env.MEMECOINAPI_KEY, query, body, timeoutMs = 30000 } = {}) {
  if (!key) throw new MemecoinApiError(`No API key. Make one at ${KEY_URL}, then: export MEMECOINAPI_KEY=c2a_...`, 401, 'missing_api_key');
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const qs = q.toString();
  const res = await fetch(API + path + (qs ? '?' + qs : ''), {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${key}`, accept: 'application/json', 'user-agent': 'memecoinapi-oss', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  let json = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new MemecoinApiError(json?.error?.message || `HTTP ${res.status}`, res.status, json?.error?.code);
  return json?.data;
}

/** Path segment for an address, checked so a typo fails before it costs a call. */
export function addr(s, what = 'address') {
  if (typeof s !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) throw new MemecoinApiError(`That doesn't look like a Solana ${what}: ${s}`, 400, 'bad_address');
  return encodeURIComponent(s);
}
