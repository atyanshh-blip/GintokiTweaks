/* ═══════════════════════════════════════════════════════════════════════
   Gintoki Tweaks — core frontend
   Rebuilt around the JINSHI Tweaks PC app IA (seen in the site's
   interactive replica): System Monitor dashboard, 7 tweak categories,
   Overclocker, Latency Analyzer, Boost For Game, Presets, Diagnostics,
   Settings and the AI Assistant rail — wired to the real local Python
   engine. KBM / Network / CleanPC live in suite.js.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';

// ── tiny helpers ───────────────────────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function fmtBytes(n) {
  n = Number(n) || 0;
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return i === 0 ? Math.round(n) + ' B' : (n >= 100 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i];
}
function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts * 1000), now = new Date();
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString([], { day: '2-digit', month: 'short' }) + ' ' + hm;
}
function fmtFullTime(ts) {
  if (!ts) return '';
  return new Date(ts * 1000).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function fmtUptime(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d > 0) return d + 'd ' + h + 'h';
  if (h > 0) return h + 'h ' + m + 'm';
  return m + 'm ' + (sec % 60) + 's';
}
function fmtNum(n) { return Number(n).toLocaleString('en-US'); }

// ── icon set (stroke icons, all sized by CSS `.app svg`) ────
const ICONS = {
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  gauge: '<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.2"/>',
  gamepad: '<path d="M6 11h4M8 9v4"/><path d="M15 12h.01M18 10h.01"/><path d="M7.5 7h9a4.5 4.5 0 0 1 4.4 5.4l-.6 3.2a2.5 2.5 0 0 1-4.5 1L14.5 15h-5l-1.3 1.6a2.5 2.5 0 0 1-4.5-1l-.6-3.2A4.5 4.5 0 0 1 7.5 7z"/>',
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16.5a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r="1"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/><path d="M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7"/><path d="M10 11v6M14 11v6"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5 0 8.5 4.2 9.7 7-.4 1-1.2 2.3-2.4 3.5"/><path d="M6.2 6.7C4.2 8.1 3 10 2.3 12c1.2 2.8 4.7 7 9.7 7 1.6 0 3.1-.4 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  zap: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4V3z"/>',
  activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1z"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 4h6"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/><path d="M9.5 17.5h5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  send: '<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.1 7.9 7.5 9.5 4.4-1.6 7.5-5 7.5-9.5V6L12 3z"/>',
  shieldcheck: '<path d="M12 3 4.5 6v5.5c0 4.5 3.1 7.9 7.5 9.5 4.4-1.6 7.5-5 7.5-9.5V6L12 3z"/><path d="m9 12 2 2 4-4"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7L16 9"/>',
  alert: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4M12 17v.01"/>',
  fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1.5-7 4-7 1.8 2 1.4 5.3-4 7zM14 12c4 0 7 1.5 7 4-2 1.8-5.3 1.4-7-4zM12 14c0 4-1.5 7-4 7-1.8-2-1.4-5.3 4-7zM10 12c-4 0-7-1.5-7-4 2-1.8 5.3-1.4 7 4z"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-6.8 0-2.7-1.6-4.6-3.2-6.2C14.4 7.6 13 6 13 3c-3 2-4.2 5-4.2 7.5 0 .9-1 .9-1.3-.3C6 11.5 5 13.4 5 15.2 5 19.2 8 22 12 22z"/><path d="M12 22c1.8 0 3.2-1.3 3.2-3 0-1.6-1.2-2.4-2-3.6-.6.9-1.2 1.4-1.2 2.4 0 .7-.6.8-.9.1-.7.8-2.3 1.4-2.3 3 0 1 1.4 1.1 3.2 1.1z"/>',
  play: '<path d="M7 4.5v15l12-7.5-12-7.5z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  arrowleft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  arrowright: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevright: '<path d="m9 6 6 6-6 6"/>',
  chevdown: '<path d="m6 9 6 6 6-6"/>',
  octagon: '<path d="M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8L8 2.5z"/><path d="M12 8v5M12 16v.01"/>',
  sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.8-.9.8-2.3-.1-3.1a2.2 2.2 0 0 0-2.9.1z"/><path d="m12 15-3-3a19 19 0 0 1 4-7.5C15.5 2 19 2.5 21 3c.5 2 1 5.5-1.5 8a19 19 0 0 1-7.5 4z"/><path d="M9 12H5.5L3 9.5c2-.5 4-1 5.5-.5M12 15v3.5l2.5 2.5c.5-2 1-4 .5-5.5"/>',
  drive: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 12h18"/><path d="M7 15.5h.01M10.5 15.5h.01"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M9 15l2 2 4-4"/>',
  folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.6l2 2.5h8.4A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V7.5z"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>',
  warn: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4M12 17v.01"/>',
  mouse: '<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 7v5"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14h10"/>',
  usb: '<path d="M12 21V4"/><path d="m8 8 4-4 4 4"/><circle cx="12" cy="21" r="1"/><path d="M12 16l-4-2.5V10M12 13l4-2.5V8"/><rect x="5" y="8.5" width="3" height="3" rx=".6"/><circle cx="16" cy="7" r="1.2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 2.6 3 15.4 0 18-3-2.6-3-15.4 0-18z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  thermometer: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v6"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 6.5a8 8 0 1 0 11.4 0"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
  specCpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  specGpu: '<rect x="2.5" y="7" width="19" height="10" rx="2"/><circle cx="9" cy="12" r="2.5"/><circle cx="16" cy="12" r="2.5"/><path d="M5 17v3M19 17v3"/>',
  specRam: '<rect x="2.5" y="7" width="19" height="10" rx="2"/><path d="M6 11v2M10 11v2M14 11v2M18 11v2M5 17v2M9.5 17v2M14.5 17v2M19 17v2"/>',
  specWin: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
};
function ic(name, cls = '') {
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
}
// legacy icon map used by the ported CleanPC / ping code in suite.js
const I = {};
for (const k of Object.keys(ICONS)) I[k] = ic(k);
I.check = ic('checkCircle');
I.bolt = ic('zap');
I.reset = ic('rotate');
I.scan = ic('search');
I.gear = ic('settings');
I.folder = ic('folder', 'sicon dir');
I.file = ic('file', 'sicon');

// ── static IA definitions ──────────────────────────────────
const PRODUCTS = {
  pc: { label: 'PC Tweaks', short: 'PC Tweaks', icon: 'monitor', home: '#/dashboard' },
  kbm: { label: 'KBM Tweaks', short: 'KBM Tweaks', icon: 'mouse', home: '#/kbm/mouse' },
  net: { label: 'Network Optimizer', short: 'Network', icon: 'wifi', home: '#/net' },
  clean: { label: 'CleanPC', short: 'CleanPC', icon: 'sparkles', home: '#/clean/cleaner' },
};
const PRODUCT_ORDER = ['pc', 'kbm', 'net', 'clean'];
const PC_CAT_ICONS = { performance: 'gauge', gaming: 'gamepad', network: 'wifi', debloat: 'trash', privacy: 'eyeoff', power: 'cpu', advanced: 'sliders' };
const PC_CAT_NAV = { performance: 'Performance', gaming: 'Gaming & FPS', network: 'Network / Ping', debloat: 'Debloat', privacy: 'Privacy', power: 'Power & CPU', advanced: 'Advanced' };
const KBM_CAT_ICONS = { mouse: 'mouse', keyboard: 'keyboard', delay: 'timer', usb: 'usb' };
const KBM_CAT_NAV = { mouse: 'Mouse Tweaks', keyboard: 'Keyboard Tweaks', delay: 'Delay Tweaks', usb: 'USB & Drivers' };
const NET_CAT_ICONS = { dns: 'globe', tcp: 'activity', latency: 'timer', wifi: 'wifi', firewall: 'shield', advanced: 'sliders', stability: 'shieldcheck' };
const NET_CAT_NAV = { dns: 'DNS', tcp: 'TCP/IP', latency: 'Latency', wifi: 'WiFi', firewall: 'Firewall', advanced: 'Advanced', stability: 'Stability' };
const CLEAN_TABS = ['cleaner', 'games', 'startup', 'storage', 'services', 'tasks'];
const CLEAN_TAB_META = {
  cleaner: { label: 'System Cleaner', nav: 'System Cleaner', icon: 'sparkles', desc: "Scan temporary files, caches and leftovers, then clear what you don't need." },
  games: { label: 'Game Cleaner', nav: 'Game Cleaner', icon: 'gamepad', desc: 'Reclaim disk space from game logs, shader caches, demos and leftovers without touching installs or saves.' },
  startup: { label: 'Startup Manager', nav: 'Startup Manager', icon: 'rocket', desc: "Review what launches when you sign in and disable or remove entries you don't need." },
  storage: { label: 'Storage Analyzer', nav: 'Storage Analyzer', icon: 'drive', desc: 'See which folders and files use the most space on your drives.' },
  services: { label: 'Windows Services', nav: 'Services', icon: 'settings', desc: 'Inspect Windows services, filter them and control startup type and state (administrator mode).' },
  tasks: { label: 'Scheduled Tasks', nav: 'Scheduled Tasks', icon: 'calendar', desc: 'Review scheduled tasks and enable, disable, run or stop them (administrator mode).' },
};
const TOOLS_NAV = [
  { view: 'overclocker', route: '#/overclocker', label: 'Overclocker', icon: 'zap' },
  { view: 'latency', route: '#/latency', label: 'Latency Analyzer', icon: 'timer' },
  { view: 'boost', route: '#/boost', label: 'Boost For Game', icon: 'gamepad' },
];
const MANAGE_NAV = [
  { view: 'presets', route: '#/presets', label: 'Presets', icon: 'bookmark' },
  { view: 'diagnostics', route: '#/diagnostics', label: 'Diagnostics', icon: 'activity' },
  { view: 'settings', route: '#/settings', label: 'Settings', icon: 'settings' },
];
const KNOWN_VIEWS = ['dashboard', 'pc', 'kbm', 'net', 'clean', 'overclocker', 'latency', 'boost', 'presets', 'diagnostics', 'settings'];

const GAMES = [
  ['Fortnite', 'fn battle royale epic'], ['Minecraft', 'mc mojang'], ['Grand Theft Auto V', 'gta v gta 5 gta online'], ['Call of Duty: Warzone', 'warzone cod wz'],
  ['Roblox', 'roblox'], ['Valorant', 'val valo riot'], ['Counter-Strike 2', 'cs2 csgo counter strike'], ['Apex Legends', 'apex'],
  ['League of Legends', 'lol league'], ['Rocket League', 'rl rocket'], ['Overwatch 2', 'ow2 overwatch'], ['Rainbow Six Siege', 'r6 siege r6s'],
  ['EA Sports FC 24', 'fc24 fifa ea fc'], ['PUBG: Battlegrounds', 'pubg battlegrounds'], ['Escape from Tarkov', 'tarkov eft'], ['Rust', 'rust'],
  ['DayZ', 'dayz'], ['Destiny 2', 'destiny'], ['Marvel Rivals', 'rivals marvel'], ['The Finals', 'finals'], ['XDefiant', 'xdefiant'],
  ['Genshin Impact', 'genshin'], ['Elden Ring', 'elden ring'], ['Cyberpunk 2077', 'cyberpunk cp2077'], ['Red Dead Redemption 2', 'rdr2 red dead'],
  ["Baldur's Gate 3", 'bg3 baldurs gate'], ['Starfield', 'starfield'], ['Palworld', 'palworld'], ['Helldivers 2', 'helldivers'],
  ['Sea of Thieves', 'sea of thieves sot'], ['Dead by Daylight', 'dbd dead by daylight'], ['Phasmophobia', 'phasmo'], ['Lethal Company', 'lethal company'],
  ['Warframe', 'warframe'], ['Dota 2', 'dota'], ['Team Fortress 2', 'tf2 team fortress'], ['Fall Guys', 'fall guys'], ['Terraria', 'terraria'],
  ['Stardew Valley', 'stardew'], ['Forza Horizon 5', 'forza fh5'],
];
const BOOST_MSGS = [
  'Analyzing system configuration…',
  'Applying performance tweaks…',
  'Tuning gaming & scheduling settings…',
  'Optimizing network stack for lower ping…',
  'Flushing DNS cache…',
  'Finalizing your boost…',
];
const OC_PRESETS = [
  { level: 'safe', name: 'Safe', ic: 'shieldcheck', tagline: 'Everyday bump with comfortable thermals on most laptop GPUs.', core: 50, mem: 200, power: 105 },
  { level: 'medium', name: 'Medium', ic: 'zap', tagline: 'Noticeable gains for gaming sessions with decent cooling.', core: 100, mem: 450, power: 110 },
  { level: 'high', name: 'High', ic: 'flame', tagline: 'Maximum offsets — watch temperatures and expect instability on some cards.', core: 140, mem: 800, power: 114 },
];
const OC_NAV = [
  { key: 'hardware', label: 'Hardware Monitor', ic: 'gauge', group: 'Monitor' },
  { key: 'graphs', label: 'Live Graphs', ic: 'activity', group: 'Monitor' },
  { key: 'gpu', label: 'GPU Overclock', ic: 'zap', group: 'Overclock' },
  { key: 'stability', label: 'Stability Test', ic: 'shieldcheck', group: 'Overclock' },
  { key: 'fan', label: 'Fan Curve', ic: 'fan', group: 'Overclock' },
  { key: 'settings', label: 'Settings', ic: 'settings', group: '' },
];
const OC_CHECKS = [
  'Verifying GPU driver response',
  'Sampling GPU clocks and load',
  'Monitoring temperature while loaded',
  'Checking memory clock stability',
  'Validating power draw',
];
const LAT_CHECKS = [
  'Display refresh rate vs panel maximum', 'Active power plan', 'Game Mode', 'GPU scheduling (HAGS)', 'Game DVR background capture',
  'Mouse acceleration', 'Memory Integrity (HVCI)', 'Network throttling', 'Memory speed vs rated', 'TRIM for SSDs',
  'System drive free space', 'Page file', 'System clock (HPET boot flag)',
];
const AI_QUICK = [
  { label: 'Gaming', icon: 'gamepad', prompt: 'Best settings for gaming?' },
  { label: 'Input Lag', icon: 'zap', prompt: 'Reduce input lag' },
  { label: 'Ping', icon: 'wifi', prompt: 'Optimize network ping' },
];
const AI_WELCOME = 'I match tweaks to your hardware.\n\nAsk me anything — I answer from your live specs and applied tweaks, and nothing leaves this PC.';

// ── state ──────────────────────────────────────────────────
const S = {
  token: '', data: null,
  route: { view: 'dashboard', cat: null, sub: null },
  product: 'pc', prevView: null,
  filter: { search: '', risk: 'all', adminOnly: false, recOnly: false, app: null, cat: null },
  busy: new Set(),
  navOpen: false,
  // AI
  aiOpen: true, aiBusy: false, aiMsgs: [], aiTypeTimer: null,
  // monitor
  mon: { data: null, cpu: [], gpu: [], tab: 'cpu', timer: null, inflight: false, err: false },
  // overclocker
  oc: { core: 0, mem: 0, power: 100, label: 'Stock', level: null, staged: false, page: 'gpu', testRun: 0, testBusy: false, timer: null, built: false },
  // latency
  lat: { phase: 'entry', data: null, fixed: {}, busy: {}, note: {}, timers: [] },
  // boost
  boost: { phase: 'pick', game: null, query: '', timer: null, results: null, appliedN: 0, skipped: [], failed: [], total: 0, error: '' },
  // manage
  presets: null, presetsBusy: null, diag: null, diagLoading: false, logs: [], logsLimit: 40, diagTab: 'all',
  // suite (CleanPC / network) — fields used by suite.js
  cleanTargets: null, cleanSel: new Set(), cleanSelTouched: false, cleanScanning: false, cleanBusy: false, cleanResult: null,
  games: null, gamesSel: new Set(), gamesLoading: false, gamesBusy: false,
  startup: null, startupLoading: false, startupBusy: false,
  storage: null, storageLoading: false, drivesCache: [],
  services: null, servicesLoading: false, servicesFilter: { q: '', mode: 'all' }, svcBusy: new Set(),
  tasks: null, tasksLoading: false, tasksFilter: { q: '', mode: 'all' }, taskBusy: new Set(),
  netinfo: null, netinfoLoading: false,
  logsFull: null, rpPoll: null,
  rpMenuOpen: false, lastClean: null, optimizing: null, pendingStoragePath: null,
};
try {
  const rawLc = localStorage.getItem('gintoki_last_clean');
  if (rawLc) S.lastClean = JSON.parse(rawLc);
} catch (e) { S.lastClean = null; }

// ── token (?token=… then sessionStorage) ───────────────────
const urlParams = new URLSearchParams(location.search);
const urlToken = urlParams.get('token');
if (urlToken) {
  try { sessionStorage.setItem('gintoki_token', urlToken); } catch (e) { /* ignore */ }
  history.replaceState(null, '', location.pathname + location.hash);
}
try { S.token = urlToken || sessionStorage.getItem('gintoki_token') || ''; } catch (e) { S.token = urlToken || ''; }

// ── API ────────────────────────────────────────────────────
let liveOk = true;
function setLive(ok) {
  liveOk = ok;
  const el = $('#tb-live');
  if (el) {
    el.classList.toggle('off', !ok);
    const sp = el.querySelector('span');
    if (sp) sp.textContent = ok ? 'Local engine' : 'Engine offline';
  }
}
async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: { 'X-Gintoki-Token': S.token } };
  if (opts.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  let res;
  try { res = await fetch(path, init); }
  catch (e) { setLive(false); throw new Error('Cannot reach the local Gintoki engine'); }
  let j = null;
  try { j = await res.json(); } catch (e) { /* ignore */ }
  if (res.status === 403) throw new Error('Session expired — reopen Gintoki Tweaks from its shortcut');
  if (!j) throw new Error('Unexpected response from the local engine');
  if (!res.ok) { if (!liveOk) setLive(true); throw new Error(j.error || j.message || 'Request failed'); }
  if (!liveOk) setLive(true);
  return j;
}

