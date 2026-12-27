import { compile, privateFields } from './query.js'

export const horizons = [1, 2, 4, 8]
const sum = (values) => values.reduce((a, b) => a + b, 0)
const mean = (values) => (values.length ? sum(values) / values.length : null)

// The browser and local runner use the same data contract and return arithmetic.
export function prepare({ columns, periods }) {
  if (
    !Array.isArray(columns) ||
    columns.some((k) => !/^[a-z_][a-z_0-9]*$/.test(k)) ||
    new Set(columns).size !== columns.length ||
    ![...privateFields].every((k) => columns.includes(k))
  ) {
    throw Error('Expected unique lowercase columns including id, entry and exit_return.')
  }
  if (!Array.isArray(periods) || periods.length === 0) throw Error('No quarters in this file.')
  const idx = Object.fromEntries(columns.map((k, i) => [k, i]))
  const fields = new Map()
  const calendar = []
  let total = 0
  const ids = new Set()
  for (const p of periods) {
    const dates = [p.signal, p.start, p.end]
    const span = Date.parse(p.end) - Date.parse(p.start)
    if (
      dates.some((d) => !/^\d{4}-\d\d-\d\d$/.test(d) || !Number.isFinite(Date.parse(d))) ||
      p.signal >= p.start ||
      span < 80 * 86400000 ||
      span > 100 * 86400000 ||
      (calendar.length && calendar.at(-1).end !== p.start)
    )
      throw Error('Expected consecutive quarterly dates with an earlier signal date.')
    const lookup = new Map()
    for (const row of p.rows) {
      const id = row[idx.id],
        ret = row[idx.exit_return]
      if (
        row.length !== columns.length ||
        id == null ||
        !['string', 'number'].includes(typeof id) ||
        lookup.has(id) ||
        typeof row[idx.entry] !== 'boolean' ||
        (ret !== null && (!Number.isFinite(ret) || ret < -1 || !row[idx.entry]))
      ) {
        throw Error('Check each company ID, entry flag and decimal return in ' + p.start + '.')
      }
      ids.add(id)
      lookup.set(id, row)
      for (let i = 0; i < row.length; i++) {
        const key = columns[i]
        if (privateFields.has(key) || row[i] === null) continue
        const type = typeof row[i]
        if (!fields.has(key)) fields.set(key, { index: i, type, count: 0 })
        const field = fields.get(key)
        if (
          !['number', 'string', 'boolean'].includes(type) ||
          field.type !== type ||
          (type === 'number' && !Number.isFinite(row[i]))
        )
          throw Error('Invalid or mixed values in ' + key + '.')
        field.count++
      }
    }
    total += p.rows.length
    calendar.push({ ...p, lookup })
  }
  if (!total) throw Error('No observations in this file.')
  return { periods: calendar, fields, columns, idx, total, size: ids.size }
}

// Follow the original holdings. A missing exit is settled once at the chosen
// assumption. The proceeds stay in cash even if the security reappears.
function basket(db, i, selected, n, fee, missing) {
  const { idx, periods } = db
  let gain = 0,
    unresolved = 0,
    unfilled = 0
  for (const row of selected) {
    if (!row[idx.entry]) {
      unfilled++
      continue
    }
    let wealth = 1 - fee
    for (let t = i; t < i + n; t++) {
      const r = periods[t].lookup.get(row[idx.id])?.[idx.exit_return]
      if (r == null) {
        wealth *= 1 + missing
        unresolved++
        break
      }
      wealth *= 1 + r
    }
    gain += wealth * (1 - fee) - 1
  }
  return { ret: selected.length ? gain / selected.length : 0, unresolved, unfilled }
}

// A row-level view of the same buy-and-hold calculation, before costs.
export function forward(db, index, last, row) {
  return horizons.map((n) => {
    if (index + n - 1 > last) return null
    const single = basket(db, index, [row], n, 0, 0)
    return single.unfilled ? 'No entry' : single.unresolved ? 'Unknown' : single.ret
  })
}

export function simulate(
  db,
  rule,
  { first = 0, last = db.periods.length - 1, bps = 10, missing = 0, peer = false } = {},
) {
  if (!(
    first >= 0 &&
    first <= last &&
    last < db.periods.length &&
    bps >= 0 &&
    bps <= 500 &&
    missing >= -1 &&
    missing <= 0
  ))
    throw Error('Check the date range, cost and missing exit settings.')
  const { test, used } = compile(rule, db.fields)
  const fee = bps / 10000
  const path = []
  const holds = horizons.map((n) => ({ n, tests: [] }))
  let nav = 1,
    baseline = 1,
    peak = 1,
    drawdown = 0,
    observed = 0,
    count = 0
  let stressed = 1,
    highFee = 1
  const companies = new Set()
  for (let i = first; i <= last; i++) {
    const p = db.periods[i]
    const covered = p.rows.filter((row) => used.every((k) => row[k] != null))
    count += p.rows.length
    observed += covered.length
    const matched = p.rows.filter(test)
    for (const r of matched) companies.add(r[db.idx.id])
    const comparison = peer ? covered : p.rows
    const strategy = basket(db, i, matched, 1, fee, missing)
    const market = basket(db, i, comparison, 1, fee, missing)
    nav *= 1 + strategy.ret
    baseline *= 1 + market.ret
    stressed *= 1 + basket(db, i, matched, 1, fee, -1).ret
    highFee *= 1 + basket(db, i, matched, 1, Math.max(0.005, fee * 2), missing).ret
    peak = Math.max(peak, nav)
    drawdown = Math.min(drawdown, nav / peak - 1)
    path.push({
      start: p.start,
      end: p.end,
      signal: p.signal,
      matched,
      covered: covered.length,
      nav,
      baseline,
      strategy,
      market,
      universe: p.rows.length,
    })
    for (const h of holds) {
      if (!matched.length || i + h.n - 1 > last || !comparison.length) continue
      const stock = h.n === 1 ? strategy : basket(db, i, matched, h.n, fee, missing)
      const ref = h.n === 1 ? market : basket(db, i, comparison, h.n, fee, missing)
      h.tests.push({
        start: p.start,
        end: db.periods[i + h.n - 1].end,
        ret: stock.ret,
        ref: ref.ret,
        unresolved: stock.unresolved,
        unfilled: stock.unfilled,
        count: matched.length,
      })
    }
  }
  for (const h of holds) {
    h.ret = mean(h.tests.map((t) => t.ret))
    h.ref = mean(h.tests.map((t) => t.ref))
    h.wins = mean(h.tests.map((t) => Number(t.ret > t.ref)))
  }
  return {
    path,
    used,
    holds,
    total: nav - 1,
    benchmark: baseline - 1,
    cagr: nav ** (4 / path.length) - 1,
    drawdown,
    average: mean(path.map((p) => p.matched.length)),
    coverage: observed / count,
    observed,
    count,
    unique: companies.size,
    stressed: stressed - 1,
    highFee: highFee - 1,
    unresolved: sum(path.map((p) => p.strategy.unresolved)),
    unfilled: sum(path.map((p) => p.strategy.unfilled)),
  }
}
