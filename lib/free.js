// Zero-key public fallback using DexScreener (https://api.dexscreener.com).
import { addr } from './client.js';

function pickBestPair(pairs, mint) {
  const matching = (pairs || []).filter((p) => p.chainId === 'solana' && p.baseToken?.address === mint);
  matching.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  return matching[0] || null;
}

function toRecord(mint, pair) {
  if (!pair) return { mint, symbol: null, price_usd: null, price_sol: null, price_change_24h_pct: null, liquidity_usd: null, source: 'dexscreener' };
  return {
    mint,
    symbol: pair.baseToken?.symbol || null,
    price_usd: pair.priceUsd != null ? Number(pair.priceUsd) : null,
    price_sol: pair.priceNative != null ? Number(pair.priceNative) : null,
    price_change_24h_pct: pair.priceChange?.h24 != null ? Number(pair.priceChange.h24) : null,
    liquidity_usd: pair.liquidity?.usd != null ? Number(pair.liquidity.usd) : null,
    source: 'dexscreener',
  };
}

/** Fetch live USD/SOL price for one or up to 30 Solana mints without an API key (DexScreener). */
export async function freePrice(mints, { timeoutMs = 15000 } = {}) {
  const list = Array.isArray(mints) ? mints : [mints];
  list.forEach((m) => addr(m, 'mint'));
  const res = await fetch('https://api.dexscreener.com/latest/dex/tokens/' + list.slice(0, 30).join(','), {
    headers: { accept: 'application/json', 'user-agent': 'blixtrade-oss' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`DexScreener HTTP ${res.status}`);
  const json = await res.json();
  const pairs = json?.pairs || [];
  if (!Array.isArray(mints)) return toRecord(list[0], pickBestPair(pairs, list[0]));
  const prices = {};
  for (const m of list) prices[m] = toRecord(m, pickBestPair(pairs, m));
  return { prices, source: 'dexscreener' };
}
