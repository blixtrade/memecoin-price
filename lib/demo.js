import { readFileSync } from 'node:fs';

/** Run the CLI against bundled mainnet sample fixtures (no API key or network needed). */
export async function runDemo(run, userArgs = {}) {
  const spec = JSON.parse(readFileSync(new URL('./demo.json', import.meta.url), 'utf8'));
  const origFetch = globalThis.fetch;
  const origKey = process.env.MEMECOINAPI_KEY;
  process.env.MEMECOINAPI_KEY = 'c2a_demo';
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const hit = spec.routes[u.pathname + u.search]
      ?? spec.routes[u.pathname]
      ?? Object.entries(spec.routes).find(([p]) => new RegExp('^' + p + '$').test(u.pathname))?.[1];
    if (!hit) return new Response(JSON.stringify({ error: { message: 'No demo fixture for ' + u.pathname } }), { status: 404 });
    return new Response(JSON.stringify({ data: spec.fixtures[hit], cost_usd: 0, cached: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const merged = { ...spec.args, ...userArgs, _: userArgs._?.length ? userArgs._ : (spec.args._ || []), watch: false, once: true };
    return await run(merged);
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.MEMECOINAPI_KEY;
    else process.env.MEMECOINAPI_KEY = origKey;
  }
}