// ── splash / toast / modal ─────────────────────────────────
const SPLASH_TITLE = 'Preparing your plan';
function showSplash(text, isError) {
  const sp = $('#splash');
  if (!sp) return;
  sp.classList.remove('hide');
  sp.classList.toggle('error', !!isError);
  const title = $('#splash-title');
  if (title) title.textContent = isError ? 'Something went wrong' : SPLASH_TITLE;
  const sub = $('#splash-sub');
  if (sub) { sub.textContent = text; sub.classList.toggle('error', !!isError); }
}
function hideSplash() {
  const sp = $('#splash');
  if (!sp) return;
  sp.classList.add('hide');
  sp.classList.remove('error');
}
function toast(msg, type = 'info', ms) {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  const icons = { ok: '✓', error: '✕', warn: '!', info: 'i' };
  el.innerHTML = `<div class="t-ico">${icons[type] || 'i'}</div><div class="t-body">${esc(msg)}</div>`;
  box.appendChild(el);
  const ttl = ms || (type === 'error' ? 6500 : type === 'warn' ? 5600 : 3800);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 240); }, ttl);
}
function modal({ title, body, confirmText = 'Confirm', cancelText = 'Cancel', danger = false, icon = '' }) {
  return new Promise(resolve => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-back" data-modal-back><div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><div class="modal-ico ${danger ? 'danger' : ''}">${icon || ic('info')}</div><h3>${esc(title)}</h3></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot"><button class="btn" data-modal="cancel">${esc(cancelText)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-modal="ok">${esc(confirmText)}</button></div>
    </div></div>`;
    let closed = false;
    const done = (val) => {
      if (closed) return;
      closed = true;
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
      else if (e.key === 'Enter') { e.preventDefault(); done(true); }
    };
    root.querySelector('[data-modal="ok"]').onclick = () => done(true);
    root.querySelector('[data-modal="cancel"]').onclick = () => done(false);
    root.querySelector('[data-modal-back]').addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) done(false); });
    document.addEventListener('keydown', onKey);
    setTimeout(() => { const b = root.querySelector('[data-modal="ok"]'); if (b) b.focus(); }, 30);
  });
}
function loading(msg) {
  return `<div class="loading"><span class="spin"></span> ${esc(msg)}</div>`;
}

// ── routing ────────────────────────────────────────────────
function parseHash() {
  const raw = (location.hash || '#/dashboard').replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
  let v = parts[0] || 'dashboard';
  if (!KNOWN_VIEWS.includes(v)) v = 'dashboard';
  return { view: v, cat: parts[1] || null, sub: parts[2] || null };
}
function effRoute() {
  const r = S.route;
  const app = S.data && S.data.apps;
  if (r.view === 'kbm') {
    const ids = app ? app.kbm.cats.map(c => c.id) : ['mouse'];
    return { view: 'kbm', cat: ids.includes(r.cat) ? r.cat : 'mouse' };
  }
  if (r.view === 'pc') {
    const ids = app ? app.pc.cats.map(c => c.id) : [];
    return { view: 'pc', cat: ids.includes(r.cat) ? r.cat : null };
  }
  if (r.view === 'net') {
    const ids = app ? app.net.cats.map(c => c.id) : [];
    return { view: 'net', cat: ids.includes(r.cat) ? r.cat : null };
  }
  if (r.view === 'clean') return { view: 'clean', cat: CLEAN_TABS.includes(r.cat) ? r.cat : 'cleaner' };
  return { view: r.view, cat: null };
}
function productForRoute(r) {
  if (r.view === 'dashboard' || r.view === 'pc') return 'pc';
  if (r.view === 'kbm') return 'kbm';
  if (r.view === 'net') return 'net';
  if (r.view === 'clean') return 'clean';
  return S.product || 'pc';
}
function activeNavKey() {
  const r = effRoute();
  if (r.view === 'dashboard') return 'dashboard';
  if (r.view === 'pc') return r.cat ? 'pc/' + r.cat : 'dashboard';
  if (r.view === 'kbm' || r.view === 'net' || r.view === 'clean') return r.view + '/' + (r.cat || (r.view === 'net' ? '' : 'mouse'));
  return r.view;
}
function appForTweaks(appId) { return S.data && S.data.apps ? S.data.apps[appId] : null; }
function findTweak(appId, tid) {
  const app = appForTweaks(appId);
  return app ? app.tweaks.find(t => t.id === tid) : null;
}
function go(route) {
  if (location.hash === route) { onRouteChange(false); return; }
  location.hash = route;
}

// ── chrome: sidebar / product switcher / topbar ────────────
function appliedCount(app, catId) {
  if (!app) return { a: 0, t: 0 };
  const list = catId ? app.tweaks.filter(t => t.cat === catId) : app.tweaks;
  return { a: list.filter(t => t.applied).length, t: list.length };
}
function navItem(route, label, icon, active, count) {
  const cnt = count && count.t > 0 ? `<span class="nav-count${count.a ? ' on' : ''}" title="${count.a} of ${count.t} applied">${count.a ? count.a + '/' + count.t : count.t}</span>` : '';
  return `<li class="nav-item${active ? ' active' : ''}" data-act="goto" data-to="${route}" role="link" tabindex="0" aria-current="${active ? 'page' : 'false'}">${ic(icon)}<span class="nav-txt">${esc(label)}</span>${cnt}</li>`;
}
function buildPrimaryNav(product) {
  const active = activeNavKey();
  const app = S.data ? S.data.apps : {};
  let label = 'Optimize';
  let items = '';
  if (product === 'clean') {
    label = 'Cleanup';
    items = CLEAN_TABS.map(tab => {
      const m = CLEAN_TAB_META[tab];
      return navItem('#/clean/' + tab, m.nav, m.icon, active === 'clean/' + tab);
    }).join('');
  } else if (product === 'kbm') {
    label = 'Input';
    const a = app.kbm;
    const cats = a ? a.cats : [];
    items = cats.map(c => navItem('#/kbm/' + c.id, KBM_CAT_NAV[c.id] || c.nav || c.title, KBM_CAT_ICONS[c.id] || 'mouse', active === 'kbm/' + c.id, appliedCount(a, c.id))).join('');
  } else if (product === 'net') {
    label = 'Network';
    const a = app.net;
    items = navItem('#/net', 'Network Monitor', 'activity', active === 'net/');
    if (a) items += a.cats.map(c => navItem('#/net/' + c.id, NET_CAT_NAV[c.id] || c.nav || c.title, NET_CAT_ICONS[c.id] || 'globe', active === 'net/' + c.id, appliedCount(a, c.id))).join('');
  } else {
    label = 'Optimize';
    const a = app.pc;
    items = navItem('#/dashboard', 'System Monitor', 'monitor', active === 'dashboard');
    if (a) {
      items += ['performance', 'gaming', 'network', 'debloat', 'privacy', 'power', 'advanced'].map(id => {
        const c = a.cats.find(x => x.id === id);
        if (!c) return '';
        return navItem('#/pc/' + id, PC_CAT_NAV[id] || c.nav || c.title, PC_CAT_ICONS[id] || 'gauge', active === 'pc/' + id, appliedCount(a, id));
      }).join('');
    }
  }
  return `<p class="nav-label">${label}</p><ul class="nav-list">${items}</ul>`;
}
function buildSideNav(product) {
  const active = activeNavKey();
  const tools = TOOLS_NAV.map(t => navItem(t.route, t.label, t.icon, active === t.view)).join('');
  const manage = MANAGE_NAV.map(t => navItem(t.route, t.label, t.icon, active === t.view)).join('');
  return buildPrimaryNav(product) +
    '<div class="nav-divider"></div><p class="nav-label">Tools</p><ul class="nav-list">' + tools + '</ul>' +
    '<div class="nav-divider"></div><p class="nav-label">Manage</p><ul class="nav-list">' + manage + '</ul>';
}
function buildProdSwitch() {
  const el = $('#prod-switch');
  if (!el) return;
  el.innerHTML = PRODUCT_ORDER.map(p => {
    const m = PRODUCTS[p];
    return `<button class="prod-btn${S.product === p ? ' active' : ''}" data-act="prod" data-prod="${p}" type="button" role="tab" aria-selected="${S.product === p}" title="${esc(m.label)}">${ic(m.icon)}<span>${esc(m.short)}</span></button>`;
  }).join('');
}
function updateRpUI() {
  const rp = (S.data && S.data.restore_point) || { status: 'idle' };
  const mini = $('#rp-mini');
  if (mini) {
    let txt = 'No restore point requested';
    if (rp.status === 'working') txt = 'Creating restore point…';
    else if (rp.status === 'done') txt = 'Restore point ready' + (rp.ts ? ' · ' + fmtTime(rp.ts) : '');
    else if (rp.status === 'failed') txt = 'Restore point not created';
    mini.className = 'rp-mini ' + (rp.status || 'idle');
    mini.innerHTML = `<i></i><span title="${esc(rp.message || txt)}">${esc(txt)}</span>`;
  }
  const btn = $('#tb-rp');
  if (btn) {
    const working = rp.status === 'working';
    if (!btn.dataset.ready) {
      btn.innerHTML = `${ic('rotate')}<span>Restore</span>${ic('chevdown', 'ic-sm')}`;
      btn.dataset.ready = '1';
    }
    btn.classList.toggle('busy', working);
    btn.classList.toggle('done', rp.status === 'done');
    btn.classList.toggle('failed', rp.status === 'failed');
    btn.disabled = false;
    btn.setAttribute('aria-expanded', S.rpMenuOpen ? 'true' : 'false');
    btn.title = rp.status === 'done' ? 'Restore point ready — open Backup & Restore menu' : 'Backup & Restore menu';
  }
  if (S.rpMenuOpen) renderRpMenu();
}
function rpStatusInfo() {
  const rp = (S.data && S.data.restore_point) || { status: 'idle' };
  const admin = !!(S.data && S.data.system && S.data.system.admin);
  if (rp.status === 'done') {
    return { title: 'Restore point ready', sub: (rp.message || 'System restore point created') + (rp.ts ? ' · ' + fmtTime(rp.ts) : '') };
  }
  if (rp.status === 'working') return { title: 'Creating restore point…', sub: 'Windows is saving a system restore point in the background.' };
  if (rp.status === 'failed') return { title: 'Restore point not created', sub: rp.message || 'Run as administrator to enable System Protection.' };
  return { title: 'No restore point yet', sub: admin ? 'Create one before big changes so Windows can roll back.' : 'Relaunch as administrator to create system restore points.' };
}
function renderRpMenu() {
  const menu = $('#rp-menu');
  if (!menu) return;
  const rp = (S.data && S.data.restore_point) || { status: 'idle' };
  const st = rpStatusInfo();
  const working = rp.status === 'working';
  const admin = !!(S.data && S.data.system && S.data.system.admin);
  const counts = {};
  let totalApplied = 0;
  for (const id of ['pc', 'kbm', 'net']) {
    const app = S.data && S.data.apps && S.data.apps[id];
    counts[id] = app ? app.tweaks.filter(t => t.applied).length : 0;
    totalApplied += counts[id];
  }
  const row = (app, icon, label, sub, count) => `<button class="rp-menu-item" role="menuitem" data-act="rp-restore" data-app="${app}" type="button" ${count ? '' : 'disabled'}>
      ${ic(icon)}<div><b>${esc(label)}</b><small>${esc(sub)}</small></div><span class="rp-menu-count">${count}</span></button>`;
  menu.innerHTML = `
    <div class="rp-menu-head">
      <span class="rp-menu-ic">${ic('rotate')}</span>
      <div><b>${esc(st.title)}</b><span>${esc(st.sub)}</span></div>
    </div>
    <div class="rp-menu-sep"></div>
    <p class="rp-menu-label">System protection</p>
    <button class="rp-menu-item" role="menuitem" data-act="rp-create" type="button" ${working ? 'disabled' : ''}>
      ${ic('shieldcheck')}<div><b>${rp.status === 'done' ? 'Create another restore point' : 'Create restore point'}</b><small>${admin ? 'Save the current Windows state so you can roll back later' : 'Requires admin — relaunch elevated first'}</small></div>
    </button>
    <div class="rp-menu-sep"></div>
    <p class="rp-menu-label">Restore defaults</p>
    ${row('pc', 'monitor', 'PC Tweaks', 'Revert applied PC tweaks to Windows defaults', counts.pc)}
    ${row('kbm', 'mouse', 'KBM Tweaks', 'Revert applied input tweaks to defaults', counts.kbm)}
    ${row('net', 'wifi', 'Network Optimizer', 'Revert applied network tweaks to defaults', counts.net)}
    <button class="rp-menu-item danger" role="menuitem" data-act="rp-restore-all" type="button" ${totalApplied ? '' : 'disabled'}>
      ${ic('rotate')}<div><b>Restore all products</b><small>${totalApplied ? 'Revert every applied tweak in PC, KBM and Network' : 'Nothing applied yet'}</small></div><span class="rp-menu-count">${totalApplied}</span>
    </button>
    <div class="rp-menu-sep"></div>
    <button class="rp-menu-item" role="menuitem" data-act="rp-goto" data-to="#/diagnostics" type="button">${ic('activity')}<div><b>Open Diagnostics</b><small>Backups, health checks and activity log</small></div>${ic('chevright')}</button>
    <button class="rp-menu-item" role="menuitem" data-act="rp-goto" data-to="#/presets" type="button">${ic('bookmark')}<div><b>Presets &amp; one-click setups</b><small>Apply or roll back whole optimization presets</small></div>${ic('chevright')}</button>`;
}
function setRpMenu(open) {
  S.rpMenuOpen = !!open;
  const menu = $('#rp-menu');
  const btn = $('#tb-rp');
  if (menu) menu.hidden = !S.rpMenuOpen;
  if (btn) btn.setAttribute('aria-expanded', S.rpMenuOpen ? 'true' : 'false');
  if (S.rpMenuOpen) renderRpMenu();
}
function crumbHTML() {
  const r = effRoute();
  const prod = PRODUCTS[S.product] || PRODUCTS.pc;
  let cur = '';
  let rootLabel = prod.label, rootRoute = prod.home;
  if (r.view === 'dashboard') { cur = 'System Monitor'; rootLabel = PRODUCTS.pc.label; rootRoute = PRODUCTS.pc.home; }
  else if (r.view === 'pc' || r.view === 'kbm' || r.view === 'net') {
    if (r.cat) {
      const app = appForTweaks(r.view);
      const c = app && app.cats.find(x => x.id === r.cat);
      cur = r.view === 'pc' ? (PC_CAT_NAV[r.cat] || (c && c.title)) : r.view === 'kbm' ? (KBM_CAT_NAV[r.cat] || (c && c.title)) : (NET_CAT_NAV[r.cat] || (c && c.title));
    } else cur = r.view === 'net' ? 'Network Monitor' : 'System Monitor';
  } else if (r.view === 'clean') cur = CLEAN_TAB_META[r.cat].label;
  else {
    const m = TOOLS_NAV.concat(MANAGE_NAV).find(x => x.view === r.view);
    cur = m ? m.label : '';
  }
  return `<b>${esc(rootLabel)}</b><span class="sep">${ic('chevright', 'ic-sm')}</span><span class="cur">${esc(cur || '')}</span>`;
}
function updateChrome() {
  if (!S.data) return;
  S.product = productForRoute(effRoute());
  buildProdSwitch();
  const nav = $('#side-nav');
  if (nav) nav.innerHTML = buildSideNav(S.product);
  const crumb = $('#tb-crumb');
  if (crumb) crumb.innerHTML = crumbHTML();
  const sys = S.data.system;
  const btnRestore = $('#btn-restore');
  if (btnRestore) btnRestore.innerHTML = ic('rotate') + '<span>Restore Defaults</span>';
  const mode = $('#side-mode');
  if (mode) {
    mode.className = 'side-mode' + (sys.admin ? '' : ' limited');
    mode.innerHTML = `<span class="mode-dot"></span><span>${sys.admin ? 'Administrator · full control' : 'Limited mode · not elevated'}</span>`;
  }
  const tbMode = $('#tb-mode');
  if (tbMode) {
    tbMode.className = 'tb-mode ' + (sys.admin ? 'admin' : 'limited');
    tbMode.innerHTML = ic(sys.admin ? 'shieldcheck' : 'shield') + `<span>${sys.admin ? 'Administrator' : 'Limited mode'}</span>`;
    tbMode.title = sys.admin ? 'Running as administrator — full control' : 'Running in limited mode — click to relaunch as administrator';
  }
  updateRpUI();
}
function setNavOpen(open) {
  S.navOpen = !!open;
  const sb = $('#sidebar');
  const sc = $('#nav-scrim');
  if (sb) sb.classList.toggle('open', S.navOpen);
  if (sc) sc.classList.toggle('show', S.navOpen);
}
function startRpPoll() {
  if (S.rpPoll) return;
  S.rpPoll = setInterval(async () => {
    try {
      const r = await api('/api/restore_point');
      if ((S.data.restore_point || {}).status === 'working') S.data.restore_point = { status: r.status, message: r.message, ts: r.ts };
      updateRpUI();
      if (r.status !== 'working') {
        clearInterval(S.rpPoll); S.rpPoll = null;
        if (r.status === 'done') toast('System restore point created', 'ok');
        else toast('Restore point: ' + (r.message || 'not available'), 'warn', 6000);
        if (S.route.view === 'diagnostics') renderDiagnostics();
        if (S.route.view === 'settings') renderSettings();
      }
    } catch (e) { clearInterval(S.rpPoll); S.rpPoll = null; }
  }, 1500);
}
async function maybePollRp() {
  try {
    const r = await api('/api/restore_point');
    const cur = (S.data && S.data.restore_point) || { status: 'idle' };
    if (r.status === 'working') {
      S.data.restore_point = { status: r.status, message: r.message, ts: r.ts };
      updateRpUI();
      startRpPoll();
    } else if (r.ts !== cur.ts || r.status !== cur.status) {
      S.data.restore_point = { status: r.status, message: r.message, ts: r.ts };
      updateRpUI();
    }
  } catch (e) { /* ignore */ }
}
async function reloadState(silent) {
  const st = await api('/api/state');
  S.data = st;
  if (!st.restore_point) st.restore_point = { status: 'idle' };
  S.drivesCache = (st.system && st.system.drives) || S.drivesCache || [];
  updateChrome();
  return st;
}
function applyDrives(drives) {
  if (!Array.isArray(drives) || !drives.length) return;
  S.drivesCache = drives;
  if (S.data && S.data.system) S.data.system.drives = drives;
}
function recordCleanResult(r) {
  if (!r) return;
  S.lastClean = {
    ts: r.ts || (Date.now() / 1000),
    freed: Number(r.freed) || 0,
    freed_text: r.freed_text || fmtBytes(r.freed || 0),
    deleted: Number(r.deleted) || 0,
    dns_flushed: !!r.dns_flushed,
    drive_free: (r.drives || []).map(d => ({ letter: d.letter, free: d.free, free_text: d.free_text, pct: d.pct, free_delta: d.free_delta })),
  };
  try { localStorage.setItem('gintoki_last_clean', JSON.stringify(S.lastClean)); } catch (e) { /* ignore */ }
  applyDrives(r.drives);
}

// ── render router ──────────────────────────────────────────
function stopPageWork() {
  stopMonitor();
  if (window.Suite && Suite.stopPing) Suite.stopPing();
  clearLatTimers();
  clearBoostTimers();
  if (S.boost) S.boost.active = false;
}
function render() {
  if (!S.data) return;
  const r = effRoute();
  const R = S.route;
  if (R.view === 'overclocker') { enterOverclocker(); return; }
  exitOcMode();
  stopPageWork();
  if (r.view === 'dashboard' || (r.view === 'pc' && !r.cat)) { renderDashboard(); startMonitor(); }
  else if (r.view === 'pc' || r.view === 'kbm' || ((r.view === 'net') && r.cat)) { renderCategory(r.view, r.cat); }
  else if (r.view === 'net') { renderNetMonitor(); }
  else if (r.view === 'clean') { renderClean(r.cat); if (window.Suite) Suite.ensureCleanData(r.cat); }
  else if (r.view === 'latency') { renderLatency(); }
  else if (r.view === 'boost') { renderBoost(); }
  else if (r.view === 'presets') { renderPresets(); }
  else if (r.view === 'diagnostics') { renderDiagnostics(); }
  else if (r.view === 'settings') { renderSettings(); }
  updateChrome();
}
function onRouteChange(initial) {
  S.route = parseHash();
  const r = effRoute();
  // reset per-category filters whenever the page identity changes
  const fkey = r.view + '/' + (r.cat || '');
  if (S.filterKey !== fkey) {
    S.filter = { search: '', risk: 'all', adminOnly: false, recOnly: false, app: null, cat: null };
    S.filterKey = fkey;
  }
  if (S.route.view !== 'overclocker') {
    S.product = productForRoute(r);
    S.lastHash = location.hash || '#/dashboard';
  }
  setRpMenu(false);
  setNavOpen(false);
  const ai = $('#ai-panel');
  if (ai) ai.classList.remove('open');
  render();
  if (!initial) { const m = $('#main'); if (m) m.scrollTop = 0; }
}

// ═══════════════════════════════════════════════════════════
// System Monitor (dashboard) + live poller
// ═══════════════════════════════════════════════════════════
function pushSeries(arr, v, max = 46) {
  arr.push({ t: Date.now(), v: clamp(Number(v) || 0, 0, 100) });
  if (arr.length > max) arr.shift();
}
function applyMonitorSample(d) {
  S.mon.data = d;
  S.mon.err = false;
  pushSeries(S.mon.cpu, d.cpu_pct);
  if (d.gpu && d.gpu.available) {
    pushSeries(S.mon.gpu, d.gpu.util);
    pushSeries(S.mon.gpuTemp || (S.mon.gpuTemp = []), d.gpu.temp == null ? 0 : d.gpu.temp);
  } else {
    pushSeries(S.mon.gpu, 0);
  }
}
async function pollMonitor() {
  if (S.mon.inflight || !S.data) return;
  S.mon.inflight = true;
  try {
    const d = await api('/api/monitor');
    applyMonitorSample(d);
    updateMonitorUI();
  } catch (e) { S.mon.err = true; updateMonitorUI(); }
  finally { S.mon.inflight = false; }
}
function startMonitor() {
  if (S.mon.timer) return;
  if (!S.mon.data) pollMonitor(); else updateMonitorUI();
  S.mon.timer = setInterval(pollMonitor, 2000);
}
function stopMonitor() {
  if (S.mon.timer) { clearInterval(S.mon.timer); S.mon.timer = null; }
}
function hbPoints(vals) {
  const ys = v => 182 - clamp(v, 0, 100) / 100 * 158;
  if (!vals.length) return [];
  if (vals.length === 1) return [[0, ys(vals[0])], [960, ys(vals[0])]];
  const pts = [];
  for (let i = 0; i < vals.length; i++) pts.push([(i / (vals.length - 1)) * 960, ys(vals[i])]);
  return pts;
}
function hbSvg(tab) {
  const vals = tab === 'gpu'
    ? ((S.mon.data && S.mon.data.gpu && S.mon.data.gpu.available) ? (S.mon.gpuTemp || []).map(p => p.v) : [0])
    : S.mon.cpu.map(p => p.v);
  let grid = '';
  for (let gy = 33; gy <= 182; gy += 37) grid += `<line x1="0" y1="${gy}" x2="960" y2="${gy}" class="hb-grid"/>`;
  for (let gx = 120; gx < 960; gx += 120) grid += `<line x1="${gx}" y1="0" x2="${gx}" y2="200" class="hb-grid"/>`;
  const pts = hbPoints(vals);
  let line = '', area = '';
  if (pts.length) {
    line = 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
    area = line + ' L960 190 L0 190 Z';
  }
  const last = pts[pts.length - 1];
  return `<svg class="hb-svg" viewBox="0 0 960 200" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="hbLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7a45"/><stop offset="1" stop-color="#ffd166"/></linearGradient>
      <linearGradient id="hbAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,140,60,.3)"/><stop offset="1" stop-color="rgba(255,140,60,0)"/></linearGradient>
    </defs>
    ${grid}<path class="hb-area" d="${area}"/><path class="hb-line" d="${line}"/>
    ${last ? `<circle class="hb-dot" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.5"/>` : ''}
  </svg>`;
}
function hbReadHTML() {
  const d = S.mon.data;
  if (!d) return '<span class="hb-read">Sampling…</span>';
  if (S.mon.tab === 'gpu') {
    const g = d.gpu || {};
    if (!g.available) return '<span class="hb-read">No NVIDIA telemetry</span>';
    return `<span class="hb-read"><b>${g.temp == null ? '—' : Math.round(g.temp)}°C</b> · ${Math.round(g.util || 0)}% util</span>`;
  }
  return `<span class="hb-read"><b>${(Math.round((d.cpu_pct || 0) * 10) / 10)}%</b> · ${d.cpu_cores} threads</span>`;
}
function hbNoteHTML() {
  if (S.mon.err) return '<span>Engine unreachable — retrying…</span><span>Local engine</span>';
  if (S.mon.tab === 'gpu') {
    const g = (S.mon.data && S.mon.data.gpu) || {};
    return g.available
      ? '<span>Live GPU temperature (°C) sampled every 2 s via nvidia-smi.</span><span>0–100 °C scale</span>'
      : '<span>No NVIDIA telemetry available on this PC.</span><span>—</span>';
  }
  return '<span>Live CPU load sampled every 2 s from the local engine.</span><span>0–100 % scale</span>';
}
function dashStorageHTML() {
  const drives = (S.data && S.data.system && S.data.system.drives) || [];
  const lc = S.lastClean;
  const optimizing = S.optimizing;
  const driveCards = drives.map(d => {
    const isSys = d.letter.toUpperCase() === 'C:';
    const busy = optimizing === d.letter || optimizing === 'all';
    const delta = (lc && lc.drive_free ? lc.drive_free.find(x => x.letter === d.letter) : null);
    const deltaTxt = delta && typeof delta.free_delta === 'number' && delta.free_delta > 0 ? ` · +${fmtBytes(delta.free_delta)} after clean` : '';
    return `<div class="sp-drive${isSys ? ' sys' : ''}">
      <div class="spd-top"><b>${esc(d.letter)}</b><span>${esc(d.free_text)} free · ${d.pct}% used</span></div>
      <div class="progress"><i style="width:${Math.min(100, Number(d.pct) || 0)}%"></i></div>
      <div class="spd-foot"><span>${esc(d.used_text)} of ${esc(d.total_text)} used${deltaTxt}</span>
        <span class="spd-btns">
          <button class="link-btn" data-act="dash-drive-analyze" data-letter="${esc(d.letter)}" type="button">Analyze</button>
          <button class="link-btn" data-act="drive-optimize" data-letter="${esc(d.letter)}" type="button" ${busy ? 'disabled' : ''}>${busy ? 'Optimising…' : 'Optimize'}</button>
        </span>
      </div>
    </div>`;
  }).join('');
  const cleanBanner = lc
    ? `<div class="sp-clean"><span class="sp-cleanic">${ic('checkCircle')}</span><div class="sp-clean-txt">
        <b>Last cleanup &amp; optimization — ${esc(fmtTime(lc.ts))}</b>
        <span>${esc(lc.freed_text)} freed · ${lc.deleted} files removed${lc.dns_flushed ? ' · DNS cache flushed' : ''} · drive usage refreshed${lc.drive_free && lc.drive_free.length ? ' · ' + lc.drive_free.map(d => d.letter + ' ' + d.free_text + ' free').join(' · ') : ''}</span>
      </div></div>`
    : `<div class="sp-clean none"><span class="sp-cleanic">${ic('sparkles')}</span><div class="sp-clean-txt">
        <b>Keep your drives lean and fast</b>
        <span>Open CleanPC to clear temporary files and caches — after every clean Gintoki flushes DNS, refreshes drive usage and updates this dashboard automatically.</span>
      </div></div>`;
  return `<div class="storage-panel" id="dash-storage">
    <div class="sp-head">
      <div><h3 class="panel-title">${ic('drive')} Storage &amp; Cleanup</h3><p class="panel-sub">Live drive usage, junk cleanup and Windows drive optimisation.</p></div>
      <div class="sp-actions">
        <button class="btn sm" data-act="goto" data-to="#/clean/storage" type="button">${ic('search')} Storage Analyzer</button>
        <button class="btn sm" data-act="drive-optimize-all" type="button" ${optimizing ? 'disabled' : ''}>${optimizing === 'all' ? '<span class="spin" style="width:12px;height:12px;border-width:2px"></span> Optimising…' : ic('zap') + ' Optimize all drives'}</button>
        <button class="btn sm primary" data-act="goto" data-to="#/clean/cleaner" type="button">${ic('sparkles')} Open CleanPC</button>
      </div>
    </div>
    <div class="sp-drives">${driveCards || '<div class="panel-sub">No fixed drives detected.</div>'}</div>
    ${cleanBanner}
  </div>`;
}
function renderDashboard() {
  const app = S.data.apps.pc;
  const total = app.tweaks.length;
  const n = app.tweaks.filter(t => t.applied).length;
  const pendingRec = app.tweaks.filter(t => t.rec && !t.applied && !t.oneshot && !t.always_on);
  const rec = pendingRec.length;
  const recAdmin = pendingRec.filter(t => t.admin && !S.data.system.admin).length;
  const C = 2 * Math.PI * 50;
  const off = C * (1 - Math.min(1, n / total));
  const sys = S.data.system;
  const d = S.mon.data;
  const dg = (d && d.gpu) || {};
  const drives = sys.drives || [];
  const cDrive = drives.find(x => x.letter.toUpperCase() === 'C:') || drives[0] || null;
  const hint = rec > 0
    ? `${rec} recommended tweak${rec === 1 ? '' : 's'} available` + (recAdmin ? ` · ${recAdmin} need admin` : '')
    : 'All recommended tweaks applied';
  const html = `
    <div class="page-head"><div class="page-head-main">
      <p class="kicker">Overview</p>
      <h2 class="page-title">System Monitor</h2>
      <p class="page-desc">Live system performance and optimization status.</p>
    </div></div>
    <div class="dash">
      <div class="dash-hero">
        <div class="dash-hero-main">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 120 120" aria-hidden="true">
              <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5f2e"/><stop offset="1" stop-color="#ffb02e"/></linearGradient></defs>
              <circle class="ring-track" cx="60" cy="60" r="50"/>
              <circle class="ring-prog" cx="60" cy="60" r="50" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>
            </svg>
            <div class="ring-center"><b>${n}</b><span>/ ${total}</span></div>
          </div>
          <div>
            <p class="dash-count">${n} of ${total} tweaks applied</p>
            <p class="dash-sub">Optimization Score</p>
            <div class="dash-score">${ic('sparkles')} <span>Score</span> <b>${Math.round(n / total * 100)}%</b></div>
          </div>
        </div>
        <div class="dash-actions">
          <button class="btn-accent btn-accent lg" data-act="apply-rec" data-app="pc" data-scope="all" type="button">${ic('zap')} Apply Recommended</button>
          <p class="dash-hint">${esc(hint)}</p>
        </div>
      </div>

      <div class="heartbeat">
        <div class="hb-head">
          <h3 class="hb-title">System Heartbeat <span class="hb-live"><i></i> Live</span></h3>
          <div class="hb-head-right">
            <span id="hb-read">${hbReadHTML()}</span>
            <div class="hb-tabs" role="tablist">
              <button class="hb-tab${S.mon.tab === 'cpu' ? ' active' : ''}" data-act="hb-tab" data-tab="cpu" type="button">CPU</button>
              <button class="hb-tab${S.mon.tab === 'gpu' ? ' active' : ''}" data-act="hb-tab" data-tab="gpu" type="button">GPU</button>
            </div>
          </div>
        </div>
        <div class="hb-wrap" id="hb-wrap">${hbSvg(S.mon.tab)}</div>
        <div class="hb-note" id="hb-note">${hbNoteHTML()}</div>
      </div>

      <div class="live-strip">
        <div class="live-card">
          <div class="lk">${ic('cpu')} CPU Load</div>
          <div class="lv" id="lv-cpu">—</div>
          <div class="ls" id="lv-cpu-sub">Sampling…</div>
          <div class="live-bar"><i id="lv-cpu-bar" style="width:0%"></i></div>
        </div>
        <div class="live-card">
          <div class="lk">${ic('layers')} Memory</div>
          <div class="lv" id="lv-ram">—</div>
          <div class="ls" id="lv-ram-sub">Sampling…</div>
          <div class="live-bar v"><i id="lv-ram-bar" style="width:0%"></i></div>
        </div>
        <div class="live-card">
          <div class="lk">${ic('specGpu')} Graphics</div>
          <div class="lv" id="lv-gpu">—</div>
          <div class="ls" id="lv-gpu-sub">Sampling…</div>
          <div class="live-bar g"><i id="lv-gpu-bar" style="width:0%"></i></div>
        </div>
        <div class="live-card">
          <div class="lk">${ic('clock')} Uptime</div>
          <div class="lv" id="lv-up">—</div>
          <div class="ls" id="lv-up-sub">${cDrive ? esc(cDrive.letter + ' ' + cDrive.pct + '% full · ' + cDrive.free_text + ' free') : 'System drive'}</div>
        </div>
      </div>

      <div class="specs">
        <div class="spec-card"><span class="spec-icon">${ic('specCpu')}</span><div><p class="spec-label">Processor</p><p class="spec-value">${esc(sys.cpu)}</p></div></div>
        <div class="spec-card"><span class="spec-icon">${ic('specGpu')}</span><div><p class="spec-label">Graphics</p><p class="spec-value">${esc(sys.gpu)}</p></div></div>
        <div class="spec-card"><span class="spec-icon">${ic('specRam')}</span><div><p class="spec-label">Memory</p><p class="spec-value">${esc(sys.ram_total)} GB RAM</p></div></div>
        <div class="spec-card"><span class="spec-icon win">${ic('specWin')}</span><div><p class="spec-label">Operating system</p><p class="spec-value">${esc(sys.os)}</p></div></div>
      </div>

      <div class="dash-links">
        <button class="dash-link" data-act="goto" data-to="#/latency" type="button"><span class="dl-ic">${ic('timer')}</span><div><b>Latency Analyzer</b><span>Find what is holding your PC back</span></div></button>
        <button class="dash-link" data-act="goto" data-to="#/boost" type="button"><span class="dl-ic">${ic('gamepad')}</span><div><b>Boost For Game</b><span>One-click profile for 40+ titles</span></div></button>
        <button class="dash-link" data-act="goto" data-to="#/diagnostics" type="button"><span class="dl-ic">${ic('activity')}</span><div><b>Diagnostics</b><span>Health checks, backups and logs</span></div></button>
      </div>

      ${dashStorageHTML()}
    </div>`;
  $('#view').innerHTML = html;
  updateMonitorUI();
}
function setTxt(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }
function setBar(id, pct) { const el = document.getElementById(id); if (el) el.style.width = clamp(pct, 0, 100).toFixed(1) + '%'; }
function updateMonitorUI() {
  const d = S.mon.data;
  // dashboard live cards
  if ($('#lv-cpu')) {
    if (d) {
      const cpu = Math.round((d.cpu_pct || 0) * 10) / 10;
      setTxt('lv-cpu', cpu + '%');
      setTxt('lv-cpu-sub', `${d.cpu_cores} threads · base ${(d.cpu_base_mhz / 1000).toFixed(2)} GHz`);
      setBar('lv-cpu-bar', cpu);
      setTxt('lv-ram', `${d.ram_free} / ${d.ram_total} GB free`);
      setTxt('lv-ram-sub', `${d.ram_pct}% used · page ${d.page_free} / ${d.page_total} GB free`);
      setBar('lv-ram-bar', 100 - (d.ram_pct || 0));
      const g = d.gpu || {};
      if (g.available) {
        setTxt('lv-gpu', (g.temp == null ? '—' : Math.round(g.temp) + '°C'));
        setTxt('lv-gpu-sub', `${Math.round(g.util || 0)}% util · ${Math.round(g.core_clock || 0)} MHz · ${g.power == null ? '—' : g.power + ' W'}`);
        setBar('lv-gpu-bar', g.util || 0);
      } else {
        setTxt('lv-gpu', 'N/A');
        setTxt('lv-gpu-sub', 'No NVIDIA telemetry on this PC');
        setBar('lv-gpu-bar', 0);
      }
      setTxt('lv-up', fmtUptime(d.uptime));
    } else {
      ['lv-cpu', 'lv-ram', 'lv-gpu', 'lv-up'].forEach(id => setTxt(id, '—'));
      setTxt('lv-cpu-sub', S.mon.err ? 'Engine unreachable' : 'Sampling…');
    }
    $$('.hb-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === S.mon.tab));
    const wrap = $('#hb-wrap');
    if (wrap) wrap.innerHTML = hbSvg(S.mon.tab);
    const hr = $('#hb-read'); if (hr) hr.innerHTML = hbReadHTML();
    const hn = $('#hb-note'); if (hn) hn.innerHTML = hbNoteHTML();
  }
  // overclocker live pane
  if (S.oc.built && !$('#ocv').hidden) ocTelemetryTick();
}

// ═══════════════════════════════════════════════════════════
// Tweak category pages (PC / KBM / Network)
// ═══════════════════════════════════════════════════════════
const RISK_LABEL = { low: 'Low', medium: 'Medium', high: 'High' };
function renderCategory(appId, catId) {
  const app = S.data.apps[appId];
  if (!app) { $('#view').innerHTML = `<div class="empty">${ic('alert')}<b>Unknown product</b></div>`; return; }
  const cat = app.cats.find(c => c.id === catId) || app.cats[0];
  if (!cat) { $('#view').innerHTML = `<div class="empty">${ic('alert')}<b>No categories</b></div>`; return; }
  if (S.filter.app !== appId || S.filter.cat !== cat.id) {
    S.filter = { search: '', risk: 'all', adminOnly: false, recOnly: false, app: appId, cat: cat.id };
  }
  const recPending = app.tweaks.filter(t => t.cat === cat.id && t.rec && !t.applied && !t.oneshot && !t.always_on).length;
  $('#view').innerHTML = `
    <div class="page-head">
      <div class="page-head-main">
        <h2 class="page-title">${esc(cat.title || cat.nav || cat.id)}</h2>
        <p class="page-desc">${esc(cat.desc || '')}</p>
      </div>
      <div class="page-head-actions">
        <button class="btn-accent" data-act="apply-rec" data-app="${appId}" data-cat="${esc(cat.id)}" type="button" title="${recPending ? recPending + ' recommended tweak(s) available in this category' : 'All recommended tweaks in this category are applied'}">${ic('zap')} Apply Recommended</button>
      </div>
    </div>
    <div class="tw-toolbar">
      <div class="search-wrap">
        <span class="search-icon">${ic('search')}</span>
        <input type="text" class="search-input" id="tw-search" aria-label="Search tweaks" placeholder="Search tweaks by name, description, or ID..." value="${esc(S.filter.search)}" autocomplete="off" spellcheck="false">
      </div>
      <div class="filters-row">
        <div class="filter-group" role="group" aria-label="Risk filter">
          ${['all', 'low', 'medium', 'high'].map(r => `<button class="filter-btn${S.filter.risk === r ? ' active' : ''}" data-act="tw-risk" data-risk="${r}" type="button">${r === 'all' ? 'All' : RISK_LABEL[r]}</button>`).join('')}
        </div>
        <label class="filter-toggle${S.filter.adminOnly ? ' on' : ''}" id="flt-admin-wrap"><input type="checkbox" id="flt-admin" ${S.filter.adminOnly ? 'checked' : ''}><span>${ic('shield')} Admin Only</span></label>
        <label class="filter-toggle${S.filter.recOnly ? ' on' : ''}" id="flt-rec-wrap"><input type="checkbox" id="flt-rec" ${S.filter.recOnly ? 'checked' : ''}><span>${ic('star')} Recommended</span></label>
        <span class="tw-count" id="tw-count"></span>
      </div>
    </div>
    <div class="tw-list" id="tw-list"></div>`;
  renderTweakList();
}
function currentCategoryList() {
  const app = appForTweaks(S.filter.app);
  if (!app) return { list: [], total: 0 };
  const all = app.tweaks.filter(t => t.cat === S.filter.cat);
  const q = S.filter.search.trim().toLowerCase();
  const list = all.filter(t => {
    if (q) {
      const hay = (t.name + ' ' + (t.desc || '') + ' ' + t.id).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (S.filter.risk !== 'all' && t.risk !== S.filter.risk) return false;
    if (S.filter.adminOnly && !t.admin) return false;
    if (S.filter.recOnly && !t.rec) return false;
    return true;
  });
  return { list, total: all.length };
}
function tweakCardHTML(appId, t, idx) {
  const on = !!t.applied;
  const riskCls = t.risk === 'high' ? ' risk-high' : t.risk === 'medium' ? ' risk-medium' : '';
  const busy = S.busy.has(appId + ':' + t.id);
  let badges = '';
  if (!t.oneshot) {
    badges += on
      ? `<span class="badge b-applied" data-b="state">${ic('check')} Applied</span>`
      : `<span class="badge b-off" data-b="state">Not Applied</span>`;
  }
  if (t.risk === 'high') badges += `<span class="badge b-high">${ic('alert')} High Risk</span>`;
  if (t.risk === 'medium') badges += `<span class="badge b-medium">${ic('zap')} Medium</span>`;
  if (t.reboot) badges += `<span class="badge b-reboot">${ic('rotate')} Reboot</span>`;
  if (t.admin) badges += `<span class="badge b-admin">${ic('shield')} Admin</span>`;
  if (t.rec) badges += `<span class="badge b-rec">${ic('star')} Recommended</span>`;
  if (t.oneshot) badges += `<span class="badge b-cyan">${ic('zap')} One-shot action</span>`;
  if (t.always_on) badges += `<span class="badge b-admin">${ic('lock')} Always on</span>`;
  let action = '';
  if (t.oneshot) action = `<div class="tw-action"><button class="btn-run${busy ? ' busy' : ''}" data-act="oneshot" data-app="${appId}" data-id="${esc(t.id)}" type="button">${ic('play')} Run</button></div>`;
  else if (t.always_on) action = `<div class="tw-action"><span class="badge b-cyan">${ic('lock')} Active</span></div>`;
  else action = `<label class="tw-toggle" title="${on ? 'Revert to Windows default' : 'Apply tweak'}"><input type="checkbox" data-tw-app="${appId}" data-tw-id="${esc(t.id)}"${on ? ' checked' : ''} aria-label="${esc(t.name)}"><span class="tw-slider"></span></label>`;
  return `<div class="tw-card${riskCls}${on ? ' on' : ''}${busy ? ' busy' : ''}" data-tid="${esc(t.id)}" style="animation-delay:${Math.min(idx, 12) * 28}ms">
    <div class="tw-info">
      <div class="tw-name">${esc(t.name)}</div>
      <div class="tw-desc">${esc(t.desc || '')}</div>
      <div class="tw-badges">${badges}</div>
    </div>
    ${action}
  </div>`;
}
function renderTweakList() {
  const listEl = $('#tw-list');
  if (!listEl) return;
  const { list, total } = currentCategoryList();
  listEl.innerHTML = list.length
    ? list.map((t, i) => tweakCardHTML(S.filter.app, t, i)).join('')
    : `<div class="tw-empty">${ic('search')}<h3>No matching tweaks</h3><p>Try adjusting your search or filters. ${total} tweaks in this category.</p></div>`;
  const cnt = $('#tw-count');
  if (cnt) cnt.textContent = `${list.length} of ${total} tweak${total === 1 ? '' : 's'}`;
  $$('.filter-btn').forEach(b => b.classList.toggle('active', b.dataset.risk === S.filter.risk));
  const aw = $('#flt-admin-wrap'); if (aw) aw.classList.toggle('on', S.filter.adminOnly);
  const rw = $('#flt-rec-wrap'); if (rw) rw.classList.toggle('on', S.filter.recOnly);
}
function refreshTweakCard(card, t) {
  if (!card || !t) return;
  card.classList.toggle('on', !!t.applied);
  const inp = card.querySelector('.tw-toggle input');
  if (inp) inp.checked = !!t.applied;
  const badge = card.querySelector('[data-b="state"]');
  if (badge) {
    badge.className = 'badge ' + (t.applied ? 'b-applied' : 'b-off');
    badge.innerHTML = t.applied ? `${ic('check')} Applied` : 'Not Applied';
  }
}

// ═══════════════════════════════════════════════════════════
// Tweak actions (apply / revert / one-shot / recommended / restore)
// ═══════════════════════════════════════════════════════════
function cardForTid(tid) {
  return $$('.tw-card').find(c => c.dataset.tid === tid) || null;
}
async function toggleTweak(appId, tid, want) {
  const key = appId + ':' + tid;
  if (S.busy.has(key)) return;
  const t = findTweak(appId, tid);
  const card = cardForTid(tid);
  const input = card ? card.querySelector('.tw-toggle input') : null;
  if (!t) return;
  if (t.admin && !S.data.system.admin) {
    toast('Administrator rights are required for this tweak. Relaunch Gintoki Tweaks as administrator (or click "Relaunch elevated") to use it.', 'warn', 5200);
    if (input) input.checked = !!t.applied;
    return;
  }
  S.busy.add(key);
  if (card) card.classList.add('busy');
  try {
    const res = await api(want ? '/api/apply' : '/api/revert', { method: 'POST', body: { app: appId, ids: [tid] } });
    const r = res.results && res.results[0];
    if (r && r.ok) {
      t.applied = want;
      t.applied_ts = want ? Date.now() / 1000 : null;
      refreshTweakCard(card, t);
      updateChrome();
      toast(`${t.name} — ${r.message || (want ? 'Applied' : 'Reverted')}`, 'ok', 2800);
      if (want && r.warnings && r.warnings.length) setTimeout(() => toast(`${t.name}: ${r.warnings[0]}`, 'warn', 5200), 180);
      if (want) maybePollRp();
    } else {
      if (input) input.checked = !!t.applied;
      toast(`${t.name}: ${(r && r.message) || 'Failed'}`, 'error', 6500);
    }
  } catch (e) {
    if (input) input.checked = !!t.applied;
    toast(e.message, 'error');
  } finally {
    S.busy.delete(key);
    if (card) card.classList.remove('busy');
  }
}
async function runOneshot(appId, tid, el) {
  const key = appId + ':' + tid;
  if (S.busy.has(key)) return;
  const t = findTweak(appId, tid);
  if (!t) return;
  if (t.admin && !S.data.system.admin) {
    toast('Administrator rights are required for this action. Relaunch as administrator to run it.', 'warn', 5200);
    return;
  }
  S.busy.add(key);
  if (el) { el.classList.add('busy'); el.disabled = true; }
  try {
    const res = await api('/api/apply', { method: 'POST', body: { app: appId, ids: [tid] } });
    const r = res.results && res.results[0];
    if (r && r.ok) toast(`${t.name} — ${r.message || 'Done'}`, 'ok', 3200);
    else toast(`${t.name}: ${(r && r.message) || 'Failed'}`, 'error', 6000);
    maybePollRp();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    S.busy.delete(key);
    if (el && el.isConnected) { el.classList.remove('busy'); el.disabled = false; }
  }
}
async function applyRecommended(appId, catId) {
  const app = S.data.apps[appId];
  if (!app) return;
  const admin = S.data.system.admin;
  const pending = app.tweaks.filter(t => (!catId || t.cat === catId) && t.rec && !t.applied && !t.oneshot && !t.always_on);
  if (!pending.length) { toast('All recommended settings here are already applied', 'info'); return; }
  const adminPending = pending.filter(t => t.admin && !admin);
  const rows = pending.slice(0, 16).map(t => `<div><span style="color:#cfd6e4">${esc(t.name)}</span><span>${t.admin ? 'Admin' : ''}</span></div>`).join('');
  const more = pending.length > 16 ? `<div><span>… and ${pending.length - 16} more</span><span></span></div>` : '';
  const ok = await modal({
    title: `Apply ${pending.length} recommended setting${pending.length === 1 ? '' : 's'}?`,
    icon: ic('zap'), confirmText: `Apply ${pending.length} settings`,
    body: `<p>This applies the recommended <b>${esc(app.name)}</b> settings${catId ? ' in this category' : ''} that are not applied yet.</p>
      <div class="modal-list">${rows}${more}</div>
      ${adminPending.length ? `<p style="margin-top:10px;color:#fcd34d">${adminPending.length} of these need administrator rights and will be skipped while in limited mode.</p>` : ''}
      <p style="margin-top:10px">Each change is backed up first and a restore point is requested automatically. You can undo everything with <b>Restore Defaults</b>.</p>`,
  });
  if (!ok) return;
  const btn = $$('[data-act="apply-rec"]').find(b => b.dataset.app === appId);
  if (btn) { btn.classList.add('busy'); btn.disabled = true; }
  try {
    let results = [];
    if (catId) {
      const ids = pending.filter(t => admin || !t.admin).map(t => t.id);
      if (!ids.length) { toast('These recommended tweaks need administrator rights — relaunch elevated to apply them', 'warn', 5200); return; }
      const res = await api('/api/apply', { method: 'POST', body: { app: appId, ids } });
      results = res.results || [];
    } else {
      const res = await api('/api/apply_recommended', { method: 'POST', body: { app: appId } });
      results = res.results || [];
    }
    let okN = 0;
    const failures = [];
    for (const r of results) {
      const t = findTweak(appId, r.id);
      if (r.ok) okN++;
      else failures.push(t ? `${t.name}: ${r.message}` : (r.message || 'skipped'));
    }
    await reloadState();
    maybePollRp();
    if (failures.length === 0) toast(`Applied ${okN} recommended setting${okN === 1 ? '' : 's'}`, 'ok', 4200);
    else toast(`Applied ${okN} of ${results.length} recommended settings — ${failures.length} skipped`, okN ? 'warn' : 'error', 6200);
    if (failures.length) setTimeout(() => toast((okN ? 'Skipped: ' : '') + failures[0] + (failures.length > 1 ? ` (+${failures.length - 1} more)` : ''), okN ? 'warn' : 'error', 7000), 260);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    render();
  }
}
async function restoreDefaults(appId) {
  if (appId === 'clean') { toast('CleanPC actions are permanent once confirmed — there is nothing to restore here.', 'info', 4200); return; }
  const app = S.data.apps[appId];
  if (!app) return;
  const applied = app.tweaks.filter(t => t.applied);
  if (!applied.length) { toast('Nothing to restore — no tweaks are applied', 'info'); return; }
  const rows = applied.slice(0, 18).map(t => `<div><span style="color:#cfd6e4">${esc(t.name)}</span><span>${t.admin ? 'Admin' : ''}</span></div>`).join('');
  const more = applied.length > 18 ? `<div><span>… and ${applied.length - 18} more</span><span></span></div>` : '';
  const ok = await modal({
    title: 'Restore default settings?',
    icon: ic('rotate'), danger: true, confirmText: `Restore ${applied.length} tweak${applied.length === 1 ? '' : 's'}`,
    body: `<p>This reverts <b>${applied.length} applied ${esc(app.name)} setting${applied.length === 1 ? '' : 's'}</b> back to the exact values saved before they were changed.</p>
      <div class="modal-list">${rows}${more}</div>
      <p style="margin-top:10px">Values that did not exist before are deleted again. Some changes (BCD, network, power) may need a restart to fully take effect.</p>`,
  });
  if (!ok) return;
  try {
    const res = await api('/api/restore_defaults', { method: 'POST', body: { app: appId } });
    await reloadState();
    render();
    if (res.failed && res.failed.length) {
      toast(`Restored ${res.reverted} tweaks — ${res.failed.length} could not be reverted`, 'warn', 6500);
      setTimeout(() => toast(res.failed[0], 'warn', 6500), 240);
    } else {
      toast(`Restored ${res.reverted} tweak${res.reverted === 1 ? '' : 's'} to default`, 'ok', 4200);
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}
function restoreCurrent() {
  const r = effRoute();
  if (r.view === 'clean') { restoreDefaults('clean'); return; }
  if (r.view === 'kbm') { restoreDefaults('kbm'); return; }
  if (r.view === 'net') { restoreDefaults('net'); return; }
  if (r.view === 'dashboard' || r.view === 'pc') { restoreDefaults('pc'); return; }
  restoreDefaults(S.product === 'clean' ? 'pc' : S.product);
}
async function restoreAllDefaults() {
  if (!S.data) return;
  const ids = ['pc', 'kbm', 'net'];
  const rows = [];
  let total = 0;
  for (const id of ids) {
    const app = S.data.apps[id];
    const n = app ? app.tweaks.filter(t => t.applied).length : 0;
    if (n) { rows.push(`<div><span style="color:#cfd6e4">${esc(app.name)}</span><span>${n} applied</span></div>`); total += n; }
  }
  if (!total) { toast('Nothing to restore — no tweaks are applied', 'info'); return; }
  const ok = await modal({
    title: 'Restore all products to defaults?',
    icon: ic('rotate'), danger: true, confirmText: `Restore ${total} tweak${total === 1 ? '' : 's'}`,
    body: `<p>This reverts <b>${total} applied setting${total === 1 ? '' : 's'}</b> across the suite back to the exact values saved before they were changed.</p>
      <div class="modal-list">${rows.join('')}</div>
      <p style="margin-top:10px">Values that did not exist before are deleted again. Some changes (BCD, network, power) may need a restart to fully take effect.</p>`,
  });
  if (!ok) return;
  let reverted = 0;
  const failed = [];
  try {
    for (const id of ids) {
      const app = S.data.apps[id];
      const n = app ? app.tweaks.filter(t => t.applied).length : 0;
      if (!n) continue;
      const res = await api('/api/restore_defaults', { method: 'POST', body: { app: id } });
      reverted += res.reverted || 0;
      if (res.failed && res.failed.length) failed.push(...res.failed);
    }
    await reloadState();
    render();
    if (failed.length) {
      toast(`Restored ${reverted} tweaks — ${failed.length} could not be reverted`, 'warn', 6500);
      setTimeout(() => toast(failed[0], 'warn', 6500), 240);
    } else {
      toast(`Restored ${reverted} tweak${reverted === 1 ? '' : 's'} to default across all products`, 'ok', 4500);
    }
  } catch (e) {
    toast(e.message, 'error');
    try { await reloadState(); render(); } catch (e2) { /* ignore */ }
  }
}
async function optimizeDrive(letter) {
  if (S.optimizing) return;
  const drives = (S.data && S.data.system && S.data.system.drives) || [];
  const targets = letter ? [letter.toUpperCase()] : drives.map(d => d.letter);
  if (!targets.length) { toast('No fixed drives found', 'warn'); return; }
  if (!S.data.system.admin) {
    toast('Administrator rights are required to optimise drives with Windows Drive Optimiser. Click "Limited mode" in the top bar to relaunch as administrator.', 'warn', 6500);
    return;
  }
  const label = targets.length === 1 ? `drive ${targets[0]}` : `all fixed drives (${targets.join(', ')})`;
  const ok = await modal({
    title: `Optimise ${targets.length === 1 ? targets[0] : 'all drives'}?`,
    icon: ic('zap'), confirmText: 'Optimise now',
    body: `<p>Windows Drive Optimiser (<code style="font-family:var(--mono)">defrag /O</code>) will run on <b>${esc(label)}</b>.</p>
      <p style="margin-top:8px">Windows picks the right operation automatically: <b>TRIM / retrim</b> on SSDs and classic <b>defragmentation</b> on hard drives. It can take a minute or two — your files are not touched or deleted.</p>`,
  });
  if (!ok) return;
  S.optimizing = targets.length === 1 ? targets[0] : 'all';
  if (S.route.view === 'dashboard') renderDashboard();
  else if (S.route.view === 'clean' && Suite) Suite.renderCleanBody();
  try {
    const r = await api('/api/drives/optimize', { method: 'POST', body: { letters: targets } });
    if (r.drives) applyDrives(r.drives);
    const fails = (r.results || []).filter(x => !x.ok);
    const oks = (r.results || []).filter(x => x.ok);
    if (oks.length) toast(r.message || `${oks.length} drive${oks.length === 1 ? '' : 's'} optimised`, 'ok', 5000);
    if (fails.length) {
      setTimeout(() => toast(`${fails[0].letter} — ${fails[0].message}`, oks.length ? 'warn' : 'error', 7500), oks.length ? 240 : 0);
    } else if (!oks.length) {
      toast(r.message || 'Drive optimisation failed', 'error', 7000);
    }
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    S.optimizing = null;
    if (S.route.view === 'dashboard') renderDashboard();
    else if (S.route.view === 'clean') {
      if (S.route.cat === 'storage') {
        const cur = (S.storage && S.storage.path) || '';
        S.storage = null;
        if (Suite) Suite.loadStorage(cur);
      } else if (Suite) Suite.renderCleanBody();
    }
  }
}
function rerenderRpDependent() {
  if (S.route.view === 'diagnostics') renderDiagnostics();
  else if (S.route.view === 'settings') renderSettings();
}
async function createRp() {
  if (!S.data) return;
  if ((S.data.restore_point || {}).status === 'working') return;
  try {
    const r = await api('/api/restore_point', { method: 'POST', body: {} });
    S.data.restore_point = { status: r.status, message: r.message, ts: r.ts || Date.now() / 1000 };
    updateRpUI();
    rerenderRpDependent();
    if (r.status === 'working') {
      toast('Creating a system restore point…', 'info', 2800);
      startRpPoll();
    } else {
      toast('Restore point: ' + (r.message || 'not available') + (S.data.system.admin ? '' : ' (relaunch as administrator to enable it)'), 'warn', 6500);
    }
  } catch (e) { toast(e.message, 'error'); }
}
async function elevate() {
  const ok = await modal({
    title: 'Relaunch as administrator?',
    icon: ic('shield'), confirmText: 'Relaunch elevated',
    body: `<p>Windows will show a permission prompt (UAC). A new elevated Gintoki Tweaks window opens with full control over services, HKLM policies, power plans, DNS, MSI mode and system restore points.</p>
      <p style="margin-top:8px">You can close this window once the new one appears.</p>`,
  });
  if (!ok) return;
  try {
    const r = await api('/api/elevate', { method: 'POST', body: {} });
    if (r.ok) {
      showSplash('Relaunching with administrator rights… Accept the Windows prompt and use the new window. You can close this one.');
      setTimeout(() => setLive(false), 1500);
    } else {
      toast(r.message || 'Could not relaunch elevated', 'error');
    }
  } catch (e) { toast(e.message, 'error'); }
}

// ═══════════════════════════════════════════════════════════
// Overclocker — collapse-and-swap full view (honest telemetry + staged offsets)
// ═══════════════════════════════════════════════════════════
function ocSigned(v) { return (v >= 0 ? '+' : '') + v; }
function clearOcTimers() {
  (S.oc.timers || []).forEach(clearTimeout);
  S.oc.timers = [];
  S.oc.testBusy = false;
}
function ocStock() { return S.oc.core === 0 && S.oc.mem === 0 && S.oc.power === 100; }
function ocTimer(fn, ms) {
  if (!S.oc.timers) S.oc.timers = [];
  const t = setTimeout(fn, ms);
  S.oc.timers.push(t);
  return t;
}
function buildOcView() {
  const ocv = $('#ocv');
  if (!ocv) return;
  let navHtml = '';
  let lastGroup = null;
  OC_NAV.forEach(n => {
    if (n.group !== lastGroup) {
      if (lastGroup !== null) navHtml += '</ul>';
      if (n.group) navHtml += `<p class="oc-label">${n.group}</p>`;
      else navHtml += '<div class="oc-div"></div>';
      navHtml += '<ul class="oc-navlist">';
      lastGroup = n.group;
    }
    navHtml += `<li class="oc-nav" data-act="oc-nav" data-page="${n.key}" role="link" tabindex="0">${ic(n.ic)}<span>${esc(n.label)}</span></li>`;
  });
  navHtml += '</ul>';
  ocv.innerHTML = `
    <div class="ocv-topbar">
      <button class="ocv-back" data-act="oc-back" type="button">${ic('arrowleft')}<span>Back to Gintoki Tweaks</span></button>
      <div class="ocv-crumb"><button class="ocv-crumb-root" data-act="oc-back" type="button">Gintoki Tweaks</button>${ic('chevright')}<span>Overclocker</span>${ic('chevright')}<span class="oc-crumb-cur" id="oc-crumb-cur">GPU Overclock</span></div>
      <span class="ocv-credit">Made by <b>Atyansh</b> · All trademarks and rights reserved</span>
    </div>
    <div class="ocv-body">
      <div class="oc-sidebar" role="navigation" aria-label="Overclocker navigation">
        ${navHtml}
        <div class="oc-foot">
          <div class="oc-status">
            <div class="row"><span class="lbl">GPU</span><span class="val" id="oc-side-gpu">—</span></div>
            <div class="row"><span class="lbl">GPU OC</span><span class="val" id="oc-side-state">Stock</span></div>
            <div class="row"><span class="lbl">Core</span><span class="val" id="oc-side-core">+0 MHz</span></div>
            <div class="row"><span class="lbl">Memory</span><span class="val" id="oc-side-mem">+0 MHz</span></div>
            <div class="row"><span class="lbl">Power</span><span class="val" id="oc-side-power">100%</span></div>
          </div>
        </div>
      </div>
      <div class="oc-main" id="oc-main"></div>
    </div>
    <div class="oc-panicbar">
      <span class="oc-dot" id="oc-dot"></span>
      <div class="oc-panicstatus">
        <div class="oc-panicstate" id="oc-panicstate">GPU running at stock</div>
        <div class="oc-panicsub" id="oc-panicsub">No overclock staged</div>
      </div>
      <div class="oc-temp" id="oc-panic-temp">GPU <b>—</b></div>
      <button class="oc-panic" data-act="oc-panic" type="button">${ic('octagon')} Panic — Reset to Stock</button>
    </div>`;
}
function enterOverclocker() {
  if (!S.oc.built) { buildOcView(); S.oc.built = true; }
  const appEl = $('#app');
  const ocv = $('#ocv');
  if (appEl) appEl.classList.add('oc-mode');
  if (ocv) ocv.hidden = false;
  startMonitor();
  ocShowPage(S.oc.page || 'gpu');
}
function exitOcMode() {
  const appEl = $('#app');
  const ocv = $('#ocv');
  if (appEl) appEl.classList.remove('oc-mode');
  if (ocv && !ocv.hidden) { ocv.hidden = true; }
  if (ocv) clearOcTimers();
}
function ocShowPage(key) {
  const ocv = $('#ocv');
  if (!ocv) return;
  clearOcTimers();
  S.oc.page = key;
  const navName = (OC_NAV.find(n => n.key === key) || OC_NAV[0]).label;
  $$('.oc-nav', ocv).forEach(n => n.classList.toggle('active', n.dataset.page === key));
  const cc = $('#oc-crumb-cur'); if (cc) cc.textContent = navName;
  const main = $('#oc-main');
  if (!main) return;
  main.scrollTop = 0;
  if (key === 'gpu') ocRenderGPU(main);
  else if (key === 'hardware') ocRenderHardware(main);
  else if (key === 'graphs') ocRenderGraphs(main);
  else if (key === 'stability') ocRenderStability(main);
  else if (key === 'fan') ocRenderFan(main);
  else ocRenderOcSettings(main);
  ocRefresh();
  ocTelemetryTick();
}
function ocRefresh() {
  const ocv = $('#ocv');
  if (!ocv) return;
  const stock = ocStock();
  const q = (sel) => ocv.querySelector(sel);
  const g = (S.mon.data && S.mon.data.gpu) || {};
  const sideGpu = q('#oc-side-gpu'); if (sideGpu) sideGpu.textContent = g.available ? (g.name || 'NVIDIA GPU') : (S.data ? S.data.system.gpu : '—');
  const sideState = q('#oc-side-state'); if (sideState) sideState.textContent = stock ? 'Stock' : (S.oc.label || 'Custom');
  const sideCore = q('#oc-side-core'); if (sideCore) sideCore.textContent = ocSigned(S.oc.core) + ' MHz';
  const sideMem = q('#oc-side-mem'); if (sideMem) sideMem.textContent = ocSigned(S.oc.mem) + ' MHz';
  const sidePow = q('#oc-side-power'); if (sidePow) sidePow.textContent = S.oc.power + '%';
  const ps = q('#oc-panicstate'); if (ps) ps.textContent = stock ? 'GPU running at stock' : 'Offsets staged — not applied to hardware';
  const psub = q('#oc-panicsub'); if (psub) psub.textContent = stock ? 'No overclock staged' : `${S.oc.label} · ${ocSigned(S.oc.core)} / ${ocSigned(S.oc.mem)} MHz · ${S.oc.power}% power`;
  const dot = q('#oc-dot'); if (dot) dot.className = 'oc-dot' + (stock ? '' : ' staged');
  const cv = q('#oc-core-val'); if (cv) cv.textContent = ocSigned(S.oc.core);
  const mv = q('#oc-mem-val'); if (mv) mv.textContent = ocSigned(S.oc.mem);
  const pv = q('#oc-power-val'); if (pv) pv.textContent = S.oc.power;
  const src = q('#oc-source'); if (src) src.textContent = stock ? 'Stock' : (S.oc.level ? (S.oc.label) : 'Custom');
  const cs = q('#oc-core'); if (cs && document.activeElement !== cs) cs.value = S.oc.core;
  const ms = q('#oc-mem'); if (ms && document.activeElement !== ms) ms.value = S.oc.mem;
  const pws = q('#oc-power'); if (pws && document.activeElement !== pws) pws.value = S.oc.power;
  $$('.ocp', ocv).forEach(c => c.classList.toggle('selected', c.dataset.level === S.oc.level));
}
function ocSeriesPath(vals, w = 960, h = 200, top = 100) {
  if (!vals || !vals.length) return '';
  const ys = v => (h - 12) - clamp(Number(v) || 0, 0, top) / top * (h - 24);
  if (vals.length === 1) return `M0 ${ys(vals[0]).toFixed(1)} L${w} ${ys(vals[0]).toFixed(1)}`;
  const pts = [];
  for (let i = 0; i < vals.length; i++) pts.push([(i / (vals.length - 1)) * w, ys(vals[i])]);
  return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
}
function ocRenderGPU(main) {
  const presets = OC_PRESETS.map(p => `<div class="ocp" data-act="oc-preset" data-level="${p.level}" role="button" tabindex="0">
      <div class="ocp-icon">${ic(p.ic)}</div>
      <div class="ocp-name">${esc(p.name)}</div>
      <div class="ocp-tagline">${esc(p.tagline)}</div>
      <div class="ocp-specs">
        <div class="ocp-spec"><span class="k">Core clock</span><span class="v">${ocSigned(p.core)} MHz</span></div>
        <div class="ocp-spec"><span class="k">Memory clock</span><span class="v">${ocSigned(p.mem)} MHz</span></div>
        <div class="ocp-spec"><span class="k">Power limit</span><span class="v">${p.power}%</span></div>
      </div>
    </div>`).join('');
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">Overclock</p>
        <h1 class="oc-title">GPU Overclock</h1>
        <p class="oc-desc">Pick a preset or tune offsets yourself, then run the stability check. Gintoki reads live clocks, temperatures and power from your GPU driver.</p>
      </header>
      <div class="oc-note">${ic('info')}<p><b>Planning &amp; monitoring only:</b> writing clock, voltage or power-limit offsets to the GPU requires vendor driver interfaces (NVAPI / ADL) that Gintoki Tweaks does not ship. Presets and sliders stage a profile for this session and the Stability Test reads live telemetry — nothing here is written to your hardware.</p></div>
      <div class="oc-presets">${presets}</div>
      <div class="oc-panel">
        <div class="oc-panel-head">
          <div class="oc-panel-title">${ic('sliders')} Manual Tuning</div>
          <span class="oc-tag" id="oc-source">Stock</span>
        </div>
        <p class="oc-panel-sub">Drag to stage offsets. These ranges are planning targets and are not read from your GPU driver.</p>
        <div class="oc-sliderrow">
          <div class="oc-sliderhead"><span class="lbl">Core Clock Offset</span><span class="val"><span id="oc-core-val">+0</span> <small>MHz</small></span></div>
          <input type="range" class="oc-slider" id="oc-core" min="-200" max="200" step="5" value="0" aria-label="Core clock offset">
          <div class="oc-hint"><span>-200 MHz</span><span>+200 MHz</span></div>
        </div>
        <div class="oc-sliderrow">
          <div class="oc-sliderhead"><span class="lbl">Memory Clock Offset</span><span class="val"><span id="oc-mem-val">+0</span> <small>MHz</small></span></div>
          <input type="range" class="oc-slider" id="oc-mem" min="-500" max="1500" step="10" value="0" aria-label="Memory clock offset">
          <div class="oc-hint"><span>-500 MHz</span><span>+1500 MHz</span></div>
        </div>
        <div class="oc-sliderrow">
          <div class="oc-sliderhead"><span class="lbl">Power Limit</span><span class="val"><span id="oc-power-val">100</span> <small>%</small></span></div>
          <input type="range" class="oc-slider" id="oc-power" min="50" max="120" step="1" value="100" aria-label="Power limit">
          <div class="oc-hint"><span>50%</span><span>120%</span></div>
        </div>
        <div class="oc-btnrow">
          <button class="oc-apply" data-act="oc-apply" type="button">${ic('play')} Apply &amp; Test</button>
          <button class="oc-ghost" data-act="oc-reset" type="button">${ic('rotate')} Reset to Stock</button>
        </div>
      </div>
    </div>`;
  const coreS = main.querySelector('#oc-core'), memS = main.querySelector('#oc-mem'), powS = main.querySelector('#oc-power');
  [coreS, memS, powS].forEach(s => { if (s) s.addEventListener('input', ocOnSlide); });
}
function ocOnSlide() {
  const cs = $('#oc-core'), ms = $('#oc-mem'), pws = $('#oc-power');
  if (!cs || !ms || !pws) return;
  S.oc.core = +cs.value; S.oc.mem = +ms.value; S.oc.power = +pws.value;
  S.oc.level = null;
  const match = OC_PRESETS.find(p => p.core === S.oc.core && p.mem === S.oc.mem && p.power === S.oc.power);
  if (match) { S.oc.level = match.level; S.oc.label = match.name + ' preset'; }
  else S.oc.label = ocStock() ? 'Stock' : 'Custom';
  ocRefresh();
}
function ocHwCard(k, id, value, sub) {
  return `<div class="oc-tcard"><p class="k">${esc(k)}</p><p class="v" id="${id}">${esc(value)}</p><p class="s" id="${id}-sub">${esc(sub)}</p></div>`;
}
function ocRenderHardware(main) {
  const sys = S.data.system;
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">Overview</p>
        <h1 class="oc-title">Hardware Monitor</h1>
        <p class="oc-desc">Live readout of your CPU and GPU — clocks, temperatures, power and memory. Refreshed every 2 seconds from this PC.</p>
      </header>
      <div class="oc-tgrid">
        ${ocHwCard('GPU Temp', 'oc-hw-temp', '—', 'Waiting for telemetry…')}
        ${ocHwCard('GPU Clock', 'oc-hw-clock', '—', 'Core clock')}
        ${ocHwCard('GPU Power', 'oc-hw-power', '—', 'Board power draw')}
        ${ocHwCard('GPU Memory', 'oc-hw-mem', '—', 'Memory clock')}
        ${ocHwCard('CPU Load', 'oc-hw-cpu', '—', 'All threads')}
        ${ocHwCard('CPU Clock', 'oc-hw-cpufreq', '—', 'Base frequency')}
      </div>
      <div class="oc-panel">
        <div class="oc-panel-title">${ic('cpu')} System</div>
        <div class="oc-specstrip">
          <div><span>Processor</span><b>${esc(sys.cpu)}</b></div>
          <div><span>Graphics</span><b>${esc(sys.gpu)}</b></div>
          <div><span>Memory</span><b>${esc(sys.ram_total)} GB RAM</b></div>
          <div><span>System</span><b>${esc(sys.os)}</b></div>
        </div>
      </div>
    </div>`;
}
function ocRenderGraphs(main) {
  const gp = (title, sub, id, cls) => `<div class="oc-panel">
      <div class="oc-panel-head"><div class="oc-panel-title">${ic('activity')} ${title}</div><span class="oc-tag" id="${id}-tag">${sub}</span></div>
      <svg class="oc-graph" viewBox="0 0 960 200" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="52" x2="960" y2="52"/><line x1="0" y1="100" x2="960" y2="100"/><line x1="0" y1="148" x2="960" y2="148"/>
        <path class="oc-graphline ${cls}" id="${id}-path" d=""/>
      </svg>
    </div>`;
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">History</p>
        <h1 class="oc-title">Live Graphs</h1>
        <p class="oc-desc">Temperature, load and clocks over the last few minutes — useful for spotting throttling while you test a profile.</p>
      </header>
      ${gp('GPU Temperature', '0–100 °C', 'oc-g-temp', 'temp')}
      ${gp('GPU Utilisation', '0–100 %', 'oc-g-gpu', 'gpu')}
      ${gp('CPU Load', '0–100 %', 'oc-g-cpu', 'cpu')}
    </div>`;
}
function ocRenderStability(main) {
  const staged = !ocStock();
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">Mandatory safety system</p>
        <h1 class="oc-title">Stability Test</h1>
        <p class="oc-desc">A guided check sequence with live sensor polling. If anything looks wrong, offsets are cleared back to stock with the Panic button or Reset to Stock.</p>
      </header>
      <div class="oc-note">${ic('info')}<p><b>Live telemetry, simulated load:</b> this sequence reads real GPU and CPU sensor values while it runs, but it does not write clock offsets or stress your GPU. It confirms the profile you staged and shows how the hardware behaves right now.</p></div>
      <div class="oc-panel">
        <div class="oc-panel-head">
          <div class="oc-panel-title">${ic('shieldcheck')} Test run</div>
          <span class="oc-tag" id="oc-teststate">Idle</span>
        </div>
        <p class="oc-panel-sub" id="oc-testsub">${staged
          ? `Staged: ${esc(S.oc.label)} · ${ocSigned(S.oc.core)} / ${ocSigned(S.oc.mem)} MHz · ${S.oc.power}% power`
          : 'Nothing staged. Pick a preset on GPU Overclock, or run the check as-is.'}</p>
        <div class="oc-progress"><span class="oc-progressfill" id="oc-progressfill"></span></div>
        <ul class="oc-checks" id="oc-checks">${OC_CHECKS.map(c => `<li class="oc-check"><span class="cdot"></span>${esc(c)}</li>`).join('')}</ul>
        <div class="oc-btnrow">
          <button class="oc-apply" data-act="oc-test" id="oc-runtest" type="button">${ic('play')} Run Stability Check</button>
          <button class="oc-ghost" data-act="oc-reset" type="button">${ic('rotate')} Reset to Stock</button>
        </div>
        <div id="oc-testresult" style="margin-top:16px"></div>
      </div>
    </div>`;
}
function ocRenderFan(main) {
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">Cooling</p>
        <h1 class="oc-title">Fan Curve</h1>
        <p class="oc-desc">See how fast the GPU fan is spinning and how the driver is managing cooling.</p>
      </header>
      <div class="oc-panel">
        <div class="oc-panel-head">
          <div class="oc-panel-title">${ic('fan')} Cooling readout</div>
          <span class="oc-tag">Live</span>
        </div>
        <div class="oc-tgrid" style="margin:14px 0 4px">
          ${ocHwCard('Fan Speed', 'oc-hw-fan', '—', 'Reported by driver')}
          ${ocHwCard('GPU Temp', 'oc-fan-temp', '—', 'Current die temperature')}
          ${ocHwCard('Power Draw', 'oc-fan-power', '—', 'Current board power')}
        </div>
        <p class="oc-panel-sub" style="margin:14px 0 0">Custom fan curves need direct driver fan control (NVAPI / vendor tools), which this GPU driver does not expose to Gintoki. The readout above updates live from nvidia-smi; fan curve editing is not available.</p>
      </div>
    </div>`;
}
function ocRenderOcSettings(main) {
  const g = (S.mon.data && S.mon.data.gpu) || {};
  main.innerHTML = `
    <div class="oc-inner">
      <header class="oc-header">
        <p class="oc-kicker">Configuration</p>
        <h1 class="oc-title">Settings</h1>
        <p class="oc-desc">Safety system behaviour and information about what this Overclocker can and cannot do.</p>
      </header>
      <div class="oc-panel">
        <div class="oc-panel-title">${ic('shieldcheck')} Safety system</div>
        <div class="oc-specstrip" style="grid-template-columns:repeat(3,1fr)">
          <div><span>Auto-revert</span><b>On Panic / Reset</b></div>
          <div><span>Telemetry refresh</span><b>Every 2 seconds</b></div>
          <div><span>Hardware writes</span><b>Not performed</b></div>
        </div>
        <p class="oc-panel-sub" style="margin:14px 0 0">Clock, memory and power-limit offsets are staged in the app only. True hardware overclocking is intentionally not written — Gintoki Tweaks is a Windows optimization suite and does not modify GPU firmware, voltage or fan controllers.</p>
      </div>
      <div class="oc-panel">
        <div class="oc-panel-title">${ic('info')} GPU driver</div>
        <div class="oc-specstrip">
          <div><span>Graphics adapter</span><b>${esc(g.available ? (g.name || '—') : S.data.system.gpu)}</b></div>
          <div><span>Driver version</span><b>${esc((g.available && g.driver) || '—')}</b></div>
          <div><span>Max core clock</span><b>${g.available && g.core_max ? Math.round(g.core_max) + ' MHz' : '—'}</b></div>
          <div><span>Max memory clock</span><b>${g.available && g.mem_max ? Math.round(g.mem_max) + ' MHz' : '—'}</b></div>
        </div>
      </div>
    </div>`;
}
function ocTelemetryTick() {
  if (!S.oc.built) return;
  const ocv = $('#ocv');
  if (!ocv || ocv.hidden) return;
  const d = S.mon.data;
  const g = (d && d.gpu) || {};
  const hasG = !!(d && g.available);
  const set = (id, txt, sub) => {
    const el = ocv.querySelector('#' + id);
    if (el) el.textContent = txt;
    if (sub !== undefined) { const s = ocv.querySelector('#' + id + '-sub'); if (s) s.textContent = sub; }
  };
  const temp = hasG && g.temp != null ? Math.round(g.temp) + '°C' : '—';
  const util = hasG && g.util != null ? Math.round(g.util) + '%' : '—';
  const coreC = hasG && g.core_clock != null ? Math.round(g.core_clock) + ' MHz' : '—';
  const memC = hasG && g.mem_clock != null ? Math.round(g.mem_clock) + ' MHz' : '—';
  const pt = ocv.querySelector('#oc-panic-temp');
  if (pt) pt.innerHTML = `GPU <b>${hasG ? temp : 'N/A'}</b>` + (hasG && g.temp != null ? ' <em>live</em>' : '');
  // ── hardware pane
  if (ocv.querySelector('#oc-hw-temp')) {
    if (d) {
      set('oc-hw-temp', hasG ? temp : 'N/A', hasG ? `${util} utilisation · driver ${g.driver || '—'}` : 'No NVIDIA telemetry available');
      set('oc-hw-clock', hasG ? coreC : 'N/A', hasG && g.core_max ? `Max ${Math.round(g.core_max)} MHz` : 'Core clock');
      set('oc-hw-power', hasG && g.power != null ? Math.round(g.power * 10) / 10 + ' W' : 'N/A',
        hasG && g.power_limit ? `Limit ${Math.round(g.power_limit)} W` : 'Limit not reported by driver');
      set('oc-hw-mem', hasG ? memC : 'N/A', hasG && g.mem_used != null ? `${g.mem_used} / ${g.mem_total} MB used` : 'Memory clock');
      set('oc-hw-cpu', Math.round((d.cpu_pct || 0) * 10) / 10 + '%', `${d.cpu_cores} threads · ${d.ram_pct}% RAM used`);
      set('oc-hw-cpufreq', d.cpu_base_mhz ? (d.cpu_base_mhz / 1000).toFixed(2) + ' GHz' : '—', 'Base frequency · ' + fmtUptime(d.uptime) + ' uptime');
    } else {
      set('oc-hw-temp', '—', S.mon.err ? 'Engine unreachable' : 'Sampling…');
    }
  }
  // ── fan pane
  if (ocv.querySelector('#oc-hw-fan')) {
    set('oc-hw-fan', hasG && g.fan != null ? Math.round(g.fan) + ' RPM' : 'N/A', hasG && g.fan != null ? 'Reported by driver' : 'Driver does not expose fan speed');
    set('oc-fan-temp', hasG ? temp : '—', hasG ? `${util} utilisation` : 'No NVIDIA telemetry');
    set('oc-fan-power', hasG && g.power != null ? Math.round(g.power * 10) / 10 + ' W' : '—', hasG && g.power_limit ? `Limit ${Math.round(g.power_limit)} W` : 'Limit not reported');
  }
  // ── graphs pane
  const gp = ocv.querySelector('#oc-g-temp-path');
  if (gp) {
    const temps = (S.mon.gpuTemp || []).map(p => p.v);
    const utils = S.mon.gpu.map(p => p.v);
    const cpus = S.mon.cpu.map(p => p.v);
    const sp = (id, vals, top) => { const el = ocv.querySelector(id); if (el) el.setAttribute('d', ocSeriesPath(vals, 960, 200, top)); };
    sp('#oc-g-temp-path', temps, 100); sp('#oc-g-gpu-path', utils, 100); sp('#oc-g-cpu-path', cpus, 100);
    set('oc-g-temp-tag', hasG && g.temp != null ? Math.round(g.temp) + '°C now' : 'No telemetry');
    set('oc-g-gpu-tag', hasG && g.util != null ? Math.round(g.util) + '% now' : 'No telemetry');
    set('oc-g-cpu-tag', d ? Math.round(d.cpu_pct || 0) + '% now' : 'Sampling…');
  }
}
function ocPreset(level) {
  const p = OC_PRESETS.find(x => x.level === level);
  if (!p) return;
  S.oc.core = p.core; S.oc.mem = p.mem; S.oc.power = p.power; S.oc.level = p.level; S.oc.label = p.name + ' preset';
  ocRefresh();
  toast(`${p.name} preset staged — offsets are not written to hardware`, 'info', 3000);
}
function ocResetToStock() {
  clearOcTimers();
  S.oc.core = 0; S.oc.mem = 0; S.oc.power = 100; S.oc.label = 'Stock'; S.oc.level = null;
}
function ocReset() {
  ocResetToStock();
  ocRefresh();
  toast('Offsets cleared — back to stock', 'ok', 2400);
}
function ocPanic() {
  clearOcTimers();
  S.oc.core = 0; S.oc.mem = 0; S.oc.power = 100; S.oc.label = 'Stock'; S.oc.level = null;
  if (S.oc.page === 'stability') ocShowPage('stability');
  else ocRefresh();
  toast('Panic — offsets cleared, reset to stock', 'ok', 2800);
}
function ocApplyAndTest() {
  ocShowPage('stability');
  ocRunTest();
}
function ocRunTest() {
  const main = $('#oc-main');
  if (!main) return;
  const state = main.querySelector('#oc-teststate');
  const fill = main.querySelector('#oc-progressfill');
  const checks = $$('.oc-check', main);
  const result = main.querySelector('#oc-testresult');
  const btn = main.querySelector('#oc-runtest');
  if (!state || !fill || !result) return;
  if (S.oc.testBusy) return;
  clearOcTimers();
  S.oc.testBusy = true;
  result.innerHTML = '';
  if (btn) btn.disabled = true;
  checks.forEach(c => c.classList.remove('ok', 'run'));
  state.textContent = 'Preparing';
  state.className = 'oc-tag running';
  fill.style.transform = 'scaleX(0)';
  const phases = [
    { at: 300, label: 'Warming up', grow: 0.15 },
    { at: 950, label: 'Reading GPU clocks', grow: 0.4, check: 0 },
    { at: 1600, label: 'Sampling temperatures', grow: 0.62, check: 1 },
    { at: 2250, label: 'Checking memory clock', grow: 0.82, check: 2 },
    { at: 2900, label: 'Validating power draw', grow: 1.0, check: 3 },
  ];
  phases.forEach(p => ocTimer(() => {
    if (!state.isConnected) return;
    state.textContent = p.label;
    fill.style.transform = `scaleX(${p.grow})`;
    if (p.check !== undefined && checks[p.check]) { checks[p.check].classList.remove('run'); checks[p.check].classList.add('ok'); }
    if (p.check !== undefined && checks[p.check + 1]) checks[p.check + 1].classList.add('run');
  }, p.at));
  ocTimer(() => {
    S.oc.testBusy = false;
    if (!state.isConnected) return;
    checks.forEach(c => { c.classList.remove('run'); c.classList.add('ok'); });
    state.textContent = 'Sequence complete';
    state.className = 'oc-tag done';
    if (btn) btn.disabled = false;
    const d = S.mon.data;
    const g = (d && d.gpu) || {};
    const staged = !ocStock();
    const gpuLine = g.available
      ? `Latest GPU telemetry: <b>${g.temp == null ? '—' : Math.round(g.temp) + '°C'}</b> · <b>${Math.round(g.util || 0)}%</b> load · <b>${g.core_clock == null ? '—' : Math.round(g.core_clock) + ' MHz'}</b> core · <b>${g.power == null ? '—' : Math.round(g.power * 10) / 10 + ' W'}</b>.`
      : 'No NVIDIA telemetry was reported on this PC, so only CPU load was read.';
    const cpuLine = d ? ` CPU load <b>${Math.round((d.cpu_pct || 0) * 10) / 10}%</b> across ${d.cpu_cores} threads.` : '';
    result.innerHTML = `<div class="oc-result">${ic('shieldcheck')}<div>
      <b>Check sequence finished${staged ? ' — ' + esc(S.oc.label) + ' staged' : ' at stock'}.</b>
      <p>${gpuLine}${cpuLine} ${staged
        ? 'The staged offsets were <b>not written</b> to the GPU — this run only confirms live sensor readings while your profile is loaded in the app.'
        : 'No offsets are staged; the GPU remains at stock settings.'}</p>
    </div></div>`;
  }, 3450);
}

// ═══════════════════════════════════════════════════════════
// Latency Analyzer — real scan, real fixes
// ═══════════════════════════════════════════════════════════
function clearLatTimers() {
  (S.lat.timers || []).forEach(clearTimeout);
  S.lat.timers = [];
  if (S.lat.scanTimer) { clearInterval(S.lat.scanTimer); S.lat.scanTimer = null; }
}
function latHeaderHTML() {
  return `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Analyzer</p>
        <h2 class="page-title">Latency Analyzer</h2>
        <p class="page-desc">Real measurements of the things that shape how a PC feels in games — display, scheduler, input, storage, memory and the system clock.</p>
      </div>
    </div>`;
}
function latEntryHTML() {
  const items = [
    'Display refresh rate vs panel maximum', 'Active power plan', 'Game Mode', 'GPU scheduling (HAGS)',
    'Game DVR background capture', 'Mouse acceleration', 'Memory Integrity (HVCI)', 'Network throttling',
    'Memory speed vs rated', 'TRIM for SSDs', 'System drive free space', 'Page file', 'System clock (HPET boot flag)',
  ];
  return `<div class="info-banner">${ic('shield')}<span>Scanning only reads settings — nothing changes until you press a fix button. Every fix is applied immediately and logged in Diagnostics.</span></div>
    <div class="entry-card">
      <div class="entry-title">What a scan checks</div>
      <p class="entry-body">The analyzer reads the hardware and Windows configuration that shape how a PC feels in games — the system clock, GPU scheduling, display modes, mouse input, memory, storage, power and network. It takes a few seconds and runs entirely on this PC.</p>
      <ul class="entry-list">${items.map(x => `<li>${ic('checkCircle')}<span>${esc(x)}</span></li>`).join('')}</ul>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <button class="btn-accent lg" data-act="lat-start" type="button">${ic('zap')} Run the scan</button>
        <span class="dim" style="font-size:12px">Detection only — review the findings before changing anything.</span>
      </div>
    </div>`;
}
function latCardHTML(f, idx) {
  const fixId = f.fix && f.fix.id;
  const fixed = !!(fixId && S.lat.fixed[fixId]);
  const busy = !!(fixId && S.lat.busy[fixId]);
  const note = fixId ? S.lat.note[fixId] : null;
  let fixHtml = '';
  if (f.fix) {
    if (fixed) {
      fixHtml = `<div class="lat-fix"><span class="lat-note lat-note--done">${ic('checkCircle')} ${esc((S.lat.done && S.lat.done[fixId]) || 'Fixed.')}</span></div>`;
    } else {
      const noteHtml = busy
        ? '<span class="lat-note">Applying…</span>'
        : note ? `<span class="lat-note ${note.err ? 'lat-note--err' : ''}">${esc(note.text || '')}</span>`
        : (f.fix.note ? `<span class="lat-note">${esc(f.fix.note)}</span>` : '');
      fixHtml = `<div class="lat-fix">
        <button class="btn-accent sm" data-act="lat-fix" data-fix="${esc(fixId)}" type="button" ${busy ? 'disabled' : ''}>${busy ? '<span class="spin" style="width:13px;height:13px;border-width:2px"></span> Applying…' : ic('zap') + ' ' + esc(f.fix.label)}</button>
        ${noteHtml}
      </div>`;
    }
  }
  let goHtml = '';
  if (f.go) goHtml = `<div class="lat-fix"><button class="btn sm" data-act="goto" data-to="#${esc(f.go.to || '/clean')}" type="button">${ic('chevright')} ${esc(f.go.label || 'Open')}</button></div>`;
  return `<div class="lat-card lat-card--${esc(f.tier)}${fixed ? ' lat-card--fixed' : ''}" data-key="${esc(f.key)}" style="animation-delay:${Math.min(idx || 0, 10) * 45}ms">
    <div class="lat-name">${esc(f.title)}${fixed ? ' <span class="badge b-ok" style="margin-left:6px">Fixed</span>' : ''}</div>
    ${f.value ? `<div class="lat-value">${esc(f.value)}</div>` : ''}
    <p class="lat-verdict">${esc(f.verdict || '')}</p>
    ${f.action ? `<p class="lat-action">${esc(f.action)}</p>` : ''}
    ${fixHtml}
    ${goHtml}
    ${f.small ? `<p class="lat-small">${esc(f.small)}</p>` : ''}
  </div>`;
}
function renderLatency() {
  clearLatTimers();
  const v = $('#view');
  if (!v) return;
  if (S.lat.phase === 'scanning') {
    v.innerHTML = latHeaderHTML() + `<div class="lat-wrap">
      <div class="lat-scanline"><span class="lat-dot"></span><span id="lat-scantext">Starting the scan…</span></div>
      <div class="panel" style="text-align:center;padding:30px 24px">
        <div class="boost-icon" style="color:var(--accent-light);margin-bottom:10px">${ic('activity')}</div>
        <div class="entry-title" style="margin-bottom:4px">Reading hardware and Windows settings</div>
        <p class="page-desc" style="margin:0 auto 0">Display modes, scheduling, memory, storage, input and the boot clock — all measured locally.</p>
      </div>
    </div>`;
    return;
  }
  if (S.lat.phase === 'result' && S.lat.data) { renderLatencyResult(v); return; }
  v.innerHTML = latHeaderHTML() + latEntryHTML();
}
function renderLatencyResult(v) {
  const data = S.lat.data || {};
  const findings = data.findings || [];
  const red = findings.filter(f => f.tier === 'red');
  const gold = findings.filter(f => f.tier !== 'red');
  const passed = data.passed || [];
  const sec = (title, list, key) => list.length
    ? `<section class="lat-sec" data-sec="${key}"><h3>${esc(title)} (${list.length})</h3><div class="lat-cards">${list.map((f, i) => latCardHTML(f, i)).join('')}</div></section>`
    : '';
  const open = !!S.lat.passedOpen;
  v.innerHTML = latHeaderHTML() + `<div class="lat-wrap">
    <div class="lat-summary">
      <span><b>Scan complete</b> — ${red.length} need${red.length === 1 ? 's' : ''} attention, ${gold.length} worth knowing, ${passed.length} passed. <span class="dim">· ${esc(fmtTime(data.ts || Date.now() / 1000))}</span></span>
      <button class="btn sm" data-act="lat-start" type="button">${ic('refresh')} Scan again</button>
    </div>
    ${(!red.length && !gold.length) ? `<div class="panel" style="text-align:center;padding:34px 24px">
        <div class="boost-icon" style="color:var(--green);margin-bottom:10px">${ic('checkCircle')}</div>
        <div class="entry-title" style="margin-bottom:6px">No latency issues found</div>
        <p class="page-desc" style="margin:0 auto">All ${passed.length} checks passed on this PC. Everything the analyzer looks at is already configured well.</p>
      </div>` : ''}
    ${sec('Needs attention', red, 'red')}
    ${sec('Worth knowing', gold, 'gold')}
    ${passed.length ? `<section class="lat-sec lat-sec--pass">
      <button class="lat-passrow" data-act="lat-pass" type="button">
        <span class="lat-tick">✓</span><span>${passed.length} checks passed</span>
        <span class="lat-chev${open ? ' open' : ''}">${ic('chevright')}</span>
      </button>
      ${open ? `<div class="lat-passlist">${passed.map(n => `<span class="lat-passitem">${esc(n)}</span>`).join('')}</div>` : ''}
    </section>` : ''}
  </div>`;
}
async function startLatScan() {
  clearLatTimers();
  S.lat.phase = 'scanning'; S.lat.fixed = {}; S.lat.done = {}; S.lat.busy = {}; S.lat.note = {}; S.lat.passedOpen = false; S.lat.data = null;
  renderLatency();
  const started = performance.now();
  let i = 0;
  S.lat.scanTimer = setInterval(() => {
    i = (i + 1) % LAT_CHECKS.length;
    const el = document.getElementById('lat-scantext');
    if (el) el.textContent = LAT_CHECKS[i] + '…';
  }, 230);
  try {
    const r = await api('/api/latency/scan');
    const wait = Math.max(0, 2300 - (performance.now() - started));
    if (wait > 0) await sleep(wait);
    if (S.lat.scanTimer) { clearInterval(S.lat.scanTimer); S.lat.scanTimer = null; }
    if (S.route.view !== 'latency') return;
    S.lat.data = r; S.lat.phase = 'result';
    renderLatency();
  } catch (e) {
    if (S.lat.scanTimer) { clearInterval(S.lat.scanTimer); S.lat.scanTimer = null; }
    if (S.route.view === 'latency') { S.lat.phase = 'entry'; renderLatency(); }
    toast(e.message, 'error');
  }
}
async function runLatFix(id, btn) {
  if (!id || S.lat.busy[id]) return;
  clearLatTimers();
  S.lat.busy[id] = true; S.lat.note[id] = null;
  if (S.route.view === 'latency') renderLatency();
  try {
    const r = await api('/api/latency/fix', { method: 'POST', body: { id } });
    delete S.lat.busy[id];
    if (r.ok) {
      S.lat.fixed[id] = true; S.lat.done[id] = r.message || 'Applied — fixed.';
      S.lat.note[id] = null;
      toast(r.message || 'Fix applied', 'ok', 4600);
      maybePollRp();
    } else {
      const msg = r.message || 'Could not apply this fix';
      S.lat.note[id] = { text: msg, err: true };
      toast(msg, /administrator/i.test(msg) ? 'warn' : 'error', 6000);
    }
  } catch (e) {
    delete S.lat.busy[id];
    S.lat.note[id] = { text: e.message, err: true };
    toast(e.message, 'error');
  } finally {
    if (S.route.view === 'latency') renderLatency();
  }
}

// ═══════════════════════════════════════════════════════════
// Boost For Game — real apply of recommended low-risk gaming tweaks
// ═══════════════════════════════════════════════════════════
function clearBoostTimers() {
  (S.boost.timers || []).forEach(clearTimeout);
  S.boost.timers = [];
}
function boostHeaderHTML() {
  return `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Optimization</p>
        <h2 class="page-title">Boost For Game</h2>
        <p class="page-desc">One-click gaming optimization. Search your game to get started.</p>
      </div>
    </div>`;
}
function boostPendingList() {
  const app = S.data && S.data.apps.pc;
  if (!app) return [];
  const cats = { gaming: 1, performance: 1, network: 1 };
  return app.tweaks.filter(t => t.rec && t.risk === 'low' && !t.admin && !t.oneshot && !t.always_on && !t.applied && cats[t.cat]);
}
function boostHighlight(name, q) {
  if (!q) return esc(name);
  const idx = name.toLowerCase().indexOf(q);
  if (idx === -1) return esc(name);
  return esc(name.slice(0, idx)) + '<mark class="game-match">' + esc(name.slice(idx, idx + q.length)) + '</mark>' + esc(name.slice(idx + q.length));
}
function updateBoostList() {
  const input = $('#boost-search');
  const list = $('#boost-list');
  if (!input || !list) return;
  const raw = input.value.trim();
  const q = raw.toLowerCase();
  const matches = q ? GAMES.filter(g => (g[0] + ' ' + g[1]).toLowerCase().includes(q)) : GAMES.slice(0, 8);
  let html = matches.slice(0, 30).map(g => `<button type="button" class="game-option" data-act="boost-pick" data-game="${esc(g[0])}">${ic('gamepad')}<span>${boostHighlight(g[0], q)}</span></button>`).join('');
  if (q && !matches.length) {
    html += `<button type="button" class="game-option game-option--fallback" data-act="boost-pick" data-game="${esc(raw)}" data-fallback="1">${ic('sparkles')}<span>Game not found — applying general gaming optimisation</span></button>`;
  }
  if (!html) html = `<div class="game-empty" style="padding:16px">No games match "${esc(raw)}".</div>`;
  list.innerHTML = html;
}
function renderBoost() {
  clearBoostTimers();
  const v = $('#view');
  if (!v) return;
  const b = S.boost;
  if (b.phase === 'applying' && !b.active) b.phase = 'pick';
  let body = '';
  if (b.phase === 'pick') {
    body = `<div class="boost">
        <div class="search-wrap"><span class="search-icon">${ic('search')}</span>
          <input type="text" class="search-input boost-search" id="boost-search" placeholder="Search for your game..." autocomplete="off" spellcheck="false" aria-label="Search for your game" value="${esc(b.query || '')}">
        </div>
        <div class="game-list" id="boost-list"></div>
        <p class="page-desc" style="font-size:12px">Boost applies the recommended <b>low-risk, user-level</b> tweaks from Performance, Gaming &amp; FPS and Network / Ping that are not applied yet, then flushes DNS. Everything is recorded and reversible with Restore Defaults.</p>
      </div>`;
    v.innerHTML = boostHeaderHTML() + body;
    updateBoostList();
    return;
  }
  if (b.phase === 'applying') {
    const n = (b.pending || []).length;
    body = `<div class="boost"><div class="boost-panel applying">
        <div class="boost-icon">${ic('zap')}</div>
        <h2 class="boost-title">Optimising for ${esc(b.game)}</h2>
        <p class="boost-sub">Applying performance tweaks for maximum FPS and zero input delay…</p>
        <div class="boost-bar"><span class="boost-fill" id="boost-fill"></span></div>
        <p class="boost-status" id="boost-status">${esc(BOOST_MSGS[0])}</p>
        <p class="boost-meta">${n ? `${n} recommended gaming tweak${n === 1 ? '' : 's'} to apply on this PC` : 'Your recommended gaming tweaks are already applied — verifying configuration…'}</p>
      </div></div>`;
    v.innerHTML = boostHeaderHTML() + body;
    return;
  }
  if (b.phase === 'failed') {
    body = `<div class="boost"><div class="boost-panel failed">
        <div class="boost-icon">${ic('alert')}</div>
        <h2 class="boost-title">Boost could not finish</h2>
        <p class="boost-sub">${esc(b.error || 'The local engine did not respond.')} — nothing was left half-applied; open Diagnostics to review.</p>
        <div class="boost-actions">
          <button class="btn-accent" data-act="boost-again" type="button">${ic('rotate')} Try again</button>
          <button class="btn" data-act="goto" data-to="#/diagnostics" type="button">${ic('activity')} Open Diagnostics</button>
        </div>
      </div></div>`;
    v.innerHTML = boostHeaderHTML() + body;
    return;
  }
  // complete
  const res = b.results || { ok: [], failed: [] };
  const okN = res.ok.length;
  const pc = S.data.apps.pc;
  const catChip = (id, label) => {
    const list = pc.tweaks.filter(t => t.cat === id);
    const a = list.filter(t => t.applied).length;
    return `<span class="boost-chip${a ? ' on' : ''}">${ic(a ? 'check' : 'clock')} ${esc(label)} ${a}/${list.length}</span>`;
  };
  const okNames = res.ok.slice(0, 10).map(id => {
    const t = findTweak('pc', id);
    return `<div>${ic('checkCircle')}<span>${esc(t ? t.name : id)}</span></div>`;
  }).join('');
  const moreOk = res.ok.length > 10 ? `<div><span></span><span>… and ${res.ok.length - 10} more</span></div>` : '';
  const failRows = res.failed.slice(0, 6).map(f => `<div class="bad">${ic('alert')}<span>${esc(f.name)} — ${esc(f.message || 'skipped')}</span></div>`).join('');
  body = `<div class="boost"><div class="boost-panel complete">
      <div class="boost-icon">${ic('checkCircle')}</div>
      <h2 class="boost-title">Ready to Play ${esc(b.game)}</h2>
      <p class="boost-sub">${okN
        ? `Your PC has been optimised — ${okN} gaming tweak${okN === 1 ? '' : 's'} applied${res.failed.length ? `, ${res.failed.length} skipped` : ''}.${b.flushOk ? ' DNS cache flushed.' : ''} Launch your game now.`
        : (res.failed.length ? 'Some tweaks could not be applied — see the details below.' : `Your gaming optimisations were already in place.${b.flushOk ? ' DNS cache flushed.' : ''} Launch your game now.`)}</p>
      ${(okNames || failRows) ? `<div class="boost-results">${okNames}${moreOk}${failRows}</div>` : ''}
      <div class="boost-checks">${catChip('performance', 'Performance')}${catChip('gaming', 'Gaming & FPS')}${catChip('network', 'Network / Ping')}</div>
      <div class="boost-actions">
        <button class="btn-accent" data-act="boost-again" type="button">${ic('gamepad')} Boost Another Game</button>
        <button class="btn ghost" data-act="goto" data-to="#/latency" type="button">${ic('timer')} Run Latency Analyzer</button>
      </div>
      <p class="boost-meta">Gaming optimisations applied · Fully reversible · Restore Defaults anytime</p>
    </div></div>`;
  v.innerHTML = boostHeaderHTML() + body;
}
function boostStart(game, query) {
  const pending = boostPendingList();
  S.boost.phase = 'applying'; S.boost.game = game; S.boost.query = query || '';
  S.boost.active = true; S.boost.results = null; S.boost.error = ''; S.boost.flushOk = false;
  S.boost.pending = pending.map(t => t.id);
  renderBoost();
  runBoostApply();
}
async function runBoostApply() {
  const pending = S.boost.pending || [];
  let results = [], errMsg = '';
  let applyPromise, flushPromise;
  if (pending.length) {
    applyPromise = api('/api/apply', { method: 'POST', body: { app: 'pc', ids: pending } })
      .then(res => res.results || [])
      .catch(e => { errMsg = e.message || 'Request failed'; return []; });
  } else {
    applyPromise = Promise.resolve([]);
  }
  // the DNS flush is a network oneshot — run it alongside the PC tweaks
  const flushTweak = (S.data.apps.net.tweaks.find(t => t.oneshot && t.id === 'dns-flush') || {});
  if (flushTweak.id) {
    flushPromise = api('/api/apply', { method: 'POST', body: { app: 'net', ids: [flushTweak.id] } })
      .then(res => (res.results || []).some(r => r.ok))
      .catch(() => false);
  } else {
    flushPromise = Promise.resolve(false);
  }
  for (let i = 0; i < BOOST_MSGS.length; i++) {
    if (!S.boost.active || S.route.view !== 'boost') return;
    const s = document.getElementById('boost-status');
    const f = document.getElementById('boost-fill');
    if (s) s.textContent = BOOST_MSGS[i];
    if (f) f.style.width = Math.round(((i + 1) / BOOST_MSGS.length) * 100) + '%';
    await sleep(i === 0 ? 260 : 470);
  }
  results = await applyPromise;
  const flushOk = await flushPromise;
  if (!S.boost.active || S.route.view !== 'boost') return;
  S.boost.active = false;
  if (errMsg) { S.boost.error = errMsg; S.boost.phase = 'failed'; renderBoost(); return; }
  const okIds = results.filter(r => r.ok).map(r => r.id);
  const failed = results.filter(r => !r.ok).map(r => ({ name: (findTweak('pc', r.id) || {}).name || r.id, message: r.message || 'skipped' }));
  S.boost.results = { ok: okIds, failed };
  S.boost.flushOk = !!flushOk;
  try { await reloadState(); } catch (e) { /* keep previous state; counts may be one step behind */ }
  maybePollRp();
  S.boost.phase = 'complete';
  renderBoost();
  if (okIds.length) toast(`Boost applied — ${okIds.length} tweak${okIds.length === 1 ? '' : 's'}`, 'ok', 3600);
  else if (failed.length) toast('Boost finished — some tweaks were skipped', 'warn', 4200);
}

// ═══════════════════════════════════════════════════════════
// Presets
// ═══════════════════════════════════════════════════════════
function renderPresets() {
  const v = $('#view');
  if (!v) return;
  v.innerHTML = `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Profiles</p>
        <h2 class="page-title">Presets</h2>
        <p class="page-desc">One-click PC profiles built from recommended low-risk tweaks. Applying a profile also reverts applied PC tweaks outside it, so you land exactly on the profile.</p>
      </div>
    </div>
    <div id="preset-body">${S.presets ? presetsHTML() : loading('Loading profiles…')}</div>`;
  loadPresets(!S.presets);
}
async function loadPresets(force) {
  if (S.presets && !force) return;
  try {
    const r = await api('/api/presets');
    S.presets = r.presets || [];
  } catch (e) {
    toast(e.message, 'error');
    if (!S.presets) S.presets = [];
  }
  if (S.route.view === 'presets') { const b = $('#preset-body'); if (b) b.innerHTML = presetsHTML(); }
}
function presetsHTML() {
  const list = S.presets || [];
  if (!list.length) return `<div class="empty">${ic('bookmark')}<b>No profiles available</b>The engine did not return any presets.</div>`;
  return `<div class="preset-grid">${list.map((p, i) => {
    const restore = p.special === 'restore';
    if (restore) {
      const applied = S.data.apps.pc.tweaks.filter(t => t.applied).length;
      return `<div class="preset-card danger" style="animation-delay:${i * 40}ms">
        <div class="preset-top">
          <span class="preset-ic">${ic('rotate')}</span>
          <div><div class="preset-name">${esc(p.name)}</div><span class="preset-state">${applied ? applied + ' PC tweak' + (applied === 1 ? '' : 's') + ' currently applied' : 'PC Tweaks are already at Windows defaults'}</span></div>
        </div>
        <p class="preset-tag">${esc(p.tagline)}</p>
        <div class="preset-foot">
          <span class="preset-state${applied ? '' : ' on'}">${applied ? 'Reverts every applied PC change' : 'Nothing to restore'}</span>
          <button class="btn danger sm" data-act="preset-apply" data-id="${esc(p.id)}" type="button" ${applied ? '' : 'disabled'}>${ic('rotate')} Restore Defaults</button>
        </div>
      </div>`;
    }
    const names = (p.ids || []).map(id => { const t = findTweak('pc', id); return t ? { name: t.name, applied: t.applied } : null; }).filter(Boolean);
    const total = p.ids ? p.ids.length : 0;
    const done = names.filter(n => n.applied).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const chips = names.slice(0, 6).map(n => `<span class="preset-chip${n.applied ? ' on' : ''}">${esc(n.name)}</span>`).join('') + (names.length > 6 ? `<span class="preset-chip">+${names.length - 6} more</span>` : '');
    const complete = total > 0 && done === total;
    return `<div class="preset-card${p.id === 'full-recommended' ? ' featured' : ''}" style="animation-delay:${i * 40}ms">
      <div class="preset-top">
        <span class="preset-ic">${ic(p.icon || 'bookmark')}</span>
        <div><div class="preset-name">${esc(p.name)}</div><span class="preset-state">${total} tweak${total === 1 ? '' : 's'} · recommended low-risk</span></div>
      </div>
      <p class="preset-tag">${esc(p.tagline)}</p>
      <div class="preset-bar"><i style="width:${pct}%"></i></div>
      <div class="preset-meta"><span>${done} of ${total} applied</span><b>${complete ? '100%' : pct + '%'}</b></div>
      <div class="preset-preview">${chips}</div>
      <div class="preset-foot">
        <span class="preset-state${complete ? ' on' : ''}">${complete ? 'Profile fully applied' : (done ? 'Partially applied' : 'Ready to apply')}</span>
        <button class="btn-accent sm" data-act="preset-apply" data-id="${esc(p.id)}" type="button">${ic('zap')} Apply Profile</button>
      </div>
    </div>`;
  }).join('')}</div>
  <div class="info-banner" style="margin-top:16px">${ic('info')}<span>Profiles only touch PC Tweaks. KBM Tweaks and Network Optimizer have their own categories and Restore Defaults. Skipped tweaks are those that need administrator rights while in limited mode.</span></div>`;
}
async function applyPreset(id) {
  if (S.presetsBusy) return;
  const p = (S.presets || []).find(x => x.id === id);
  if (!p) return;
  const pc = S.data.apps.pc;
  const appliedN = pc.tweaks.filter(t => t.applied).length;
  let ok = false;
  if (p.special === 'restore') {
    if (!appliedN) { toast('Nothing to restore — no PC tweaks are applied', 'info'); return; }
    ok = await modal({
      title: 'Restore Windows defaults?', icon: ic('rotate'), danger: true,
      confirmText: `Restore ${appliedN} tweak${appliedN === 1 ? '' : 's'}`,
      body: `<p>This reverts <b>${appliedN} applied PC tweak${appliedN === 1 ? '' : 's'}</b> back to the exact Windows values saved before they were changed.</p>
        <p style="margin-top:8px">Values that did not exist before are deleted again. Some changes may need a restart to take full effect.</p>`,
    });
  } else {
    const outside = pc.tweaks.filter(t => t.applied && !(p.ids || []).includes(t.id)).length;
    const missing = (p.ids || []).filter(tid => { const t = findTweak('pc', tid); return t && !t.applied; }).length;
    const adminMissing = !S.data.system.admin ? (p.ids || []).filter(tid => { const t = findTweak('pc', tid); return t && !t.applied && t.admin; }).length : 0;
    ok = await modal({
      title: `Apply the ${p.name} profile?`, icon: ic(p.icon || 'bookmark'), confirmText: 'Apply profile',
      body: `<p>${esc(p.tagline)}</p>
        <p style="margin-top:10px">This applies <b>${missing}</b> missing tweak${missing === 1 ? '' : 's'} and reverts <b>${outside}</b> applied PC tweak${outside === 1 ? '' : 's'} outside the profile.</p>
        ${adminMissing ? `<p style="margin-top:8px;color:#fcd34d">${adminMissing} tweak${adminMissing === 1 ? '' : 's'} need administrator rights and will be skipped in limited mode.</p>` : ''}
        <p style="margin-top:8px">Every change is backed up first, so you can undo it with Restore Defaults.</p>`,
    });
  }
  if (!ok) return;
  S.presetsBusy = id;
  const btn = $$('[data-act="preset-apply"]').find(b => b.dataset.id === id);
  if (btn) { btn.classList.add('busy'); btn.disabled = true; }
  try {
    const r = await api('/api/preset/apply', { method: 'POST', body: { id } });
    await reloadState();
    await loadPresets(true);
    maybePollRp();
    if (p.special === 'restore') {
      if (r.failed && r.failed.length) {
        toast(`Restored ${r.reverted} tweak${r.reverted === 1 ? '' : 's'} — ${r.failed.length} could not be reverted`, 'warn', 6200);
        setTimeout(() => toast(r.failed[0], 'warn', 6200), 240);
      } else toast(`Restored ${r.reverted} PC tweak${r.reverted === 1 ? '' : 's'} to Windows defaults`, 'ok', 4200);
    } else {
      let msg = `${p.name}: ${r.applied} applied, ${r.reverted} reverted`;
      if (r.skipped && r.skipped.length) msg += ` · ${r.skipped.length} need admin`;
      toast(msg, r.failed && r.failed.length ? 'warn' : 'ok', 5200);
      if (r.failed && r.failed.length) setTimeout(() => toast(r.failed[0] + (r.failed.length > 1 ? ` (+${r.failed.length - 1} more)` : ''), 'warn', 6200), 260);
    }
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    S.presetsBusy = null;
    if (S.route.view === 'presets') { const b = $('#preset-body'); if (b) b.innerHTML = presetsHTML(); }
  }
}

// ═══════════════════════════════════════════════════════════
// Diagnostics
// ═══════════════════════════════════════════════════════════
function diagAppliedList() {
  const out = [];
  if (!S.data) return out;
  ['pc', 'kbm', 'net'].forEach(appId => {
    const app = S.data.apps[appId];
    if (!app) return;
    app.tweaks.filter(t => t.applied).forEach(t => out.push({ appId, appName: app.name, t }));
  });
  return out;
}
function diagHeaderHTML() {
  return `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Health</p>
        <h2 class="page-title">Diagnostics</h2>
        <p class="page-desc">Health checks, backups and the activity log for every change made on this PC.</p>
      </div>
      <div class="page-head-actions">
        <button class="btn sm" data-act="diag-refresh" type="button">${ic('refresh')} Refresh</button>
        <button class="btn sm" data-act="diag-copy" type="button">${ic('copy')} Copy report</button>
        <button class="btn sm" data-act="diag-export" type="button">${ic('download')} Export JSON</button>
      </div>
    </div>`;
}
function diagCheckHTML(c) {
  const icn = c.status === 'ok' ? 'checkCircle' : c.status === 'error' ? 'alert' : c.status === 'warn' ? 'alert' : 'info';
  let act = '';
  if (c.action) {
    if (c.action.act === 'elevate') act = `<button class="btn sm" data-act="elevate" type="button">${ic('shield')} ${esc(c.action.label)}</button>`;
    else if (c.action.act === 'rp') act = `<button class="btn sm" data-act="rp" type="button">${ic('rotate')} ${esc(c.action.label)}</button>`;
    else if (c.action.go) act = `<button class="btn sm" data-act="goto" data-to="#${esc(c.action.go)}" type="button">${ic('chevright')} ${esc(c.action.label)}</button>`;
  }
  return `<div class="diag-check ${esc(c.status)}">
    <div class="diag-ic">${ic(icn)}</div>
    <div class="diag-body">
      <div class="diag-label">${esc(c.label)}</div>
      <div class="diag-detail">${esc(c.detail)}</div>
      ${act ? `<div class="diag-action">${act}</div>` : ''}
    </div>
  </div>`;
}
function diagHTML() {
  const d = S.diag || {};
  const s = d.summary || { ok: 0, warn: 0, error: 0, info: 0 };
  const applied = diagAppliedList();
  const logs = (S.logs || []).slice().reverse();
  const checkHtml = (d.checks || []).map(diagCheckHTML).join('') || `<div class="empty">${ic('info')}<b>No checks</b></div>`;
  const backupRows = applied.slice(0, 20).map(x => `<div class="backup-row">
      <div class="bn"><b>${esc(x.t.name)}</b><span>${esc(x.appName)}${x.t.admin ? ' · admin' : ''}</span></div>
      <button class="btn xs" data-act="diag-revert" data-app="${esc(x.appId)}" data-id="${esc(x.t.id)}" type="button">${ic('rotate')} Revert</button>
    </div>`).join('');
  const moreApplied = applied.length > 20 ? `<p class="panel-sub" style="margin-top:8px">… and ${applied.length - 20} more applied tweaks.</p>` : '';
  const logRows = logs.slice(0, 40).map(l => `<div class="log-row"><span class="log-time">${esc(fmtTime(l.ts))}</span><span class="log-msg">${esc(l.message || '')}</span></div>`).join('');
  return `
    <div class="diag-summary">
      <div class="diag-tile ok"><span class="dt-ic">${ic('checkCircle')}</span><div><b>${s.ok || 0}</b><span>Checks passed</span></div></div>
      <div class="diag-tile warn"><span class="dt-ic">${ic('alert')}</span><div><b>${s.warn || 0}</b><span>Warnings</span></div></div>
      <div class="diag-tile ${s.error ? 'error' : ''}"><span class="dt-ic">${ic('octagon')}</span><div><b>${s.error || 0}</b><span>Errors</span></div></div>
      <div class="diag-tile info"><span class="dt-ic">${ic('zap')}</span><div><b>${applied.length}</b><span>Applied tweaks</span></div></div>
    </div>
    <div class="diag-grid">
      <div class="diag-checks">${checkHtml}</div>
      <div class="side-stack">
        <div class="panel">
          <div class="panel-head"><h3 class="panel-title">${ic('shieldcheck')} Backups</h3><span class="panel-sub">${applied.length} applied · revert individually</span></div>
          ${backupRows || `<div class="panel-sub" style="padding:6px 0">No tweaks are applied right now, so every backup slot is empty.</div>`}
          ${moreApplied}
        </div>
        <div class="panel log-panel">
          <div class="panel-head"><h3 class="panel-title">${ic('activity')} Recent activity</h3><span class="panel-sub">${logs.length ? logs.length + ' events' : 'empty'}</span></div>
          <div class="list-scroll">${logRows || `<div class="panel-sub" style="padding:6px 0">No activity has been logged yet. Apply a tweak or run CleanPC and it shows up here.</div>`}</div>
        </div>
      </div>
    </div>`;
}
function renderDiagnostics() {
  const v = $('#view');
  if (!v) return;
  v.innerHTML = diagHeaderHTML() + `<div id="diag-body">${S.diag ? diagHTML() : loading('Running diagnostics…')}</div>`;
  loadDiagnostics();
}
async function loadDiagnostics() {
  if (S.diagLoading) return;
  S.diagLoading = true;
  try {
    const [d, l] = await Promise.all([api('/api/diagnostics'), api('/api/logs')]);
    S.diag = d;
    S.logs = l.logs || [];
  } catch (e) {
    toast(e.message, 'error');
    if (!S.diag) S.diag = null;
  } finally {
    S.diagLoading = false;
    if (S.route.view === 'diagnostics') { const b = $('#diag-body'); if (b) b.innerHTML = S.diag ? diagHTML() : `<div class="empty">${ic('alert')}<b>Diagnostics unavailable</b>Could not reach the local engine. Use Refresh to try again.</div>`; }
  }
}
function diagRefresh() {
  S.diag = null;
  const b = $('#diag-body'); if (b) b.innerHTML = loading('Running diagnostics…');
  loadDiagnostics();
}
async function diagRevert(appId, tid, btn) {
  const t = findTweak(appId, tid);
  if (!t) return;
  if (t.admin && !S.data.system.admin) { toast('Administrator rights are required to revert this tweak', 'warn', 4600); return; }
  if (btn) { btn.classList.add('busy'); btn.disabled = true; }
  try {
    const res = await api('/api/revert', { method: 'POST', body: { app: appId, ids: [tid] } });
    const r = res.results && res.results[0];
    if (r && r.ok) {
      toast(`${t.name} — reverted`, 'ok', 3000);
      await reloadState();
      S.diag = null;
      loadDiagnostics();
    } else toast(`${t.name}: ${(r && r.message) || 'Failed'}`, 'error', 6000);
  } catch (e) { toast(e.message, 'error'); }
  finally { if (btn && btn.isConnected) { btn.classList.remove('busy'); btn.disabled = false; } }
}
function diagReportText() {
  const d = S.diag || {};
  const sys = S.data ? S.data.system : {};
  const lines = [];
  lines.push('Gintoki Tweaks — Diagnostics report');
  lines.push('Generated: ' + new Date().toLocaleString());
  lines.push('');
  lines.push('SYSTEM');
  lines.push('  CPU: ' + (sys.cpu || '—'));
  lines.push('  GPU: ' + (sys.gpu || '—'));
  lines.push('  RAM: ' + (sys.ram_total || '—') + ' GB');
  lines.push('  OS: ' + (sys.os || '—'));
  lines.push('  Mode: ' + (sys.admin ? 'Administrator' : 'Limited (not elevated)'));
  lines.push('');
  lines.push('CHECKS');
  (d.checks || []).forEach(c => lines.push(`  [${String(c.status || '').toUpperCase()}] ${c.label}: ${c.detail}`));
  lines.push('');
  lines.push('APPLIED TWEAKS: ' + diagAppliedList().length);
  diagAppliedList().forEach(x => lines.push('  - ' + x.appName + ' / ' + x.t.name));
  lines.push('');
  lines.push('RECENT ACTIVITY: ' + (S.logs || []).length + ' events');
  return lines.join('\n');
}
async function diagCopy() {
  const text = diagReportText();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); toast('Report copied to clipboard', 'ok', 2600); }
    else throw new Error('Clipboard unavailable');
  } catch (e) { toast('Could not copy the report — use Export JSON instead', 'warn', 4200); }
}
function diagExport() {
  const payload = {
    generated: new Date().toISOString(), app: 'Gintoki Tweaks',
    system: S.data ? S.data.system : null,
    diagnostics: S.diag || null,
    applied: diagAppliedList().map(x => ({ app: x.appId, id: x.t.id, name: x.t.name, cat: x.t.cat })),
    logs: S.logs || [],
  };
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gintoki-diagnostics-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Diagnostics report exported', 'ok', 2600);
  } catch (e) { toast('Could not export the report', 'error'); }
}

