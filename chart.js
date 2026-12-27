export const pct = (n) => (n == null ? '—' : (n > 0 ? '+' : '') + (100 * n).toFixed(1) + '%')
export const stamp = (d) =>
  new Date(d).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
