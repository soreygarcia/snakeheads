const PATHS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  publish: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M5 14v5h14v-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  send: '<path d="M20.5 3.5 3.5 10l7 3 3 7z"/><path d="M20.5 3.5 10.5 13"/>',
  tour: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 17.2c3.5-1.2 1.5-4.7 4.5-5.7s3.8-2.8 4.2-4"/>',
  route: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><circle cx="12" cy="6" r="1.8"/><path d="M7 11l3.4-3.6M13.6 7.4L17 11M7.2 12h9.6" stroke-dasharray="0"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  overview: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><rect x="11.5" y="11" width="6.5" height="5.5" rx="1"/>',
  views: '<path d="M12 4 3.5 8.5 12 13l8.5-4.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5" opacity=".55"/>',
  loops: '<circle cx="12" cy="17" r="2.2"/><circle cx="5.5" cy="7" r="2"/><circle cx="18.5" cy="7" r="2"/><path d="M11 15.2 6.4 8.8M13 15.2l4.6-6.4"/><path d="M7.3 6.1Q12 2.2 16.7 6.1" stroke-dasharray="2.2 1.8"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.8 1.9-1.7 0-1.4-1.3-1.8-1.3-3 0-1 .8-1.8 1.9-1.8h2.2a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.6" cy="11.2" r="1.2"/><circle cx="10" cy="7.4" r="1.2"/><circle cx="14.6" cy="7.6" r="1.2"/>',
  rings: '<circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="12" r="6" stroke-dasharray="2.4 2"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="2.4 2.4"/>',
  forward: '<path d="M9 18l6-6-6-6"/>',
  expandMore: '<path d="M6 9l6 6 6-6"/>',
  group: '<circle cx="5" cy="12" r="2.4"/><path d="M7.4 12h3.2" stroke-dasharray="1.6 1.6"/><circle cx="13" cy="12" r="2.4"/><path d="M14.9 10.4l3-3M14.9 13.6l3 3"/><circle cx="19.2" cy="6.2" r="1.7"/><circle cx="19.2" cy="17.8" r="1.7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  open: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4h4"/><path d="M12 7.5V12l3 2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  system: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  recenter: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  merge: '<path d="M6 4v4.5a5 5 0 0 0 5 5h1M18 4v4.5a5 5 0 0 1-5 5h-1M12 13.5V20M9 17l3 3 3-3"/>',
  board: '<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="15.5" y="4" width="5" height="13.5" rx="1.5"/>',
  stack: '<circle cx="10" cy="14" r="6"/><path d="M8.3 8.3A6 6 0 1 1 15.7 15.7"/>',
  minus: '<path d="M5 12h14"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  bulb: '<path d="M9 17.5c0-2-3-3.4-3-7.5a6 6 0 0 1 12 0c0 4.1-3 5.5-3 7.5z"/><path d="M9.8 21h4.4"/>',
  sparkle: '<path d="M12 3.5l1.9 5 5 1.9-5 1.9-1.9 5-1.9-5-5-1.9 5-1.9z"/><path d="M19 16v4M17 18h4"/>',
  newMap: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.5v7M8.5 12h7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-3"/>',
  redo: '<path d="M15 14l4.5-4.5L15 5"/><path d="M19.5 9.5H9a4.5 4.5 0 0 0 0 9h3"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4.5 7h15M10 4h4M6.5 7l1 12.5h9l1-12.5"/><path d="M10 11v5M14 11v5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  external: '<path d="M13 5h6v6M19 5l-8.5 8.5"/><path d="M17 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7H10"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.2 2.3 3.2 5 3.2 8s-1 5.7-3.2 8c-2.2-2.3-3.2-5-3.2-8s1-5.7 3.2-8z"/>',
  move: '<path d="M4 8h13M13.5 4.5L17 8l-3.5 3.5"/><path d="M20 16H7M10.5 12.5L7 16l3.5 3.5"/>',
  save: '<path d="M5 4h11l3 3v11.5A1.5 1.5 0 0 1 17.5 20h-11A1.5 1.5 0 0 1 5 18.5z"/><path d="M8.5 4v4.5h6V4M8 20v-5.5h8V20"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  collapse: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l3 3M13.5 9.5l2 2"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10.5" r="1.6"/><path d="M4 17l5-4 3.5 2.5L16.5 12l4 3.5"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4h-4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  repost: '<path d="M5 15V9a2.5 2.5 0 0 1 2.5-2.5H15M12.5 3.5l3 3-3 3M19 9v6a2.5 2.5 0 0 1-2.5 2.5H9M11.5 20.5l-3-3 3-3"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 5.4a3.5 3.5 0 0 1 0 6.2M18 14.4c2 .8 3.2 2.5 3.6 5.1"/>',
  spinner: '<path d="M12 3a9 9 0 1 0 9 9"/>',
  reason: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 18): SVGSVGElement {
  const wrapper = document.createElement('span');
  wrapper.innerHTML = `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
  return wrapper.firstElementChild as SVGSVGElement;
}

/** The SnakeHeads mark: a snake shaped like an S, its head and its tail two profiles, its body what joins them. The browser tab in index.html has the same one. */
export function logo(size = 26): SVGSVGElement {
  const wrapper = document.createElement('span');
  wrapper.innerHTML = `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path d="M7 26H18.5A5 5 0 0 0 18.5 16H12.5A4.5 4.5 0 0 1 12.5 7H19" fill="none" stroke="var(--logo)" stroke-width="4" stroke-linecap="round"/>
    <path d="M25 8H28.2M30.6 5.8L28.2 8L30.6 10.2" fill="none" stroke="var(--logo-tongue)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="6" cy="26" r="3.6" fill="var(--logo)"/>
    <circle cx="20.5" cy="8" r="5.8" fill="var(--logo)"/>
    <circle cx="22" cy="6.6" r="1.6" fill="var(--bg)"/>
  </svg>`;
  return wrapper.firstElementChild as SVGSVGElement;
}
