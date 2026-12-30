const shapes = {
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M9 9a3 3 0 1 1 5 2.3c-1.5 1.2-2 1.4-2 2.7M12 17h.01',
  sun: 'M12 1v22M2 12h20M5 5l14 14M5 19 19 5M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12',
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  bag: 'M3 8h18l1 13H2L3 8Zm5 0V6a4 4 0 0 1 8 0v2M3 12l9 3 9-3M12 13v4',
  blades: 'M3 2l4 1 12 13-3 3L3 6zM14 20l6-6M18 18l4 4M14 8l5-5 3-1-1 4-5 5M9 14l-5 5M4 15l5 5M6 18l-4 4',
  book: 'M12 6C10 4 6 3 2 4v15c4-1 8 0 10 2 2-2 6-3 10-2V4c-4-1-8 0-10 2Zm0 0v15M6 8l3 1M6 12l3 1',
  path: 'M5 18a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm14-16-4 4 4 4 4-4-4-4ZM7 20h9a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8',
  history: 'M3 5v5h5M3.6 9a9 9 0 1 1 1 8M12 6v6l4 2',
  settings:
    'M10 2h4l.6 3 2.3 1.3 2.8-1 2 3.5-2.2 2v2.5l2.2 2-2 3.5-2.8-1-2.3 1.3L14 22h-4l-.6-3-2.3-1.3-2.8 1-2-3.5 2.2-2v-2.5l-2.2-2 2-3.5 2.8 1L9.4 5zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  sliders: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
  stats: 'M4 19V9m5 10V4m6 15v-7m5 7V6M2 21h20',
  shield: 'M12 2 3 6v6c0 5 5 9 9 10 4-1 9-5 9-10V6zM8 12l3 3 5-6',
  target: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12 22 2M17 7V3m0 4h4',
  rune: 'M12 1v22M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14M6 2q6 6 12 0M6 22q6-6 12 0',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 6v6l5 3',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  right: 'm9 5 7 7-7 7',
  down: 'm5 9 7 7 7-7',
  refresh: 'M20 4v6h-6M4 20v-6h6M19 9a8 8 0 0 0-15-1M5 15a8 8 0 0 0 15 1',
  check: 'm4 12 5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  close: 'm5 5 14 14M5 19 19 5',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14M15 15l6 6',
  bolt: 'M14 2 4 13h7l-1 9 10-12h-7z',
  heart: 'M12 21C9 18 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-7 10-10 13Z',
  moon: 'M21 14A9 9 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
  leaf: 'M4 18C0 6 14 7 20 3c2 10-1 18-14 16m-4 3L15 10',
  fist: 'M5 17 2 13l3-2 4 3V4l3-1v8-9h3v9-7h3v8-5h3v8l-5 7H9z',
  feather: 'M3 21 18 6M5 19v-7L15 2h6v6L11 18zM11 14v-4m0 4h5',
  star: 'M12 1c1 8 3 10 11 11-8 1-10 3-11 11-1-8-3-10-11-11C9 11 11 9 12 1Z',
  faith: 'M12 2v20M5 8h14M7 4l5 4 5-4M6 20l6-6 6 6',
  eye: 'M2 12q10-15 20 0-10 15-20 0ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
  pin: 'M12 22C7 15 4 13 4 9a8 8 0 1 1 16 0c0 4-3 6-8 13Zm0-16a3 3 0 1 0 .01 6A3 3 0 0 0 12 6',
  scales: 'M12 3v18M5 21h14M3 6h18M6 6l-4 9q4 4 8 0L6 6m12 0-4 9q4 4 8 0z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 11v6m0-10v.5',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  folder: 'M2 5h8l2 2h10v13H2zM2 10h20',
  save: 'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',
  people: 'M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M2 21v-2a7 6 0 0 1 14 0v2M16 4q7 4 0 7m2 3q5 1 4 7',
  flag: 'M5 22V3q4-2 8 0t8 0v10q-4 2-8 0t-8 0',
  level: 'm4 14 8-8 8 8M4 20l8-8 8 8',
  flask: 'M8 2h8M10 2v7L3 20q0 2 2 2h14q2 0 2-2L14 9V2M7 14h10',
}
export const icon = (name, size = 18) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  (shapes[name] || shapes.star) +
  '"/></svg>'
export const mark =
  '<svg viewBox="0 0 64 80" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="32" cy="35" r="21"/><circle cx="32" cy="35" r="17" stroke-dasharray="1 2"/><path d="M32 1l3 41-3 13-3-13zM19 45q13 4 26 0M32 45v30l-2-5 2-8 2 8-2 5M3 35q29 4 58 0M8 14l9 10M56 14l-9 10M9 56l8-10m38 10-8-10M16 59q16 13 32 0" stroke-width="1.6"/><path fill="currentColor" d="M32 5v46l-3-9zM2 35l4-2 3 2-3 2zm60 0-4-2-3 2 3 2z"/></svg>'
