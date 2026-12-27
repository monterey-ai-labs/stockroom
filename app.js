import { cached } from './preview.js'
import { prepare, simulate, forward } from './engine.js'
import { pct, stamp } from './chart.js'
import { screens } from './screens.js'
import { icon } from './icons.js'

const $ = (id) => document.getElementById(id)
const all = (selector) => [...document.querySelectorAll(selector)]
const escape = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const number = (n) => n.toLocaleString('en-US')
const ratio = (n) => (n * 100).toFixed(1) + '%'
const signed = (n) =>
  '<span class="' + (n >= 0 ? 'positive' : 'negative') + '">' + pct(n) + '</span>'
const rule = $('rule')
const dialog = $('dialog')
const storage = 'stockroom-saved-v1'
let custom = []
try {
  custom = JSON.parse(localStorage.getItem(storage) || '[]')
} catch {}
let selected = screens[0],
  db,
  run,
  uploadName,
  executed,
  quarter,
  tab = 'forward'
let settings = { bps: 10, missing: 0, peer: false }
const benchmark = () => (settings.peer ? 'Covered stocks' : 'All stocks')
const notes = {
  price: 'Prior quarter-end price in USD, estimated from fund marks.',
  sector: 'Broad group based on reported SIC. Try “Technology”, “Healthcare” or “Energy”.',
  name: 'Issuer name in the portfolio report. Use quotes for text.',
  ticker: 'Current SEC label for lookup only. Symbols and classes can change.',
  fund_weight: 'Fraction of fund assets at the signal date.',
  market_cap: 'Estimated USD value at the signal date, using reported shares.',
  cash: 'Cash and cash equivalents, excluding other securities. USD.',
  earnings: 'Reported net income for one quarter. USD.',
  equity: 'Stockholders’ equity. USD.',
  sales: 'Quarterly revenue from customers or the Revenues tag. USD.',
  rd: 'Reported quarterly research and development expense. USD.',
  short_assets: 'Current assets. USD.',
  short_liabilities: 'Current liabilities. USD.',
  last_quarter: 'Previous price change ending at the signal date.',
  last_year: 'Four-quarter price change ending at the signal date.',
  margin_change: 'Year-over-year gross margin change. Use 3% for three percentage points.',
  ceo: 'Dated public CEO profiles in a small selected sample.',
  ceo_gender: 'Public description in the profile sample. Never assigned by name.',
  ceo_age_at_founding: 'Age in years when the business began. Known only for selected profiles.',
  founder_ceo: 'True for a founder, false for a later hire. Most rows have no profile.',
  employees: 'Headcount from dated annual reports in the profile sample.',
}

