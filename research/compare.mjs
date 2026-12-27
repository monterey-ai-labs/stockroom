// Run every published rule. Never pick parameters from the best result.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { prepare, simulate } from '../engine.js'
import { screens } from '../screens.js'
import { compile } from '../query.js'

const db = prepare(JSON.parse(gunzipSync(readFileSync(new URL('../equities.gz', import.meta.url)))))
const cutoff = db.periods.findIndex((p) => p.start === '2023-12-31')
const pct = (n) => (n == null ? '—' : (n * 100).toFixed(1) + '%')
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
const { idx } = db

// Per quarter, compare each qualified security to non-matches in the same
// sector and size range with the same signals available. Drop unpaired
// comparisons and report how much of the screen could actually be matched.
function controls(rule, from) {
  const { test, used } = compile(rule, db.fields)
  const differences = []
  let qualified = 0,
    paired = 0
  const net = (row) => (row[idx.entry] ? 0.999 * (1 + (row[idx.exit_return] ?? 0)) * 0.999 - 1 : 0)
  for (const p of db.periods.slice(from)) {
    const pairs = [],
      control = new Map()
    for (const row of p.rows) {
      const selected = test(row)
      if (selected) qualified++
      const cap = row[idx.market_cap],
        sector = row[idx.sector]
      if (!cap || !sector || used.some((k) => row[k] == null)) continue
      const bin = [3e8, 2e9, 1e10, 2e11, Infinity].find((limit) => cap < limit)
      const key = sector + '-' + bin
      if (selected) pairs.push([key, net(row)])
      else {
        if (!control.has(key)) control.set(key, [])
        control.get(key).push(net(row))
      }
    }
    const deltas = []
    for (const [key, ret] of pairs) {
      const peers = control.get(key)
      if (peers?.length >= 5) {
        paired++
        deltas.push(ret - mean(peers))
      }
    }
    if (deltas.length) differences.push(mean(deltas))
  }
  return [pct(mean(differences)), paired + '/' + qualified, differences.length]
}
for (const screen of screens) {
  const result = simulate(db, screen.rule)
  const late = simulate(db, screen.rule, { first: cutoff })
  const early = simulate(db, screen.rule, { last: cutoff - 1 })
  const tests = controls(screen.rule, cutoff)
  console.log(
    [
      screen.title,
      pct(result.coverage),
      pct(early.total),
      pct(late.total),
      pct(late.benchmark),
      pct(late.highFee),
      pct(late.stressed),
      ...tests,
    ].join(' | '),
  )
}
