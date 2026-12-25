import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { call, MemecoinApiError } from '../lib/client.js';

test('CLI --version and -v print package version without an API key', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const env = { ...process.env };
  delete env.MEMECOINAPI_KEY;
  for (const flag of ['--version', '-v']) {
    const r = spawnSync(process.execPath, [cli, flag], { encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), version);
  }
});

test('client supports baseUrl override and opt-in GET retry on 503', async () => {
  const origFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async (url) => {
    attempts++;
    assert.ok(String(url).startsWith('https://proxy.example.test/v1/test'));
    if (attempts === 1) return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: 503 });
    return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
  };
  try {
    const data = await call('/v1/test', { key: 'test_key', baseUrl: 'https://proxy.example.test/', retry: 1, baseDelayMs: 1 });
    assert.deepEqual(data, { ok: true });
    assert.equal(attempts, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('MemecoinApiError serializes cleanly with toJSON()', () => {
  const err = new MemecoinApiError('rate limited', 429, 'rate_limit', 5);
  assert.deepEqual(err.toJSON(), { name: 'MemecoinApiError', message: 'rate limited', status: 429, code: 'rate_limit', retryAfter: 5 });
});

test('--free fetches live price from DexScreener without an API key', async () => {
  const prevKey = process.env.MEMECOINAPI_KEY;
  const origFetch = globalThis.fetch;
  delete process.env.MEMECOINAPI_KEY;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /api\.dexscreener\.com\/latest\/dex\/tokens\//);
    return new Response(JSON.stringify({
      pairs: [{
        chainId: 'solana',
        baseToken: { address: 'So11111111111111111111111111111111111111112', symbol: 'SOL' },
        priceUsd: '185.5', priceNative: '1', priceChange: { h24: 4.2 }, liquidity: { usd: 9000000 }
      }]
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const { run } = await import('../index.js');
    const out = await run({ _: ['So11111111111111111111111111111111111111112'], free: true });
    assert.equal(out.data.price_usd, 185.5);
    assert.equal(out.data.source, 'dexscreener');
  } finally {
    globalThis.fetch = origFetch;
    if (prevKey !== undefined) process.env.MEMECOINAPI_KEY = prevKey;
  }
});

test('csv() formats single-mint and multi-mint outputs and CLI --demo --csv works offline', async () => {
  const { csv } = await import('../index.js');
  const single = csv({
    mint: 'MintA',
    price_usd: 1.25,
    price_sol: 0.01,
    price_change_24h_pct: 5.5,
    liquidity_usd: 10000,
  });
  assert.equal(single, 'mint,price_usd,price_sol,change_24h_pct,liquidity_usd\nMintA,1.25,0.01,5.5,10000');

  const multi = csv({
    prices: {
      MintA: { price_usd: 1.25, price_sol: 0.01, change_24h_pct: 5.5, liquidity_usd: 10000 },
      MintB: { price_usd: 2.5, price_sol: 0.02, change_24h_pct: -3.1, liquidity_usd: 25000 },
    },
  });
  assert.equal(
    multi,
    'mint,price_usd,price_sol,change_24h_pct,liquidity_usd\nMintA,1.25,0.01,5.5,10000\nMintB,2.5,0.02,-3.1,25000',
  );

  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const env = { ...process.env };
  delete env.MEMECOINAPI_KEY;
  const r = spawnSync(process.execPath, [cli, '--demo', '--csv'], { encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith('mint,price_usd,price_sol,change_24h_pct,liquidity_usd\n'));
});