for (const node of all('[data-icon]')) node.innerHTML = icon(node.dataset.icon)
for (const button of all('button[data-action]')) {
  if (!button.ariaLabel) button.ariaLabel = button.textContent.trim() || button.dataset.action
}
function message(text = '') {
  $('notice').textContent = text
  $('notice').hidden = !text
}
function highlight() {
  const pieces = rule.value.split(
    /("[^"]*"|'[^']*'|\b(?:and|or|not|true|false)\b|\b\d+(?:\.\d+)?[%kmbt]?)/gi,
  )
  $('syntax').innerHTML =
    pieces
      .map((v, i) => {
        if (i % 2 === 0) return escape(v)
        const tag = /^['"]/.test(v) ? 'b' : /^\d/.test(v) ? 'em' : 'strong'
        return '<' + tag + '>' + escape(v) + '</' + tag + '>'
      })
      .join('') + '\n'
  rule.style.height = '0px'
  rule.style.height = Math.max(42, $('syntax').scrollHeight) + 'px'
}
function sidebar() {
  $('screen-list').replaceChildren()
  for (const item of [...screens, ...custom]) {
    const btn = document.createElement('button')
    btn.innerHTML = icon(item.icon || 'bookmark', 19) + '<span>' + escape(item.title) + '</span>'
    btn.classList.toggle('active', item === selected)
    btn.onclick = () => {
      choose(item)
      $('screen-list')
        .querySelector('.active')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    $('screen-list').append(btn)
  }
}
let previewYears = 0
let loading = false

function choose(item) {
  selected = item
  rule.value = item.rule
  $('title').textContent = item.title
  $('sub').textContent = item.summary || 'Edit the rules below and run the screen again.'
  sidebar()
  highlight()
  tab = 'forward'
  if (db && rule.value) backtest()
  else {
    $('results').hidden = true
    message()
    if (!rule.value) rule.focus()
    else if (!db && screens.includes(selected))
      draw(cached[screens.indexOf(selected)][previewYears])
  }
}
function dirty() {
  highlight()
  if (selected.rule !== rule.value) {
    $('sub').textContent = 'Custom rules · Run the backtest to see the updated results.'
    $('results').hidden = true
    message()
  } else {
    $('sub').textContent = selected.summary || 'Edit the rules below and run the screen again.'
    if (rule.value === executed) {
      $('results').hidden = false
      draw()
    }
  }
}
rule.oninput = dirty
rule.onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    backtest()
  }
}
function backtest() {
  if (!db) return
  try {
    const startTime = performance.now()
    run = simulate(db, rule.value, settings)
    const time = Math.max(1, Math.round(performance.now() - startTime))
    executed = rule.value
    message()
    if (executed !== selected.rule) {
      selected = {
        title: 'Custom screen',
        rule: executed,
        summary: 'Equal weight across matching securities, rebalanced every quarter.',
      }
      sidebar()
      $('title').textContent = selected.title
      $('sub').textContent = selected.summary
    }
    $('cost').textContent = settings.bps + ' bps'
    $('range').textContent = stamp(run.path[0].start) + ' – ' + stamp(run.path.at(-1).end)
    $('results').hidden = false
    for (const btn of all('[data-years]')) {
      const years = +btn.dataset.years
      btn.disabled = years * 4 >= db.periods.length
      btn.classList.toggle(
        'active',
        settings.last === db.periods.length - 1 &&
          settings.first === (years ? db.periods.length - years * 4 : 0),
      )
    }
    const uncovered = run.observed < run.count * 0.2
    const quality = $('quality')
    quality.classList.toggle('warn', uncovered || run.unique < 10)
    const profile = run.used.some((i) =>
      ['ceo', 'ceo_age_at_founding', 'ceo_gender', 'employees', 'founder_ceo'].includes(
        db.columns[i],
      ),
    )
    const caution =
      profile && !uploadName
        ? 'Only nine profiles in this sample. '
        : uncovered
          ? 'Sparse data. '
          : ''
    quality.innerHTML =
      icon('info', 15) +
      '<span>' +
      caution +
      number(run.observed) +
      ' of ' +
      number(run.count) +
      ' rows have every field · ' +
      number(run.unique) +
      ' distinct matches · ' +
      run.unresolved +
      ' unknown exits · ' +
      run.unfilled +
      ' unfilled · ' +
      time +
      ' ms</span>'
    $('metrics').innerHTML = [
      ['Total return', pct(run.total)],
      ['Annualized', pct(run.cagr)],
      ['Max drawdown', pct(run.drawdown)],
      ['Avg. matches', run.average.toFixed(1)],
    ]
      .map(
        ([name, value]) => '<div class="metric">' + name + '<strong>' + value + '</strong></div>',
      )
      .join('')
    $('bench-name').textContent = benchmark()
    $('screen-total').textContent = pct(run.total)
    $('bench-total').textContent = pct(run.benchmark)
    $('period-label').textContent = uploadName
      ? 'Local data · Quarterly'
      : 'Quarterly · Estimated price returns'
    $('thesis').innerHTML = selected.thesis
      ? '<h3>Why it might work, and what to check</h3><p>' + escape(selected.thesis) + '</p>'
      : ''
    quarter = Math.max(
      0,
      run.path.findLastIndex((p) => p.matched.length > 0),
    )
    if (!run.unique)
      message(
        'No matches in this range. The screen stays in cash. Check field coverage or relax a condition.',
      )
    else if (run.unique < 10 || (profile && !uploadName))
      message(
        'Only ' + run.unique + ' distinct matches. This sample is too small to draw a conclusion.',
      )
    else if (uncovered)
      message(
        'Under 20% of observations have all these fields. Missing filings can heavily bias this result.',
      )
    draw()
    details()
  } catch (e) {
    $('results').hidden = true
    message(e.message)
  }
}

