// Runs the screens in screens.js and writes data.json, which the page draws. Run: node make.mjs
import { gunzipSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { prepare, simulate } from './engine.js'
import { screens } from './screens.js'
const db = prepare(JSON.parse(gunzipSync(readFileSync(new URL('./equities.gz', import.meta.url)))))

// S&P 500 price change in each quarter from 2020, from the quarter-end closes in the stockroom-history project.
const sp = [-0.20001, 0.19953, 0.08474, 0.11688, 0.05773, 0.08171, 0.00234, 0.10647, -0.04947, -0.16445, -0.05277, 0.07081, 0.07027, 0.083, -0.03648, 0.11235, 0.10158, 0.03923, 0.05531, 0.02068, -0.04587, 0.10569, 0.07792, 0.02348, -0.0463, 0.14871, 0.02029]
if (sp.length !== db.periods.length) throw Error('The S&P 500 numbers and the quarters don’t line up.')

const growth = (list) => list.reduce((v, r) => v * (1 + r), 1)
const dollars = (v) => `$${(Math.round(v * 100) * 100).toLocaleString('en-US')}`
const words = {
  'Cash after a fall': ['Buy companies whose cash grew while their stock fell', '2.1', 'Cash worth more than 10% of the company and growing, share price down more than 10% last quarter, worth over $1 billion.'],
  'Inventory unwind': ['Buy companies selling through their stockpile while sales grow', '14.9', 'Inventory down more than 10% in a year, sales up, cash up, worth over $500 million.'],
  'Patient research': ['Buy companies that spend more on research while sales fall', '8.1', 'Research spending up, sales down, and enough cash to cover short-term bills.'],
  'Fast collections': ['Buy companies whose sales grow while customers owe them less', '8.8', 'Sales up more than 5%, unpaid customer bills down, cash up.'],
  'No refinancing': ['Buy beaten-down companies with enough cash to need no loans', '4.7', 'Cash above all short-term bills and growing, share price down over the past year, not a bank or insurer.'],
}
const ideas = Object.entries(words).map(([name, [rule, rate, how]]) => {
  const screen = screens.find((s) => s.title === name)
  // Many small companies have no recorded sale price. Counting those as no change flatters them, so each loses 30% here.
  const run = simulate(db, screen.rule, { missing: -0.3 }), kind = simulate(db, screen.rule)
  const returns = (r) => r.path.map((p) => p.strategy.ret)
  return {
    name, rule,
    check: ['Checked again:', `on a fuller list of companies, with dividends, a close copy of this rule made ${rate}% a year since 2011. The S&P 500 made 13.7%.`],
    how: [how, `${Math.round(run.average)} companies matched in a typical quarter. ${run.unresolved} sales have no recorded price and count as a 30% loss. Counted as no change, $10,000 would be ${dollars(growth(returns(kind)))} instead of ${dollars(growth(returns(run)))}.`],
    start: db.periods[0].start.slice(0, 7), every: 4,
    dates: db.periods.map((p) => p.end.slice(0, 7)),
    mine: returns(run).map((v) => +v.toFixed(5)),
    index: sp,
  }
})
writeFileSync(new URL('./data.json', import.meta.url), JSON.stringify({
  title: 'Five stock ideas against the S&P 500 since 2020',
  ideas,
  how: [
    'Equal amounts in every match, picked again each quarter, 0.1% per trade. Neither line includes dividends. Two more ideas matched about one company at a time, so they’re left out.',
    'This is research, not investment advice.',
  ],
  more: ['Write your own rule', 'screener.html'],
}))
