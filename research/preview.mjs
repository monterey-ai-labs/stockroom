// Regenerate after changing any built-in rule, sample or default fee.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { prepare, simulate } from '../engine.js'
import { screens } from '../screens.js'
const file = (name) => new URL('../' + name, import.meta.url)
const sample = prepare(JSON.parse(gunzipSync(readFileSync(file('equities.gz')))))
const cached = screens.map(({ rule }) =>
  Object.fromEntries(
    [0, 1, 3, 5].map((years) => {
      const first = years ? sample.periods.length - years * 4 : 0
      const { path, unique, unresolved, unfilled } = simulate(sample, rule, { first })
      return [
        years,
        {
          unique,
          unresolved,
          unfilled,
          path: path.map(({ start, end, nav, baseline }) => ({ start, end, nav, baseline })),
        },
      ]
    }),
  ),
)
const js =
  '// Built by research/preview.mjs from the same engine as the editor.\nexport const cached = ' +
  JSON.stringify(cached, null, 1) +
  '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(file('preview.js'), 'utf8') !== js)
    throw Error('Refresh preview.js with node research/preview.mjs')
} else writeFileSync(file('preview.js'), js)
