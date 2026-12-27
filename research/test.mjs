import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { test } from 'node:test'
import { forward, prepare, simulate } from '../engine.js'
import { screens } from '../screens.js'

const columns = ['id', 'name', 'cash', 'market_cap', 'entry', 'exit_return']
const periods = [
  {
    signal: '2019-09-30',
    start: '2019-12-31',
    end: '2020-03-31',
    rows: [
      [1, 'A', 11, 100, true, 0.1],
      [2, 'B', 10, 100, true, -0.1],
      [3, 'C', null, 0, true, null],
      [4, 'D', 12, 100, false, null],
    ],
  },
  {
    signal: '2019-12-31',
    start: '2020-03-31',
    end: '2020-06-30',
    rows: [
      [1, 'A', 5, 100, true, 0.2],
      [2, 'B', 14, 100, true, -0.3],
      [3, 'C', 20, 100, true, 1],
    ],
  },
]
const db = prepare({ columns, periods })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b)

test('strict boundaries, unknown comparisons, parentheses and units', () => {
  const r = simulate(db, 'cash / market_cap > 10% AND (name = "a" OR market_cap > 0.0001M)')
  assert.equal(r.path[0].matched.length, 1)
  assert.equal(r.path[1].matched.length, 0)
  assert.equal(simulate(db, 'NOT (cash != 11)').unique, 1)
  assert.equal(simulate(db, 'cash / market_cap != 1', { last: 0 }).unique, 3)
  assert.equal(simulate(db, 'cash > 2B').total, 0)
  assert.throws(() => simulate(db, 'cash > 10 AND name = 3'))
  assert.throws(() => simulate(db, 'exit_return > 0'))
  assert.throws(() => simulate(db, 'entry = true'))
  assert.throws(() => simulate(db, 'constructor = "x"'))
  assert.throws(() => simulate(db, 'cash > 0; alert(1)'))
})
test('fixed cohorts keep the original names across quarters, even when rules flip', () => {
  const r = simulate(db, 'cash > 10 AND name != "D"', { bps: 0 })
  near(r.total, 1.1 * 1.35 - 1)
  near(r.holds[1].ret, 0.32)
  near(forward(db, 0, 1, periods[0].rows[0])[1], 0.32)
  assert.equal(r.holds[2].ret, null)
  assert.equal(simulate(db, 'true', { first: 1 }).holds[1].tests.length, 0)
})
test('round-trip costs, permanently closed missing exits and unfilled allocations', () => {
  near(simulate(db, 'name="a"', { bps: 50 }).holds[1].ret, 0.995 * 1.1 * 1.2 * 0.995 - 1)
  near(simulate(db, 'name="c"', { missing: -0.3, bps: 0 }).holds[1].ret, -0.3)
  const r = simulate(db, 'cash>10', { bps: 0 })
  near(r.path[0].nav, 1.05)
  assert.equal(r.unfilled, 1)
  assert.equal(r.unresolved, 0)
  near(simulate(db, 'name="b"', { bps: 0 }).drawdown, -0.37)
})
test('invalid imports fail before producing a chart', () => {
  const p = periods[0]
  for (const row of [
    [1, 'X', 1, 1, true, 0],
    [5, 'X', 1, 1, true, -2],
    [5, 'X', 1, 1, false, 0.5],
  ]) {
    assert.throws(() => prepare({ columns, periods: [{ ...p, rows: [...p.rows, row] }] }))
  }
})
test('public sample and user screen regression', () => {
  const sample = prepare(
    JSON.parse(gunzipSync(readFileSync(new URL('../equities.gz', import.meta.url)))),
  )
  assert.equal(sample.total, 99891)
  assert.equal(sample.size, 6103)
  for (const preset of screens) {
    const r = simulate(sample, preset.rule)
    assert.ok(r.unique && Number.isFinite(r.total) && r.stressed <= r.total + 1e-9)
    if (preset.title === 'Young CEOs') {
      const labels = new Set(r.path.flatMap((p) => p.matched.map((row) => row[sample.idx.name])))
      assert.deepEqual(labels, new Set(['Box Inc', 'Snap Inc']))
      assert.equal(r.holds[0].tests.length, 18)
    }
  }
})
