#!/usr/bin/env node
import { parse } from './lib/args.js';
import { run, USAGE } from './index.js';

const args = parse(process.argv.slice(2));
if (args.help || args.h) { console.log(USAGE + '\n\nNeeds MEMECOINAPI_KEY (make one at https://memecoinapi.com/keys).'); process.exit(0); }
if (args.key) process.env.MEMECOINAPI_KEY = args.key;
try {
  const out = await run(args);
  if (out) console.log(args.json ? JSON.stringify(out.data, null, 2) : out.text);
} catch (e) {
  console.error('Error: ' + e.message);
  process.exitCode = 1;
}
