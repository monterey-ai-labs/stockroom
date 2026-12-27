export const pct = (n) => (n == null ? '—' : (n > 0 ? '+' : '') + (100 * n).toFixed(1) + '%')
export const stamp = (d) =>
  new Date(d).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const svg = document.querySelector('#plot')
const tip = document.querySelector('#tooltip')
const round = (n) => Math.round(n * 10) / 10

export function chart(path, select) {
  const { width: w, height: h } = svg.getBoundingClientRect()
  if (!w) return
  const series = [{ end: path[0].start, nav: 1, baseline: 1 }, ...path]
  const raw = series.flatMap((p) => [(p.nav - 1) * 100, (p.baseline - 1) * 100])
  const lo = Math.min(0, ...raw),
    hi = Math.max(1, ...raw)
  const rough = (hi - lo) / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((v) => v * unit >= rough) * unit
  const min = Math.floor(lo / step) * step,
    max = Math.ceil(hi / step) * step
  const left = w < 480 ? 40 : 48,
    right = w - 13,
    bottom = h - 28
  const x = (i) => round(left + ((right - left) * i) / path.length)
  const y = (v) => round(bottom - ((bottom - 10) * (v - min)) / (max - min))
  const pos = (p, k) => y(100 * (p[k] - 1))
  const line = (k) => series.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + pos(p, k)).join(' ')
  const grid = []
  for (let v = min; v <= max + 0.0001; v += step) {
    grid.push(
      '<path d="M' +
        left +
        ' ' +
        y(v) +
        'H' +
        right +
        '" stroke="' +
        (Math.abs(v) < 0.001 ? '#ced6e2' : '#e9edf3') +
        '" stroke-dasharray="4 4"/>',
      '<text x="' + (left - 9) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + round(v) + '%</text>',
    )
  }
  const ticks = Math.min(path.length, Math.max(2, Math.floor((w - left) / 90)))
  for (let i = 0; i <= ticks; i++) {
    const j = Math.round((path.length * i) / ticks)
    const label = stamp(series[j].end)
    grid.push(
      '<text x="' +
        x(j) +
        '" y="' +
        (h - 5) +
        '" text-anchor="' +
        (i === ticks ? 'end' : i ? 'middle' : 'start') +
        '">' +
        label +
        '</text>',
    )
  }
  const dot = (k, c) =>
    '<circle cx="' +
    right +
    '" cy="' +
    pos(series.at(-1), k) +
    '" r="4.7" fill="' +
    c +
    '" stroke="white" stroke-width="2"/>'
  svg.innerHTML =
    '<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#406eff" stop-opacity=".19"/><stop offset="100%" stop-color="#406eff" stop-opacity=".012"/></linearGradient></defs>' +
    grid.join('') +
    '<path fill="url(#fill)" d="' +
    line('nav') +
    'V' +
    bottom +
    'H' +
    left +
    'Z"/>' +
    '<path stroke="#95a4bb" stroke-dasharray="6 5" stroke-width="2" fill="none" d="' +
    line('baseline') +
    '"/>' +
    '<path stroke="#2459ed" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.8" fill="none" d="' +
    line('nav') +
    '"/>' +
    dot('baseline', '#95a4bb') +
    dot('nav', '#2459ed') +
    '<g id="cursor"></g>'
  const cursor = svg.querySelector('#cursor')
  const point = (e) =>
    Math.max(
      0,
      Math.min(
        path.length,
        Math.round(
          ((e.clientX - svg.getBoundingClientRect().left - left) / (right - left)) * path.length,
        ),
      ),
    )
  svg.onpointermove = (e) => {
    const i = point(e),
      p = series[i]
    cursor.innerHTML =
      '<path stroke="#8493ad" stroke-dasharray="4 4" d="M' +
      x(i) +
      ' 7V' +
      bottom +
      '"/>' +
      '<circle fill="#2459ed" stroke="white" stroke-width="2" r="5" cx="' +
      x(i) +
      '" cy="' +
      pos(p, 'nav') +
      '"/>'
    tip.innerHTML =
      '<b>' +
      stamp(p.end) +
      '</b><br>Screen ' +
      pct(p.nav - 1) +
      '<br>Benchmark ' +
      pct(p.baseline - 1) +
      (i ? '<br>' + p.matched.length + ' matches' : '')
    tip.hidden = false
    tip.style.left =
      Math.max(0, x(i) + (x(i) + tip.offsetWidth + 15 > w ? -tip.offsetWidth - 12 : 12)) + 'px'
    tip.style.top = '12px'
  }
  svg.onpointerleave = () => {
    cursor.innerHTML = ''
    tip.hidden = true
  }
  svg.onclick = (e) => select(Math.max(0, point(e) - 1))
}
