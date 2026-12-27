// A compact set of stroke icons. Text labels remain available to assistive tech.
const paths = {
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m15.6 15.6 5 5"/>',
  link: '<path d="m9 15 6-6M8.2 9.9l-3.4 3.4a4.2 4.2 0 0 0 5.9 5.9l3.4-3.4m1.7-1.7 3.4-3.4a4.2 4.2 0 0 0-5.9-5.9L9.9 8.2"/>',
  golf: '<path d="M8 19V3l11 4-11 4m-3 4c-5 2-3 6 5 6s11-3 7-5"/><circle cx="18" cy="13.7" r="1.3"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.5"/><path d="M3 10q9-4 18 0M4 13q6 0 6 8m10-8q-6 0-6 8"/><circle cx="12" cy="12" r="1.3"/>',
  flag: '<path d="M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0"/><path fill="currentColor" stroke="none" d="M6 3.4 11 4v5L6 8zm5 5.5 4 1v5l-4-1zm4-4.1 4-.5v5l-4 .6z"/>',
  map: '<path d="m3 5 6-2 6 2.2L21 3v16l-6 2-6-2-6 2zM9 3v16m6 2V5"/>',
  locate:
    '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><path d="M12 1v3.5m0 15V23M1 12h3.5m15 0H23"/>',
  pin: '<path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  car: '<path d="M2.5 13 5 9l2-4h10l2 4 2.5 4v6H19v-2H5v2H2.5zM5 9h14M5 13h2m10 0h2M2 9h2m16 0h2"/>',
  garage: '<path d="M2 21V8L12 3l10 5v13M6 21V10h12v11M6 14h12M6 18h12"/>',
  cog: '<path d="M10 2h4l.7 2.6 2 .9L19 4.3l2.7 3-1.2 2.3.7 1.7 2.2.7-.5 3.4-2.6.5-.8 1.6.8 2-3.2 2-2-1.5-1.7.5-.6 1.5H10l-.7-2.2-1.9-.7L5 20.4l-2.4-2.9 1.1-2.2-.7-1.8L1 13l.3-3.6 2.3-.5 1.1-1.6-1-2L7 3.2 9 5l.5-.3z"/><circle cx="12" cy="12" r="3.5"/>',
  full: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  controls:
    '<rect x="1" y="5" width="22" height="14" rx="3"/><path d="M5 9h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M5 12h.1m3.4 0h.1M12 12h.1m3.4 0h.1m3.4 0h.1M8 15h8"/>',
  pause: '<path d="M8.5 5v14m7-14v14" stroke-width="4" stroke-linecap="butt"/>',
  play: '<path d="M6 3v18l15-9Z" fill="currentColor" stroke="none"/>',
  aperture:
    '<circle cx="12" cy="12" r="10"/><path d="M2.84 8h11.47M10.88 2.06 16.62 12M20.05 6.06 14.31 16M21.16 16H9.69M13.12 21.94 7.38 12M3.95 17.94 9.69 8"/>',
  camera:
    '<path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  muted: '<path d="M11 4 5 9H2v6h3l6 5zM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  rain: '<path d="M6.2 14H6a4 4 0 0 1-.4-8 6.6 6.6 0 0 1 12.6 1.4 3.4 3.4 0 0 1-.1 6.8H18m-8-.2-1.6 3.7M14.5 14l-2.9 7M18 17l-1.6 3.7M6.4 17l-1.6 3.7"/>',
  sun: '<circle cx="12" cy="12" r="4.6"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M20 4l-1.5 1.5m-13 13L4 20"/>',
  cargo: '<path d="M3 7 12 2l9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7 4.8l9.5 4.7v4"/>',
  star: '<path d="m12 2 3 6.5 7 .85-5.2 4.9L18 21l-6-3.2L6 21l1.2-6.75L2 9.35l7-.85Z" fill="currentColor"/>',
  moon: '<path d="M21 15a9.5 9.5 0 0 1-12-12 9.5 9.5 0 1 0 12 12Z"/>',
  dusk: '<path d="M2 15h20M5 19h14m-9 3h4M6 15a6 6 0 1 1 12 0M12 2v3m-9 2 2 2m14 0 2-2"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  right: '<path d="m9.5 5 7 7-7 7"/>',
  arrow: '<path d="M3 12h17M14 5l7 7-7 7"/>',
  back: '<path d="M21 12H4m6-7-7 7 7 7"/>',
  reset: '<path d="M3 10a9 9 0 1 1 1 7m-1-7V4m0 6h6"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
  walk: '<circle cx="14" cy="4" r="2"/><path d="m5 12 2-3 5-1 3 4 4 1m-7-5-2 6 5 3 1 5m-7-5-4 5"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10"/>',
  bolt: '<path d="m14 2-10 12h7l-1 8 10-12h-7Z" fill="currentColor"/>',
  eye: '<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  up: '<path d="m5 14 7-7 7 7"/>',
  brake: '<path d="m5 10 7 7 7-7"/>',
  pedal: '<rect x="7" y="2" width="10" height="20" rx="3"/><path d="M10 6v12M14 6v12"/>',
  save: '<path d="M12 2v14l5-5m-5 5-5-5M3 16v5h18v-5"/>',
  stopwatch: '<circle cx="12" cy="13.5" r="8.3"/><path d="M9 2h6m-3 3V2m0 7v5l2 2m4-9 2-2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  album:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 17 5-5 4 4 2-2 6 6"/><circle cx="16" cy="9" r="1.4"/>',
  circular: '<path d="M12 21v-3a7 7 0 1 1 6-10m-5-1 6 2V3"/>',
  marker: '<path d="m12 2 8 19-8-5-8 5Z" fill="currentColor"/>',
  home: '<path d="m2 11 10-9 10 9M5 10v11h14V10m-9 11v-7h4v7"/>',
}
export type Icon = keyof typeof paths
export function icon(key: Icon, size = 22) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    paths[key] +
    '</svg>'
  )
}
export const escapeText = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
