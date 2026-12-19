#!/usr/bin/env node
import { parse } from './lib/args.js';
import { run, USAGE } from './index.js';
import { runDemo } from './lib/demo.js';
import { styleOutput } from './lib/format.js';

const args = parse(process.argv.slice(2));
if (args.help || args.h) {
  console.log(USAGE + '\n\nFlags: --demo (offline sample, no key)  --json  --no-color  --key <key>\nNeeds MEMECOINAPI_KEY for live queries (https://memecoinapi.com/keys).');
  process.exit(0);
}
if (args.key) process.env.MEMECOINAPI_KEY = args.key;
try {
  const out = args.demo ? await runDemo(run, args) : await run(args);
  if (out) {
    if (args.json) {
      console.log(JSON.stringify(out.data, null, 2));
    } else {
      const useColor = process.stdout.isTTY && !args['no-color'] && !process.env.NO_COLOR;
      console.log(useColor ? styleOutput(out.text) : out.text);
      if (args.demo) console.error('\n[demo mode — sample mainnet data; set MEMECOINAPI_KEY for live queries]');
    }
  }
} catch (e) {
  console.error('Error: ' + e.message);
  if (e?.code === 'missing_api_key') console.error('Tip: run with --demo to preview real sample output with no API key.');
  process.exitCode = 1;
}