// ═══════════════════════════════════════════════════════════
// Settings
// ═══════════════════════════════════════════════════════════
function setSwitchBtn(key, on, label) {
  return `<button class="switch" role="switch" aria-checked="${on ? 'true' : 'false'}" data-act="set-toggle" data-key="${esc(key)}" type="button" aria-label="${esc(label)}" title="${on ? 'On' : 'Off'}"></button>`;
}
function setAiPref(open) {
  S.aiOpen = !!open;
  try { localStorage.setItem('gintoki_ai_collapsed', S.aiOpen ? '0' : '1'); } catch (e) { /* ignore */ }
  const p = $('#ai-panel');
  if (p && !window.matchMedia('(max-width: 1020px)').matches) p.classList.toggle('collapsed', !S.aiOpen);
}
function renderSettings() {
  const v = $('#view');
  if (!v) return;
  const sys = S.data.system;
  const rp = S.data.restore_point || { status: 'idle' };
  const apps = S.data.apps;
  const totalT = ['pc', 'kbm', 'net'].reduce((n, id) => n + apps[id].tweaks.length, 0);
  const appliedT = ['pc', 'kbm', 'net'].reduce((n, id) => n + apps[id].tweaks.filter(t => t.applied).length, 0);
  const rpLabel = rp.status === 'done' ? 'Ready' : rp.status === 'working' ? 'Creating…' : rp.status === 'failed' ? 'Not created' : 'Not requested';
  const rpDetail = rp.message || (rp.status === 'done'
    ? 'A Windows system restore point is available.'
    : rp.status === 'working' ? 'Windows is creating a restore point in the background.'
      : rp.status === 'failed' ? 'System Protection may be off, or the request needs administrator rights.'
        : 'A restore point is requested automatically before the first machine-wide change in administrator mode.');
  const motion = document.body.classList.contains('reduce-motion');
  const host = location.host || '127.0.0.1';
  const restoreRow = (appId) => {
    const n = apps[appId].tweaks.filter(t => t.applied).length;
    return `<div class="backup-row"><div class="bn"><b>${esc(apps[appId].name)}</b><span>${n ? n + ' tweak' + (n === 1 ? '' : 's') + ' applied' : 'Nothing applied'}</span></div>
      <button class="btn xs" data-act="restore-defaults" data-app="${appId}" type="button" ${n ? '' : 'disabled'}>${ic('rotate')} Restore</button></div>`;
  };
  v.innerHTML = `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Preferences</p>
        <h2 class="page-title">Settings</h2>
        <p class="page-desc">Access level, restore point, appearance, engine details and per-product restore controls.</p>
      </div>
    </div>
    <div class="set-grid">
      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic(sys.admin ? 'shieldcheck' : 'shield')}</span><div><h3>Access level</h3><p>What this session is allowed to change</p></div></div>
        <div class="kv-grid">
          <div class="kv-row"><span class="k">Mode</span><span class="v">${sys.admin ? 'Administrator — full control' : 'Limited — user-level changes only'}</span></div>
          <div class="kv-row"><span class="k">Signed in as</span><span class="v">${esc(sys.user || '—')} @ ${esc(sys.hostname || '—')}</span></div>
          <div class="kv-row"><span class="k">Operating system</span><span class="v">${esc(sys.os || 'Windows')}</span></div>
        </div>
        <div class="set-actions">
          ${sys.admin
            ? `<span class="badge b-ok">${ic('check')} Full control active</span>`
            : `<button class="btn-accent sm" data-act="elevate" type="button">${ic('shield')} Relaunch as administrator</button>`}
        </div>
      </div>

      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic('rotate')}</span><div><h3>System restore point</h3><p>Safety net before machine-wide changes</p></div></div>
        <div class="kv-grid">
          <div class="kv-row"><span class="k">Status</span><span class="v">${esc(rpLabel)}${rp.ts ? ' · ' + esc(fmtTime(rp.ts)) : ''}</span></div>
          <div class="kv-row"><span class="k">Requested</span><span class="v">Automatically before the first change, and manually</span></div>
        </div>
        <p class="panel-sub" style="margin-top:10px">${esc(rpDetail)}</p>
        <div class="set-actions">
          <button class="btn sm" data-act="rp" type="button" ${rp.status === 'working' ? 'disabled' : ''}>${ic('rotate')} ${rp.status === 'done' ? 'Create another' : 'Create restore point'}</button>
        </div>
      </div>

      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic('sliders')}</span><div><h3>Appearance &amp; assistant</h3><p>Local preferences stored in this browser</p></div></div>
        <div class="toggle-row"><div><b>Reduce motion</b><span>Disable animations and transitions across the app.</span></div>${setSwitchBtn('motion', motion, 'Reduce motion')}</div>
        <div class="toggle-row"><div><b>AI Assistant panel</b><span>The local assistant rail on wide screens. Replies come from your live specs — nothing leaves this PC.</span></div>${setSwitchBtn('ai', S.aiOpen, 'AI Assistant panel')}</div>
      </div>

      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic('layers')}</span><div><h3>Engine</h3><p>Local Python engine serving this window</p></div></div>
        <div class="kv-grid">
          <div class="kv-row"><span class="k">Address</span><span class="v">${esc(host)}</span></div>
          <div class="kv-row"><span class="k">App version</span><span class="v">${esc(sys.app_version || '1.0.0')}</span></div>
          <div class="kv-row"><span class="k">Python</span><span class="v">${esc(sys.python || '3.12')}</span></div>
          <div class="kv-row"><span class="k">Tweaks</span><span class="v">${totalT} across PC, KBM and Network · ${appliedT} applied</span></div>
          <div class="kv-row"><span class="k">CleanPC</span><span class="v">10 cleaner areas · game, startup, storage, service &amp; task tools</span></div>
        </div>
      </div>

      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic('rotate')}</span><div><h3>Restore defaults</h3><p>Revert every applied tweak per product</p></div></div>
        ${restoreRow('pc')}${restoreRow('kbm')}${restoreRow('net')}
        <p class="panel-sub" style="margin-top:10px">Registry tweaks are reverted to the exact values saved before Gintoki changed them. CleanPC removals are permanent and cannot be restored.</p>
      </div>

      <div class="set-card">
        <div class="set-head"><span class="set-ic">${ic('info')}</span><div><h3>About</h3><p>Gintoki Tweaks for Windows</p></div></div>
        <div class="about-box">
          <img src="/img/logo-mark.png" alt="Gintoki Tweaks" draggable="false">
          <div><b>Gintoki Tweaks <span style="color:var(--text3);font-weight:500">v${esc(sys.app_version || '1.0.0')}</span></b>
          <span>A clean-room Windows optimization suite built on the Windows API with original Gintoki branding and assets. Every change is logged, backed up and reversible.</span></div>
        </div>
        <div class="path-box">${ic('folder')}<code>${esc(sys.data_dir || '')}</code></div>
      </div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════
// Network Monitor (#/net) — live ping + adapters (uses suite.js)
// ═══════════════════════════════════════════════════════════
const PING_TARGETS = [['1.1.1.1', 'Cloudflare · 1.1.1.1'], ['1.0.0.1', 'Cloudflare · 1.0.0.1'], ['8.8.8.8', 'Google · 8.8.8.8'], ['9.9.9.9', 'Quad9 · 9.9.9.9']];
function renderNetMonitor() {
  const v = $('#view');
  if (!v) return;
  const netApp = S.data.apps.net;
  const applied = netApp.tweaks.filter(t => t.applied).length;
  const hostNow = (Suite && Suite.PING && Suite.PING.host) || '1.1.1.1';
  const opts = PING_TARGETS.map(([h, l]) => `<option value="${h}" ${hostNow === h ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const cats = netApp.cats.map(c => `<button class="dash-link" data-act="goto" data-to="#/net/${esc(c.id)}" type="button"><span class="dl-ic">${ic(NET_CAT_ICONS[c.id] || 'globe')}</span><div><b>${esc(NET_CAT_NAV[c.id] || c.nav || c.title)}</b><span>${esc(c.desc || '')}</span></div></button>`).join('');
  v.innerHTML = `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">Network</p>
        <h2 class="page-title">Network Monitor</h2>
        <p class="page-desc">Live ping to public resolvers and the adapters this PC is using right now.</p>
      </div>
    </div>
    <div class="info-banner">${ic('activity')}<span>Ping runs from this PC to the selected resolver through the local engine. Values depend on your connection and Wi-Fi — use the graph to spot jitter and spikes more than the absolute number.</span></div>
    <div class="net-grid">
      <div class="panel">
        <div class="panel-head">
          <h3 class="panel-title">${ic('activity')} Live ping</h3>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text2)"><i id="ping-dot" class="ping-dot idle"></i><span id="ping-status-text">Waiting</span></span>
            <select class="select sm" id="ping-host" title="Ping target" aria-label="Ping target">${opts}</select>
          </div>
        </div>
        <canvas id="ping-canvas" class="ping-canvas" aria-label="Live ping graph"></canvas>
        <div class="ping-stats" id="ping-stats"></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h3 class="panel-title">${ic('wifi')} Your connection</h3>
          <button class="btn xs ghost" data-act="net-refresh" type="button">${ic('refresh')} Refresh</button>
        </div>
        <div id="net-adapters">${Suite ? Suite.adaptersHTML() : ''}</div>
      </div>
    </div>
    <div class="panel" style="margin-top:14px">
      <div class="panel-head">
        <h3 class="panel-title">${ic('wifi')} Network Optimizer tweaks</h3>
        <span class="panel-sub">${applied} of ${netApp.tweaks.length} applied · ${netApp.cats.length} categories</span>
      </div>
      <div class="dash-links">${cats}</div>
    </div>`;
  if (Suite) {
    Suite.updatePingUI();
    Suite.ensureNetInfo();
    Suite.startPing();
    requestAnimationFrame(() => Suite.drawPing());
  }
}

// ═══════════════════════════════════════════════════════════
// CleanPC view shell (#/clean/:tab) — tab bodies come from suite.js
// ═══════════════════════════════════════════════════════════
function renderClean(cat) {
  const v = $('#view');
  if (!v) return;
  const tab = CLEAN_TABS.includes(cat) ? cat : 'cleaner';
  const m = CLEAN_TAB_META[tab];
  const sys = S.data.system;
  const drives = (S.drivesCache && S.drivesCache.length ? S.drivesCache : sys.drives) || [];
  v.innerHTML = `<div class="page-head">
      <div class="page-head-main">
        <p class="kicker">CleanPC</p>
        <h2 class="page-title">${esc(m.label)}</h2>
        <p class="page-desc">${esc(m.desc)}</p>
        <div class="clean-meta">
          <span class="meta-pill">${ic('sparkles')} <b>10</b>&nbsp;cleaner areas</span>
          <span class="meta-pill">${ic('gamepad')} <b>3</b>&nbsp;game cleaners</span>
          <span class="meta-pill">${ic('drive')} <b>${drives.length}</b>&nbsp;drive${drives.length === 1 ? '' : 's'}</span>
          <span class="meta-pill">${ic(sys.admin ? 'shieldcheck' : 'shield')} ${sys.admin ? 'Administrator' : 'Limited mode'}</span>
        </div>
      </div>
    </div>
    <div id="clean-body">${Suite ? Suite.cleanBodyHTML() : loading('Loading CleanPC…')}</div>`;
}

// ═══════════════════════════════════════════════════════════
// AI Assistant — local, rule-based, answers from live data
// ═══════════════════════════════════════════════════════════
function aiList(lines) { return lines.map(x => '• ' + x).join('\n'); }
function aiAnswer(raw) {
  const q = String(raw || '').toLowerCase().trim();
  const sys = S.data.system;
  const apps = S.data.apps;
  const has = (...keys) => keys.some(k => q.includes(k));
  const rec = (appId, cat) => apps[appId].tweaks.filter(t => t.rec && !t.applied && !t.oneshot && !t.always_on && (!cat || t.cat === cat));
  const totalA = ['pc', 'kbm', 'net'].reduce((n, id) => n + apps[id].tweaks.filter(t => t.applied).length, 0);
  const totalT = ['pc', 'kbm', 'net'].reduce((n, id) => n + apps[id].tweaks.length, 0);
  const adminNote = (list) => {
    const a = list.filter(t => t.admin).length;
    return (!sys.admin && a) ? ` (${a} need${a === 1 ? 's' : ''} administrator rights — use Relaunch as administrator)` : '';
  };
  if (/^(hi|hello|hey|yo|hola|sup)\b/.test(q) || has('good morning', 'good evening')) {
    return `Hi! I'm the Gintoki assistant. I read your live specs and applied tweaks directly from the local engine — nothing leaves this PC.\n\nYou're on ${sys.cpu} with ${sys.ram_total} GB RAM and ${sys.gpu}. Right now ${totalA} of ${totalT} tweaks are applied. Ask me about gaming, input lag, ping, temperatures or how to undo changes.`;
  }
  if (has('thank', 'thanks', 'cheers', 'thx')) return 'Anytime! If something ever feels off after a change, open Diagnostics — every tweak can be reverted individually or with Restore Defaults.';
  if (has('what can you do', 'help me', 'commands') || q === 'help' || q === 'help!') {
    return `I can help with:\n• "Best settings for gaming"\n• "Reduce input lag"\n• "Optimize network ping"\n• "How are my temperatures?"\n• "How do I undo changes?"\n• "What is using disk space?"\n• "Explain presets"\n\nAsk in your own words — every answer uses this PC's live specs and current tweak state.`;
  }
  if (has('undo', 'revert', 'restore', 'reset', 'roll back', 'rollback', 'backup')) {
    return `Everything Gintoki changes is reversible.\n\n${totalA ? `${totalA} tweak${totalA === 1 ? ' is' : 's are'} applied right now.` : 'No tweaks are applied right now.'}\n\n• Restore Defaults in the sidebar reverts the product you are in.\n• Diagnostics lists every applied tweak with its own Revert button.\n• Before a value is changed, the original is saved in ${sys.data_dir || 'the data folder'}.\n\nCleanPC removals are the one exception — deleted temp and cache files cannot be restored.`;
  }
  if (has('preset', 'profile')) {
    return `Presets (under Manage) has four PC profiles — Max FPS, Low Latency, Privacy First and Full Recommended — plus Windows Defaults to roll everything back.\n\nApplying a profile applies its missing tweaks and reverts applied PC tweaks outside it, so your PC lands exactly on that profile. Every change is backed up first.`;
  }
  if (has('overclock', 'gpu clock', 'underclock', 'undervolt', 'fan curve')) {
    return `The Overclocker reads live GPU telemetry (clock, temperature, power, utilisation) and lets you stage clock/memory/power offsets with Safe, Medium and High presets plus a stability check.\n\nOne honest caveat: offsets are staged for planning only and are not written to the GPU. Real clock, voltage and fan control needs vendor driver interfaces (NVAPI / ADL) that Gintoki Tweaks does not ship.`;
  }
  if (has('gaming', 'fps', 'game', 'boost', 'fortnite', 'valorant', 'minecraft', 'warzone', 'roblox', 'cs2', 'stutter')) {
    const all = [...rec('pc', 'gaming'), ...rec('pc', 'performance')];
    if (!all.length) return `Your recommended Gaming & FPS and Performance tweaks are already applied.\n\nFor a per-game pass, open Boost For Game — it applies any remaining low-risk gaming tweaks, flushes DNS and finishes in a few seconds. The Latency Analyzer covers display, Game Mode, HAGS and input settings.`;
    return `For gaming, ${all.length} recommended tweak${all.length === 1 ? '' : 's'} in Gaming & FPS / Performance ${all.length === 1 ? 'is' : 'are'} not applied yet${adminNote(all)}:\n${aiList(all.slice(0, 5).map(t => t.name + (t.admin ? ' (admin)' : '')))}\n\nFastest path: open Boost For Game for a one-click pass, or click Apply Recommended on the System Monitor.`;
  }
  if (has('input lag', 'latency', 'mouse', 'keyboard', 'delay', 'responsive', 'hags', 'game mode', 'dvr')) {
    const kbm = [...rec('kbm', 'mouse'), ...rec('kbm', 'delay')];
    let latLine = 'Open the Latency Analyzer for a live scan — it measures display refresh, power plan, Game Mode, HAGS, Game DVR, mouse acceleration, HVCI, network throttling, memory, TRIM, free space, page file and the boot clock, with a one-click fix for each finding.';
    if (S.lat.data) {
      const f = S.lat.data.findings || [];
      const red = f.filter(x => x.tier === 'red').length;
      latLine = `Your last Latency Analyzer scan found ${red} thing${red === 1 ? '' : 's'} needing attention and ${f.length - red} worth knowing (${(S.lat.data.passed || []).length} passed). Open the Latency Analyzer to review or rescan.`;
    }
    const kList = kbm.length ? '\n' + aiList(kbm.slice(0, 4).map(t => t.name + (t.admin ? ' (admin)' : ''))) : 'none — your recommended mouse and delay tweaks are applied.';
    return `${latLine}\n\nPending KBM input tweaks: ${kList}${!sys.admin && kbm.some(t => t.admin) ? '\nSome need administrator rights — relaunch elevated to apply them.' : ''}`;
  }
  if (has('ping', 'network', 'internet', 'dns', 'wifi', 'wi-fi', 'packet', 'bufferbloat', 'online')) {
    const net = [...rec('net'), ...rec('pc', 'network')];
    const flush = (apps.net.tweaks.find(t => t.oneshot && /dns/i.test(t.name)) || {}).name || 'DNS flush';
    return `For ping and stability, the Network Optimizer covers DNS, TCP/IP, Latency, WiFi, Firewall and Advanced settings, and Network Monitor shows live ping to Cloudflare, Google and Quad9.\n\n${net.length ? `${net.length} recommended network tweak${net.length === 1 ? ' is' : 's are'} not applied yet${adminNote(net)}:\n${aiList(net.slice(0, 4).map(t => t.name + (t.admin ? ' (admin)' : '')))}\n\n` : 'All recommended network tweaks are applied.\n\n'}Quick win: run "${flush}" from Network Optimizer, then check Network Monitor to see the effect.`;
  }
  if (has('temperature', 'temp', 'hot', 'thermal', 'throttl', 'fan', 'gpu', 'cpu', 'clock', 'power draw', 'utilisation', 'utilization', 'monitor', 'usage', 'load')) {
    const d = S.mon.data;
    if (!d) return `I don't have a live sample yet — open System Monitor and I'll read CPU, memory and GPU values every 2 seconds.\n\nInstalled hardware: ${sys.cpu} · ${sys.gpu} · ${sys.ram_total} GB RAM.`;
    const g = d.gpu || {};
    const cpu = Math.round((d.cpu_pct || 0) * 10) / 10;
    if (!g.available) return `Live right now: CPU ${cpu}% across ${d.cpu_cores} threads · RAM ${d.ram_pct}% used (${d.ram_free} of ${d.ram_total} GB free) · uptime ${fmtUptime(d.uptime)}.\n\nNo NVIDIA telemetry was reported for ${sys.gpu}, so GPU temperature is not available. CPU load looks ${d.cpu_pct > 85 ? 'high — something is working hard' : 'normal'}.`;
    const temp = g.temp == null ? null : Math.round(g.temp);
    let verdict = 'Temperatures look healthy.';
    if (temp != null && temp >= 85) verdict = 'That GPU temperature is hot — check airflow or fan settings before a long session.';
    else if (temp != null && temp >= 78) verdict = 'The GPU is warm under its current load — acceptable while gaming, keep an eye on it.';
    return `Live right now: CPU ${cpu}% across ${d.cpu_cores} threads · RAM ${d.ram_pct}% used (${d.ram_free} of ${d.ram_total} GB free) · uptime ${fmtUptime(d.uptime)}.\n\n${g.name || 'GPU'}: ${temp == null ? '—' : temp + '°C'}, ${Math.round(g.util || 0)}% load, ${g.core_clock == null ? '—' : Math.round(g.core_clock) + ' MHz'} core clock, ${g.power == null ? '—' : g.power + ' W'} draw${g.power_limit ? ' of ' + Math.round(g.power_limit) + ' W limit' : ''}. ${verdict}`;
  }
  if (has('ram', 'memory', 'page file', 'pagefile')) {
    const d = S.mon.data;
    return d
      ? `Memory: ${d.ram_free} of ${d.ram_total} GB free (${d.ram_pct}% used). Page file: ${d.page_free} of ${d.page_total} GB free. ${d.ram_pct >= 85 ? 'Memory is nearly full — close background apps, or use CleanPC → Startup Manager to trim what launches at sign-in.' : 'Plenty of headroom for games and everyday work.'}`
      : `This PC has ${sys.ram_total} GB of RAM. Open System Monitor for a live breakdown with page file usage.`;
  }
  if (has('disk', 'space', 'clean', 'junk', 'cache', 'temp file', 'storage', 'drive', 'free up', 'startup', 'service', 'task', 'scheduled')) {
    const dr = sys.app_drive || (sys.drives || [])[0];
    const driveLine = dr ? `Your ${dr.letter} drive is ${dr.pct}% full — ${dr.free_text} free of ${dr.total_text}.` : '';
    return `CleanPC handles disk and Windows hygiene:\n• System Cleaner — 10 areas such as temp files, browser caches, shader caches and Update leftovers.\n• Game Cleaner — logs, shaders and leftover files from game launchers.\n• Startup Manager, Storage Analyzer, Services and Scheduled Tasks.\n\n${driveLine} Open CleanPC → System Cleaner to scan; nothing is deleted until you confirm.`;
  }
  if (has('diagnostic', 'health', 'log', 'activity', 'what changed', 'error')) {
    return `Diagnostics (under Manage) runs health checks — access level, restore point status, backup store, applied tweaks and stored logs — and shows recent activity with one-click revert for each applied tweak. You can copy or export the full report there too.\n\n${totalA} tweak${totalA === 1 ? '' : 's'} currently applied.`;
  }
  if (has('apply', 'optimize', 'optimise', 'recommended', 'speed up', 'faster', 'slower', 'slow', 'fix my pc', 'summary', 'status', 'overview', 'how is my')) {
    const pend = [...rec('pc'), ...rec('kbm'), ...rec('net')];
    const parts = ['pc', 'kbm', 'net'].map(id => {
      const a = apps[id].tweaks;
      return `${a.filter(t => t.applied).length}/${a.length} ${id === 'pc' ? 'PC' : id === 'kbm' ? 'KBM' : 'network'}`;
    });
    let out = `Status: ${parts.join(' · ')} tweaks applied — ${Math.round(totalA / totalT * 100)}% of everything.\n\n`;
    if (pend.length) out += `${pend.length} recommended tweak${pend.length === 1 ? ' is' : 's are'} still available${adminNote(pend)}. Click Apply Recommended on System Monitor (or pick a profile in Presets) — every change is backed up and a restore point is requested first.`;
    else out += 'All recommended tweaks are applied. If a game still feels off, run the Latency Analyzer or Boost For Game for a per-game pass.';
    return out;
  }
  return `I'm not sure I understood that one. I answer questions about this PC's live specs, gaming settings, input lag, ping/DNS, temperatures, presets, CleanPC and undoing changes — try a quick button below or ask "What can you do?"`;
}
function renderAiMsgs() {
  const box = $('#ai-msgs');
  if (!box) return;
  box.innerHTML = S.aiMsgs.map(m => `<div class="ai-msg${m.role === 'user' ? ' ai-msg--user' : ''}"><div class="ai-av">${ic(m.role === 'user' ? 'user' : 'bot')}</div><div class="ai-bub">${esc(m.text)}</div></div>`).join('');
  box.scrollTop = box.scrollHeight;
}
function finishAiTyping() {
  if (S.aiTimer) { clearInterval(S.aiTimer); S.aiTimer = null; }
  const last = S.aiMsgs[S.aiMsgs.length - 1];
  if (last && last.streaming) {
    last.text = last.full || last.text;
    last.streaming = false;
    const box = $('#ai-msgs');
    if (box) {
      const bubs = box.querySelectorAll('.ai-bub');
      const bub = bubs[bubs.length - 1];
      if (bub) { bub.textContent = last.text; bub.classList.remove('typing'); box.scrollTop = box.scrollHeight; }
    }
  }
}
function typeAiBubble(text) {
  const box = $('#ai-msgs');
  if (!box) return;
  const msg = S.aiMsgs[S.aiMsgs.length - 1];
  const bubs = box.querySelectorAll('.ai-bub');
  const bub = bubs[bubs.length - 1];
  if (!bub || !msg) return;
  if (S.aiTimer) { clearInterval(S.aiTimer); S.aiTimer = null; }
  msg.full = text; msg.streaming = true; msg.text = '';
  if (document.body.classList.contains('reduce-motion')) {
    msg.text = text; msg.streaming = false;
    bub.textContent = text; box.scrollTop = box.scrollHeight;
    return;
  }
  bub.classList.add('typing');
  let i = 0;
  const step = Math.max(2, Math.ceil(text.length / 70));
  S.aiTimer = setInterval(() => {
    i += step;
    if (!bub.isConnected) { clearInterval(S.aiTimer); S.aiTimer = null; msg.text = text; msg.streaming = false; return; }
    msg.text = text.slice(0, i);
    bub.textContent = msg.text;
    box.scrollTop = box.scrollHeight;
    if (i >= text.length) {
      clearInterval(S.aiTimer); S.aiTimer = null;
      msg.text = text; msg.streaming = false;
      bub.textContent = text; bub.classList.remove('typing');
      box.scrollTop = box.scrollHeight;
    }
  }, 16);
}
function initAi() {
  const h = $('#ai-handle-ic'); if (h) h.innerHTML = ic('bot');
  const title = $('#ai-title'); if (title) title.innerHTML = ic('bot') + ' AI Assistant';
  const close = $('#ai-close'); if (close) close.innerHTML = ic('chevright');
  const send = $('#ai-send'); if (send) send.innerHTML = ic('send');
  const tb = $('#tb-ai'); if (tb) tb.innerHTML = ic('bot') + '<span>AI</span>';
  const quick = $('#ai-quick');
  if (quick) quick.innerHTML = AI_QUICK.map(q => `<button class="ai-qbtn" data-act="ai-quick" data-prompt="${esc(q.prompt)}" type="button">${ic(q.icon)}<span>${esc(q.label)}</span></button>`).join('');
  try { S.aiOpen = localStorage.getItem('gintoki_ai_collapsed') !== '1'; } catch (e) { S.aiOpen = true; }
  applyAiCollapsed();
  if (!S.aiMsgs.length) {
    const m = { role: 'bot', text: '', full: AI_WELCOME, streaming: true };
    S.aiMsgs.push(m);
    renderAiMsgs();
    typeAiBubble(AI_WELCOME);
  }
}
function applyAiCollapsed() {
  const p = $('#ai-panel');
  if (!p) return;
  const drawer = window.matchMedia('(max-width: 1020px)').matches;
  if (drawer) { p.classList.remove('open'); p.classList.add('collapsed'); }
  else { p.classList.remove('open'); p.classList.toggle('collapsed', !S.aiOpen); }
}
function setAiOpen(open) {
  const p = $('#ai-panel');
  if (!p) return;
  if (window.matchMedia('(max-width: 1020px)').matches) {
    if (open) { p.classList.remove('collapsed'); p.classList.add('open'); }
    else { p.classList.remove('open'); p.classList.add('collapsed'); }
    return;
  }
  setAiPref(open);
}
function toggleAi() {
  const p = $('#ai-panel');
  if (!p) return;
  if (window.matchMedia('(max-width: 1020px)').matches) setAiOpen(!p.classList.contains('open'));
  else setAiOpen(!S.aiOpen);
}
function sendAi(raw) {
  const text = String(raw || '').trim();
  if (!text || S.aiBusy) return;
  finishAiTyping();
  S.aiMsgs.push({ role: 'user', text });
  renderAiMsgs();
  S.aiBusy = true;
  const sendBtn = $('#ai-send'); if (sendBtn) sendBtn.disabled = true;
  const typing = $('#ai-typing'); if (typing) typing.hidden = false;
  const box = $('#ai-msgs'); if (box) box.scrollTop = box.scrollHeight;
  clearTimeout(S.aiTypeTimer);
  S.aiTypeTimer = setTimeout(() => {
    let reply;
    try { reply = aiAnswer(text); } catch (e) { reply = 'Something went wrong while reading your system data: ' + e.message; }
    const t = $('#ai-typing'); if (t) t.hidden = true;
    S.aiBusy = false;
    if (sendBtn) sendBtn.disabled = false;
    S.aiMsgs.push({ role: 'bot', text: '', full: reply, streaming: true });
    renderAiMsgs();
    typeAiBubble(reply);
  }, 720);
}
function sendAiFromInput() {
  const inp = $('#ai-input');
  if (!inp) return;
  const v = inp.value;
  if (!v.trim()) return;
  inp.value = '';
  sendAi(v);
}

// ═══════════════════════════════════════════════════════════
// Event delegation
// ═══════════════════════════════════════════════════════════
function focusBoostSearch() { const i = $('#boost-search'); if (i) i.focus(); }
function onClickDelegated(e) {
  if (S.rpMenuOpen && !(e.target && e.target.closest && e.target.closest('#tb-restore-wrap'))) setRpMenu(false);
  const t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!t) return;
  const act = t.dataset.act;
  switch (act) {
    case 'rp-menu': setRpMenu(!S.rpMenuOpen); return;
    case 'rp-create': setRpMenu(false); createRp(); return;
    case 'rp-restore': setRpMenu(false); restoreDefaults(t.dataset.app || 'pc'); return;
    case 'rp-restore-all': setRpMenu(false); restoreAllDefaults(); return;
    case 'rp-goto': setRpMenu(false); go(t.dataset.to || '#/diagnostics'); return;
    case 'drive-optimize': optimizeDrive(t.dataset.letter || ''); return;
    case 'drive-optimize-all': optimizeDrive(''); return;
    case 'dash-drive-analyze': {
      const l = (t.dataset.letter || 'C:').toUpperCase();
      S.pendingStoragePath = l + '\\';
      S.storage = null;
      go('#/clean/storage');
      return;
    }
    case 'goto': {
      const to = t.dataset.to || '';
      setNavOpen(false);
      if (to.startsWith('#')) go(to);
      return;
    }
    case 'prod': {
      const p = t.dataset.prod;
      if (!PRODUCTS[p]) return;
      S.product = p;
      setNavOpen(false);
      go(PRODUCTS[p].home);
      return;
    }
    case 'apply-rec': {
      const cat = t.dataset.scope === 'all' ? null : (t.dataset.cat || null);
      applyRecommended(t.dataset.app || 'pc', cat);
      return;
    }
    case 'restore-defaults': restoreDefaults(t.dataset.app || S.product); return;
    case 'restore-current': restoreCurrent(); return;
    case 'oneshot': runOneshot(t.dataset.app, t.dataset.id, t); return;
    case 'hb-tab': S.mon.tab = t.dataset.tab === 'gpu' ? 'gpu' : 'cpu'; updateMonitorUI(); return;
    case 'tw-risk': S.filter.risk = t.dataset.risk || 'all'; renderTweakList(); return;
    case 'rp': createRp(); return;
    case 'mode': elevate(); return;
    case 'elevate': elevate(); return;
    case 'toggle-nav': setNavOpen(!S.navOpen); return;

    // overclocker
    case 'oc-back':
      clearOcTimers();
      go((S.lastHash && S.lastHash !== '#/overclocker') ? S.lastHash : '#/dashboard');
      return;
    case 'oc-nav': ocShowPage(t.dataset.page); return;
    case 'oc-preset': ocPreset(t.dataset.level); return;
    case 'oc-apply': ocApplyAndTest(); return;
    case 'oc-reset': ocReset(); return;
    case 'oc-panic': ocPanic(); return;
    case 'oc-test': ocRunTest(); return;

    // latency analyzer
    case 'lat-start': startLatScan(); return;
    case 'lat-pass':
      S.lat.passedOpen = !S.lat.passedOpen;
      if (S.route.view === 'latency') renderLatency();
      return;
    case 'lat-fix': runLatFix(t.dataset.fix, t); return;

    // boost for game
    case 'boost-pick': {
      const inp = $('#boost-search');
      const query = inp ? inp.value.trim() : '';
      boostStart(t.dataset.game || 'Your game', query);
      return;
    }
    case 'boost-again':
      S.boost.phase = 'pick'; S.boost.query = ''; S.boost.active = false; S.boost.results = null; S.boost.error = '';
      if (S.route.view === 'boost') { renderBoost(); requestAnimationFrame(focusBoostSearch); }
      return;

    // presets
    case 'preset-apply': applyPreset(t.dataset.id); return;

    // diagnostics
    case 'diag-refresh': diagRefresh(); return;
    case 'diag-copy': diagCopy(); return;
    case 'diag-export': diagExport(); return;
    case 'diag-revert': diagRevert(t.dataset.app, t.dataset.id, t); return;

    // settings
    case 'set-toggle': {
      const key = t.dataset.key;
      if (key === 'motion') {
        const on = !document.body.classList.contains('reduce-motion');
        document.body.classList.toggle('reduce-motion', on);
        try { localStorage.setItem('gintoki_reduce_motion', on ? '1' : '0'); } catch (e) { /* ignore */ }
      } else if (key === 'ai') {
        setAiPref(!S.aiOpen);
      }
      if (S.route.view === 'settings') renderSettings();
      return;
    }

    // AI
    case 'ai-toggle': toggleAi(); return;
    case 'ai-open': setAiOpen(true); return;
    case 'ai-close': setAiOpen(false); return;
    case 'ai-send': sendAiFromInput(); return;
    case 'ai-quick': sendAi(t.dataset.prompt || ''); return;
  }
  if (Suite && Suite.handleClick(t, act)) return;
}
function onInputDelegated(e) {
  const t = e.target;
  if (!t) return;
  if (t.id === 'tw-search') { S.filter.search = t.value; renderTweakList(); return; }
  if (t.id === 'boost-search') { S.boost.query = t.value; updateBoostList(); return; }
  if (Suite && Suite.handleInput(t)) return;
}
function onChangeDelegated(e) {
  const t = e.target;
  if (!t) return;
  if (t.matches && t.matches('input[data-tw-app][data-tw-id]')) {
    toggleTweak(t.dataset.twApp, t.dataset.twId, t.checked);
    return;
  }
  if (t.id === 'flt-admin') { S.filter.adminOnly = t.checked; renderTweakList(); return; }
  if (t.id === 'flt-rec') { S.filter.recOnly = t.checked; renderTweakList(); return; }
  if (Suite && Suite.handleChange(t)) return;
}
function onKeyDown(e) {
  const t = e.target;
  const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || !!(t && t.isContentEditable);
  if (e.key === '/' && !typing) {
    const s = $('#tw-search');
    if (s) { e.preventDefault(); s.focus(); s.select(); }
    return;
  }
  if (e.key === 'Escape') {
    if (S.rpMenuOpen) setRpMenu(false);
    if (S.navOpen) setNavOpen(false);
    const p = $('#ai-panel');
    if (p && p.classList.contains('open')) setAiOpen(false);
    return;
  }
  if (e.key === 'Enter' && t && t.id === 'ai-input') {
    e.preventDefault();
    sendAiFromInput();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && tag !== 'button'
    && t.matches('[data-act][role="link"],[data-act][role="button"],[data-act][role="tab"]')) {
    e.preventDefault();
    t.click();
  }
}
function bindEvents() {
  document.addEventListener('click', onClickDelegated);
  document.addEventListener('input', onInputDelegated);
  document.addEventListener('change', onChangeDelegated);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('hashchange', () => onRouteChange(false));
  let wasDrawer = window.matchMedia('(max-width: 1020px)').matches;
  window.addEventListener('resize', () => {
    if (Suite && Suite.drawPing) Suite.drawPing();
    const drawer = window.matchMedia('(max-width: 1020px)').matches;
    if (drawer !== wasDrawer) {
      wasDrawer = drawer;
      if (!drawer) {
        const p = $('#ai-panel');
        if (p) { p.classList.remove('open'); p.classList.toggle('collapsed', !S.aiOpen); }
      }
    }
  });
}

