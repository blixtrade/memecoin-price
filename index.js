export { freePrice } from './lib/free.js';
import { call, addr, API, KEY_URL, MemecoinApiError } from './lib/client.js';
import { usd, pct, num, short, ago, yes, table } from './lib/format.js';
export { API, KEY_URL, MemecoinApiError };
export const USAGE = 'Usage: memecoin-price <mint> [more mints...] [--json | --csv]';

/** One coin's price in USD and SOL. */
export const price = (mint, o = {}) => call('/v1/memecoin/token/' + addr(mint, 'mint') + '/price', o);
/** One to 50 coins in one call. */
export const prices = (mints, o = {}) => {
  if (!Array.isArray(mints) || mints.length === 0 || mints.length > 50) {
    throw new MemecoinApiError('Expected an array of 1 to 50 mints.', 400, 'bad_mints');
  }
  mints.forEach((m) => addr(m, 'mint'));
  return call('/v1/memecoin/prices', { ...o, body: { mints } });
};

export function view(d) {
  if (d.prices) return table(Object.entries(d.prices).map(([mint, p]) => ({ mint, ...(p || {}) })), [['MINT', (r) => r.mint], ['USD', (r) => usd(r.price_usd)], ['SOL', (r) => r.price_sol == null ? '-' : Number(r.price_sol).toPrecision(4)], ['24H', (r) => pct(r.change_24h_pct)], ['LIQUIDITY', (r) => usd(r.liquidity_usd)]]);
  return [d.mint, 'Price:     ' + usd(d.price_usd) + '  (' + (d.price_sol == null ? '-' : Number(d.price_sol).toPrecision(4) + ' SOL') + ')', '24h:       ' + pct(d.price_change_24h_pct), 'Liquidity: ' + usd(d.liquidity_usd)].join('\n');
}

function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csv(d) {
  const header = 'mint,price_usd,price_sol,change_24h_pct,liquidity_usd';
  const rows = d.prices
    ? Object.entries(d.prices).map(([mint, p]) => ({ mint, ...(p || {}) }))
    : [d];
  const lines = rows.map((r) => [
    r.mint,
    r.price_usd,
    r.price_sol,
    r.change_24h_pct ?? r.price_change_24h_pct,
    r.liquidity_usd,
  ].map(csvCell).join(','));
  return [header, ...lines].join('\n');
}

export async function run(args) {
  const mints = [...new Set(args._)];
  if (args.free) { if (!mints.length) throw new Error(USAGE); const { freePrice } = await import('./lib/free.js'); const data = await freePrice(mints.length === 1 ? mints[0] : mints); return { data, text: view(data) }; }
  if (!mints.length) throw new Error(USAGE);
  const data = mints.length === 1 ? await price(mints[0]) : await prices(mints);
  return { data, text: view(data) };
}
