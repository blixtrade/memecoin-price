#!/usr/bin/env node
import { parse } from './lib/args.js';
import { run, USAGE, csv } from './index.js';
import { runDemo } from './lib/demo.js';
import { styleOutput } from './lib/format.js';

const args = parse(process.argv.slice(2));
if (args.version || args.v || args._.includes('-v')) { const { readFileSync } = await import('node:fs'); console.log(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version); process.exit(0); }
if (args.help || args.h) {
  console.log(USAGE + '\n\nFlags: --free (live public data, no key)  --demo (offline sample, no key)  --json  --csv  --no-color  --key <key>\nNeeds MEMECOINAPI_KEY for live queries (https://memecoinapi.com/keys).');
  process.exit(0);
}
if (args.key) process.env.MEMECOINAPI_KEY = args.key;
try {
  const out = args.demo ? await runDemo(run, args) : await run(args);
  if (out) {
    if (args.json) {
      console.log(JSON.stringify(out.data, null, 2));
    } else if (args.csv) {
      console.log(csv(out.data));
    } else {
      const useColor = process.stdout.isTTY && !args['no-color'] && !process.env.NO_COLOR;
      console.log(useColor ? styleOutput(out.text) : out.text);
      if (args.demo) console.error('\n[demo mode — sample mainnet data; set MEMECOINAPI_KEY for live queries]');
    }
  }
} catch (e) {
  console.error('Error: ' + e.message);
  if (e?.code === 'missing_api_key') console.error('Tip: run with --free for live public data (no key) or --demo for offline sample output.');
  process.exitCode = 1;
}