// ═══════════════════════════════════════════════════════════
// Suite wiring (CleanPC + Network Monitor bodies from suite.js)
// ═══════════════════════════════════════════════════════════
let Suite = null;
function coreCleanTab() {
  const r = effRoute();
  return r.view === 'clean' ? (r.cat || 'cleaner') : 'cleaner';
}
function coreOnClean(tab) {
  const r = effRoute();
  return r.view === 'clean' && (r.cat || 'cleaner') === tab;
}
if (typeof window.GintokiSuite === 'function') {
  Suite = window.GintokiSuite({
    $, $$, esc, ic, I, S, api, toast, modal, loading, fmtBytes, fmtTime,
    reloadState, recordClean: recordCleanResult, applyDrives,
    cleanTab: coreCleanTab, onClean: coreOnClean,
  });
  window.Suite = Suite;
}

// debug / integration hooks
window.G = {
  S, api, toast, modal, go, render, reloadState, ic, I, esc, fmtBytes, fmtTime, $, $$,
  route: effRoute,
  setLatencyResult(r) {
    S.lat.data = r; S.lat.phase = 'result';
    S.lat.fixed = {}; S.lat.done = {}; S.lat.busy = {}; S.lat.note = {}; S.lat.passedOpen = false;
    if (effRoute().view === 'latency') renderLatency();
  },
  resetLatency() {
    S.lat.phase = 'entry'; S.lat.data = null; S.lat.fixed = {}; S.lat.done = {}; S.lat.busy = {}; S.lat.note = {};
    if (effRoute().view === 'latency') renderLatency();
  },
};

// ═══════════════════════════════════════════════════════════
// Boot
// ═══════════════════════════════════════════════════════════
async function boot() {
  bindEvents();
  try {
    if (localStorage.getItem('gintoki_reduce_motion') === '1') document.body.classList.add('reduce-motion');
  } catch (e) { /* ignore */ }
  initAi();
  const started = performance.now();
  if (!S.token) {
    showSplash('Session token missing. Open Gintoki Tweaks from its shortcut or GintokiTweaks.bat so it can connect to the local engine.', true);
    return;
  }
  try {
    S.route = parseHash();
    await reloadState();
  } catch (e) {
    showSplash(e.message + ' — make sure the app was started from its shortcut (GintokiTweaks.bat or GintokiTweaks.py).', true);
    return;
  }
  if ((S.data.restore_point || {}).status === 'working') startRpPoll();
  onRouteChange(true);
  const remain = Math.max(0, 2100 - (performance.now() - started));
  if (remain > 0) await sleep(remain);
  hideSplash();
  // keep the local engine aware that a window is still open
  setInterval(async () => {
    if (!S.data) return;
    try { await api('/api/state'); } catch (e) { /* api() already flips the live badge */ }
  }, 20000);
}
boot();
})();
