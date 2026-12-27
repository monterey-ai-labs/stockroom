const paths = {
  shield: 'M12 3 4 6v6q1 6 8 9 7-3 8-9V6Z M9 12l2 2 4-5',
  person: 'M16 8a4 4 0 1 1 -8 0 4 4 0 1 1 8 0 M5 21v-2a7 5 0 0 1 14 0v2',
  boxes: 'M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5M12 12v10M7 5l9 5',
  flask: 'M9 3h6M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3M8 14h8',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  safe: 'M3 5h18v14H3Z M15 12a3 3 0 1 1 -6 0 3 3 0 1 1 6 0M3 9h2M3 15h2M6 19v2M18 19v2',
  rising: 'M3 17l6-6 4 4 8-9 M15 6h6v6',
  bookmark: 'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z',
  calendar: 'M4 5h16v16H4Z M8 3v4M16 3v4M4 10h16',
  book: 'M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  database: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  sliders:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  play: 'M6 4v16l14-8Z',
  close: 'M6 6l12 12M6 18 18 6',
  plus: 'M12 4v16M4 12h16',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 16v-5M12 7v.5',
}
export function icon(k, n = 17) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="' +
    n +
    '" height="' +
    n +
    '" fill="' +
    (k === 'play' ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    (paths[k] || paths.bookmark) +
    '"/></svg>'
  )
}