function draw(result = run) {
  if (!result || (db && $('results').hidden)) return
  const { show, periods, safe, table } = StockChart
  const rows = [[1, 1], ...result.path.map((p) => [p.nav, p.baseline])]
  const list = Array.from(new Set([selected, ...screens, ...(db ? custom : [])])).filter(
    (s) => s.rule,
  )
  const choices = [...document.querySelectorAll('[data-years]')].filter((b) => !b.disabled)
  const periodsAvailable = choices.map((b) => [
    b.dataset.years,
    b.dataset.years === '0'
      ? 'All years'
      : b.dataset.years + ' year' + (b.dataset.years === '1' ? '' : 's'),
  ])
  const span = !db
    ? String(previewYears)
    : (choices.find((b) => b.classList.contains('active'))?.dataset.years ?? 'custom')
  if (span === 'custom') periodsAvailable.push(['custom', 'Custom'])
  const about =
    '<p>' +
    safe(db ? executed : selected.rule) +
    '</p><p>' +
    safe(
      selected.thesis || 'Every matching stock gets an equal share of the portfolio each quarter.',
    ) +
    '</p><p>' +
    result.unique +
    ' distinct matches. ' +
    result.unresolved +
    ' missing exits, each assigned ' +
    Math.round(100 * settings.missing) +
    '%. ' +
    result.unfilled +
    ' unfilled entries stayed in cash.</p>'
  show({
    idea: list.indexOf(selected),
    ideas: list.map((s, i) => [i, s.title]),
    choose: (i) => choose(list[+i]),
    period: span,
    periods: periodsAvailable,
    setPeriod: (v) => {
      if (v !== 'custom') document.querySelector('[data-years="' + v + '"]').click()
    },
    sub: selected.summary || 'Equal weights, updated every quarter.',
    labels: ['Matching stocks', benchmark()],
    rows,
    dates: [result.path[0].start, ...result.path.map((p) => p.end)],
    freq: 4,
    note:
      (result.unique < 10 ? 'Only ' + result.unique + ' distinct matches. ' : '') +
      (selected === screens[1] && !uploadName ? 'Only nine profiles available. ' : '') +
      'Price returns exclude dividends. ' +
      (settings.bps / 100).toFixed(2) +
      '% per trade. Some prices are missing.',
    actions: [
      [
        'Edit screen',
        () => {
          StockChart.tools()
          if (db) rule.focus()
          highlight()
        },
      ],
      ['Win rates', periods(rows, 4, benchmark().toLowerCase())],
      ['How it works', about],
    ],
  })
}
const table = (head, rows) =>
  '<div class="table-wrap"><table><thead><tr>' +
  head.map((h) => '<th>' + h + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>'
const note = (s) => '<p class="note">' + s + '</p>'
function cell(v, key) {
  if (v == null) return '—'
  if (typeof v !== 'number') return escape(v)
  if (/(_growth|^last_|margin_change|fund_weight)/.test(key)) return ratio(v)
  return new Intl.NumberFormat('en-US', {
    notation: Math.abs(v) > 999999 ? 'compact' : 'standard',
    maximumFractionDigits: 3,
  }).format(v)
}
function inspect(index) {
  quarter = index
  tab = 'matches'
  details()
  $('detail').closest('section').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
function details() {
  for (const btn of all('[data-tab]')) btn.classList.toggle('active', btn.dataset.tab === tab)
  const box = $('detail')
  if (tab === 'forward') {
    box.innerHTML =
      note(
        'Buy the matches each quarter and hold them unchanged. Each row averages the available starting dates. Overlapping periods share returns.',
      ) +
      table(
        ['Held for', 'Starts', 'Screen', benchmark(), 'Difference', 'Beat benchmark'],
        run.holds.map((h) => [
          '<button data-hold="' + h.n + '">' + h.n * 3 + ' months</button>',
          h.tests.length,
          signed(h.ret),
          pct(h.ref),
          h.ret == null ? '—' : signed(h.ret - h.ref),
          h.wins == null ? '—' : ratio(h.wins),
        ]),
      )
    for (const b of all('[data-hold]'))
      b.onclick = () => {
        const h = run.holds.find((t) => t.n === +b.dataset.hold)
        popup(
          h.n * 3 + ' months after each start',
          h.tests.length
            ? table(
                ['Bought', 'Held until', 'Matches', 'Screen', 'Benchmark', 'Unknown exits'],
                h.tests.map((t) => [
                  stamp(t.start),
                  stamp(t.end),
                  t.count,
                  signed(t.ret),
                  pct(t.ref),
                  t.unresolved,
                ]),
              )
            : note('No completed periods with matches.'),
        )
      }
  } else if (tab === 'quarters') {
    box.innerHTML =
      note(
        'Select a start date to see the securities that matched. An empty quarter stays in cash.',
      ) +
      table(
        ['Start', 'Matches', 'Screen', benchmark(), 'No entry', 'No exit'],
        run.path
          .map((p, i) => [
            '<button data-quarter="' + i + '">' + stamp(p.start) + '</button>',
            p.matched.length,
            signed(p.strategy.ret),
            pct(p.market.ret),
            p.strategy.unfilled,
            p.strategy.unresolved,
          ])
          .reverse(),
      )
    for (const b of all('[data-quarter]')) b.onclick = () => inspect(+b.dataset.quarter)
  } else if (tab === 'matches') {
    const p = run.path[quarter]
    const labels = ['name', 'ticker', 'id']
    const fields = run.used.filter((i) => !labels.includes(db.columns[i]))
    const rows = [...p.matched].sort(
      (a, b) => (b[db.idx.market_cap] || 0) - (a[db.idx.market_cap] || 0),
    )
    box.innerHTML =
      '<select id="quarter" aria-label="Start quarter">' +
      run.path
        .map(
          (q, i) =>
            '<option value="' +
            i +
            '" ' +
            (quarter === i ? 'selected' : '') +
            '>' +
            stamp(q.start) +
            ' · ' +
            q.matched.length +
            ' matches</option>',
        )
        .reverse()
        .join('') +
      '</select>' +
      note(
        'Signal date ' +
          p.signal +
          '. Forward price changes from ' +
          p.start +
          ' before costs. A dash means the holding period would extend past the selected range.',
      ) +
      table(
        ['Security', '3 mo', '6 mo', '12 mo', '24 mo', ...fields.map((i) => db.columns[i])],
        rows.map((r) => [
          escape(r[db.idx.name] ?? r[db.idx.id]) +
            '<small>' +
            escape(r[db.idx.ticker] ?? '') +
            '</small>',
          ...forward(db, settings.first + quarter, settings.last, r).map((v) =>
            typeof v === 'number' ? signed(v) : (v ?? '—'),
          ),
          ...fields.map((i) => cell(r[i], db.columns[i])),
        ]),
      )
    $('quarter').onchange = (e) => {
      quarter = +e.target.value
      details()
    }
  } else {
    const middle = Math.floor(run.path.length / 2)
    const sections = [
      ['Selected range', run.path],
      ['First half', run.path.slice(0, middle)],
      ['Second half', run.path.slice(middle)],
    ]
    const compound = (arr, k) => arr.reduce((v, p) => v * (1 + p[k].ret), 1) - 1
    box.innerHTML =
      note(
        'Compare different dates and assumptions. Small groups and missing exits can dominate a result. These are historical checks, not independent forecasts.',
      ) +
      table(
        ['Window', 'From', 'To', 'Screen', benchmark()],
        sections
          .filter(([, a]) => a.length)
          .map(([title, a]) => [
            title,
            stamp(a[0].start),
            stamp(a.at(-1).end),
            signed(compound(a, 'strategy')),
            pct(compound(a, 'market')),
          ]),
      ) +
      table(
        ['Change to screen', 'Total return'],
        [
          ['Charge ' + Math.max(50, settings.bps * 2) + ' bps each way', signed(run.highFee)],
          ['Lose 100% on all unknown exits', signed(run.stressed)],
          [
            'Replace the best quarter with cash',
            signed(
              compound(
                [...run.path].sort((a, b) => b.strategy.ret - a.strategy.ret).slice(1),
                'strategy',
              ),
            ),
          ],
          [
            'Quarters with fewer than 5 matches',
            run.path.filter((p) => p.matched.length < 5).length + ' of ' + run.path.length,
          ],
        ],
      )
  }
}

function popup(title, html) {
  $('modal-title').textContent = title
  $('modal').innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
function fields() {
  if (!db) return
  popup(
    'Fields & syntax',
    note(
      'Click a field to insert it. Use AND, OR, NOT, parentheses, + − * / and comparisons. Write text in quotes. 10% means 0.1 and 1B means one billion. Unknown values never satisfy a comparison. Coverage is for the full file.',
    ) +
      '<input type="search" id="find" aria-label="Search fields" placeholder="Search fields…"><div id="fields"></div>',
  )
  const render = () => {
    $('fields').replaceChildren()
    for (const [key, f] of [...db.fields].sort(([a], [b]) => a.localeCompare(b))) {
      if (!key.includes($('find').value.toLowerCase())) continue
      const btn = document.createElement('button')
      btn.className = 'field'
      const description =
        !uploadName &&
        (notes[key] ||
          (key.endsWith('_growth') ? 'Change from the comparable period one year earlier.' : ''))
      btn.innerHTML =
        '<code>' +
        key +
        '</code><small>' +
        ratio(f.count / db.total) +
        ' covered</small><small>' +
        escape(description || f.type) +
        '</small>'
      btn.onclick = () => {
        dialog.close()
        rule.focus()
        rule.setRangeText(key, rule.selectionStart, rule.selectionEnd, 'end')
        dirty()
      }
      $('fields').append(btn)
    }
  }
  $('find').oninput = render
  render()
}
function options() {
  if (!db) return
  const dateOptions = (key, index) =>
    db.periods
      .map(
        (p, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === index ? 'selected' : '') +
          '>' +
          stamp(p[key]) +
          '</option>',
      )
      .join('')
  popup(
    'Backtest settings',
    '<div class="row"><label>Start<select id="first">' +
      dateOptions('start', settings.first) +
      '</select></label>' +
      '<label>End<select id="last">' +
      dateOptions('end', settings.last) +
      '</select></label></div>' +
      '<label>Benchmark<select id="peer"><option value="all">All stocks in this file</option><option value="peer">Only stocks with every field in the query</option></select></label>' +
      '<label>Trading cost each way, in basis points<input type="number" min="0" max="500" id="bps" value="' +
      settings.bps +
      '"></label>' +
      '<label>Return at an unknown exit<select id="missing"><option value="0">0% · flat</option><option value="-0.3">−30% · partial loss</option><option value="-1">−100% · total loss</option></select></label>' +
      note(
        '10 basis points equals 0.1%. Both portfolios pay on entry and exit every quarter, even on a name that qualifies again. Holdings are equally weighted.',
      ) +
      '<p id="error"></p><button class="primary" id="apply">Apply &amp; run</button>',
  )
  $('peer').value = settings.peer ? 'peer' : 'all'
  $('missing').value = String(settings.missing)
  $('apply').onclick = () => {
    const first = +$('first').value,
      last = +$('last').value,
      bps = +$('bps').value
    if (first > last || !$('bps').value || !$('bps').checkValidity()) {
      $('error').textContent = 'Choose increasing dates and a cost between 0 and 500.'
      return
    }
    settings = { first, last, bps, peer: $('peer').value === 'peer', missing: +$('missing').value }
    dialog.close()
    backtest()
  }
}
function data() {
  const body = uploadName
    ? note(
        'Local file · ' +
          escape(uploadName) +
          '. You control the dates, return definition and coverage. Reload to restore the sample.',
      )
    : '<h3>6,103 securities across 27 quarters</h3>' +
      note(
        'The sample uses historical equity holdings of Vanguard Total Stock Market Index Fund. Membership and price signals lag one quarter so the fund had already filed its holdings before each trade. The first trade is December 2019. Returns end September 2026.',
      ) +
      '<h3>Estimated prices, incomplete exits</h3>' +
      note(
        'Quarter-end marks come from fund value divided by shares. Adjustments cover many splits, but some corporate actions can be missed. No dividends or confirmed delisting payouts. A missing entry stays in cash. A missing exit earns the selected assumption, then stays in cash. Try a full loss under Stress tests.',
      ) +
      '<h3>Availability matters</h3>' +
      note(
        'SEC XBRL frames retain the latest disclosure. We discard facts filed less than a week before entry or later, so later restatements can leave earlier data missing. This can bias which companies pass. Names are matched to filings, sector groups are approximate and ticker labels are current. Use a licensed history for serious research.',
      ) +
      '<h3>Executive data</h3>' +
      note(
        'Only Box, Snap, Meta, Dropbox, NVIDIA, Reddit, Apple, Microsoft and Oracle have manually researched profiles. Headcounts come from annual filings. Gender reflects public descriptions. Age refers to when the business began. This selected group cannot establish an effect.',
      )
  popup(
    'Data & methods',
    body +
      '<h3>Two different tests</h3>' +
      note(
        'The chart compounds quarterly screens. The holding periods table follows the same names for 3, 6, 12 or 24 months without replacing them. Both start with equal weights. Drawdown is measured at quarter-ends. No leverage, taxes or interest on cash.',
      ) +
      (uploadName ? '<button class="outline" id="restore">Restore public data</button>' : ''),
  )
  if ($('restore'))
    $('restore').onclick = () => {
      dialog.close()
      load()
    }
}
function save() {
  if (!db || !rule.value.trim()) return
  popup(
    'Save screen',
    '<label>Screen name<input id="save-title" maxlength="60"></label>' +
      note('Saved in this browser only. A matching name replaces that saved rule.') +
      '<div class="row"><button id="keep" class="primary">Save</button>' +
      (custom.includes(selected) ? '<button id="remove">Remove saved screen</button>' : '') +
      '</div>',
  )
  $('save-title').value = custom.includes(selected) ? selected.title : ''
  const store = (items, item) => {
    try {
      localStorage.setItem(storage, JSON.stringify(items))
    } catch {
      $('modal').append(' Saving is unavailable in this browser.')
      return
    }
    custom = items
    dialog.close()
    choose(item)
  }
  $('keep').onclick = () => {
    const title = $('save-title').value.trim()
    if (!title) return $('save-title').focus()
    const item = { title, rule: rule.value }
    store([...custom.filter((c) => c.title !== title), item], item)
  }
  if ($('remove'))
    $('remove').onclick = () =>
      store(
        custom.filter((c) => c !== selected),
        screens[0],
      )
}
function download(filename, rows) {
  const quote = (v) => {
    const safe = typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" + v : v
    return '"' + String(safe ?? '').replaceAll('"', '""') + '"'
  }
  const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function exportData() {
  if (!run || rule.value !== executed || $('results').hidden)
    return message('Run the current screen before exporting.')
  popup(
    'Export results',
    note(
      'Returns are decimal values. Holdings show the original price change before trading costs. The summary and holding periods include costs.',
    ) +
      '<div class="row"><button class="outline" id="summary">Quarters</button><button class="outline" id="stocks">Matches</button><button class="outline" id="holds">Holding periods</button></div>',
  )
  $('summary').onclick = () =>
    download('quarters.csv', [
      [
        'rule',
        'start',
        'end',
        'matches',
        'return',
        'benchmark',
        'cost_bps',
        'exit_assumption',
        'unfilled',
        'unknown_exits',
      ],
      ...run.path.map((p) => [
        executed,
        p.start,
        p.end,
        p.matched.length,
        p.strategy.ret,
        p.market.ret,
        settings.bps,
        settings.missing,
        p.strategy.unfilled,
        p.strategy.unresolved,
      ]),
    ])
  $('stocks').onclick = () =>
    download('matches.csv', [
      ['signal', 'start', 'end', ...db.columns, 'gross_3m', 'gross_6m', 'gross_12m', 'gross_24m'],
      ...run.path.flatMap((p, i) =>
        p.matched.map((r) => [
          p.signal,
          p.start,
          p.end,
          ...r,
          ...forward(db, settings.first + i, settings.last, r),
        ]),
      ),
    ])
  $('holds').onclick = () =>
    download('holding-periods.csv', [
      ['months', 'start', 'end', 'matches', 'return', 'benchmark', 'unknown_exits', 'unfilled'],
      ...run.holds.flatMap((h) =>
        h.tests.map((t) => [
          h.n * 3,
          t.start,
          t.end,
          t.count,
          t.ret,
          t.ref,
          t.unresolved,
          t.unfilled,
        ]),
      ),
    ])
}
async function load(file) {
  if (loading) return
  loading = true
  const pending = !db
  const areas = all('#tools > header, #tools > .workspace')
  if (pending) {
    for (const el of areas) el.inert = true
    $('tools').querySelector('summary').textContent = 'Loading company data…'
  }
  const btn = document.querySelector('[data-action=run]')
  btn.disabled = true
  $('run-label').textContent = 'Loading…'
  try {
    const response = file ? new Response(file) : await fetch('./equities.gz')
    if (!response.ok) throw Error('Could not load the sample. Try reloading the page.')
    const blob = await response.blob()
    const gzip = new Uint8Array(await blob.slice(0, 2).arrayBuffer())[0] === 31
    const stream = gzip ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob.stream()
    const next = prepare(await new Response(stream).json())
    db = next
    uploadName = file?.name
    settings.first = pending && previewYears ? db.periods.length - previewYears * 4 : 0
    settings.last = db.periods.length - 1
    $('universe').textContent = file ? 'Local file' : 'U.S. equities'
    $('universe-details').textContent =
      number(db.size) + ' securities · ' + db.periods.length + ' quarters'
    $('reset').hidden = !file
    document.querySelector('[data-action=export]').disabled = false
    if (file)
      choose({
        title: 'Local screen',
        summary: 'Your data stays in this browser. Use Fields to explore it.',
        rule: 'true',
      })
    else choose(screens.includes(selected) || custom.includes(selected) ? selected : screens[0])
  } catch (e) {
    message('Could not load data. ' + e.message)
  }
  loading = false
  if (pending) {
    for (const el of areas) el.inert = false
    $('tools').querySelector('summary').textContent = 'Stock screener, holdings and data'
    highlight()
  }
  btn.disabled = !db
  $('run-label').textContent = 'Run backtest'
}
$('file').onchange = (e) => {
  if (e.target.files[0]) load(e.target.files[0])
  e.target.value = ''
}
const actions = {
  fields,
  settings: options,
  dates: options,
  run: backtest,
  save,
  data,
  close: () => dialog.close(),
  new: () => choose({ title: 'New screen', rule: '' }),
  import: () => {
    popup(
      'Import a quarterly panel',
      note(
        'Choose a Stockroom JSON or gzip file. The Python tool in the project converts CSV or Parquet, joins dated facts and accepts extra fields. Data stays in this tab. Reload to undo.',
      ) + '<button id="pick" class="primary">Choose file</button>',
    )
    $('pick').onclick = () => {
      dialog.close()
      $('file').click()
    }
  },
  export: exportData,
  reset: () => load(),
}
for (const btn of all('[data-action]')) btn.onclick = actions[btn.dataset.action]
for (const btn of all('[data-years]'))
  btn.onclick = () => {
    if (!db) {
      previewYears = Number(btn.dataset.years)
      draw(cached[screens.indexOf(selected)][previewYears])
      return
    }
    const n = +btn.dataset.years * 4
    settings.first = n ? db.periods.length - n : 0
    settings.last = db.periods.length - 1
    backtest()
  }
for (const btn of all('[data-tab]'))
  btn.onclick = () => {
    tab = btn.dataset.tab
    details()
  }
window.addEventListener('resize', () => {
  highlight()
})
$('tools').addEventListener('toggle', () => {
  highlight()
  if ($('tools').open && !db) load()
})
choose(selected)
