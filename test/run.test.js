import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, view, API, prices, MemecoinApiError } from '../index.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const routes = {
  "/v1/memecoin/token/8o9YbJHdhhpJgyPoWDRZBqvJkKCiKZYuVkW6Qpccpump/price": "price",
  "/v1/memecoin/prices": "prices"
};
let calls = [];
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  calls.push({ url: String(url), init });
  const name = routes[u.pathname + u.search] ?? routes[u.pathname];
  if (!name) return new Response(JSON.stringify({ error: { message: 'unexpected ' + u.pathname + u.search } }), { status: 404 });
  return new Response(JSON.stringify({ data: fx[name], cost_usd: 0.001, cached: false }), { status: 200, headers: { 'content-type': 'application/json' } });
};
process.env.MEMECOINAPI_KEY = 'c2a_test';

const cases = [
  {
    "args": {
      "_": [
        "8o9YbJHdhhpJgyPoWDRZBqvJkKCiKZYuVkW6Qpccpump"
      ]
    },
    "path": "/v1/memecoin/token/8o9YbJHdhhpJgyPoWDRZBqvJkKCiKZYuVkW6Qpccpump/price",
    "body": null
  },
  {
    "args": {
      "_": [
        "8o9YbJHdhhpJgyPoWDRZBqvJkKCiKZYuVkW6Qpccpump",
        "ABrJEpdra4jrzaVkY4BSHHkjuuoBCVDA2A5aT6fppump"
      ]
    },
    "path": "/v1/memecoin/prices",
    "body": {
      "mints": [
        "8o9YbJHdhhpJgyPoWDRZBqvJkKCiKZYuVkW6Qpccpump",
        "ABrJEpdra4jrzaVkY4BSHHkjuuoBCVDA2A5aT6fppump"
      ]
    }
  }
];

for (const c of cases) {
  test('run ' + JSON.stringify(c.args), async () => {
    calls = [];
    const out = await run(c.args);
    assert.ok(out && out.text.length > 0, 'prints something');
    assert.ok(calls.some((x) => x.url === API + c.path), 'calls ' + c.path + ', got ' + calls.map((x) => x.url).join(', '));
    assert.equal(calls[0].init.headers.authorization, 'Bearer c2a_test');
    if (c.body) assert.deepEqual(JSON.parse(calls.find((x) => x.url === API + c.path).init.body), c.body);
  });
}

test('a missing key fails before any request', async () => {
  const k = process.env.MEMECOINAPI_KEY; delete process.env.MEMECOINAPI_KEY; calls = [];
  await assert.rejects(run(cases[0].args), (e) => e.code === 'missing_api_key');
  assert.equal(calls.length, 0);
  process.env.MEMECOINAPI_KEY = k;
});

test('an API error comes through with its message', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'Out of credit', code: 'insufficient_credit' } }), { status: 402 });
  await assert.rejects(run(cases[0].args), /Out of credit/);
  globalThis.fetch = f;
});

test('a bad address fails before any request', async () => {
  calls = [];
  await assert.rejects(run({ ...cases[0].args, _: ['not-an-address', ...cases[0].args._.slice(1)] }), (e) => e.code === 'bad_address');
  assert.equal(calls.length, 0);
});

test('prices rejects invalid batches before any request', () => {
  calls = [];
  const mint = cases[0].args._[0];
  for (const batch of [mint, [], Array(51).fill(mint)]) {
    assert.throws(() => prices(batch), (e) =>
      e instanceof MemecoinApiError && e.status === 400 && e.code === 'bad_mints');
  }
  assert.equal(calls.length, 0);
});


test('view guards a missing price_sol', () => { for (const price_sol of [null, undefined]) { const out = view({ mint: 'M', price_usd: 0.01, price_sol }); assert.ok(!out.includes('NaN')); assert.ok(!out.includes('0.000 SOL')); } });

test('repeated mints are deduplicated before choosing the endpoint (#5)', async () => {
  const mint = cases[0].args._[0];
  calls = [];
  await run({ _: [mint, mint] });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/price$/);
  assert.equal(calls[0].init.method, 'GET');
});

test('deduplication preserves order in batch and free modes (#5)', async () => {
  const mint = cases[0].args._[0];
  const other = '6Qsn6osXwShUYaqVqXGG7it27G29Ebc4HrcxisZRpump';
  const seen = [];
  const f = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    seen.push({ url: String(url), init });
    return new Response(JSON.stringify({ data: fx.prices, pairs: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await run({ _: [other, mint, other] });
    assert.deepEqual(JSON.parse(seen[0].init.body).mints, [other, mint]);
    const free = await run({ free: true, _: [mint, mint] });
    assert.equal(seen[1].url.split(mint).length - 1, 1);
    assert.equal(free.data.mint, mint);
    assert.equal(free.data.prices, undefined);
  } finally { globalThis.fetch = f; }
});
