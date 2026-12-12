// Small helpers for printing answers in a terminal.
export const usd = (n) => n == null ? '-' : n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'K' : n >= 1 ? '$' + n.toFixed(2) : '$' + Number(n).toPrecision(3);
export const pct = (n) => n == null ? '-' : (n > 0 ? '+' : '') + Number(n).toFixed(1) + '%';
export const num = (n, d = 2) => n == null ? '-' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d });
export const short = (a) => !a ? '-' : a.length > 12 ? a.slice(0, 4) + '…' + a.slice(-4) : a;
export const ago = (iso) => { if (!iso) return '-'; const s = (Date.now() - Date.parse(iso)) / 1000; return s < 90 ? Math.round(s) + 's' : s < 5400 ? Math.round(s / 60) + 'm' : s < 172800 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd'; };
export const yes = (b) => b == null ? '-' : b ? 'yes' : 'no';

/** Rows of objects as an aligned text table. cols = [[header, row => value], ...] */
export function table(rows, cols) {
  const cells = rows.map((r) => cols.map(([, f]) => String(f(r) ?? '-')));
  const w = cols.map(([h], i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  const line = (c) => c.map((x, i) => x.padEnd(w[i])).join('  ').trimEnd();
  return [line(cols.map(([h]) => h)), line(w.map((n) => '-'.repeat(n))), ...cells.map(line)].join('\n');
}
