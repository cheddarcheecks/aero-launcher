'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = { config: null, systems: [], library: [] };
let sysById = {};
let stack = [];               // navigation views
let cards = new Map();        // key -> element
let modalOpen = false;

/* =====================================================================
   Colours & themes
   ===================================================================== */
function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(hex, to, t) { const a = hexToRgb(hex), b = hexToRgb(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const lighten = (c, t) => mix(c, '#ffffff', t), darken = (c, t) => mix(c, '#000000', t);
function hashHue(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; }
function hsl(h, s, l) { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); }

const THEMES = {
  all:        { a: '#b4e01c', b: '#62a800', pattern: 'none',  label: 'ALL GAMES' },
  recent:     { a: '#36c6c0', b: '#0b7a86', pattern: 'lines' },
  most:       { a: '#a46cff', b: '#4a1d9c', pattern: 'stars' },
  fav:        { a: '#ffd23f', b: '#f08a00', pattern: 'stars' },
  steam:      { a: '#3f6f93', b: '#121a25', pattern: 'lines', floorTop: '#eef3f7', floorBottom: '#c9d6e1' },
  pc:         { a: '#7f8cff', b: '#3a2f9c', pattern: 'grid' },
  'fam:Nintendo':    { a: '#ff4242', b: '#bf000f', pattern: 'dots' },
  'fam:PlayStation': { a: '#2f93ec', b: '#002f7a', pattern: 'waves' },
  'fam:Xbox':        { a: '#62d64e', b: '#0a640a', pattern: 'rings' },
  'fam:Other':       { a: '#9aa4ae', b: '#4b545d', pattern: 'grid' },
};
// Theme packs (Settings → Music & Look only). 'aero' = the normal look.
const PACKS = {
  aero: { name: 'Aero (normal)' },
  ps2: { name: 'PS2 blue', a: '#1c3fb8', b: '#020a2a', pattern: 'waves', dark: true, sound: 'PlayStation', btn: ['#4a7dff', '#1d43c9', '#14329e'], btn2: ['#9aa6b8', '#5d6878', '#48525f'] },
  x360: { name: 'Xbox 360 green', a: '#eaf6e2', b: '#5dbb2c', pattern: 'rings', dark: false, sound: 'Xbox', btn: ['#8fe04a', '#4caf24', '#3c8f1a'], btn2: ['#f2f4f5', '#c9ced3', '#b4bac0'], btnText: '#222', floorTop: '#ffffff', floorBottom: '#dfe8da' },
  wii: { name: 'Wii white', a: '#ffffff', b: '#cfe8f5', pattern: 'grid', dark: false, sound: 'Nintendo', btn: ['#6fd0ff', '#2aa7e0', '#1b8bc0'], btn2: ['#ffffff', '#e3e8ec', '#cfd6dc'], btnText: '#2a3640', floorTop: '#ffffff', floorBottom: '#eef3f6' },
  gc: { name: 'GameCube purple', a: '#8f7be0', b: '#2a1a66', pattern: 'dots', dark: true, sound: 'Nintendo', btn: ['#a28cff', '#6a4fb6', '#553c9a'], btn2: ['#c9c2e8', '#8f86b5', '#77709c'] },
};
const pack = () => PACKS[S.config.themePack] && S.config.themePack !== 'aero' ? PACKS[S.config.themePack] : null;
const FRANCHISE_COLOURS = {
  'grand theft auto': ['#b4e01c', '#5fa300'], mario: ['#ff4d3d', '#c40d00'], zelda: ['#3aa56b', '#0f5a34'], pokemon: ['#ffd23f', '#e3350d'],
  sonic: ['#2f7bff', '#0a2fa8'], 'call of duty': ['#6b6f4a', '#22241a'], 'need for speed': ['#ff8a1f', '#7a1d00'], 'fifa & ea fc': ['#2bd67b', '#0b5a39'],
  forza: ['#8e5cff', '#2b0f7a'], lego: ['#ffd400', '#e31b1b'], 'resident evil': ['#8b1a1a', '#1a0505'], 'crash bandicoot': ['#ff9a1f', '#b84700'],
  spyro: ['#b25cff', '#4b1593'], 'gran turismo': ['#3a3f47', '#0b0d10'], 'tony hawk': ['#ffcc33', '#3b3b3b'], halo: ['#5aa0a0', '#123f3f'],
  'red dead': ['#c0392b', '#3b0d06'], minecraft: ['#6fbf3f', '#5b3b1f'], 'god of war': ['#a31515', '#2a0606'], kirby: ['#ff9ccf', '#e0559b'],
};
function themeFor(item) {
  const k = item.themeKey;
  if (THEMES[k]) return THEMES[k];
  if (k.startsWith('sys:')) {
    const s = sysById[k.slice(4)] || { color: '#777' };
    const c = s.color;
    const pat = { Nintendo: 'dots', PlayStation: 'waves', Xbox: 'rings' }[s.family] || 'grid';
    return { a: lighten(c, .28), b: darken(c, .3), pattern: pat };
  }
  if (k.startsWith('col:')) { const h = (hashHue(k.slice(4).toLowerCase()) + 200) % 360; return { a: hsl(h, 62, 56), b: hsl(h, 70, 26), pattern: 'none' }; }
  if (k.startsWith('fr:')) {
    const n = k.slice(3).toLowerCase();
    const fc = FRANCHISE_COLOURS[n];
    if (fc) return { a: fc[0], b: fc[1], pattern: 'none' };
    const h = hashHue(n); return { a: hsl(h, 70, 58), b: hsl(h, 75, 28), pattern: 'none' };
  }
  return THEMES.all;
}
function patternUrl(p) {
  const svg = {
    dots: '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><circle cx="11" cy="11" r="5" fill="white"/><circle cx="33" cy="33" r="5" fill="white"/></svg>',
    lines: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><path d="M-10 50 L50 -10" stroke="white" stroke-width="7"/></svg>',
    waves: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="60"><path d="M0 30 Q40 0 80 30 T160 30" fill="none" stroke="white" stroke-width="4"/></svg>',
    rings: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><circle cx="45" cy="45" r="28" fill="none" stroke="white" stroke-width="5"/></svg>',
    grid: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><path d="M50 0 L0 0 0 50" fill="none" stroke="white" stroke-width="2"/></svg>',
    stars: '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70"><path d="M35 12l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="white"/></svg>',
  }[p];
  return svg ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : 'none';
}

/* =====================================================================
   Game cases — each console gets the shape/colour of its real retail case
   ar = width/height, sc = size relative to a DVD case, hdr = [background, text colour, align]
   ===================================================================== */
const CASE_SHAPES = {
  dvd: { ar: 0.70, sc: 1.00, hh: 8.5, r: 7 },  br: { ar: 0.80, sc: 0.92, hh: 9, r: 7 },
  jewel: { ar: 1.00, sc: 0.84, hh: 8, r: 3 },  switch: { ar: 0.62, sc: 0.98, hh: 7.5, r: 9 },
  ds: { ar: 0.88, sc: 0.78, hh: 10, r: 8 },    psp: { ar: 0.58, sc: 0.86, hh: 9, r: 9 },
  vita: { ar: 0.77, sc: 0.80, hh: 9, r: 8 },   box: { ar: 0.72, sc: 0.97, hh: 0, r: 2 },
  smallbox: { ar: 0.86, sc: 0.80, hh: 0, r: 2 }, steam: { ar: 0.667, sc: 1.00, hh: 8, r: 7 },
};
const CASES = {
  ps1: { t: 'jewel', edge: '#141414' },
  ps2: { t: 'dvd', edge: '#0b0b0b', hdr: ['#0b0b0b', '#fff', 'left'] },
  ps3: { t: 'br', edge: '#1c1c1f', hdr: ['linear-gradient(180deg,#e2e4e8,#8f959d)', '#111', 'center'] },
  ps4: { t: 'br', edge: '#123a9c', hdr: ['#003791', '#fff', 'left'] },
  ps5: { t: 'br', edge: '#2361d8', hdr: ['#f5f5f7', '#111', 'left'] },
  psp: { t: 'psp', edge: '#e9e9e9', hdr: ['#121212', '#fff', 'left'], clear: true },
  vita: { t: 'vita', edge: '#2a5bd7', hdr: ['#ffffff', '#0a1f5c', 'left'], clear: true },
  nes: { t: 'box', edge: '#ece6d8', board: true }, snes: { t: 'box', edge: '#ece6d8', board: true }, n64: { t: 'box', edge: '#ece6d8', board: true },
  gb: { t: 'smallbox', edge: '#ece6d8', board: true }, gbc: { t: 'smallbox', edge: '#ece6d8', board: true },
  gba: { t: 'smallbox', edge: '#ece6d8', board: true }, vb: { t: 'smallbox', edge: '#ece6d8', board: true },
  gamecube: { t: 'dvd', edge: '#121212' },
  wii: { t: 'dvd', edge: '#f2f2f2', hdr: ['#ffffff', '#8a9099', 'right'], light: true },
  wiiu: { t: 'dvd', edge: '#1b8fd4', hdr: ['#0096c8', '#fff', 'left'] },
  switch: { t: 'switch', edge: '#e60012', hdr: ['#e60012', '#fff', 'left'] },
  switch2: { t: 'switch', edge: '#cf001b', hdr: ['#cf001b', '#fff', 'left'] },
  ds: { t: 'ds', edge: '#eeeeee', hdr: ['#dcdee1', '#333', 'left'], clear: true },
  '3ds': { t: 'ds', edge: '#eeeeee', hdr: ['#ffffff', '#d4202c', 'left'], clear: true },
  xbox: { t: 'dvd', edge: '#121212', hdr: ['linear-gradient(180deg,#86e05c,#2e8b1f)', '#fff', 'left'] },
  xbox360: { t: 'dvd', edge: '#5cb83a', hdr: ['linear-gradient(180deg,#ffffff,#d6dbd3)', '#3a8f22', 'center'] },
  xboxone: { t: 'br', edge: '#1f9b2a', hdr: ['#107c10', '#fff', 'left'] },
  xboxseries: { t: 'br', edge: '#0d7a0c', hdr: ['#0b0b0b', '#9bf00b', 'left'] },
  steam: { t: 'steam', edge: '#121212', hdr: ['#1b2838', '#c7d5e0', 'left'] },
  pc: { t: 'dvd', edge: '#121212', hdr: ['#2b2f8f', '#fff', 'left'] },
};
const FAMILY_CASE = { 'fam:PlayStation': 'ps4', 'fam:Nintendo': 'switch', 'fam:Xbox': 'xboxone' };
function caseFor(item) {
  let c;
  if (item.kind === 'game') c = CASES[item.game.system];
  else if (item.key.startsWith('sys:')) c = CASES[item.key.slice(4)];
  else c = CASES[FAMILY_CASE[item.key] || item.key];
  if (!c) c = { t: 'dvd', edge: '#121212', hdr: [item.color || '#333', '#fff', 'left'] };
  return { ...CASE_SHAPES[c.t], ...c };
}
// simple generic console icons (no brand logos)
const ICONS = {
  home: '<rect x="8" y="22" width="84" height="40" rx="8"/><rect x="18" y="34" width="30" height="5" rx="2.5" fill="currentColor"/><circle cx="76" cy="42" r="5" fill="currentColor"/>',
  pad: '<path d="M22 30h56c10 0 16 8 18 20l3 14c2 8-7 12-12 6l-9-10H22l-9 10c-5 6-14 2-12-6l3-14c2-12 8-20 18-20z"/><rect x="22" y="40" width="14" height="4" fill="currentColor"/><rect x="27" y="35" width="4" height="14" fill="currentColor"/><circle cx="70" cy="38" r="3.5" fill="currentColor"/><circle cx="78" cy="45" r="3.5" fill="currentColor"/>',
  tall: '<rect x="28" y="6" width="44" height="78" rx="7"/><rect x="35" y="13" width="30" height="26" rx="2" fill="currentColor"/><rect x="36" y="52" width="12" height="4" fill="currentColor"/><rect x="40" y="48" width="4" height="12" fill="currentColor"/><circle cx="62" cy="56" r="4" fill="currentColor"/>',
  wide: '<rect x="4" y="26" width="92" height="40" rx="18"/><rect x="28" y="32" width="44" height="28" rx="2" fill="currentColor"/><rect x="10" y="44" width="12" height="4" fill="currentColor"/><rect x="14" y="40" width="4" height="12" fill="currentColor"/><circle cx="85" cy="46" r="4" fill="currentColor"/>',
  dual: '<rect x="20" y="4" width="60" height="40" rx="6"/><rect x="28" y="10" width="44" height="28" rx="2" fill="currentColor"/><rect x="20" y="48" width="60" height="40" rx="6"/><rect x="34" y="54" width="32" height="26" rx="2" fill="currentColor"/>',
  hybrid: '<rect x="4" y="22" width="16" height="48" rx="8"/><rect x="80" y="22" width="16" height="48" rx="8"/><rect x="22" y="22" width="56" height="48" rx="3"/><rect x="26" y="26" width="48" height="40" fill="currentColor"/>',
};
const SYS_ICON = { gb: 'tall', gbc: 'tall', vb: 'home', gba: 'wide', psp: 'wide', vita: 'wide', ds: 'dual', '3ds': 'dual', switch: 'hybrid', switch2: 'hybrid' };
const iconSvg = (k, col) => `<svg viewBox="0 0 100 90" style="color:${col}" fill="#fff">${ICONS[k]}</svg>`;

/* =====================================================================
   Library → categories
   ===================================================================== */
const normTxt = (s) => ' ' + String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
const games = () => S.library.filter((g) => !g.hidden);
const sysName = (id) => (id === 'steam' ? 'Steam' : id === 'pc' ? 'PC' : (sysById[id] || {}).name || id);
const sysLabel = (id) => (id === 'steam' ? 'STEAM' : id === 'pc' ? 'PC' : (sysById[id] || {}).label || String(id).toUpperCase());
const sysColor = (id) => (id === 'steam' ? '#1b2838' : id === 'pc' ? '#4b44c9' : (sysById[id] || {}).color || '#555');

function cat(o) { return { kind: 'cat', ...o, games: o.games.slice() }; }
function gamesView(c) {
  return { key: c.key, title: c.name, sub: `${c.games.length} GAME${c.games.length === 1 ? '' : 'S'}`, items: c.games.map((g) => ({ kind: 'game', game: g, key: g.id })), sel: 0, fixedTheme: c, cat: c };
}
function consoleCat(s, list) {
  return cat({ key: 'sys:' + s.id, themeKey: 'sys:' + s.id, name: s.name, label: s.label, color: s.color, games: list.sort(byName), open() { return gamesView(this); } });
}

const playSecs = (g) => Math.max(g.playtime || 0, (g.steamMinutes || 0) * 60);
function fmtTime(s) { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h${m ? ' ' + m + 'm' : ''}` : `${m}m`; }
function ago(t) { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? d + ' days ago' : d < 30 ? Math.floor(d / 7) + ' week' + (d < 14 ? '' : 's') + ' ago' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
// a game stays in Continue Playing until you take it out (playing it again puts it back)
function inRecent(g) { return !!g.lastPlayed && g.noRecent !== g.lastPlayed && g.lastPlayed > ((S.config && S.config.recentClear) || 0); }
function buildTop() {
  const G = games();
  const items = [];
  const recent = G.filter(inRecent).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, S.config.recentMax ?? 3);
  if (recent.length) items.push(cat({ key: 'recent', themeKey: 'recent', name: 'Continue Playing', label: 'CONTINUE', color: '#0b8f96', games: recent, open() { return gamesView(this); } }));
  const favs = G.filter((g) => g.fav).sort(byName);
  if (favs.length) items.push(cat({ key: 'fav', themeKey: 'fav', name: 'Favourites', label: 'FAVOURITES', color: '#f0a000', games: favs, open() { return gamesView(this); } }));
  const bl = S.config.backlogOn !== false ? G.filter((g) => g.backlog).sort(byName) : [];
  if (bl.length) items.push(cat({ key: 'backlog', themeKey: 'fav', name: 'Backlog', label: 'BACKLOG', color: '#2f7bf5', games: bl, open() { return gamesView(this); } }));
  const most = G.filter((g) => playSecs(g) >= 600).sort((a, b) => playSecs(b) - playSecs(a)).slice(0, 12);
  if (most.length >= 2) items.push(cat({ key: 'most', themeKey: 'most', name: 'Most Played', label: 'MOST PLAYED', color: '#7a3fd1', games: most, open() { return gamesView(this); } }));

  const steam = G.filter((g) => g.system === 'steam').sort(byName);
  if (steam.length) items.push(cat({ key: 'steam', themeKey: 'steam', name: 'Steam', label: 'STEAM LIBRARY', color: '#1b2838', games: steam, open() { return gamesView(this); } }));

  const fams = ['PlayStation', 'Nintendo', 'Xbox', 'Other'];
  for (const fam of fams) {
    const allConsoles = S.systems.filter((s) => (s.family || 'Other') === fam)
      .map((s) => consoleCat(s, G.filter((g) => g.system === s.id)));
    const withGames = allConsoles.filter((c) => c.games.length);
    if (!S.config.groupConsoles || fam === 'Other') { items.push(...withGames); continue; }
    // PlayStation / Nintendo / Xbox boxes are always shown, with every console inside (empty ones can be set up)
    const consoles = withGames.concat(allConsoles.filter((c) => !c.games.length));
    const all = consoles.flatMap((c) => c.games);
    items.push(cat({
      key: 'fam:' + fam, themeKey: 'fam:' + fam, name: fam, label: `${fam.toUpperCase()} • ${consoles.length} CONSOLES`,
      color: THEMES['fam:' + fam].b, games: all, consoles,
      open() {
        return { key: this.key, title: fam, sub: `${consoles.length} CONSOLES • ${all.length} GAMES`, items: consoles, sel: 0, cat: this };
      },
    }));
  }
  // My Collections: one box on the home screen, your collections inside it
  const byId = new Map(G.map((g) => [g.id, g]));
  const cols = (S.config.collections || []).map((c) => cat({ key: 'col:' + c.id, themeKey: 'col:' + c.name, name: c.name, label: 'COLLECTION', color: themeFor({ themeKey: 'col:' + c.name }).b, col: c, games: (c.games || []).map((id) => byId.get(id)).filter(Boolean).sort(byName), open() { return gamesView(this); } }));
  if (cols.length) items.push(cat({ key: 'cols', themeKey: 'col:My Collections', name: 'My Collections', label: `MY COLLECTIONS • ${cols.length}`, color: themeFor({ themeKey: 'col:My Collections' }).b, games: [...new Set(cols.flatMap((c) => c.games))], consoles: cols,
    open() { return { key: this.key, title: 'My Collections', sub: `${cols.length} COLLECTION${cols.length === 1 ? '' : 'S'}`, items: cols, sel: 0, cat: this }; } }));
  const pc = G.filter((g) => g.system === 'pc').sort(byName);
  if (pc.length) items.push(cat({ key: 'pc', themeKey: 'pc', name: 'PC Games', label: 'PC', color: '#4b44c9', games: pc, open() { return gamesView(this); } }));

  for (const f of S.config.franchises || []) {
    if (!f.enabled || !f.name) continue;
    const kws = String(f.keywords || f.name).split(',').map((k) => normTxt(k)).filter((k) => k.trim());
    const list = G.filter((g) => { const n = normTxt(g.name); return kws.some((k) => n.includes(k)); }).sort(byName);
    if (list.length) items.push(cat({ key: 'fr:' + f.name, themeKey: 'fr:' + f.name, name: f.name, label: 'FRANCHISE', color: themeFor({ themeKey: 'fr:' + f.name }).b, games: list, open() { return gamesView(this); } }));
  }
  if (G.length) items.push(cat({ key: 'all', themeKey: 'all', name: 'All Games', label: 'EVERYTHING', color: '#5fa300', games: G.slice().sort(byName), open() { return gamesView(this); } }));

  const nCats = items.length;
  return { key: 'top', title: 'AERO LAUNCHER', sub: `${G.length} GAMES • ${nCats} BOXES`, items, sel: 0 };
}

/* =====================================================================
   Covers
   ===================================================================== */
const coverCache = new Map();   // id -> cover|null
const coverPending = new Map();
const coverListeners = new Map();
function getCover(id) {
  if (coverCache.has(id)) return Promise.resolve(coverCache.get(id));
  if (coverPending.has(id)) return coverPending.get(id);
  const p = window.api.getCover(id).catch(() => null).then((c) => {
    coverCache.set(id, c); coverPending.delete(id);
    (coverListeners.get(id) || []).forEach((f) => f(c)); coverListeners.delete(id);
    return c;
  });
  coverPending.set(id, p);
  return p;
}
function onCover(id, fn) { if (coverCache.has(id)) return fn(coverCache.get(id)); (coverListeners.get(id) || coverListeners.set(id, []).get(id)).push(fn); getCover(id); }

/* =====================================================================
   Card rendering
   ===================================================================== */
function nameSize(n) { const l = n.length; return l <= 6 ? 27 : l <= 10 ? 22 : l <= 16 ? 17 : l <= 26 ? 14 : 11; }

function setHeader(el, cs, label, show) {
  const hdr = el.querySelector('.hdr');
  const on = !!(show && cs.hdr && cs.hh);
  hdr.style.display = on ? '' : 'none';
  el.querySelector('.art').style.top = on ? cs.hh + '%' : '0';
  if (on) {
    hdr.style.height = cs.hh + '%';
    hdr.style.background = cs.hdr[0];
    hdr.style.color = cs.hdr[1];
    hdr.style.justifyContent = cs.hdr[2] === 'center' ? 'center' : cs.hdr[2] === 'right' ? 'flex-end' : 'flex-start';
    hdr.innerHTML = `<span style="font-size:${Math.min(5.2, cs.hh * 0.55)}cqw">${esc(label)}</span>`;
  }
}
function placeholderHTML(g, cs) {
  const c = sysColor(g.system);
  const base = cs.light ? '#e9edf2' : c;
  return `<div class="ph"><div class="body" style="background:linear-gradient(160deg, ${lighten(base, .25)}, ${darken(base, cs.light ? .25 : .45)})">
      <div class="name" style="font-size:${nameSize(g.name) * .9}cqw">${esc(g.name)}</div></div></div>`;
}
function coverHTML(c, g) {
  if (c.wide || c.square) return `<img class="blurbg" src="${c.url}"><img class="wideimg ${c.square ? 'square' : ''}" src="${c.url}">`;
  return `<img class="main" data-fit="${esc((g && g.coverFit) || 'auto')}" src="${c.url}" draggable="false">`;
}
// Covers fit their case: close shapes fill the box, very different shapes (e.g. a wide N64 box in a tall case)
// show the whole cover over a blurred copy of itself instead of being cut off.
function fitCover(im) {
  const box = im.parentElement; if (!box || !im.naturalWidth) return;
  const bw = box.clientWidth, bh = box.clientHeight; if (!bw || !bh) return;
  const mode = im.dataset.fit || 'auto';
  const off = Math.abs(Math.log((im.naturalWidth / im.naturalHeight) / (bw / bh)));
  const whole = mode === 'fit' || (mode === 'auto' && off > 0.14);
  im.classList.toggle('whole', whole);
  let bg = box.querySelector(':scope > img.fitbg');
  if (whole && !bg) { bg = document.createElement('img'); bg.className = 'fitbg'; bg.src = im.src; bg.draggable = false; box.insertBefore(bg, im); }
  else if (!whole && bg) bg.remove();
}
document.addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList.contains('main') && t.dataset.fit) fitCover(t); }, true);
// "Matching boxes" style: every game gets the same clean box with just its name
function nameBoxHTML(g) {
  const c = sysColor(g.system);
  return `<div class="ph namebox"><div class="body"><div class="nbline" style="background:${c}"></div>
    <div class="name" style="font-size:${nameSize(g.name) * .95}cqw">${esc(g.name)}</div>
    <div class="nbsys">${esc(sysName(g.system))}</div></div></div>`;
}
function fillGameCard(el, g) {
  const art = el.querySelector('.art');
  const cs = caseFor({ kind: 'game', game: g });
  const named = S.config.boxStyle === 'names';
  const set = (c) => {
    if (named) { art.innerHTML = nameBoxHTML(g); setHeader(el, cs, sysLabel(g.system), true); return; }
    art.innerHTML = c ? coverHTML(c, g) : placeholderHTML(g, cs);
    // real box scans already have the console banner printed on them
    setHeader(el, cs, sysLabel(g.system), !c || !(c.src === 'scan' || c.src === 'custom'));
  };
  if (named) set(null); else if (coverCache.has(g.id)) set(coverCache.get(g.id)); else { set(null); onCover(g.id, (c) => { if (cards.get(g.id) === el) set(c); }); }
  el.querySelector('.badges').innerHTML = (g.fav ? '<div class="fav">★</div>' : '') + (g.music ? '<div class="note">♪</div>' : '')
    + (g.source === 'xbox' && !g.installed ? '<div class="dl" title="Needs downloading"><svg viewBox="0 0 24 24"><path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M4 17v2.5h16V17" /></svg></div>' : '')
    + (g.gamePass ? '<div class="gp">GAME PASS</div>' : '')
    + (g.needsUpdate && S.config.newsOn !== false ? '<div class="upd" title="Steam has an update ready">⬆ UPDATE</div>' : '');
}
// Real console photos (Wikimedia Commons, see consoles/CREDITS.txt)
const CONSOLE_PHOTOS = new Set(['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'vita', 'nes', 'snes', 'n64', 'gamecube', 'wii', 'wiiu', 'switch', 'gb', 'gbc', 'gba', 'vb', 'ds', '3ds', 'xbox', 'xbox360', 'xboxone', 'xboxseries']);
const PHOTO_FILL = new Set(['xboxseries']); // photos with their own background fill the window
function consolePhotoCard(el, c, ids) {
  const art = el.querySelector('.art');
  const th = themeFor(c);
  const photos = ids.filter((id) => CONSOLE_PHOTOS.has(id));
  const one = photos.length === 1;
  const shots = one
    ? `<img class="cphoto ${PHOTO_FILL.has(photos[0]) ? 'fill' : ''}" src="consoles/${photos[0]}.jpg">`
    : `<div class="cgrid n${Math.min(4, photos.length)}">${photos.slice(0, 4).map((id) => `<div><img src="consoles/${id}.jpg"></div>`).join('')}</div>`;
  const count = c.consoles ? c.consoles.length + ' consoles' : c.games.length ? c.games.length + ' game' + (c.games.length === 1 ? '' : 's') : 'No games yet';
  art.innerHTML = `<div class="ph cbox"><div class="studio">${shots}</div>
    <div class="cband" style="background:linear-gradient(180deg, ${th.a}, ${th.b})">
      <div class="cname" style="font-size:${nameSize(c.name) * 0.95}cqw">${esc(c.name)}</div>
      <div class="ccount">${count}</div></div></div>`;
}
function fillCatCard(el, c) {
  const art = el.querySelector('.art');
  const cs = caseFor(c);
  const boxArt = S.config.boxArt && S.config.boxArt[c.key];
  el.querySelector('.badges').innerHTML = S.config.boxMusic[c.key] ? '<div class="note">♪</div>' : '';
  if (boxArt) { art.innerHTML = `<img class="main" src="${boxArt}">`; setHeader(el, cs, '', false); return; }
  setHeader(el, cs, c.label, true);
  const isConsole = c.key.startsWith('sys:');
  if (isConsole && CONSOLE_PHOTOS.has(c.key.slice(4))) return consolePhotoCard(el, c, [c.key.slice(4)]);
  if (c.consoles && c.key.startsWith('fam:')) {
    const have = new Set(c.consoles.map((x) => x.key.slice(4)));
    const pick = ({ PlayStation: ['ps5', 'ps2', 'ps4', 'psp', 'ps3', 'ps1', 'vita'], Nintendo: ['switch', 'wii', 'n64', 'ds', 'gamecube', '3ds', 'snes', 'nes', 'gba', 'wiiu'], Xbox: ['xboxseries', 'xbox360', 'xboxone', 'xbox'] }[c.name] || [])
      .filter((id) => have.has(id) && CONSOLE_PHOTOS.has(id));
    const ids = (pick.length ? pick : [...have].filter((id) => CONSOLE_PHOTOS.has(id))).slice(0, 4);
    if (ids.length) return consolePhotoCard(el, c, ids);
  }
  const sample = (c.consoles ? c.consoles.map((x) => x.games[0]) : c.games.slice(0, 12)).filter(Boolean);
  const draw = () => {
    const withCover = sample.filter((g) => coverCache.get(g.id));
    const pick = withCover.concat(sample.filter((g) => !coverCache.get(g.id))).slice(0, 4);
    const n = Math.max(1, pick.length);
    const tiles = pick.map((g) => {
      const cv = coverCache.get(g.id);
      if (cv) return `<div><img src="${cv.url}"></div>`;
      const col = sysColor(g.system);
      return `<div><div class="tile" style="background:linear-gradient(160deg,${lighten(col, .2)},${darken(col, .4)});font-size:${n > 1 ? 7 : 12}cqw">${esc(g.name)}</div></div>`;
    }).join('');
    const th = themeFor(c);
    const icon = isConsole ? iconSvg(SYS_ICON[c.key.slice(4)] || 'pad', darken(c.color, .35)) : '';
    art.innerHTML = `<div class="ph"><div class="body" style="background:linear-gradient(160deg, ${th.a}, ${th.b})">
      ${pick.length ? `<div class="collage n${n}" style="${isConsole ? 'opacity:.45' : ''}">${tiles}</div>` : ''}<div class="shade" style="${isConsole ? 'background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.6))' : ''}"></div>
      ${icon ? `<div class="cicon" style="${/dual|tall/.test(SYS_ICON[c.key.slice(4)] || '') ? 'left:34%;right:34%;top:9%' : ''}">${icon}</div>` : ''}
      <div class="name" style="font-size:${nameSize(c.name) * (isConsole ? 1.1 : 1)}cqw;${isConsole ? 'top:62%' : ''}">${esc(c.name)}</div>
      <div class="count" style="font-size:4.6cqw">${c.consoles ? c.consoles.length + (c.key === 'cols' ? ' collection' + (c.consoles.length === 1 ? '' : 's') : ' consoles') : c.games.length ? c.games.length + ' game' + (c.games.length === 1 ? '' : 's') : 'No games yet'}</div></div></div>`;
  };
  draw();
  let t = null;
  sample.slice(0, 8).forEach((g) => { if (g && !coverCache.has(g.id)) onCover(g.id, () => { clearTimeout(t); t = setTimeout(draw, 60); }); });
}
function makeCard(item) {
  const el = document.createElement('div');
  const cs = caseFor(item);
  el.className = 'card case-' + cs.t + (cs.board ? ' board' : '') + (cs.clear ? ' clear' : '');
  el.style.containerType = 'size';
  el.style.borderColor = cs.edge; el.style.background = cs.edge; el.style.borderRadius = cs.r + 'px';
  el.innerHTML = '<div class="hdr"></div><div class="art"></div><div class="hinge"></div><div class="sheen"></div><div class="badges"></div>';
  if (item.kind === 'game') fillGameCard(el, item.game); else fillCatCard(el, item);
  el.addEventListener('click', () => { const v = view(); const i = +el.dataset.i; if (i === v.sel) activate(); else select(i); });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); const i = +el.dataset.i; if (i !== view().sel) select(i); openItemOptions(); });
  return el;
}

/* =====================================================================
   Coverflow layout
   ===================================================================== */
const H0 = 540, CY = 465, LEFT0 = 300, MAXK = 9;
const baseH = (k) => (k >= 0 ? H0 * Math.pow(0.87, k) : H0 * (k === -1 ? 0.86 : 0.74));
const view = () => stack[stack.length - 1];

function layout(v) {
  const n = v.items.length;
  const wrap = n >= 9;
  const ks = [];
  if (wrap) for (let k = -2; k <= Math.min(MAXK, n - 3); k++) ks.push([k, ((v.sel + k) % n + n) % n]);
  else for (let i = 0; i < n; i++) { const k = i - v.sel; if (k >= -2 && k <= MAXK) ks.push([k, i]); }
  const geo = {};
  for (const [k, i] of ks) {
    const cs = caseFor(v.items[i]);
    const bh = baseH(k), h = bh * cs.sc, w = h * cs.ar;
    geo[k] = { i, h, w, top: CY + bh / 2 - h };   // cases stand on the same baseline
  }
  if (geo[0]) geo[0].left = LEFT0;
  for (let k = 1; geo[k]; k++) geo[k].left = geo[k - 1].left + geo[k - 1].w + 12;
  if (geo[-1]) geo[-1].left = LEFT0 - geo[-1].w * 0.62;
  if (geo[-2]) geo[-2].left = (geo[-1] ? geo[-1].left : LEFT0) - geo[-2].w * 0.5;
  for (const k in geo) geo[k].hide = +k === -2 || geo[k].left > 1600;
  return geo;
}

function render(entering) {
  if (typeof L !== 'undefined' && L.on) return;
  const v = view();
  rememberTop();
  const shelf = $('#shelf');
  const used = new Set();
  const geo = layout(v);
  for (const ks of Object.keys(geo)) {
    const k = +ks, p = geo[k];
    const item = v.items[p.i];
    const key = item.key;
    used.add(key);
    let el = cards.get(key);
    const fresh = !el;
    if (fresh) { el = makeCard(item); cards.set(key, el); shelf.appendChild(el); }
    const prevK = el.dataset.k != null ? +el.dataset.k : null;
    if (fresh || (prevK != null && Math.abs(prevK - k) > 3)) {
      el.classList.add('notrans');
      const dx = entering ? 260 : (k > 0 ? 80 : -80);
      el.style.left = p.left + dx + 'px'; el.style.top = p.top + 'px'; el.style.width = p.w + 'px'; el.style.height = p.h + 'px'; el.style.opacity = 0;
      void el.offsetWidth;
      el.classList.remove('notrans');
    }
    el.dataset.k = k; el.dataset.i = p.i;
    el.style.left = p.left + 'px'; el.style.top = p.top + 'px';
    el.style.width = p.w + 'px'; el.style.height = p.h + 'px';
    el.style.opacity = p.hide ? 0 : 1;
    el.style.zIndex = k === 0 ? 60 : k > 0 ? 50 - k : 40 + k;
    el.style.pointerEvents = p.hide ? 'none' : 'auto';
    el.classList.toggle('sel', k === 0);
  }
  for (const [key, el] of cards) if (!used.has(key)) {
    cards.delete(key);
    el.style.opacity = 0;
    setTimeout(() => el.remove(), 350);
  }
  updateChrome();
}

function updateChrome() {
  const v = view();
  const item = v.items[v.sel];
  $('#title').textContent = v.title.toUpperCase();
  $('#logo').classList.toggle('hidden', stack.length > 1);
  $('#title').classList.toggle('hidden', stack.length === 1);
  $('#subtitle').textContent = v.sub;
  $('#backBtn').classList.toggle('hidden', stack.length < 2);
  const play = $('#playBtn');
  play.textContent = item && item.kind === 'game' ? (item.game.source === 'xbox' && !item.game.installed ? 'Download' : 'Play') : item && !item.consoles && !item.games.length ? 'Set up' : 'Open';
  play.classList.toggle('disabled', !item);
  if (item) {
    $('#capName').textContent = item.kind === 'game' ? item.game.name : item.name;
    $('#capSub').textContent = item.kind === 'game'
      ? sysName(item.game.system) + (item.game.source === 'xbox' ? (item.game.installed ? ' • Xbox app' : ' • Needs download') + (item.game.gamePass ? ' • Game Pass' : '') : '') + (playSecs(item.game) >= 60 ? ` • ${fmtTime(playSecs(item.game))} played` : '') + (item.game.lastPlayed ? ` • last played ${ago(item.game.lastPlayed)}` : '')
      : item.consoles ? item.consoles.filter((c) => c.games.length).map((c) => c.name).join(' • ') || 'Open to see the consoles'
      : item.games.length ? `${item.games.length} game${item.games.length === 1 ? '' : 's'}` : 'No games yet — press Set up';
  } else { $('#capName').textContent = ''; $('#capSub').textContent = ''; }
  const empty = $('#empty');
  if (!item) {
    empty.innerHTML = S.mock ? '' : `No games found yet.<small>${S.steamFound ? '' : 'Steam wasn\'t found. '}Open <b>Settings</b> → Consoles to point the launcher at your emulators and game folders.</small>`;
    empty.classList.remove('hidden');
  } else empty.classList.add('hidden');
  scheduleBackground();
  scheduleMusic();
  preloadCovers();
  { const it0 = view().items[view().sel]; if (typeof trailerMaybe === 'function') trailerMaybe(it0 && it0.kind === 'game' ? it0.game : null, $('#bg')); }
}
function preloadCovers() {
  const v = view(); const n = v.items.length;
  for (let k = -2; k <= 10; k++) { const it = v.items[((v.sel + k) % n + n) % n]; if (it && it.kind === 'game') getCover(it.game.id); }
}

/* =====================================================================
   Background
   ===================================================================== */
let bgKey = null, bgFlip = false, bgTimer = null;
const RINGS = [[180, 30, 230, true], [120, 90, 130, false], [1180, 120, 150, false], [1330, 60, 70, false], [700, 230, 90, false], [1500, 300, 120, false], [40, 330, 60, false]];
function scheduleBackground() { clearTimeout(bgTimer); bgTimer = setTimeout(applyBackground, 140); }
function currentThemeItem() {
  const v = view();
  if (v.fixedTheme) return v.fixedTheme;
  const it = v.items[v.sel];
  return it && it.kind === 'cat' ? it : v.cat || { themeKey: 'all', key: 'all', games: [] };
}
function setFloor(th) {
  const dark = S.config.theme === 'dark';
  document.documentElement.style.setProperty('--floorTop', dark ? '#23262c' : th.floorTop || '#fbfbfb');
  document.documentElement.style.setProperty('--floorBottom', dark ? '#0d0f12' : th.floorBottom || '#e7eaec');
}
function applyBackground() {
  const c = currentThemeItem();
  const th = pack() ? { ...pack(), floorTop: pack().floorTop, floorBottom: pack().floorBottom } : themeFor(c);
  const g = S.config.launcherBg;
  const custom = S.config.backgrounds[c.key];
  if (g && g.url && !custom) {
    const key = 'launcher|' + g.url;
    if (key === bgKey) return;
    bgKey = key; bgFlip = !bgFlip;
    const on = bgFlip ? $('#bgA') : $('#bgB'), off = bgFlip ? $('#bgB') : $('#bgA');
    on.innerHTML = g.video
      ? `<video class="custom vid" src="${g.url}" autoplay muted loop playsinline></video>`
      : `<div class="custom" style="background-image:url('${g.url}')"></div>`;
    on.classList.add('on'); off.classList.remove('on');
    setTimeout(() => { if (!off.classList.contains('on')) off.innerHTML = ''; }, 700);
    setFloor(th);
    return;
  }
  const key = (pack() ? 'pack:' + S.config.themePack + '|' : '') + c.key + '|' + (custom || '') + '|' + c.games.slice(0, 6).map((g) => (coverCache.get(g.id) ? 1 : 0)).join('');
  if (key === bgKey) return;
  bgKey = key;
  bgFlip = !bgFlip;
  const on = bgFlip ? $('#bgA') : $('#bgB'), off = bgFlip ? $('#bgB') : $('#bgA');
  const montage = c.games.map((g) => coverCache.get(g.id)).filter(Boolean).slice(0, 6);
  const rings = RINGS.map(([x, y, r, f]) => `<div class="ring ${f ? 'fill' : ''}" style="left:${x / 16}vw;top:${y / 9}vh;width:${r / 16}vw;height:${r / 16}vw"></div>`).join('');
  on.innerHTML = custom
    ? `<div class="custom" style="background-image:url('${custom}')"></div>`
    : `<div class="grad" style="background:linear-gradient(180deg, ${th.a} 0%, ${th.b} 62%)"></div>
       <div class="pattern" style="background-image:${patternUrl(th.pattern)}"></div>
       <div class="montage">${montage.map((m) => `<img src="${m.url}">`).join('')}</div><div class="rings">${rings}</div>`;
  on.classList.add('on'); off.classList.remove('on');
  if (off.querySelector('video')) setTimeout(() => { if (!off.classList.contains('on')) off.innerHTML = ''; }, 700);
  setFloor(th);
  if (!custom) c.games.slice(0, 6).forEach((g) => { if (!coverCache.has(g.id)) onCover(g.id, () => scheduleBackground()); });
}

/* =====================================================================
   Music
   ===================================================================== */
const audio = new Audio();
audio.loop = true;
let musicPath = null, musicTimer = null, fadeRaf = null, musicWanted = null;
function fadeTo(target, ms, done) {
  cancelAnimationFrame(fadeRaf);
  const start = audio.volume, t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    audio.volume = Math.max(0, Math.min(1, start + (target - start) * p));
    if (p < 1) fadeRaf = requestAnimationFrame(step); else done && done();
  };
  fadeRaf = requestAnimationFrame(step);
}
function wantedMusic() {
  if (!S.config.music || modalOpen === 'launching') return null;
  const v = view(); const it = v.items[v.sel];
  if (!it) return null;
  if (it.kind === 'game') return it.game.music || (v.cat && S.config.boxMusic[v.cat.key]) || null;
  return S.config.boxMusic[it.key] || (v.cat && S.config.boxMusic[v.cat.key]) || null;
}
function scheduleMusic() { clearTimeout(musicTimer); musicTimer = setTimeout(applyMusic, 320); }

/* ----- background music: your own song files, or the Spotify app ----- */
const pl = new Audio();
let plOrder = [], plPos = 0, plSig = '';
const baseName = (p) => String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
function bgVol() { return S.config.bgVolume ?? S.config.musicVolume ?? 0.6; }
function plList() { return (S.config.playlist || []).filter(Boolean); }
function plReorder(keepCurrent) {
  const list = plList(); const cur = plOrder[plPos];
  plOrder = list.slice();
  if (S.config.shuffle) for (let i = plOrder.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [plOrder[i], plOrder[j]] = [plOrder[j], plOrder[i]]; }
  plPos = keepCurrent && cur ? Math.max(0, plOrder.indexOf(cur)) : 0;
  plSig = list.join('|') + '|' + !!S.config.shuffle;
}
async function plLoad(autoplay) {
  const p = plOrder[plPos]; if (!p) return;
  const url = await window.api.fileUrl(p);
  if (!url) { plOrder.splice(plPos, 1); if (plPos >= plOrder.length) plPos = 0; if (plOrder.length) return plLoad(autoplay); return; }
  pl.src = url; pl.dataset.path = p;
  if (autoplay) { pl.volume = bgVol(); pl.play().catch(() => {}); }
  drawNowPlaying();
}
pl.addEventListener('ended', () => { plPos = (plPos + 1) % Math.max(1, plOrder.length); if (plPos === 0 && S.config.shuffle) plReorder(false); plLoad(true); });
pl.addEventListener('play', drawNowPlaying); pl.addEventListener('pause', drawNowPlaying);

let sp = { state: 'closed' }, spPausedByUs = false, spTimer = null;
async function spPoll() {
  clearTimeout(spTimer);
  if (S.config.musicSource !== 'spotify') { sp = { state: 'closed' }; drawNowPlaying(); return; }
  sp = (await window.api.spotify('status')) || { state: 'unavailable' };
  drawNowPlaying();
  spTimer = setTimeout(spPoll, 2000);
}
async function spCmd(c) { await window.api.spotify(c); setTimeout(spPoll, 500); }

function bgMusicAllowed() {
  return modalOpen !== 'launching' && !ytOpen && (document.hasFocus() || S.config.musicInBackground);
}
// Called whenever the box music changes: background music steps aside while a box/game song plays.
function applyBackgroundMusic(hoverPlaying) {
  const src = S.config.musicSource || 'off';
  // song files
  if (src === 'files' && plList().length) {
    const sig = plList().join('|') + '|' + !!S.config.shuffle;
    if (sig !== plSig) { plReorder(true); if (!plOrder.includes(pl.dataset.path)) { pl.pause(); pl.removeAttribute('src'); delete pl.dataset.path; } }
    if (!hoverPlaying && bgMusicAllowed()) {
      if (!pl.getAttribute('src')) plLoad(true);
      else if (pl.paused && !pl.dataset.userPaused) { pl.volume = bgVol(); pl.play().catch(() => {}); }
    } else if (!pl.paused) pl.pause();
  } else if (!pl.paused) pl.pause();
  // Spotify app
  if (src === 'spotify') {
    if (hoverPlaying && sp.state === 'playing' && !spPausedByUs) { spPausedByUs = true; sp.state = 'paused'; clearTimeout(spTimer); spCmd('playpause'); }
    else if (!hoverPlaying && spPausedByUs) { spPausedByUs = false; if (sp.state === 'paused') { sp.state = 'playing'; clearTimeout(spTimer); spCmd('playpause'); } }
  }
  drawNowPlaying();
}
function musicToggle() {
  if (S.config.musicSource === 'spotify') { spPausedByUs = false; return spCmd('playpause'); }
  if (S.config.musicSource === 'files' && plList().length) {
    if (pl.paused) { delete pl.dataset.userPaused; if (!pl.getAttribute('src')) plLoad(true); else pl.play().catch(() => {}); }
    else { pl.dataset.userPaused = '1'; pl.pause(); }
  }
}
function musicNext(d = 1) {
  if (S.config.musicSource === 'spotify') return spCmd(d > 0 ? 'next' : 'prev');
  if (S.config.musicSource === 'files' && plOrder.length) {
    if (d < 0 && pl.currentTime > 4) { pl.currentTime = 0; return; }
    plPos = (plPos + d + plOrder.length) % plOrder.length; delete pl.dataset.userPaused; plLoad(true);
    toast('♫ ' + baseName(plOrder[plPos]));
  }
}
function drawNowPlaying() {
  const np = $('#np'); if (!np || !S.config) return;
  const src = S.config.musicSource || 'off';
  np.classList.toggle('spotify', src === 'spotify');
  let song = '', artist = '', show = false, playing = false;
  if (src === 'files' && plList().length) {
    show = true; playing = !pl.paused;
    song = pl.dataset.path ? baseName(pl.dataset.path) : 'Your playlist';
    artist = playing ? (S.config.shuffle ? 'Shuffle' : 'Playlist') + ` • ${plPos + 1} of ${plOrder.length}` : 'Paused';
    const i = song.indexOf(' - '); if (i > 0) { artist = song.slice(0, i) + (playing ? '' : ' • Paused'); song = song.slice(i + 3); }
  } else if (src === 'spotify') {
    show = true; playing = sp.state === 'playing';
    if (sp.state === 'playing') { song = sp.song; artist = sp.artist; }
    else if (sp.state === 'paused') { song = 'Spotify'; artist = spPausedByUs ? 'Paused for box music' : 'Paused'; }
    else if (sp.state === 'hidden') { song = 'Spotify'; artist = 'Running in the background'; }
    else if (sp.state === 'unavailable') { song = 'Spotify'; artist = 'Can\'t reach Spotify'; }
    else { song = 'Spotify'; artist = 'Not open: press ⏯ to open it'; }
  }
  np.classList.toggle('hidden', !show);
  $('#npSong').textContent = song; $('#npArtist').textContent = artist;
  $('#npPlay').innerHTML = playing ? '&#10074;&#10074;' : '&#9654;';
}

let spOstT = null, spOstFor = null;
function extraMusic(want) {
  if (typeof genMusicPlay !== 'function') return;
  const v = view(); const it = v && v.items[v.sel];
  const g = it && it.kind === 'game' ? it.game : null;
  const focused = document.hasFocus() && !modalOpen;
  // official soundtrack from Spotify (plays in your Spotify app)
  clearTimeout(spOstT);
  if (S.config.spotifyOst && g && !want && focused && spOstFor !== g.id) spOstT = setTimeout(async () => {
    spOstFor = g.id; const r = await window.api.feat('sp-play', g.id);
    if (r && r.reason === 'premium' && !extraMusic.warned) { extraMusic.warned = true; toast('Spotify only lets apps play music for Premium accounts', 4000); }
    else if (r && r.ok) toast('♫ ' + r.album, 2500);
  }, 1500);
  // official soundtrack from YouTube (plays through YouTube's own player, may show adverts)
  clearTimeout(extraMusic.yt);
  const ytWant = S.config.ytOst && g && !want && focused && !(S.config.spotifyOst && sp.state === 'playing') && pl.paused;
  if (ytWant) { if (extraMusic.ytFor !== g.id) extraMusic.yt = setTimeout(async () => { extraMusic.ytFor = g.id; const r = await window.api.feat('yt-music', g.id, (S.config.musicVolume ?? 0.6) * 0.8); if (r && r.ok) { genMusicStop(); } else extraMusic.ytFor = null; }, 1800); }
  else if (extraMusic.ytFor) { extraMusic.ytFor = null; window.api.feat('yt-music-stop'); }
  // royalty-free tune made by the launcher
  const ownMusic = want || (S.config.spotifyOst && sp.state === 'playing') || !pl.paused || (S.config.ytOst && extraMusic.ytFor && g && extraMusic.ytFor === g.id);
  if (S.config.musicGenerated && S.config.music && focused && !ownMusic && (g || (it && it.kind === 'cat'))) genMusicPlay(g ? g.id : it.key, g ? ((sysById[g.system] || {}).family || (['nes', 'snes', 'gb', 'gbc'].includes(g.system) ? 'retro' : '')) : '');
  else genMusicStop();
}
async function applyMusic() {
  const want = document.hasFocus() ? wantedMusic() : null;
  musicWanted = want;
  extraMusic(want);
  if (want === musicPath && (want == null || !audio.paused)) { applyBackgroundMusic(!!want); return; }
  const switchTo = async () => {
    if (musicWanted !== want) return;
    if (!want) { audio.pause(); musicPath = null; applyBackgroundMusic(false); return; }
    applyBackgroundMusic(true);
    if (want !== musicPath) {
      const url = await window.api.fileUrl(want);
      if (!url) { musicPath = null; return; }
      audio.src = url; musicPath = want;
    }
    audio.volume = 0;
    try { await audio.play(); } catch { return; }
    fadeTo(S.config.musicVolume ?? 0.6, 900);
  };
  if (!audio.paused && musicPath) fadeTo(0, 350, () => { audio.pause(); switchTo(); });
  else switchTo();
}
function stopMusic() { if (typeof genMusicStop === 'function') genMusicStop(); if (typeof extraMusic !== 'undefined' && extraMusic.ytFor) { extraMusic.ytFor = null; window.api.feat('yt-music-stop'); } musicWanted = null; if (!audio.paused) fadeTo(0, 300, () => audio.pause()); setTimeout(() => applyBackgroundMusic(false), 320); }
window.addEventListener('blur', () => { stopMusic(); });
window.addEventListener('focus', () => { scheduleMusic(); });

/* UI sounds */
let actx = null;
function soundFamily() {
  if (pack()) return pack().sound;
  try {
    const c = currentThemeItem(); const k = (c && (c.themeKey || c.key)) || '';
    if (k.startsWith('fam:')) return k.slice(4);
    if (k.startsWith('sys:')) { const s = sysById[k.slice(4)]; return s && s.family; }
  } catch {}
  return null;
}
function blip(freq = 660, dur = 0.05, vol = 0.05, raw) {
  if (!S.config || !S.config.sounds) return;
  if (!raw && typeof sndPlay === 'function' && ((S.config.soundPack && S.config.soundPack !== 'auto') || Object.keys(S.config.soundFiles || {}).length)) {
    return sndPlay(freq >= 860 ? 'launch' : freq >= 650 ? 'move' : freq >= 500 ? 'open' : freq >= 300 ? 'back' : 'error');
  }
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain();
    const fam = S.config.consoleSounds !== false ? soundFamily() : null;
    const t0 = actx.currentTime;
    let f0 = freq;
    if (fam === 'PlayStation') { o.type = 'triangle'; f0 = freq * 0.75; o.frequency.setValueAtTime(f0, t0); dur *= 1.6; }
    else if (fam === 'Nintendo') { o.type = 'square'; f0 = freq * 1.5; o.frequency.setValueAtTime(f0, t0); o.frequency.setValueAtTime(freq * 2, t0 + dur * 0.5); }
    else if (fam === 'Xbox') { o.type = 'sine'; f0 = freq * 0.9; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(freq * 1.35, t0 + dur); dur *= 1.4; }
    else { o.type = 'sine'; o.frequency.value = freq; }
    // every family at the same loudness: low notes get a boost, square waves are turned down
    g.gain.value = Math.min(0.2, (typeof sndLoud === 'function' ? sndLoud(o.type, Math.max(f0, 300), vol) : vol) * ((S.config.soundVolume ?? 0.8) / 0.8));
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(typeof sndOut === 'function' ? sndOut(actx) : actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}

/* =====================================================================
   Navigation & actions
   ===================================================================== */
function move(d) {
  const v = view(); const n = v.items.length; if (!n) return;
  const wrap = n >= 9;
  let s = v.sel + d;
  if (wrap) s = ((s % n) + n) % n; else s = Math.max(0, Math.min(n - 1, s));
  if (s === v.sel) return;
  v.sel = s; blip(700); render();
}
function select(i) { const v = view(); if (i === v.sel) return; v.sel = i; blip(700); render(); }
function clearShelf() { for (const el of cards.values()) el.remove(); cards.clear(); }
function pushView(nv) { clearShelf(); stack.push(nv); blip(520, .09, .06); render(true); }
function back() { if (typeof L !== 'undefined' && L.on) return layBack(); if (stack.length < 2) return; clearShelf(); stack.pop(); blip(420, .08, .05); render(true); }
async function activate() {
  const v = view(); const it = v.items[v.sel];
  if (!it) return;
  if (it.kind === 'cat') {
    if (it.col && !it.games.length) return toast('This collection is empty. Add games from any game\'s ⋯ menu → Add to collection', 3500);
    if (!it.consoles && !it.games.length) {
      const s = sysById[it.key.slice(4)];
      toast(s && !s.ext.length ? `${it.name} can't be emulated yet — add games in Settings → Shortcuts` : `No ${it.name} games yet — set up its emulator and games folder`, 3500);
      tab = s && !s.ext.length ? 'shortcuts' : 'consoles';
      return openSettings();
    }
    if (typeof L !== 'undefined' && L.on) return layOpenCat(it);
    return pushView(it.open());
  }
  const b = $('#playBtn'); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 150);
  blip(880, .12, .06);
  stopMusic();
  if (S.config.musicSource === 'spotify' && S.config.spotifyPauseOnLaunch && sp.state === 'playing') { spPausedByUs = false; spCmd('playpause'); }
  if (!pl.paused && !S.config.musicInBackground) pl.pause();
  if (!(await launchCountdown(it.game))) return;
  toast('Starting ' + it.game.name + '…');
  const r = await window.api.launch(it.game.id);
  if (r.ok && r.download) { toast('Opening the Xbox app so you can download ' + it.game.name, 4000); return; }
  if (!r.ok) toast(r.error || 'Could not start the game', 4000);
  else { it.game.lastPlayed = Date.now(); it.game.plays = (it.game.plays || 0) + 1; batteryToast(r); }
}

// A short countdown before a game starts, so a wrong pick can be cancelled with B / ○ / Esc (A / ✕ / Enter starts it straight away)
let launchPending = null;
function launchCountdown(g, verb = 'Starting') {
  const secs = S.config.launchDelay ?? 2;
  if (!secs) return Promise.resolve(true);
  return new Promise((resolve) => {
    const el = document.createElement('div'); el.id = 'launchCd';
    const k = (b) => (typeof padLbl === 'function' ? padLbl(b) : `<kbd class="lk">${b === 'a' ? 'Enter' : 'Esc'}</kbd>`);
    el.innerHTML = `<div class="lc-box"><div class="lc-ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"></circle><circle class="lc-p" cx="22" cy="22" r="19" style="animation-duration:${secs}s"></circle></svg><b id="lcN">${secs}</b></div><div class="lc-t"><small>${esc(verb)}</small><b>${esc(g.name)}</b><span>${k('b')} Cancel &nbsp; ${k('a')} Start now</span></div></div>`;
    document.body.appendChild(el);
    let left = secs; const iv = setInterval(() => { left--; const n = $('#lcN'); if (n) n.textContent = Math.max(0, left); if (left <= 0) done(true); }, 1000);
    function done(go) { if (!launchPending) return; launchPending = null; clearInterval(iv); el.classList.add('out'); setTimeout(() => el.remove(), 250); if (!go) { blip(420, .08, .05); toast('Cancelled'); } resolve(go); }
    launchPending = done;
    el.onclick = () => done(false);
  });
}

async function setGame(g, patch) {
  Object.assign(g, patch);
  for (const k of Object.keys(patch)) if (patch[k] == null || patch[k] === false) delete g[k];
  await window.api.setGame(g.id, patch);
}
function refreshCurrentCard() {
  if (typeof L !== 'undefined' && L.on) return layRefresh();
  const v = view(); const it = v.items[v.sel]; const el = it && cards.get(it.key);
  if (!el) return;
  if (it.kind === 'game') fillGameCard(el, it.game); else fillCatCard(el, it);
}
async function toggleFav() {
  const v = view(); const it = v.items[v.sel];
  if (!it || it.kind !== 'game') return;
  await setGame(it.game, { fav: !it.game.fav });
  toast(it.game.fav ? '★ Added to Favourites' : 'Removed from Favourites');
  refreshCurrentCard();
}
// Rebuild all views after data changes, keeping position where possible
function rebuild() {
  if (typeof L !== 'undefined' && L.on) return layRefresh();
  const path = stack.map((v) => ({ key: v.key, sel: v.items[v.sel] && v.items[v.sel].key }));
  const top = buildTop();
  const ns = [top];
  for (let i = 0; i < path.length; i++) {
    const cur = ns[ns.length - 1];
    const idx = cur.items.findIndex((x) => x.key === path[i].sel);
    cur.sel = idx >= 0 ? idx : Math.min(cur.sel, Math.max(0, cur.items.length - 1));
    const nextKey = path[i + 1] && path[i + 1].key;
    if (!nextKey) break;
    const it = cur.items.find((x) => x.kind === 'cat' && (x.key === nextKey || (x.consoles && x.consoles.some((c) => c.key === nextKey))));
    if (!it) break;
    const nv = it.open();
    if (nv.key !== nextKey) break;
    ns.push(nv);
  }
  stack = ns; clearShelf(); bgKey = null; render();
}

/* =====================================================================
   Modals
   ===================================================================== */
let modalNav = [], modalFocus = -1, modalClose = null;
function openModal(html, onClose) {
  $('#modalBox').innerHTML = html;
  $('#modalBox').classList.toggle('smodal', html.includes('id="sbody"'));
  $('#modal').classList.remove('hidden');
  modalOpen = true; modalClose = onClose || null;
  refreshModalNav();
}
const NAV_SEL = 'button, input, select, [data-nav]';
function navList(root) { return [...root.querySelectorAll(NAV_SEL)].filter((e) => !e.disabled && e.offsetParent !== null && !e.closest('.hidden')); }
function refreshModalNav(keep) {
  const cur = keep && modalNav[modalFocus];
  modalNav = navList($('#modalBox'));
  if (keep && modalFocus >= 0) {
    let i = cur ? modalNav.indexOf(cur) : -1;
    if (i < 0 && cur && cur.id) i = modalNav.findIndex((e) => e.id === cur.id);
    if (i < 0 && cur && cur.dataset) { const ks = Object.keys(cur.dataset); i = modalNav.findIndex((e) => ks.length && ks.every((k) => e.dataset[k] === cur.dataset[k])); }
    modalFocus = i >= 0 ? i : Math.min(modalFocus, modalNav.length - 1);
    if (padFocusShown && modalNav[modalFocus]) modalNav[modalFocus].classList.add('focus');
  } else modalFocus = -1;
}
let padFocusShown = false;
new MutationObserver(() => { if (modalOpen) { clearTimeout(refreshModalNav.t); refreshModalNav.t = setTimeout(() => refreshModalNav(true), 0); } }).observe($('#modalBox'), { childList: true, subtree: true });
function closeModal() { toolsLive(false); $('#modal').classList.add('hidden'); modalOpen = false; const f = modalClose; modalClose = null; f && f(); scheduleMusic(); }
function modalMove(d) {
  if (!modalNav.length) refreshModalNav();
  if (!modalNav.length) return;
  modalNav.forEach((e) => e.classList.remove('focus'));
  modalFocus = modalFocus < 0 ? 0 : (modalFocus + d + modalNav.length) % modalNav.length;
  const e = modalNav[modalFocus]; e.classList.add('focus'); padFocusShown = true; e.scrollIntoView({ block: 'nearest' });
}
function fire(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); }
// left/right on a slider or list changes it; anywhere else it moves like up/down
function modalSide(d) {
  const e = modalNav[modalFocus];
  if (e && e.type === 'range') { const st = +e.step || 1; e.value = Math.max(+e.min, Math.min(+e.max, +e.value + d * st)); fire(e, 'input'); fire(e, 'change'); return; }
  if (e && e.tagName === 'SELECT') { e.selectedIndex = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + d)); fire(e, 'change'); return; }
  modalMove(d);
}
function modalActivate() {
  const e = modalNav[modalFocus]; if (!e) return;
  if (e.tagName === 'INPUT' && e.type === 'text' && !e.readOnly) return openKeyboard(e);
  if (e.tagName === 'SELECT') { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; fire(e, 'change'); return; }
  if (e.type === 'range') return;
  e.click();
}
function modalFocusFirstBody() {
  const body = $('#modalBox .mbody'); const first = body && navList(body)[0];
  modalFocus = first ? modalNav.indexOf(first) - 1 : -1; modalMove(1);
}
function modalTab(d) {
  const tabs = [...$('#modalBox').querySelectorAll('.tab')]; if (!tabs.length) return;
  const i = tabs.findIndex((t) => t.classList.contains('on'));
  tabs[(i + d + tabs.length) % tabs.length].click();
  setTimeout(() => { refreshModalNav(); modalFocusFirstBody(); }, 30);
}
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

/* ----- controller-friendly file browser ----- */
let lastInput = 'kb';
const KIND_EXT = { layout: ['aerolayout'],
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif'], audio: ['mp3', 'ogg', 'wav', 'm4a', 'flac', 'opus', 'aac'], 'audio-multi': ['mp3', 'ogg', 'wav', 'm4a', 'flac', 'opus', 'aac'],
  media: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'], exe: ['exe', 'bat', 'cmd', 'lnk', 'url'],
};
function pickFile(kind, title) {
  if (lastInput !== 'pad') return window.api.pick(kind, title);
  return openPicker(kind, title || 'Choose');
}
let pk = null; // picker state
function openPicker(kind, title) {
  return new Promise((resolve) => {
    pk = { kind, title, resolve, dir: S.config.lastPickDir ? S.config.lastPickDir[kind] || null : null, sel: new Set(), nav: [], focus: 0 };
    $('#picker').classList.remove('hidden');
    pkLoad(pk.dir);
  });
}
async function pkLoad(dir, focusPath) {
  const r = await window.api.listDir(dir);
  if (!pk) return;
  if (r.error && dir) return pkLoad(null);
  pk.dir = r.dir; pk.parent = r.parent;
  const ext = KIND_EXT[pk.kind];
  pk.entries = r.entries.filter((e) => e.dir || !ext || pk.kind === 'folder' ? (pk.kind !== 'folder' || e.dir) : ext.includes(e.name.split('.').pop().toLowerCase()));
  pkDraw(focusPath);
}
function pkDraw(focusPath) {
  const multi = pk.kind === 'audio-multi', folder = pk.kind === 'folder';
  const icon = (e) => e.drive ? '💽' : e.place ? '⭐' : e.dir ? '📁' : /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(e.name) ? '🎬' : /\.(png|jpe?g|webp|gif|bmp)$/i.test(e.name) ? '🖼' : /\.(exe|bat|cmd|lnk|url)$/i.test(e.name) ? '🎮' : '♪';
  $('#pickerBox').innerHTML = `<div class="mhead"><h2>${esc(pk.title)}</h2></div>
    <div class="pkpath">${esc(pk.dir || 'Places & drives')}</div>
    <div class="pkbar">
      ${pk.dir ? '<button class="btn small grey" data-pk="up">⬆ Up a folder</button>' : ''}
      ${folder && pk.dir ? '<button class="btn small" data-pk="usedir">✓ Use this folder</button>' : ''}
      ${multi ? `<button class="btn small" data-pk="done" ${pk.sel.size ? '' : 'disabled'}>✓ Add ${pk.sel.size} song${pk.sel.size === 1 ? '' : 's'}</button>` : ''}
      ${multi && pk.dir ? '<button class="btn small orange" data-pk="all">Select all songs here</button>' : ''}
      <button class="btn small red" data-pk="cancel">✕ Cancel</button>
    </div>
    <div class="pklist">${pk.entries.length ? pk.entries.map((e, i) => `<button class="pkitem ${pk.sel.has(e.path) ? 'picked' : ''}" data-pi="${i}"><span class="pkic">${icon(e)}</span><span class="pkn">${esc(e.name)}</span>${pk.sel.has(e.path) ? '<span class="pkchk">✓</span>' : ''}</button>`).join('') : '<p class="muted" style="padding:10px">Nothing to pick in this folder.</p>'}</div>
    <div class="pkhint"><b>${padStyle === 'xbox' ? 'A' : '✕'}</b> Open / choose <b>${padStyle === 'xbox' ? 'B' : '○'}</b> Up a folder <b>${padStyle === 'xbox' ? 'Y' : '△'}</b> Done <b>☰</b> Cancel</div>`;
  $('#pickerBox').querySelectorAll('[data-pk]').forEach((b) => (b.onclick = () => pkAction(b.dataset.pk)));
  $('#pickerBox').querySelectorAll('[data-pi]').forEach((b) => (b.onclick = () => pkChoose(pk.entries[+b.dataset.pi])));
  pk.nav = navList($('#pickerBox'));
  let f = 0;
  if (focusPath) { const i = pk.entries.findIndex((e) => e.path === focusPath); if (i >= 0) f = pk.nav.indexOf($('#pickerBox').querySelector(`[data-pi="${i}"]`)); }
  else { const first = $('#pickerBox').querySelector('[data-pi]'); if (first) f = pk.nav.indexOf(first); }
  pkFocus(Math.max(0, f));
}
function pkFocus(i) {
  if (!pk || !pk.nav.length) return;
  pk.nav.forEach((e) => e.classList.remove('focus'));
  pk.focus = (i + pk.nav.length) % pk.nav.length;
  const e = pk.nav[pk.focus]; e.classList.add('focus'); e.scrollIntoView({ block: 'nearest' });
}
function pkRememberDir() { if (pk.dir) { S.config.lastPickDir = { ...(S.config.lastPickDir || {}), [pk.kind]: pk.dir }; window.api.saveConfig({ lastPickDir: S.config.lastPickDir }); } }
async function pkChoose(e) {
  if (!e) return;
  if (e.dir) return pkLoad(e.path);
  if (pk.kind === 'audio-multi') { pk.sel.has(e.path) ? pk.sel.delete(e.path) : pk.sel.add(e.path); const f = pk.focus; pkDraw(); pkFocus(f); return; }
  pkRememberDir();
  const url = await window.api.fileUrl(e.path);
  pkClose({ path: e.path, url });
}
function pkAction(a) {
  if (a === 'up') return pk.dir ? pkLoad(pk.parent, pk.dir) : null;
  if (a === 'cancel') return pkClose(null);
  if (a === 'usedir') { pkRememberDir(); return pkClose({ path: pk.dir, url: '' }); }
  if (a === 'all') { pk.entries.filter((e) => !e.dir).forEach((e) => pk.sel.add(e.path)); const f = pk.focus; pkDraw(); pkFocus(f); return; }
  if (a === 'done') { if (!pk.sel.size) return; pkRememberDir(); return pkClose({ paths: [...pk.sel] }); }
}
function pkClose(result) { const r = pk && pk.resolve; pk = null; $('#picker').classList.add('hidden'); r && r(result); }
function pkPad(btn) {
  if (btn === 'down' || btn === 'right') pkFocus(pk.focus + 1);
  else if (btn === 'up' || btn === 'left') pkFocus(pk.focus - 1);
  else if (btn === 'rb') pkFocus(pk.focus + 8);
  else if (btn === 'lb') pkFocus(pk.focus - 8);
  else if (btn === 'a') pk.nav[pk.focus] && pk.nav[pk.focus].click();
  else if (btn === 'b') pk.dir ? pkAction('up') : pkClose(null);
  else if (btn === 'y') pk.kind === 'audio-multi' ? pkAction('done') : pk.kind === 'folder' && pk.dir ? pkAction('usedir') : null;
  else if (btn === 'start') pkClose(null);
}

/* ----- on-screen keyboard for typing with a controller ----- */
let osk = null;
const OSK_ROWS = [['1','2','3','4','5','6','7','8','9','0','-'], ['q','w','e','r','t','y','u','i','o','p','\''], ['a','s','d','f','g','h','j','k','l',':','&'], ['z','x','c','v','b','n','m',',','.','/','\\'], ['⇧ Shift', 'Space', '⌫ Delete', '✓ Done']];
function openKeyboard(input) {
  osk = { input, value: input.value || '', r: 1, c: 0, shift: false };
  $('#osk').classList.remove('hidden');
  oskDraw();
}
function oskDraw() {
  const label = (k) => (k.length === 1 && osk.shift ? k.toUpperCase() : k);
  $('#oskBox').innerHTML = `<div class="mhead"><h2>Type</h2></div>
    <div class="oskval">${esc(osk.value)}<span class="caret"></span></div>
    <div class="oskrows">${OSK_ROWS.map((row, r) => `<div class="oskrow">${row.map((k, c) => `<button class="oskk ${k.length > 1 ? 'wide' : ''} ${r === osk.r && c === osk.c ? 'focus' : ''} ${k === '⇧ Shift' && osk.shift ? 'on' : ''}" data-r="${r}" data-c="${c}">${esc(label(k))}</button>`).join('')}</div>`).join('')}</div>
    <div class="pkhint"><b>${padStyle === 'xbox' ? 'A' : '✕'}</b> Type <b>${padStyle === 'xbox' ? 'X' : '□'}</b> Delete <b>${padStyle === 'xbox' ? 'Y' : '△'}</b> Space <b>${padStyle === 'xbox' ? 'B' : '○'}</b> Cancel <b>☰</b> Done</div>`;
  $('#oskBox').querySelectorAll('.oskk').forEach((b) => (b.onclick = () => { osk.r = +b.dataset.r; osk.c = +b.dataset.c; oskPress(); }));
}
function oskPress() {
  const k = OSK_ROWS[osk.r][osk.c];
  if (k === '⇧ Shift') osk.shift = !osk.shift;
  else if (k === 'Space') osk.value += ' ';
  else if (k === '⌫ Delete') osk.value = osk.value.slice(0, -1);
  else if (k === '✓ Done') return oskClose(true);
  else { osk.value += osk.shift ? k.toUpperCase() : k; }
  oskDraw();
}
function oskClose(save) {
  const o = osk; osk = null; $('#osk').classList.add('hidden');
  if (save && o) { o.input.value = o.value; fire(o.input, 'input'); fire(o.input, 'change'); }
}
function oskPad(btn) {
  const rows = OSK_ROWS;
  if (btn === 'left') osk.c = (osk.c - 1 + rows[osk.r].length) % rows[osk.r].length;
  else if (btn === 'right') osk.c = (osk.c + 1) % rows[osk.r].length;
  else if (btn === 'up' || btn === 'down') {
    const frac = (osk.c + .5) / rows[osk.r].length;
    osk.r = (osk.r + (btn === 'down' ? 1 : -1) + rows.length) % rows.length;
    osk.c = Math.min(rows[osk.r].length - 1, Math.floor(frac * rows[osk.r].length));
  }
  else if (btn === 'a') return oskPress();
  else if (btn === 'x') osk.value = osk.value.slice(0, -1);
  else if (btn === 'y') osk.value += ' ';
  else if (btn === 'b') return oskClose(false);
  else if (btn === 'start') return oskClose(true);
  else if (btn === 'lb') osk.shift = !osk.shift;
  oskDraw();
}

/* ----- Tools tab: GPU monitor, PC stats, junk cleaner, heavy apps ----- */
let toolsTimer = null, wattHist = [];
const fmtB = (b) => b >= 1e12 ? (b / 1e12).toFixed(1) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.round(b / 1e3) + ' KB';
function toolsLive(on) {
  clearTimeout(toolsTimer); toolsTimer = null;
  if (!on) return;
  const tick = async () => {
    if (!$('#gpuBox')) return;
    const [g, s] = await Promise.all([window.api.tools('gpu'), window.api.tools('sys')]);
    drawGpu(g); drawSys(s);
    if ($('#gpuBox')) toolsTimer = setTimeout(tick, 1000);
  };
  tick();
}
let lastGpuUse = null;
function drawGpu(g) {
  if (g && g.ok) lastGpuUse = g.usage;
  const box = $('#gpuBox'); if (!box) return;
  if (!g || !g.ok) { box.innerHTML = `<p class="muted">${esc((g && g.reason) || "Couldn't read the graphics card.")}</p>`; return; }
  if (g.watts != null) { wattHist.push(g.watts); if (wattHist.length > 60) wattHist.shift(); }
  const lim = g.limit || Math.max(...wattHist, 1);
  const pct = g.watts != null ? Math.min(100, (g.watts / lim) * 100) : 0;
  const mx = Math.max(lim, ...wattHist, 1);
  const pts = wattHist.map((w, i) => `${(i / 59) * 300},${60 - (w / mx) * 56}`).join(' ');
  const tile = (l, v) => `<div class="gt"><div class="gl">${l}</div><div class="gv">${v}</div></div>`;
  box.innerHTML = `<div class="gname">${esc(g.name)}</div>
    <div class="gwatt"><span class="gw">${g.watts != null ? g.watts.toFixed(0) : '–'}</span><span class="gu">W</span><span class="glim">${g.limit ? 'of ' + g.limit.toFixed(0) + ' W max' : ''}</span></div>
    <div class="gbar"><div style="width:${pct}%;background:${pct > 85 ? '#ff5a4f' : pct > 60 ? '#ffb02e' : '#4fd15a'}"></div></div>
    <svg class="gspark" viewBox="0 0 300 60" preserveAspectRatio="none"><polyline points="${pts}" /></svg>
    <div class="gtiles">${tile('Temperature', g.temp != null ? g.temp + '°C' : '–')}${tile('GPU usage', g.usage != null ? g.usage + '%' : '–')}${tile('Clock', g.clock != null ? g.clock + ' MHz' : '–')}${tile('Video memory', g.vramUsed != null ? (g.vramUsed / 1024).toFixed(1) + ' / ' + (g.vramTotal / 1024).toFixed(0) + ' GB' : '–')}${tile('Fan', g.fan != null ? g.fan + '%' : 'Laptop')}</div>`;
}
async function busyUI() {
  const r = await window.api.tools('busy');
  if (!$('#fuCpu')) return;
  const row = (a, unit) => `<div class="pi"><span>${esc(a.name)}</span><b>${a.pct}%</b><button data-kill="${esc(a.name)}">Close</button></div>`;
  $('#fuCpu').innerHTML = r && r.cpu.length ? r.cpu.map((a) => row(a)).join('') : '<p class="muted">Nothing busy in the background.</p>';
  $('#fuGpu').innerHTML = r && r.gpu.length ? r.gpu.map((a) => row(a)).join('') : '<p class="muted">Nothing using the GPU in the background.</p>';
  document.querySelectorAll('#fuCpu [data-kill], #fuGpu [data-kill]').forEach((x) => (x.onclick = async () => {
    if (!x.dataset.sure) { x.dataset.sure = '1'; x.textContent = 'Sure?'; return; }
    x.textContent = '…'; await window.api.tools('close-app', x.dataset.kill); toast('Closed ' + x.dataset.kill); busyUI();
  }));
  clearTimeout(busyUI.t); busyUI.t = setTimeout(() => { if ($('#fuCpu') && modalOpen && tab === 'tools') busyUI(); }, 6000);
}
async function freeUpUI() {
  const b = $('#fuGo'); b.disabled = true; b.textContent = 'Freeing up…';
  const r = await window.api.tools('free-up');
  if (!$('#fuGo')) return;
  b.disabled = false; b.textContent = '⚡ Free up now';
  if (!r || !r.ok) { $('#fuRes').textContent = "Couldn't free anything up."; return; }
  $('#fuRes').innerHTML = `<b>Done:</b> ${r.freed >= 50e6 ? fmtB(r.freed) + ' of memory freed, ' : ''}${r.trimmed} apps trimmed${r.lowered ? `, ${r.lowered} busy background app${r.lowered === 1 ? '' : 's'} turned down until you come back to the launcher` : ''}${(r.gpuPaused || []).length ? `, ${r.gpuPaused.join(' and ')} paused to free up your graphics card (it plays again when you come back here)` : ''}.`;
  toast(r.freed >= 50e6 ? `Freed ${fmtB(r.freed)} of memory${(r.gpuPaused || []).length ? ' and paused ' + r.gpuPaused.join(', ') : ''}` : 'Background apps trimmed');
  busyUI();
}
function drawSys(s) {
  const fs2 = $('#fuStats');
  if (fs2 && s) fs2.innerHTML = `<div><b>${fmtB(s.ramTotal - s.ramUsed)}</b><span>memory free</span></div><div><b>${s.cpu != null ? s.cpu + '%' : '…'}</b><span>CPU in use</span></div><div><b id="fuGpuPct">${lastGpuUse != null ? lastGpuUse + '%' : '…'}</b><span>GPU in use</span></div>`;
  const box = $('#sysBox'); if (!box || !s) return;
  const tile = (l, v, p) => `<div class="gt"><div class="gl">${l}</div><div class="gv">${v}</div>${p != null ? `<div class="gbar sm"><div style="width:${p}%;background:${p > 90 ? '#ff5a4f' : p > 70 ? '#ffb02e' : '#4fd15a'}"></div></div>` : ''}</div>`;
  box.innerHTML = tile('CPU', s.cpu != null ? s.cpu + '%' : '…', s.cpu) + tile('Memory', fmtB(s.ramUsed) + ' / ' + fmtB(s.ramTotal), Math.round((s.ramUsed / s.ramTotal) * 100))
    + s.disks.map((d) => tile('Drive ' + d.drive + ' free', fmtB(d.free), Math.round(((d.total - d.free) / d.total) * 100))).join('');
}
async function junkScanUI() {
  $('#junkSum').textContent = 'Scanning…';
  const r = await window.api.tools('junk-scan');
  if (!$('#junkSum')) return;
  if (!r) { $('#junkSum').textContent = "Couldn't scan"; return; }
  $('#junkSum').textContent = fmtB(r.total) + ' can be cleaned';
  $('#junkList').innerHTML = r.items.filter((i) => i.size).map((i) => `<div class="pi"><span>${esc(i.name)}</span><b>${fmtB(i.size)}</b></div>`).join('');
  const c = $('#junkClean'); c.classList.toggle('hidden', !r.total); c.textContent = 'Clean up ' + fmtB(r.total); c.dataset.sure = '';
}
async function junkCleanUI() {
  const c = $('#junkClean');
  if (!c.dataset.sure) { c.dataset.sure = '1'; c.textContent = 'Press again to clean'; return; }
  c.textContent = 'Cleaning…';
  const r = await window.api.tools('junk-clean');
  toast(r ? `Freed ${fmtB(r.freed)}` + (r.skipped ? ` (${r.skipped} files in use were left)` : '') : "Couldn't clean up");
  junkScanUI();
}
async function heavyUI() {
  const box = $('#heavyList'); box.innerHTML = '<p class="muted">Checking…</p>';
  const list = await window.api.tools('heavy');
  if (!$('#heavyList')) return;
  box.innerHTML = list && list.length ? list.map((a, i) => `<div class="pi"><span>${esc(a.name.replace(/\.exe$/i, ''))}${a.count > 1 ? ` <small>×${a.count}</small>` : ''}</span><b>${fmtB(a.mem)}</b><button data-kill="${esc(a.name)}">Close</button></div>`).join('') : '<p class="muted">Nothing heavy running.</p>';
  box.querySelectorAll('[data-kill]').forEach((x) => (x.onclick = async () => {
    if (!x.dataset.sure) { x.dataset.sure = '1'; x.textContent = 'Sure?'; return; }
    x.textContent = '…'; await window.api.tools('close-app', x.dataset.kill); toast('Closed ' + x.dataset.kill.replace(/\.exe$/i, '')); heavyUI();
  }));
}

/* ----- YouTube mode ----- */
let ytOpen = false;
function onYtState(s) {
  ytOpen = !!s.open;
  $('#ytbar').classList.toggle('hidden', !ytOpen);
  if (ytOpen) { stopMusic(); if (!pl.paused) pl.pause(); if (S.config.musicSource === 'spotify' && sp.state === 'playing') { spPausedByUs = true; spCmd('playpause'); } }
  else { if (spPausedByUs && S.config.musicSource === 'spotify') { spPausedByUs = false; spCmd('playpause'); } scheduleMusic(); }
}

/* ----- game info page ----- */
async function openInfo(g) {
  const cv = coverCache.get(g.id);
  const weekSecs = Object.entries(S.config.playLog || {}).filter(([d]) => d >= dayKeyJs(Date.now() - 6 * 864e5)).reduce((a, [, v]) => a + (v[g.id] || 0), 0);
  openModal(`<div class="info">
    <div class="ihero" id="iHero"></div>
    <button class="round ix" id="mx">✕</button>
    <div class="itop">
      <div class="icover">${cv ? `<img src="${cv.url}">` : `<div class="ph0">${esc(g.name)}</div>`}</div>
      <div class="ihead"><h2>${esc(g.name)}</h2><div class="imeta" id="iMeta">${esc(sysName(g.system))}</div>
        <div class="istats">
          <div><b>${playSecs(g) >= 60 ? fmtTime(playSecs(g)) : '–'}</b><span>played</span></div>
          <div><b>${weekSecs >= 60 ? fmtTime(weekSecs) : '–'}</b><span>this week</span></div>
          <div><b>${g.lastPlayed ? ago(g.lastPlayed) : 'never'}</b><span>last played</span></div>
          <div id="iRate" class="hidden"></div>
        </div>
        <div class="ibtns"><button class="btn" data-nav id="iPlay">▶ Play</button><button class="btn grey" data-nav id="iFav">${g.fav ? '★ Favourite' : '☆ Favourite'}</button>${g.resume ? `<button class="btn" data-nav id="iResume" style="background:linear-gradient(180deg,#36c1ff,#0a84d6)">⏯ Continue <small style="opacity:.85;font-weight:700">${esc(agoShort(g.resume.t))}</small></button>` : ''}<button class="btn grey hidden" data-nav id="iMods">🔧 Mods</button></div>
      </div>
    </div>
    <div class="mbody ibody"><div id="iExtra"></div><p class="iabout muted" id="iAbout">Loading info…</p><div class="ishots" id="iShots"></div><div id="iAch"></div></div>
  </div>`);
  $('#mx').onclick = closeModal;
  infoExtras(g);
  $('#iPlay').onclick = () => { closeModal(); activate(); };
  const ir = $('#iResume'); if (ir) ir.onclick = () => { closeModal(); resumeGame(g); };
  $('#iFav').onclick = async () => { await toggleFav(); $('#iFav').textContent = g.fav ? '★ Favourite' : '☆ Favourite'; };
  window.api.more('mods', g.id).then((acts) => {
    const b = $('#iMods'); if (!b || !acts || !acts.length) return;
    b.classList.remove('hidden'); refreshModalNav(true);
    b.onclick = () => openMods(g, acts);
  });
  const info = await window.api.extras('info', g.id);
  if (!$('#iAbout')) return;
  if (info) {
    if (info.hero) $('#iHero').style.backgroundImage = `url('${info.hero}')`;
    const meta = [sysName(g.system), info.year, (info.genres || []).join(', '), info.developer].filter(Boolean);
    $('#iMeta').textContent = meta.join(' • ');
    if (info.rating) { $('#iRate').classList.remove('hidden'); $('#iRate').innerHTML = `<b>${info.rating}</b><span>${esc(info.ratingName || 'rating')}</span>`; }
    $('#iAbout').textContent = info.about || 'No description found for this game.';
    $('#iAbout').classList.toggle('muted', !info.about);
    $('#iShots').innerHTML = (info.shots || []).map((s) => `<img src="${s}">`).join('');
    if (info.source) $('#iAbout').insertAdjacentHTML('afterend', `<p class="isrc">From ${esc(info.source)}${info.pcVersion ? ' (PC version)' : ''}</p>`);
  } else $('#iAbout').textContent = "Couldn't load info right now.";
  const raSys = ['nes', 'snes', 'n64', 'gb', 'gbc', 'gba', 'vb', 'ds', 'gamecube', 'wii', 'ps1', 'ps2', 'psp'];
  if (g.appid || raSys.includes(g.system)) {
    $('#iAch').innerHTML = '<div class="section-h">Achievements</div><p class="muted">Loading…</p>';
    const a = g.appid ? await window.api.extras('ach', g.appid) : await window.api.extras('ra', g.id);
    if (!$('#iAch')) return;
    if (!a || !a.ok) { $('#iAch').innerHTML = `<div class="section-h">Achievements</div><p class="muted">${esc((a && a.reason) || "Couldn't load achievements.")}</p>`; return; }
    const pct = Math.round((a.done / a.total) * 100);
    $('#iAch').innerHTML = `<div class="section-h">${a.ra ? 'RetroAchievements' : 'Achievements'} <small>${a.done} of ${a.total} • ${pct}%</small></div>
      <div class="gbar ach"><div style="width:${pct}%"></div></div>
      <div class="achs">${a.list.map((x) => `<div class="ach ${x.done ? 'done' : ''}" title="${esc(x.desc)}"><img src="${esc(x.icon)}"><div><b>${esc(x.name)}</b><span>${esc(x.desc || (x.done ? '' : 'Hidden'))}</span></div></div>`).join('')}</div>`;
  }
}
// Mods menu: mod managers, SMAPI, tModLoader, mod folders and the game's folder
function openMods(g, acts) {
  const ic = (a) => (a.kind === 'folder' ? '📁' : a.kind === 'url' ? '🎮' : '🔧');
  optsModal('Mods • ' + g.name, acts.map((a) => ({ ic: ic(a), t: a.label, sub: a.kind === 'folder' ? a.target : '', fn: async () => { const ok = await window.api.more('mod-run', { id: g.id, target: a.target }); if (!ok) toast("Couldn't open that"); } }))
    .concat([{ ic: '⚙', t: g.modTool ? 'Change my mod tool' : 'Add my own mod tool…', sub: fileName(g.modTool), fn: () => openGameSettings(g) }]));
}
function dayKeyJs(t) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

/* ----- Stats & Saves tabs ----- */
function statsHTML() {
  const log = S.config.playLog || {}, G = games();
  const byId = Object.fromEntries(G.map((g) => [g.id, g]));
  const days = [...Array(7)].map((_, i) => { const t = Date.now() - (6 - i) * 864e5; const k = dayKeyJs(t); return { k, label: new Date(t).toLocaleDateString('en-GB', { weekday: 'short' }), secs: Object.values(log[k] || {}).reduce((a, b) => a + b, 0) }; });
  const week = days.reduce((a, d) => a + d.secs, 0), mx = Math.max(3600, ...days.map((d) => d.secs));
  const weekGames = {}; for (const d of days) for (const [id, s] of Object.entries(log[d.k] || {})) weekGames[id] = (weekGames[id] || 0) + s;
  const topWeek = Object.entries(weekGames).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const allTime = G.filter((g) => playSecs(g) >= 60).sort((a, b) => playSecs(b) - playSecs(a)).slice(0, 8);
  const total = G.reduce((a, g) => a + playSecs(g), 0);
  const row = (name, secs, max, sub) => `<div class="srow"><span>${esc(name)}${sub ? ` <small>${esc(sub)}</small>` : ''}</span><div class="gbar sm"><div style="width:${Math.max(2, (secs / max) * 100)}%;background:#a46cff"></div></div><b>${fmtTime(secs)}</b></div>`;
  return `<div class="statcards"><div><b>${fmtTime(week)}</b><span>this week</span></div><div><b>${fmtTime(total)}</b><span>all time</span></div><div><b>${G.filter((g) => playSecs(g) >= 60).length}</b><span>games played</span></div></div>
    <div class="section-h">Last 7 days</div>
    <div class="bars">${days.map((d) => `<div class="bar"><div class="bfill" style="height:${(d.secs / mx) * 100}%"></div><b>${d.secs >= 60 ? fmtTime(d.secs) : ''}</b><span>${d.label}</span></div>`).join('')}</div>
    <div class="section-h">Top games this week</div>${topWeek.length ? topWeek.map(([id, s]) => row(byId[id] ? byId[id].name : 'Removed game', s, topWeek[0][1], byId[id] ? sysName(byId[id].system) : '')).join('') : '<p class="muted">Play something and it shows up here.</p>'}
    <div class="section-h">Most played of all time</div>${allTime.length ? allTime.map((g) => row(g.name, playSecs(g), playSecs(allTime[0]), sysName(g.system))).join('') : '<p class="muted">No playtime yet.</p>'}
    <div id="raRecent"></div>
    <p class="muted">Playtime is counted while each game is running. Steam games also include the hours Steam has recorded.</p>`;
}
let savesData = null;
async function loadSaves() { savesData = await window.api.extras('saves'); if (modalOpen && tab === 'saves') drawTab(); }
function savesHTML() {
  if (!savesData) { loadSaves(); return '<p class="muted">Looking for your saves…</p>'; }
  const d = savesData;
  const lastFor = (id) => d.backups.find((b) => b.source === id);
  return `<label class="toggle"><input type="checkbox" data-k="saveAuto" ${draft.saveAuto !== false ? 'checked' : ''}> Back up saves automatically (after you play, and every few hours when saves have changed)</label>
    <div class="toggle" style="flex-wrap:wrap">Backup folder <span class="muted" style="flex:1;min-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.dest)}</span><button class="btn small grey" id="svOpen">Open</button><button class="btn small grey" id="svDir">Change</button></div>
    <div class="toggle" id="svCloud" style="flex-wrap:wrap"><span class="muted">Looking for OneDrive and Google Drive…</span></div>
    <div class="toggle">Keep the last <select data-k="saveKeep">${[5, 10, 20, 50].map((n) => `<option value="${n}" ${(+draft.saveKeep || 10) === n ? 'selected' : ''}>${n}</option>`).join('')}</select> backups of each</div>
    <div class="section-h">Saves found <button class="btn small" id="svAll" style="float:right">Back up everything now</button></div>
    ${d.sources.length ? d.sources.map((s) => { const b = lastFor(s.id); return `<div class="row"><div class="lbl">${esc(s.name)}</div><div class="fields"><div class="muted">${b ? `Last backup ${ago(b.when)} • ${b.files} files • ${fmtB(b.bytes)}` : 'Not backed up yet'}</div><div style="display:flex;gap:6px"><button class="btn small" data-svb="${s.id}">Back up now</button></div></div></div>`; }).join('') : '<p class="muted">No emulator saves found yet. Once your emulators are set up and you\'ve saved in a game, they show up here.</p>'}
    <div class="section-h">Restore a backup</div>
    ${d.backups.length ? `<div class="plist">${d.backups.slice(0, 30).map((b, i) => `<div class="pi"><span>${esc(b.name)} <small>${new Date(b.when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} • ${b.files} files</small></span><button data-svr="${i}">Restore</button></div>`).join('')}</div>
    <p class="muted">Restoring puts that backup's saves back. Your current saves are backed up first, so nothing is lost. Close the emulator before restoring.</p>` : '<p class="muted">No backups yet.</p>'}
    <p class="muted">Steam and PC games keep their saves in Steam Cloud, so they don't need backing up here.</p>`;
}
function wireSaves(b) {
  window.api.feat('cloud-dirs').then((c) => {
    const e = $('#svCloud'); if (!e) return;
    const opts = (c || []).map((x, i) => `<button class="btn small" data-cloud="${i}">Back up to ${esc(x.name)}</button>`).join('');
    e.innerHTML = opts ? `Cloud backup ${opts}<span class="muted" style="flex-basis:100%">Your saves are copied into your ${(c || []).map((x) => x.name).join(' / ')} folder, which syncs them online. You can then continue on another PC.</span>` : '<span class="muted">Install OneDrive or Google Drive for desktop to back up saves online automatically.</span>';
    e.querySelectorAll('[data-cloud]').forEach((x) => (x.onclick = async () => { const dir = c[+x.dataset.cloud].path; draft.saveDir = dir; S.config.saveDir = dir; await window.api.saveConfig({ saveDir: dir }); toast('Saves will back up to ' + c[+x.dataset.cloud].name); savesData = null; drawTab(); }));
    refreshModalNav(true);
  });
  const o = $('#svOpen'); if (!o) return;
  o.onclick = () => window.api.extras('open-saves');
  $('#svDir').onclick = async () => { const f = await pickFile('folder', 'Choose where to keep save backups'); if (f && f.path) { draft.saveDir = f.path; S.config.saveDir = f.path; await window.api.saveConfig({ saveDir: f.path }); loadSaves(); } };
  $('#svAll').onclick = async () => { $('#svAll').textContent = 'Backing up…'; const r = await window.api.extras('backup'); const n = (r || []).filter((x) => x.files).length; toast(n ? `Backed up ${n} save folder${n === 1 ? '' : 's'}` : 'Nothing to back up'); loadSaves(); };
  b.querySelectorAll('[data-svb]').forEach((x) => (x.onclick = async () => { x.textContent = '…'; const r = await window.api.extras('backup', x.dataset.svb); toast(r && r[0] && r[0].files ? 'Backed up' : 'Nothing to back up'); loadSaves(); }));
  b.querySelectorAll('[data-svr]').forEach((x) => (x.onclick = async () => {
    if (!x.dataset.sure) { x.dataset.sure = '1'; x.textContent = 'Press again'; return; }
    const bk = savesData.backups[+x.dataset.svr]; x.textContent = '…';
    const r = await window.api.extras('restore', bk.folder); toast(`Restored ${r ? r.restored : 0} files`); loadSaves();
  }));
}

/* ----- phone remote settings ----- */
async function drawRemote(action) {
  const box = $('#remoteBox'); if (!box) return;
  const i = await window.api.extras('remote', action || 'info');
  if (!$('#remoteBox')) return;
  box.innerHTML = i.on
    ? `<div class="rqr">${i.qr ? `<img src="${i.qr}">` : ''}</div><div class="rinfo"><b>Scan with your phone's camera</b>
        <span>or open <u>${esc(i.url)}</u> on your phone</span><div class="rpin">Code <b>${esc(i.pin)}</b></div>
        <p class="muted">Your phone needs to be on the same Wi-Fi as this laptop. The first time, Windows may ask to allow Aero Launcher on your network: choose Private networks.</p>
        <div style="display:flex;gap:8px"><button class="btn small grey" id="rNew">New code</button><button class="btn small red" id="rOff">Turn off</button></div></div>`
    : `<div class="rinfo"><b>Control Aero Launcher from your phone</b><span>Browse your games with their covers, start one on your laptop, or use your phone as a D-pad. Only phones with the code can connect.</span>
        <div><button class="btn small" id="rOn">Turn on phone remote</button></div></div>`;
  const on = $('#rOn'); if (on) on.onclick = () => drawRemote('on');
  const off = $('#rOff'); if (off) off.onclick = () => drawRemote('off');
  const nw = $('#rNew'); if (nw) nw.onclick = () => drawRemote('newpin');
}

/* ----- per-game settings ----- */
function openGameSettings(g) {
  const s = sysById[g.system] || {};
  const rom = g.source === 'rom';
  const st = { emu: g.emuOverride || '', args: g.launchArgs || '', mod: g.modTool || '', pad: g.padProfile || '', scr: g.screenMode ? `${g.screenMode.w}x${g.screenMode.h}@${g.screenMode.hz}` : '' };
  const argsOk = rom || g.source === 'steam';
  const draw = () => openModal(`<div class="mhead"><h2>${esc(g.name)}</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody">
      <p class="muted" style="margin-top:0">These settings are only for this game and are remembered every time you play it.</p>
      ${rom ? `<div class="row"><div class="lbl">Emulator</div><div class="fields"><div class="field"><input type="text" id="gsEmu" readonly value="${esc(st.emu)}" placeholder="Same as the other ${esc(s.name || '')} games: ${esc(fileName(s.emulator) || 'not set')}"><button class="btn small grey" id="gsBrowse">Choose</button>${st.emu ? '<button class="btn small grey" id="gsEmuReset">Use default</button>' : ''}</div></div></div>` : ''}
      ${argsOk ? `<div class="row"><div class="lbl">Launch options</div><div class="fields"><div class="field"><input type="text" id="gsArgs" value="${esc(st.args)}" placeholder="${rom ? esc(s.args || '"{rom}"') : 'e.g. -fullscreen -dx12'}">${st.args ? '<button class="btn small grey" id="gsArgsReset">Use default</button>' : ''}</div>
        <div class="muted">${rom ? 'Use {rom} for the game file. Handy for things like a different graphics setting or controller profile for just this game.' : 'Sent to Steam when this game starts (the same as Steam’s own launch options).'}</div></div></div>` : ''}
      <div class="row" id="gsScrRow" style="display:none"><div class="lbl">Screen mode</div><div class="fields"><div class="field"><select id="gsScr"><option value="">Normal (no change)</option></select></div>
        <div class="muted">Switches your screen to this while the game runs (e.g. 120 Hz for racing games, a lower resolution for heavy games), then back when you return.</div></div></div>
      <div class="row" id="gsPadRow" style="display:none"><div class="lbl">Controller profile</div><div class="fields"><div class="field"><select id="gsPad"><option value="">Normal (no change)</option></select></div>
        <div class="muted">DS4Windows switches to this profile while the game runs, then back when you return to Aero Launcher. Works with PlayStation, Switch Pro and other DS4Windows controllers. Turn this off in Settings → Tools.</div></div></div>
      <div class="row"><div class="lbl">Cover</div><div class="fields"><div class="field"><select id="gsFit">${[['auto', 'Fit automatically'], ['fill', 'Fill the case (may crop the edges)'], ['fit', 'Show the whole cover']].map(([v, t]) => `<option value="${v}" ${(g.coverFit || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="muted">How this game's cover sits in its case. To use a different picture, choose ⋯ → Change cover image.</div></div></div>
      <div class="row"><div class="lbl">Mod tool</div><div class="fields"><div class="field"><input type="text" id="gsMod" readonly value="${esc(st.mod)}" placeholder="Optional: a mod manager or mod loader for this game"><button class="btn small grey" id="gsModPick">Choose</button>${st.mod ? '<button class="btn small grey" id="gsModRm">Remove</button>' : ''}</div>
        <div class="muted">Shows up in this game's 🔧 Mods menu (game info page or ⋯ menu).</div></div></div>
    </div>
    <div class="mfoot"><button class="btn grey" id="gsCancel">Cancel</button><button class="btn" id="gsSave">Save</button></div>`);
  draw();
  const wire = () => {
    $('#mx').onclick = closeModal; $('#gsCancel').onclick = closeModal;
    const keepArgs = () => { const a = $('#gsArgs'); if (a) st.args = a.value; const fz = $('#gsFit'); if (fz) st.fit = fz.value; const p = $('#gsPad'); if (p && $('#gsPadRow').style.display !== 'none') st.pad = p.value; const sc = $('#gsScr'); if (sc && $('#gsScrRow').style.display !== 'none') st.scr = sc.value; };
    window.api.more('display-modes').then((d) => {
      const row = $('#gsScrRow'), sel = $('#gsScr'); if (!row || !d || !d.ok || !d.modes.length) return;
      const cur = d.current ? `${d.current.w}x${d.current.h}@${d.current.hz}` : '';
      sel.innerHTML = '<option value="">Normal (no change)</option>' + d.modes.map((m) => { const k = `${m.w}x${m.h}@${m.hz}`; return `<option value="${k}" ${st.scr === k ? 'selected' : ''}>${m.w} × ${m.h} • ${m.hz} Hz${k === cur ? ' (now)' : ''}</option>`; }).join('');
      row.style.display = ''; refreshModalNav(true);
    });
    if (S.config.padProfiles !== false) window.api.more('ds4').then((d) => {
      const row = $('#gsPadRow'), sel = $('#gsPad'); if (!row || !d || !d.found || !d.profiles.length) return;
      sel.innerHTML = '<option value="">Normal (no change)</option>' + d.profiles.map((p) => `<option ${st.pad === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
      row.style.display = ''; refreshModalNav(true);
    });
    const br = $('#gsBrowse'); if (br) br.onclick = async () => { const f = await pickFile('exe', 'Choose an emulator for ' + g.name); if (f) { st.emu = f.path; keepArgs(); draw(); wire(); } };
    const er = $('#gsEmuReset'); if (er) er.onclick = () => { st.emu = ''; keepArgs(); draw(); wire(); };
    const ar = $('#gsArgsReset'); if (ar) ar.onclick = () => { st.args = ''; draw(); wire(); };
    const mp = $('#gsModPick'); if (mp) mp.onclick = async () => { const f = await pickFile('exe', 'Choose a mod tool for ' + g.name); if (f) { st.mod = f.path; keepArgs(); draw(); wire(); } };
    const mr = $('#gsModRm'); if (mr) mr.onclick = () => { st.mod = ''; keepArgs(); draw(); wire(); };
    $('#gsSave').onclick = async () => { keepArgs(); await setGame(g, { coverFit: st.fit && st.fit !== 'auto' ? st.fit : null, emuOverride: st.emu || null, launchArgs: argsOk ? (st.args.trim() || null) : (g.launchArgs || null), modTool: st.mod || null, padProfile: st.pad || null, screenMode: (() => { const m = String(st.scr || '').match(/^(\d+)x(\d+)@(\d+)$/); return m ? { w: +m[1], h: +m[2], hz: +m[3] } : null; })() }); closeModal(); toast('Saved settings for ' + g.name); };
  };
  wire();
}

/* ----- Quick resume, collections, wake, controller profiles ----- */
function agoShort(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : ago(t); }
function batteryToast(r) { if (r && r.battery) toast("🔌 You're on battery, so your graphics card runs much slower. Plug in for full speed.", 5000); }
// a warning that also shows on top of a game, so it isn't hidden when a game is open
function warnOnTop(title, sub) { toast(title + (sub ? ': ' + sub : ''), 5000); if (!document.hasFocus()) window.api.feat('popup', { kind: 'warn', title, sub }); }
// A game closed within 30 seconds of starting
function onCrashed(d) {
  const g = S.library.find((x) => x.id === d.id); if (!g) return;
  wakeUp();
  const opts = [
    { ic: '↻', t: 'Try again', fn: async () => { const r = await window.api.launch(g.id); if (!r.ok) toast(r.error || 'Could not start it', 4000); } },
    ...(d.custom ? [{ ic: '🛡', t: 'Try again with normal settings', sub: 'without this game\'s launch options, controller profile and screen mode', fn: async () => { const r = await window.api.launch(g.id, { safe: true }); if (!r.ok) toast(r.error || 'Could not start it', 4000); } }] : []),
    ...(d.log ? [{ ic: '📄', t: "Show the emulator's log file", sub: 'the error is usually near the end', fn: () => window.api.more('open-log', d.log) }] : []),
    { ic: '🔧', t: 'Game settings', fn: () => openGameSettings(g) },
  ];
  optsModal(d.name + ' closed straight away', opts);
  const h = document.querySelector('#modalBox .mbody');
  if (h) h.insertAdjacentHTML('afterbegin', `<p class="muted" style="margin:0 0 10px">It stopped within 30 seconds, so it may have crashed. ${g.source === 'rom' ? 'Common causes: a missing BIOS/firmware/keys, a damaged game file, or an emulator setting.' : 'Common causes: a missing update, a mod that needs updating, or the game needing to finish installing.'}</p>`);
}
// Online play (Dolphin NetPlay). Both players need the same Dolphin version and the same game file.
function openNetplay(g) {
  const name = S.config.netplayName || '';
  openModal(`<div class="mhead"><h2>Play online • ${esc(g.name)}</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody">
      <div class="field"><span>Your name</span><input type="text" id="npName" maxlength="30" value="${esc(name)}" placeholder="Shown to your friends"></div>
      <div class="npgrid">
        <div class="npc"><b>🏠 Host a game</b><span>Dolphin opens. Right-click <b>${esc(g.name)}</b> → <b>Host with NetPlay</b>, then send your friend the code it shows. Press Start when everyone's in.</span><button class="btn" data-nav id="npHost">Open Dolphin to host</button></div>
        <div class="npc"><b>🔗 Join a friend</b><span>Type the code they sent. Dolphin opens with it filled in: <b>Tools → Start NetPlay → Connect</b>.</span><div class="field" style="margin:0"><input type="text" id="npCode" maxlength="40" placeholder="Code from your friend"></div><button class="btn" data-nav id="npJoin">Open Dolphin to join</button></div>
      </div>
      <p class="muted">Both of you need the same Dolphin version and the same copy of the game. Your phone or tablet can join too: Dolphin for Android has NetPlay and plays with PC.</p>
    </div>`);
  $('#mx').onclick = closeModal;
  const go = async (mode) => { const r = await window.api.more('netplay', { id: g.id, mode, code: ($('#npCode') || {}).value, name: $('#npName').value }); if (r && r.ok) { S.config.netplayName = $('#npName').value; closeModal(); toast(mode === 'host' ? 'Dolphin is open: right-click the game → Host with NetPlay' : 'Dolphin is open: Tools → Start NetPlay → Connect', 5000); } else toast((r && r.error) || "Couldn't open Dolphin", 4000); };
  $('#npHost').onclick = () => go('host'); $('#npJoin').onclick = () => go('join');
  refreshModalNav(); modalFocusFirstBody();
}
async function resumeGame(g) {
  blip(880, .12, .06); stopMusic();
  if (!pl.paused && !S.config.musicInBackground) pl.pause();
  if (!(await launchCountdown(g, 'Continuing'))) return;
  toast('Continuing ' + g.name + '…');
  const r = await window.api.launch(g.id, { resume: true });
  if (!r.ok) toast(r.error || 'Could not start the game', 4000); else { g.lastPlayed = Date.now(); batteryToast(r); }
}
const colsOf = (g) => (S.config.collections || []).filter((c) => (c.games || []).includes(g.id)).map((c) => c.name);
async function saveCollections() { await window.api.saveConfig({ collections: S.config.collections }); rebuild(); }
async function setInCollection(cid, g, on) {
  const c = (S.config.collections || []).find((x) => x.id === cid); if (!c) return;
  c.games = (c.games || []).filter((id) => id !== g.id).concat(on ? [g.id] : []);
  await saveCollections(); toast(on ? `Added to ${c.name}` : `Removed from ${c.name}`);
}
function namePrompt(title, val, fn) {
  openModal(`<div class="mhead"><h2>${esc(title)}</h2><button class="round" id="mx">✕</button></div><div class="mbody"><div class="field"><span>Name</span><input type="text" id="npIn" maxlength="40" value="${esc(val)}" placeholder="e.g. Train games, Co-op with friends"></div><p class="muted">Controller: press ✕ / A on the box to type.</p></div><div class="mfoot"><button class="btn grey" data-nav id="npNo">Cancel</button><button class="btn" data-nav id="npOk">Save</button></div>`);
  $('#mx').onclick = closeModal; $('#npNo').onclick = closeModal;
  const ok = async () => { const n = $('#npIn').value.trim(); if (!n) return toast('Type a name first'); closeModal(); await fn(n); };
  $('#npOk').onclick = ok; $('#npIn').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  refreshModalNav(); setTimeout(() => { if (lastInput !== 'pad') $('#npIn').focus(); }, 30);
}
function openAddToCollection(g) {
  const list = S.config.collections || [];
  optsModal('Add ' + g.name + ' to…', list.map((c) => { const on = (c.games || []).includes(g.id); return { ic: on ? '✓' : '＋', t: c.name, sub: on ? 'in this collection, press to remove' : (c.games || []).length + ' games', fn: () => setInCollection(c.id, g, !on) }; })
    .concat([{ ic: '✚', t: 'New collection…', fn: () => namePrompt('New collection', '', async (n) => { const c = { id: Date.now().toString(36), name: n, games: [g.id] }; S.config.collections = [...list, c]; await saveCollections(); toast(`Made ${n} with ${g.name} in it`); }) }]));
}
async function drawWake() {
  const box = $('#wakeBox'); if (!box) return;
  const w = await window.api.more('wake-info');
  if (!$('#wakeBox') || !w) return;
  const st = w.status || {}, netOn = (st.net || []).length > 0, padOn = (st.pads || []).length > 0;
  box.innerHTML = `<div class="wakegrid">
    <div class="wk"><b>📱 From my phone or tablet</b><span>${netOn ? '✓ On' : 'Off'} • Open the Aero Launcher app, PC tab → <b>⏻ Wake my laptop</b>.${w.net ? ` Laptop address ${esc(w.net.mac)} on ${esc(w.net.adapter)}.` : ''}</span><button class="btn small ${netOn ? 'grey' : ''}" data-wake="net" data-on="${netOn ? 0 : 1}">${netOn ? 'Turn off' : 'Turn on'}</button></div>
    <div class="wk"><b>🎮 With my controller</b><span>${padOn ? '✓ On: ' + esc(st.pads.join(', ')) : 'Off'} • Press a button to wake it, like a console. Works with the controller plugged in or on its USB dongle (Bluetooth controllers usually can't wake a laptop).</span><button class="btn small ${padOn ? 'grey' : ''}" data-wake="pad" data-on="${padOn ? 0 : 1}">${padOn ? 'Turn off' : 'Turn on'}</button></div></div>
    <p class="muted" style="margin:6px 0 0">Works when the laptop is <b>asleep</b> (lid closed or Sleep), not shut down. Windows asks “Do you want to allow changes?” once when you turn these on or off: press Yes. Connect the controller first before turning on controller waking.</p>`;
  refreshModalNav(true);
  box.querySelectorAll('[data-wake]').forEach((b) => (b.onclick = async () => {
    b.disabled = true; b.textContent = 'Press Yes on the Windows prompt…';
    const on = b.dataset.on === '1';
    const r = await window.api.more('wake-set', b.dataset.wake === 'net' ? { net: on } : { pad: on });
    if (!r || !r.ok) toast((r && r.error) || "Couldn't change it", 4000);
    else if (b.dataset.wake === 'pad' && on && !(r.pads || []).length) toast('No controller found. Plug in or connect your controller, then try again', 4500);
    else toast(on ? 'Turned on' : 'Turned off');
    drawWake();
  }));
}
async function drawDs4() {
  const box = $('#ds4Box'); if (!box) return;
  const d = await window.api.more('ds4');
  if (!$('#ds4Box')) return;
  box.innerHTML = d && d.found
    ? `<div style="display:flex;flex-direction:column;gap:6px;width:100%"><div>DS4Windows found • ${d.profiles.length} profile${d.profiles.length === 1 ? '' : 's'}</div><div style="display:flex;gap:8px;align-items:center">Back in Aero Launcher use <select data-k="ds4Default"><option value="">${esc(d.current || 'its normal profile')}</option>${d.profiles.map((p) => `<option ${draft.ds4Default === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div><span class="muted">DS4Windows needs to be running. Xbox controllers and your 8BitDo in Xbox mode use each game's own settings instead.</span></div>`
    : `<span class="muted">DS4Windows wasn't found. Extract it (it's in Downloads → Installers and Apps) and run it once, then come back here.</span>`;
  box.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('change', () => setDraft(inp.dataset.k, inp.value)));
  refreshModalNav(true);
}

/* ----- PC game folders, Eden, Storage & emulator updates ----- */
const pcf = () => (Array.isArray(draft.pcFolders) ? draft.pcFolders : (S.pcFoldersNow || []));
function emuUpdateCount() { const l = (S.config.emuUpdates || {}).list || []; return l.filter((x) => x.update).length; }
function drawUpdateDot() { $('#settingsBtn').classList.toggle('hasdot', S.config.emuUpdateCheck !== false && emuUpdateCount() > 0); }
async function drawEden() {
  const box = $('#edenBox'); if (!box) return;
  const e = await window.api.more('eden-find');
  if (!$('#edenBox') || !e) return;
  if (e.current) { box.innerHTML = ''; return; }
  box.innerHTML = e.zip
    ? `<div class="freeup"><div class="fuhead"><div><b>Set up Eden for the Switch box</b><span>Found ${esc(fileName(e.zip))} in your Downloads. Aero Launcher unzips it to ${esc(e.dest)}\\Eden, links it to the Switch box and makes a “Switch Games” folder for your .nsp / .xci games. Updates and DLC files are kept out of your games list.</span></div><button class="btn" id="edenGo">Set up Eden</button></div><p class="muted" style="margin:6px 0 0">Eden asks for your Switch's keys and firmware the first time it opens (use the ones from your own Switch).</p></div>`
    : '';
  const go = $('#edenGo'); if (go) { refreshModalNav(true); go.onclick = async () => {
    go.disabled = true; go.textContent = 'Setting up…';
    const r = await window.api.more('eden-setup');
    if (!r || !r.ok) { go.disabled = false; go.textContent = 'Try again'; toast("Couldn't set up Eden" + (r && r.error ? ': ' + r.error : '')); return; }
    if (r.state) { S = { ...S, ...r.state }; draft.systems = JSON.parse(JSON.stringify(S.config.systems)); sysById = Object.fromEntries(S.systems.map((s) => [s.id, s])); rebuild(); }
    toast('Eden is ready. Put Switch games in ' + r.games); drawTab();
  }; }
}
let storageData = null;
function storageHTML() {
  const d = storageData;
  const ups = (S.config.emuUpdates || {}).list || [];
  let h = `<div class="section-h">Drives</div>`;
  if (!d) { loadStorage(); h += '<p class="muted">Checking your drives…</p>'; }
  else {
    h += `<div class="drives">${(d.disks || []).map((k) => { const used = k.total - k.free, pct = k.total ? Math.round(used / k.total * 100) : 0; return `<div class="drive"><div class="dtop"><b>${esc(k.drive)}</b><span>${fmtB(k.free)} free of ${fmtB(k.total)}</span></div><div class="gbar sm"><div style="width:${pct}%;background:${pct > 90 ? '#e5484d' : pct > 75 ? '#f5a524' : '#3dbb5b'}"></div></div></div>`; }).join('')}</div>`;
    const lo = d.leftovers || [];
    const tot = lo.reduce((a, x) => a + x.size, 0);
    h += `<div class="section-h">Leftovers ${lo.length ? `<small>${fmtB(tot)} you could free</small>` : ''}</div>
      <p class="muted" style="margin-top:0">Setup files and torrents for games you've already installed, and downloads that stopped weeks ago. Nothing is deleted without you pressing Clean up, and it goes to the Recycle Bin. Games, saves, mods and videos are never listed.</p>
      <div class="plist lo">${lo.length ? lo.map((x, i) => `<div class="pi"><span>${x.dir ? '📁' : '📄'} ${esc(x.name)}<small>${esc(x.kind)} • ${fmtB(x.size)}</small></span><button data-lshow="${i}" title="Show in folder">Show</button><button data-lkeep="${i}" title="Never suggest this">Keep</button><button data-ldel="${i}" class="del">Clean up</button></div>`).join('') : '<p class="muted">✓ No leftovers found.</p>'}</div>
      <div style="display:flex;gap:8px"><button class="btn small grey" id="loRef">Check again</button></div>`;
  }
  h += `<div class="section-h">Emulator updates</div>
    <div class="plist lo">${ups.length ? ups.map((u, i) => `<div class="pi"><span>${u.update ? '<i class="tdot"></i> ' : ''}${esc(u.name)}<small>${u.update ? `Update ready: ${esc(u.latest)} (you have ${esc(u.current)})` : `Up to date${u.current && u.current !== '?' ? ' • ' + esc(u.current) : ''}`}</small></span>${u.update ? `<button data-upg="${i}" class="del">Get update</button>` : ''}</div>`).join('') : '<p class="muted">Not checked yet.</p>'}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn small grey" id="upChk">Check now</button><span class="muted">${S.config.emuUpdates && S.config.emuUpdates.t ? 'Last checked ' + ago(S.config.emuUpdates.t) : ''}</span></div>
    <label class="toggle"><input type="checkbox" data-k="emuUpdateCheck" ${draft.emuUpdateCheck !== false ? 'checked' : ''}> Check for emulator updates once a day (Dolphin, RPCS3, Eden, PCSX2, PPSSPP and more). Updates are never installed for you: "Get update" opens the emulator's download page.</label>`;
  return h;
}
async function loadStorage() { const r = await window.api.more('storage'); storageData = r || { disks: [], leftovers: [] }; if (modalOpen && tab === 'storage') { drawTab(); refreshModalNav(true); } }
function confirmModal(title, text, yes, fn, onCancel) {
  openModal(`<div class="mhead"><h2>${esc(title)}</h2><button class="round" id="mx">✕</button></div><div class="mbody"><p>${text}</p></div><div class="mfoot"><button class="btn grey" data-nav id="cNo">Cancel</button><button class="btn red" data-nav id="cYes">${esc(yes)}</button></div>`, null);
  const cancel = () => { closeModal(); onCancel && onCancel(); };
  $('#mx').onclick = cancel; $('#cNo').onclick = cancel;
  $('#cYes').onclick = async () => { closeModal(); await fn(); };
  refreshModalNav(); modalMove(1);
}
function wireStorage(b) {
  const lo = (storageData && storageData.leftovers) || [];
  const back = () => { tab = 'storage'; openSettings(); };
  b.querySelectorAll('[data-ldel]').forEach((x) => (x.onclick = () => {
    const it = lo[+x.dataset.ldel];
    confirmModal('Clean up?', `<b>${esc(it.name)}</b><br>${esc(it.kind)} • ${fmtB(it.size)}<br><br>This goes to the Recycle Bin. Very big folders can't fit in the Recycle Bin, so Windows may ask to delete them for good.`, 'Clean up', async () => {
      const r = await window.api.more('leftover-delete', it.path);
      toast(r && r.ok ? `Freed ${fmtB(r.size)}` : "Couldn't remove it" + (r && r.error ? ': ' + r.error : ''));
      storageData = null; back();
    }, back);
  }));
  b.querySelectorAll('[data-lkeep]').forEach((x) => (x.onclick = async () => { await window.api.more('leftover-keep', lo[+x.dataset.lkeep].path); storageData.leftovers.splice(+x.dataset.lkeep, 1); toast("Won't suggest that again"); drawTab(); }));
  b.querySelectorAll('[data-lshow]').forEach((x) => (x.onclick = () => window.api.more('leftover-show', lo[+x.dataset.lshow].path)));
  const lr = $('#loRef'); if (lr) lr.onclick = () => { storageData = null; drawTab(); };
  const ups = (S.config.emuUpdates || {}).list || [];
  b.querySelectorAll('[data-upg]').forEach((x) => (x.onclick = () => window.api.more('open-page', ups[+x.dataset.upg].page)));
  const uc = $('#upChk'); if (uc) uc.onclick = async () => { uc.disabled = true; uc.textContent = 'Checking…'; const l = await window.api.more('emu-updates', true); S.config.emuUpdates = { t: Date.now(), list: l || [] }; drawUpdateDot(); drawTab(); };
}

/* ----- Steam friends ----- */
let friendsData = null, friendsT = 0;
async function loadFriends(force) { if (!force && friendsData && Date.now() - friendsT < 60e3) return; friendsData = { loading: true }; friendsData = await window.api.extras('friends'); friendsT = Date.now(); if (modalOpen && tab === 'friends') drawTab(); }
function friendsHTML() {
  if (!friendsData) { loadFriends(); return '<p class="muted">Loading your Steam friends…</p>'; }
  if (friendsData.loading) return '<p class="muted">Loading your Steam friends…</p>';
  const d = friendsData;
  let h = '';
  if (!d.ok) h += `<p class="muted">${esc(d.reason || "Couldn't load friends.")}</p>`;
  else {
    const on = d.people.filter((p) => p.state !== 'Offline'), off = d.people.filter((p) => p.state === 'Offline');
    const card = (p) => `<div class="friend ${p.state === 'In-game' ? 'ingame' : p.state === 'Offline' ? 'off' : 'on'}">${p.avatar ? `<img src="${esc(p.avatar)}">` : '<div class="fav0"></div>'}<div><b>${esc(p.name)}</b><span>${p.state === 'In-game' ? '🎮 ' + esc(p.game || 'In-game') : esc(p.state)}</span></div></div>`;
    h += `<div class="section-h">Online <small>${on.length}</small> <button class="btn small grey" id="frRef" style="float:right">Refresh</button></div><div class="friends">${on.map(card).join('') || '<p class="muted">Nobody online right now.</p>'}</div>
      <div class="section-h">Offline <small>${off.length}</small></div><div class="friends">${off.slice(0, 60).map(card).join('')}</div>`;
  }
  h += `<div class="section-h">Steam Web API key (optional)</div>
    <p class="muted" style="margin-top:0">Friends load from your public Steam profile. If your friends list is private, get a free key at steamcommunity.com/dev/apikey (any domain name works, e.g. "localhost") and paste it here, then Save.</p>
    <div class="row"><div class="lbl">API key</div><div class="fields">${fld('Key', 'steamApiKey', draft.steamApiKey, '32 letters and numbers')}</div></div>`;
  return h;
}
function wireFriends(b) { const r = $('#frRef'); if (r) r.onclick = () => loadFriends(true).then(() => drawTab()); }

/* ----- screenshot gallery ----- */
let shotsData = null, shotFilter = '', shotLimit = 120;
async function loadShots() { shotsData = await window.api.extras('shots'); if (modalOpen && tab === 'shots') drawTab(); }
function shotList() { return (shotsData || []).filter((s) => !shotFilter || s.game === shotFilter); }
function shotsHTML() {
  if (!shotsData) { loadShots(); return '<p class="muted">Finding your screenshots…</p>'; }
  const counts = {}; for (const s of shotsData) counts[s.game] = (counts[s.game] || 0) + 1;
  const gamesList = Object.keys(counts).sort((a, b) => a.localeCompare(b));
  const list = shotList();
  return `<div class="toggle">Game <select id="shotSel"><option value="">All games (${shotsData.length})</option>${gamesList.map((g) => `<option value="${esc(g)}" ${shotFilter === g ? 'selected' : ''}>${esc(g)} (${counts[g]})</option>`).join('')}</select><button class="btn small grey" id="shotRef" style="margin-left:auto">Refresh</button></div>
    ${list.length ? `<div class="shots">${list.slice(0, shotLimit).map((s, i) => `<button class="shot" data-shot="${i}"><img loading="lazy" src="${s.url}"><span>${esc(s.game)}</span></button>`).join('')}</div>${list.length > shotLimit ? '<button class="btn grey" id="shotMore" style="margin:10px auto;display:block">Show more</button>' : ''}`
      : '<p class="muted">No screenshots found yet. Screenshots from Steam (F12), the Xbox Game Bar (Win + Alt + PrtScn), the NVIDIA app and your emulators show up here.</p>'}`;
}
function wireShots(b) {
  const sel = $('#shotSel'); if (!sel) return;
  sel.onchange = () => { shotFilter = sel.value; shotLimit = 120; drawTab(); };
  $('#shotRef').onclick = () => { shotsData = null; drawTab(); };
  const more = $('#shotMore'); if (more) more.onclick = () => { shotLimit += 120; drawTab(); };
  b.querySelectorAll('[data-shot]').forEach((x) => (x.onclick = () => openLightbox(+x.dataset.shot)));
}
let lb = null;
function openLightbox(i) { lb = { i }; $('#lightbox').classList.remove('hidden'); drawLightbox(); }
function drawLightbox() {
  const list = shotList(); if (!list.length) return closeLightbox();
  lb.i = (lb.i + list.length) % list.length; const s = list[lb.i];
  $('#lightbox').innerHTML = `<img src="${s.url}"><div class="lbbar"><b>${esc(s.game)}</b><span>${esc(s.source)} • ${new Date(s.mtime).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} • ${lb.i + 1} of ${list.length}</span>
    <button class="btn small grey" id="lbPrev">‹ Previous</button><button class="btn small grey" id="lbNext">Next ›</button><button class="btn small grey" id="lbFolder">Show in folder</button><button class="btn small red" id="lbClose">✕ Close</button></div>`;
  $('#lbPrev').onclick = () => { lb.i--; drawLightbox(); }; $('#lbNext').onclick = () => { lb.i++; drawLightbox(); };
  $('#lbFolder').onclick = () => window.api.extras('show-file', s.path); $('#lbClose').onclick = closeLightbox;
}
function closeLightbox() { lb = null; $('#lightbox').classList.add('hidden'); }
function lbPad(btn) { if (btn === 'left' || btn === 'lb') { lb.i--; drawLightbox(); } else if (btn === 'right' || btn === 'rb') { lb.i++; drawLightbox(); } else if (btn === 'b' || btn === 'start' || btn === 'a') closeLightbox(); else if (btn === 'x') window.api.extras('show-file', shotList()[lb.i].path); }

/* ----- controller badge, battery, sleep ----- */
const PADS = {
  dualsense: { name: 'DualSense', img: 'dualsense', style: 'ps' }, ds4: { name: 'DualShock 4', img: 'ds4', style: 'ps' },
  xbox: { name: 'Xbox controller', img: 'xbox', style: 'xbox' }, switchpro: { name: 'Switch Pro Controller', img: 'switchpro', style: 'switch' },
  '8bitdo-pro3': { name: '8BitDo Pro 3', img: '8bitdo-pro3', style: 'switch' }, generic: { name: 'Controller', img: null, style: 'xbox' },
};
function padModel(id) {
  const s = String(id).toLowerCase();
  const ov = (S.config.controllerOverride || {})[s.replace(/[^a-z0-9]+/g, '').slice(0, 60)];
  if (ov && PADS[ov]) return ov;
  if (/054c.*(0ce6|0df2)|dualsense/.test(s)) return 'dualsense';
  if (/054c.*(05c4|09cc|0ba0)|dualshock|wireless controller \(/.test(s)) return 'ds4';
  if (/2dc8|8bitdo/.test(s)) return '8bitdo-pro3';
  if (/057e.*2009|pro controller|nintendo/.test(s)) return 'switchpro';
  if (/045e|xbox|xinput|x-box/.test(s)) return 'xbox';
  return 'generic';
}
let padNow = null, padBattery = null;
function drawPad(id) {
  const chip = $('#padchip'); if (!chip) return;
  if (!id) { chip.classList.add('hidden'); padNow = null; return; }
  const m = padModel(id);
  if (m !== padNow) {
    const p = PADS[m];
    chip.innerHTML = `${p.img ? `<img src="controllers/${p.img}.jpg">` : '<span class="pico">🎮</span>'}<div><b>${esc(p.name)}</b><span id="padBat"></span></div>`;
    if (padNow !== null || !chip.dataset.shown) toastPad(p);
    chip.dataset.shown = '1'; padNow = m;
  }
  chip.classList.remove('hidden');
  const b = $('#padBat'); if (b) b.innerHTML = padBattery ? `<i class="bat ${padBattery.level <= 20 && !padBattery.charging ? 'low' : ''}"><i style="width:${padBattery.level}%"></i></i>${padBattery.level}%${padBattery.charging ? ' ⚡' : ''}` : 'Connected';
}
function toastPad(p) {
  const t = $('#padtoast'); if (!t) return;
  t.innerHTML = `${p.img ? `<img src="controllers/${p.img}.jpg">` : ''}<div><b>${esc(p.name)}</b><span>connected</span></div>`;
  t.classList.add('on'); clearTimeout(toastPad.t); toastPad.t = setTimeout(() => t.classList.remove('on'), 3200);
}
// DualSense / DualShock 4 battery over HID
async function watchBattery() {
  if (!navigator.hid) return;
  try {
    const devs = (await navigator.hid.getDevices()).filter((d) => d.vendorId === 0x054c);
    for (const d of devs) {
      if (d.__aero) continue; d.__aero = true;
      if (!d.opened) await d.open();
      const ds5 = [0x0ce6, 0x0df2].includes(d.productId);
      if (ds5) { try { await d.receiveFeatureReport(0x05); } catch {} }
      d.addEventListener('inputreport', (e) => {
        const v = e.data; let raw = null;
        if (ds5) raw = e.reportId === 0x01 && v.byteLength >= 53 ? v.getUint8(52) : e.reportId === 0x31 && v.byteLength >= 54 ? v.getUint8(53) : null;
        else raw = e.reportId === 0x01 && v.byteLength >= 30 ? v.getUint8(29) : e.reportId === 0x11 && v.byteLength >= 32 ? v.getUint8(31) : null;
        if (raw == null) return;
        let level, charging;
        if (ds5) { level = Math.min(100, (raw & 0x0f) * 10 + 5); charging = ((raw & 0xf0) >> 4) === 1 || ((raw & 0xf0) >> 4) === 2; if (((raw & 0xf0) >> 4) === 2) level = 100; }
        else { charging = !!(raw & 0x10); level = Math.min(100, Math.round(((raw & 0x0f) / (charging ? 11 : 8)) * 100)); }
        level = Math.round(level / 5) * 5;
        if (!padBattery || padBattery.level !== level || padBattery.charging !== charging) {
          const wasHigh = !padBattery || padBattery.level > 20;
          padBattery = { level, charging };
          if (padNow) drawPad(navigator.getGamepads && [...navigator.getGamepads()].find(Boolean)?.id);
          if (wasHigh && level <= 20 && !charging) warnOnTop(`🔋 Controller battery low (${level}%)`, 'Charge it soon');
        }
      });
    }
  } catch {}
}
navigator.hid && navigator.hid.addEventListener && navigator.hid.addEventListener('connect', () => setTimeout(watchBattery, 500));
navigator.hid && navigator.hid.addEventListener && navigator.hid.addEventListener('disconnect', () => { padBattery = null; });

let lastActive = Date.now(), asleep = false;
function wakeUp() { lastActive = Date.now(); if (asleep) { asleep = false; $('#sleep').classList.remove('on'); const v = document.querySelector('.bglayer.on video'); v && v.play().catch(() => {}); return true; } return false; }
setInterval(() => {
  const mins = +(S && S.config && S.config.sleepMins) || 0;
  if (!mins || asleep || ytOpen || !document.hasFocus()) { if (!document.hasFocus()) lastActive = Date.now(); return; }
  if (Date.now() - lastActive > mins * 60e3) {
    asleep = true; $('#sleep').classList.add('on'); drawSleepClock(); sleepNews().catch(() => {});
    const v = document.querySelector('.bglayer.on video'); v && v.pause();
  }
}, 5000);
let news = null, newsT = 0, newsI = 0;
function drawRecap() {
  const box = $('#sleepRecap'); if (!box) return;
  if (S.config.sleepRecap === false) { box.innerHTML = ''; return; }
  const cut = dayKeyJs(Date.now() - 6 * 864e5), per = {};
  let total = 0;
  for (const [d, v] of Object.entries(S.config.playLog || {})) if (d >= cut) for (const [id, secs] of Object.entries(v)) { per[id] = (per[id] || 0) + secs; total += secs; }
  if (total < 60) { box.innerHTML = ''; return; }
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, secs]) => ({ g: S.library.find((x) => x.id === id), secs })).filter((x) => x.g);
  box.innerHTML = `<div class="recap"><div class="rh"><span>This week</span><b>${fmtTime(total)}</b><i>played</i></div>${top.map((x, i) => { const cv = coverCache.get(x.g.id); return `<div class="rg">${cv ? `<img src="${cv.url}">` : `<div class="rph">${esc(x.g.name)}</div>`}<b>${i + 1}. ${esc(x.g.name)}</b><span>${fmtTime(x.secs)}</span></div>`; }).join('')}</div>`;
}
async function sleepNews() {
  drawRecap();
  const box = $('#sleepNews'); if (!box) return;
  if (S.config.sleepNews === false) { box.innerHTML = ''; return; }
  if (!news || Date.now() - newsT > 30 * 60e3) { news = await window.api.extras('news'); newsT = Date.now(); }
  const items = [...(news.gp || []).map((g) => ({ k: 'New on Game Pass', t: g.name, img: g.img })), ...(news.deals || []).map((d) => ({ k: `Steam deal • −${d.discount}%`, t: d.name, sub: d.price, img: d.img }))];
  if (!items.length || !asleep) { box.innerHTML = ''; return; }
  const it = items[newsI++ % items.length];
  box.innerHTML = `<div class="news">${it.img ? `<img src="${esc(it.img)}">` : ''}<div><span>${esc(it.k)}</span><b>${esc(it.t)}</b>${it.sub ? `<i>${esc(it.sub)}</i>` : ''}</div></div>`;
}
setInterval(() => asleep && sleepNews(), 9000);
function drawSleepClock() { const c = $('#sleepClock'); if (c) c.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
setInterval(() => asleep && drawSleepClock(), 10000);
['mousemove', 'mousedown', 'wheel'].forEach((ev) => document.addEventListener(ev, () => wakeUp(), true));

const fileName = (p) => (p ? String(p).split(/[\\/]/).pop() : '');
function optsModal(title, opts) {
  openModal(`<div class="mhead"><h2>${esc(title)}</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody"><div class="opts">${opts.map((o, i) => `<button class="opt" data-nav data-o="${i}"><span class="ic">${o.ic}</span>${esc(o.t)}${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ''}</button>`).join('')}</div></div>`);
  $('#mx').onclick = closeModal;
  $('#modalBox').querySelectorAll('[data-o]').forEach((b) => (b.onclick = async () => { const o = opts[+b.dataset.o]; closeModal(); await o.fn(); }));
  modalMove(1);
}
function openItemOptions() {
  const v = view(); const it = v.items[v.sel];
  if (!it) return;
  if (it.kind === 'game') {
    const g = it.game;
    const inCol = v.key.startsWith('col:') && (S.config.collections || []).find((c) => 'col:' + c.id === v.key);
    optsModal(g.name, [
      { ic: '▶', t: 'Play', fn: activate },
      ...(g.resume ? [{ ic: '⏯', t: 'Continue where I left off', sub: 'saved ' + agoShort(g.resume.t), fn: () => resumeGame(g) }] : []),
      { ic: '＋', t: 'Add to collection', sub: colsOf(g).join(', '), fn: () => openAddToCollection(g) },
      ...(['gamecube', 'wii'].includes(g.system) ? [{ ic: '🌐', t: 'Play online with friends', sub: 'Dolphin NetPlay', fn: () => openNetplay(g) }] : []),
      ...(inCol ? [{ ic: '－', t: 'Remove from ' + inCol.name, fn: () => setInCollection(inCol.id, g, false) }] : []),
      { ic: '⚙', t: 'Game settings', sub: (g.emuOverride || g.launchArgs || g.modTool || g.padProfile || g.screenMode) ? 'custom' : '', fn: () => openGameSettings(g) },
      { ic: '🔧', t: 'Mods', fn: async () => { const acts = await window.api.more('mods', g.id); if (acts && acts.length) openMods(g, acts); else toast('No mod tools found for this game. Add one in Game settings.'); } },
      ...(S.config.aiOn ? [{ ic: '✨', t: 'Ask Aero AI about this game', fn: () => { aiMsgs = []; openAi(); } }] : []),
      { ic: 'ℹ', t: 'Game info & achievements', sub: playSecs(g) >= 60 ? fmtTime(playSecs(g)) + ' played' : '', fn: () => openInfo(g) },
      { ic: '★', t: g.fav ? 'Remove from Favourites' : 'Add to Favourites', fn: toggleFav },
      ...(S.config.backlogOn !== false ? [{ ic: '▶', t: 'Backlog', sub: g.backlog ? blName(g.backlog) : 'not set', fn: () => openBacklogPick(g) }] : []),
      ...(inRecent(g) ? [{ ic: '⟲', t: 'Remove from Continue Playing', sub: 'comes back next time you play it', fn: async () => { await setGame(g, { noRecent: g.lastPlayed }); toast('Removed from Continue Playing'); rebuild(); if (typeof layRefresh === 'function') layRefresh(); } }] : []),
      { ic: '📌', t: (S.config.pins || []).includes(g.id) ? 'Unpin from Home' : 'Pin to Home', sub: 'shows first on the home screen', fn: async () => { const pins = (S.config.pins || []).filter((x) => x !== g.id); if (!(S.config.pins || []).includes(g.id)) pins.unshift(g.id); S.config.pins = pins; await window.api.saveConfig({ pins }); toast(pins.includes(g.id) ? '📌 Pinned to Home' : 'Unpinned'); rebuild(); } },
      { ic: '♪', t: g.music ? 'Change music' : 'Set music', sub: fileName(g.music), fn: async () => { const f = await pickFile('audio', 'Choose a song for ' + g.name); if (f) { await setGame(g, { music: f.path }); refreshCurrentCard(); musicPath = null; scheduleMusic(); toast('♪ Music set'); } } },
      ...(g.music ? [{ ic: '✕', t: 'Remove music', fn: async () => { await setGame(g, { music: null }); refreshCurrentCard(); scheduleMusic(); } }] : []),
      { ic: '🖼', t: 'Change cover image', fn: async () => { const f = await pickFile('image', 'Choose a cover for ' + g.name); if (f) { await setGame(g, { cover: f.path }); coverCache.delete(g.id); refreshCurrentCard(); } } },
      ...(g.cover ? [{ ic: '↺', t: 'Use automatic cover', fn: async () => { await setGame(g, { cover: null }); coverCache.delete(g.id); refreshCurrentCard(); } }] : []),
      ...(g.path ? [{ ic: '📁', t: 'Show game file in folder', fn: () => window.api.showInFolder(g.id) }] : []),
      { ic: '🙈', t: 'Hide this game', fn: async () => { await setGame(g, { hidden: true }); toast('Hidden. Unhide in Settings → General'); rebuild(); } },
    ]);
  } else {
    const k = it.key;
    const colOpts = it.col ? [
      { ic: '✎', t: 'Rename collection', fn: () => namePrompt('Rename collection', it.col.name, async (n) => { it.col.name = n; await saveCollections(); toast('Renamed'); }) },
      { ic: '🗑', t: 'Delete collection', sub: 'the games stay', fn: () => confirmModal('Delete collection?', `<b>${esc(it.col.name)}</b> will be removed. The games themselves aren't touched.`, 'Delete', async () => { S.config.collections = S.config.collections.filter((c) => c.id !== it.col.id); await saveCollections(); toast('Collection deleted'); }) },
    ] : it.key === 'cols' ? [{ ic: '＋', t: 'New collection', fn: () => namePrompt('New collection', '', async (n) => { S.config.collections = [...(S.config.collections || []), { id: Date.now().toString(36), name: n, games: [] }]; await saveCollections(); toast('Made ' + n + '. Add games from any game\'s ⋯ menu'); }) }] : [];
    optsModal(it.name, [
      { ic: '▶', t: 'Open', fn: activate },
      ...colOpts,
      { ic: '♪', t: S.config.boxMusic[k] ? 'Change box music' : 'Set box music', sub: fileName(S.config.boxMusic[k]), fn: async () => { const f = await pickFile('audio', 'Choose a song for ' + it.name); if (f) { S.config.boxMusic[k] = f.path; await window.api.saveConfig({ boxMusic: S.config.boxMusic }); refreshCurrentCard(); musicPath = null; scheduleMusic(); toast('♪ Box music set'); } } },
      ...(S.config.boxMusic[k] ? [{ ic: '✕', t: 'Remove box music', fn: async () => { delete S.config.boxMusic[k]; await window.api.saveConfig({ boxMusic: S.config.boxMusic }); refreshCurrentCard(); scheduleMusic(); } }] : []),
      { ic: '📦', t: S.config.boxArt[k] ? 'Change box image' : 'Set box image (e.g. a logo)', fn: async () => { const f = await pickFile('image', 'Choose an image for the ' + it.name + ' box'); if (f) { S.config.boxArt[k] = f.url; await window.api.saveConfig({ boxArt: S.config.boxArt }); refreshCurrentCard(); } } },
      ...(S.config.boxArt[k] ? [{ ic: '↺', t: 'Use automatic box', fn: async () => { delete S.config.boxArt[k]; await window.api.saveConfig({ boxArt: S.config.boxArt }); refreshCurrentCard(); } }] : []),
      { ic: '🖼', t: 'Set background image', sub: S.config.backgrounds[k] ? 'custom' : 'automatic', fn: async () => { const f = await pickFile('image', 'Choose a background for ' + it.name); if (f) { S.config.backgrounds[k] = f.url; await window.api.saveConfig({ backgrounds: S.config.backgrounds }); bgKey = null; applyBackground(); } } },
      ...(S.config.backgrounds[k] ? [{ ic: '↺', t: 'Use automatic background', fn: async () => { delete S.config.backgrounds[k]; await window.api.saveConfig({ backgrounds: S.config.backgrounds }); bgKey = null; applyBackground(); } }] : []),
    ]);
  }
}

/* ---------- Settings ---------- */
let draft = null, tab = 'consoles';
function openSettings() {
  draft = JSON.parse(JSON.stringify(S.config));
  openModal(`<div class="mhead"><h2>Settings</h2><button class="round" id="mx">✕</button></div>
    <div class="tabs">${[['home', 'Home Screen'], ['consoles', 'Consoles'], ['franchises', 'Franchises'], ['shortcuts', 'Shortcuts'], ['music', 'Music & Look'], ['tools', 'Tools'], ['storage', 'Storage & Updates'], ['stats', 'Stats'], ['saves', 'Saves'], ['friends', 'Friends'], ['shots', 'Screenshots'], ['general', 'General']].map(([k, t]) => `<button class="tab" data-tab="${k}">${t}${k === 'storage' && emuUpdateCount() ? ' <i class="tdot"></i>' : ''}</button>`).join('')}</div>
    <div class="mbody" id="sbody"></div>
    <div class="mfoot"><span class="padhint">${padStyle && padStyle !== 'kb' ? (padStyle === 'xbox' ? '<b>LB RB</b> Tabs <b>A</b> Select <b>B</b> Cancel <b>☰</b> Save' : '<b>L1 R1</b> Tabs <b>✕</b> Select <b>○</b> Cancel <b>☰</b> Save') : ''}</span><button class="btn grey" data-nav id="sCancel">Cancel</button><button class="btn" data-nav id="sSave">Save</button></div>`);
  const themeWas = S.config.theme, packWas = S.config.themePack;
  const styleWas = S.config.boxStyle; const modeWas = S.config.mode;
  const cancelSettings = () => { if (S.config.boxStyle !== styleWas) { S.config.boxStyle = styleWas; clearShelf(); render(); } pl.volume = bgVol(); if (!audio.paused) audio.volume = S.config.musicVolume ?? 0.6; if (S.config.mode === modeWas && (S.config.theme !== themeWas || S.config.themePack !== packWas)) { S.config.theme = themeWas; S.config.themePack = packWas; applyLook(); bgKey = null; applyBackground(); } closeModal(); };
  $('#mx').onclick = cancelSettings; $('#sCancel').onclick = cancelSettings;
  $('#sSave').onclick = saveSettings;
  document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => { tab = t.dataset.tab; drawTab(); }));
  drawTab();
  if (lastInput === 'pad') setTimeout(() => { refreshModalNav(); modalFocusFirstBody(); }, 30);
}
function fld(label, key, val, ph, browse) {
  return `<div class="field"><span>${label}</span><input type="text" data-k="${key}" value="${esc(val || '')}" placeholder="${esc(ph || '')}">${browse ? `<button class="btn small grey" data-browse="${browse}" data-for="${key}">Browse</button>` : ''}</div>`;
}
const FOLDER_HINT = { 'ps3-folder': 'Folder with your PS3 game folders (or RPCS3 dev_hdd0/game)', 'ps4-folder': 'Folder with your PS4 game folders (each with eboot.bin)', 'vita-folder': "Vita3K's ux0/app folder" };
function drawTab() {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === tab));
  const b = $('#sbody'); let h = '';
  if (tab === 'consoles') {
    const af = draft.autoFolders || [];
    h += `<div class="finder-box"><div><b>🔎 Find all my games</b><span class="muted">Looks through every drive for console games, emulators and PC games, and adds them. It can take a few minutes; you can keep using the launcher.</span></div><button class="btn" id="findAll">Find my games</button></div>
      <div class="section-h">Game folders (sorted automatically)</div>
      <p class="muted" style="margin-top:0">Add the folders where you keep games, from any console. Aero Launcher works out which console each game is for, puts it in the right box and gets its cover. New games show up by themselves.</p>
      <div class="plist">${af.length ? af.map((p, i) => `<div class="pi"><span>📁 ${esc(p)}</span><button data-afrm="${i}" title="Remove">✕</button></div>`).join('') : '<p class="muted">No game folders yet.</p>'}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><button class="btn small" id="afAdd">Add game folder</button></div>
      <div class="section-h">PC game folders</div>
      <p class="muted" style="margin-top:0">Folders where you install PC games that aren't from Steam or the Xbox app (like <b>D:\\Games</b>). Each game folder inside becomes a game in the PC box, with its cover, and new installs show up by themselves.</p>
      <div class="plist">${pcf().length ? pcf().map((p, i) => `<div class="pi"><span>🖥 ${esc(p)}</span><button data-pcrm="${i}" title="Remove">✕</button></div>`).join('') : '<p class="muted">No PC game folders.</p>'}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><button class="btn small" id="pcAdd">Add PC game folder</button></div>
      <div id="edenBox"></div>
      <label class="toggle"><input type="checkbox" data-k="autoWatch" ${draft.autoWatch !== false ? 'checked' : ''}> Look for new games automatically (Steam installs and game folders)</label>
      <label class="toggle"><input type="checkbox" data-k="autoEmulators" ${draft.autoEmulators !== false ? 'checked' : ''}> Find emulators automatically</label>
      <div class="section-h">Xbox app &amp; PC Game Pass</div>
      <label class="toggle"><input type="checkbox" data-k="xboxGames" ${draft.xboxGames !== false ? 'checked' : ''}> Show games from the Xbox app (sorted into Xbox Series X|S or Xbox One)</label>
      <label class="toggle"><input type="checkbox" data-k="gamePassAll" ${draft.gamePassAll !== false ? 'checked' : ''}> Include every PC Game Pass game, not just installed ones (ones you haven't downloaded show a download badge)</label>
      <div class="section-h">Each console</div>
      <p class="muted">Emulators fill in by themselves when found. You can still set each console's emulator and games folder by hand. Covers download automatically, or put an image with the same name next to the game.</p>`;
    for (const fam of ['PlayStation', 'Nintendo', 'Xbox']) {
      h += `<div class="group"><h3>${fam}</h3>`;
      for (const s of S.systems.filter((x) => x.family === fam)) {
        const u = draft.systems[s.id] || {};
        h += `<div class="row"><div class="lbl"><span class="dot" style="background:${s.color}"></span>${esc(s.name)}</div><div class="fields">`;
        if (!s.ext.length) h += `<div class="muted">No working emulator exists for this yet. Add games for it in the <b>Shortcuts</b> tab (e.g. Xbox app / Game Pass PC versions, PS Remote Play) and choose “${esc(s.name)}”.</div>`;
        else h += fld('Emulator', `sys.${s.id}.emulator`, u.emulator, `Path to ${s.emu}.exe`, 'exe')
          + fld('Games folder', `sys.${s.id}.romDir`, u.romDir, FOLDER_HINT[s.ext[0]] || `Folder with ${s.ext.join(' ')} files`, 'folder')
          + fld('Launch options', `sys.${s.id}.args`, u.args != null ? u.args : s.args, s.args)
          + (EMU_GUIDES[s.id] ? `<div><button class="btn small orange" data-guide="${s.id}">Set-up guide: ${esc(EMU_GUIDES[s.id][0])}</button></div>` : '');
        h += `</div></div>`;
      }
      h += `</div>`;
    }
  } else if (tab === 'franchises') {
    h += `<p class="muted">Each franchise gets its own box with every matching game from every console. Keywords are matched against game names, separated by commas.</p>`;
    draft.franchises.forEach((f, i) => {
      h += `<div class="row"><div class="lbl"><input type="checkbox" data-k="fr.${i}.enabled" ${f.enabled ? 'checked' : ''}> ${esc(f.name || 'New')}</div><div class="fields">
        ${fld('Box name', `fr.${i}.name`, f.name, 'e.g. Grand Theft Auto')}${fld('Keywords', `fr.${i}.keywords`, f.keywords, 'e.g. grand theft auto, gta')}
        <div><button class="btn small red" data-del-fr="${i}">Remove</button></div></div></div>`;
    });
    h += `<button class="btn orange" id="addFr">+ Add franchise</button>`;
  } else if (tab === 'shortcuts') {
    h += `<p class="muted">Add anything that isn't found automatically: PC games from other stores, Xbox app / Game Pass games, PS Remote Play, or a game for a console with no emulator. Choose an .exe, a shortcut (.lnk / .url) or type a link.</p>`;
    const opts = [['pc', 'PC']].concat(S.systems.map((s) => [s.id, s.name]));
    draft.customGames.forEach((g, i) => {
      h += `<div class="row"><div class="lbl">${esc(g.name || 'New game')}</div><div class="fields">
        ${fld('Name', `cg.${i}.name`, g.name, 'Game name')}${fld('Launch', `cg.${i}.target`, g.target, 'C:\\Games\\game.exe or shortcut or link', 'exe')}${fld('Options', `cg.${i}.args`, g.args, 'optional command-line options')}
        <div class="field"><span>Box</span><select data-k="cg.${i}.system">${opts.map(([v, t]) => `<option value="${v}" ${g.system === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div><button class="btn small red" data-del-cg="${i}">Remove</button></div></div></div>`;
    });
    h += `<button class="btn orange" id="addCg">+ Add shortcut</button>`;
  } else if (tab === 'friends') {
    h += friendsHTML();
  } else if (tab === 'shots') {
    h += shotsHTML();
  } else if (tab === 'storage') {
    h += storageHTML();
  } else if (tab === 'stats') {
    h += statsHTML();
  } else if (tab === 'saves') {
    h += savesHTML();
  } else if (tab === 'tools') {
    h += `<div id="virusBox"><div class="section-h">Virus checker</div><p class="muted">Checking…</p></div><div id="aiBox"></div><div id="sunBox"></div>`;
    h += `<div class="section-h">YouTube</div>
      <div class="toggle" style="flex-wrap:wrap">Watch YouTube in Aero Launcher <button class="btn small red" id="ytOpen">▶ Open YouTube</button></div>
      <div class="seg" style="margin-bottom:6px">${[['tv', '🎮 TV style (best with controller)'], ['web', '🖱 Normal website']].map(([k, t]) => `<button data-ytmode="${k}" class="${(draft.ytMode || 'tv') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="muted" style="margin-top:0">Controller: D-pad to move, ✕/A select, ○/B back, □/X play/pause, L1/R1 skip, ☰ Options/Menu goes back to the launcher (F10 on the keyboard). In TV style you can also sign in and link your phone as a remote from YouTube's own settings.</p>
      <div class="section-h">Phone remote</div>
      <div class="remote" id="remoteBox"><p class="muted">Loading…</p></div>
      <div class="section-h">RetroAchievements</div>
      <p class="muted" style="margin-top:0">Achievements for your retro and emulated games (NES, SNES, N64, Game Boy, DS, PS1, PS2, PSP, GameCube…). Make a free account at retroachievements.org, sign in to it inside your emulators (DuckStation, PCSX2, PPSSPP, Dolphin and others have it built in), then copy your Web API key from retroachievements.org/settings here.</p>
      <div class="row"><div class="lbl">RetroAchievements</div><div class="fields">${fld('Username', 'raUser', draft.raUser, 'Your RetroAchievements username')}${fld('Web API key', 'raKey', draft.raKey, 'From retroachievements.org/settings')}</div></div>
      <div class="section-h">Discord status</div>
      <p class="muted" style="margin-top:0">Shows what you're playing on your Discord profile, emulated games included (e.g. "GTA San Andreas • PS2"). One-time setup: go to discord.com/developers/applications, press New Application, call it Aero Launcher, then copy its Application ID here. Discord must be open on this PC.</p>
      <div class="row"><div class="lbl">Application ID</div><div class="fields">${fld('ID', 'discordId', draft.discordId, 'e.g. 1234567890123456789')}</div></div>
      <div class="section-h">GPU monitor</div>
      <div class="gpu" id="gpuBox"><p class="muted">Reading your graphics card…</p></div>
      <div class="statrow" id="sysBox"></div>
      <div class="section-h">PC optimiser</div>
      <div class="freeup">
        <div class="fuhead"><div><b>Free up RAM, CPU &amp; GPU</b><span>Trims memory background apps are holding and turns their priority down so your game gets more power.</span></div><button class="btn" id="fuGo">⚡ Free up now</button></div>
        <div class="fustats" id="fuStats"></div>
        <div class="fures muted" id="fuRes"></div>
        <div class="fulists"><div><div class="ful">Using the most CPU</div><div id="fuCpu" class="plist" style="margin:0"><p class="muted">Checking…</p></div></div><div><div class="ful">Using the most GPU</div><div id="fuGpu" class="plist" style="margin:0"><p class="muted">Checking…</p></div></div></div>
        <p class="muted" style="margin:6px 0 0">Windows reuses spare memory on its own, so the biggest gains come from closing apps you don't need. Steam, Discord and Windows itself are never touched.</p>
      </div>
      <label class="toggle"><input type="checkbox" data-k="launcherLowGpu" ${draft.launcherLowGpu !== false ? 'checked' : ''}> Run Aero Launcher on the power-saving graphics, so your graphics card is completely free for games (laptops with two graphics chips; from the next time it opens)</label>
      <label class="toggle"><input type="checkbox" data-k="gameFreeUp" ${draft.gameFreeUp ? 'checked' : ''}> Free up RAM, CPU &amp; GPU automatically when a game starts (priorities go back to normal when you return)</label>
      <div class="section-h">Controller profiles</div>
      <label class="toggle"><input type="checkbox" data-k="padProfiles" ${draft.padProfiles !== false ? 'checked' : ''}> Switch DS4Windows controller profile per game (choose one in each game's ⋯ → Game settings)</label>
      <div class="toggle" id="ds4Box"><span class="muted">Looking for DS4Windows…</span></div>
      <label class="toggle"><input type="checkbox" data-k="browserShrink" ${draft.browserShrink !== false ? 'checked' : ''}> Keep browsers small while gaming: Opera, Chrome, Edge, Firefox and Brave give back unused RAM and run at lower priority until you're back in Aero Launcher (tabs stay open)</label>
      <label class="toggle"><input type="checkbox" data-k="boostWhenPlugged" ${draft.boostWhenPlugged !== false ? 'checked' : ''}> Use Gaming boost automatically when the charger is plugged in</label>
      <label class="toggle"><input type="checkbox" data-k="batteryWarn" ${draft.batteryWarn !== false ? 'checked' : ''}> Warn me when I start a game on battery (the graphics card runs much slower unplugged)</label>
      <label class="toggle"><input type="checkbox" data-k="crashHelper" ${draft.crashHelper !== false ? 'checked' : ''}> If a game closes within 30 seconds, offer to try again or show the emulator's log</label>
      <label class="toggle"><input type="checkbox" data-k="gameBoost" ${draft.gameBoost ? 'checked' : ''}> Gaming boost: switch Windows to "Best performance" while a game runs (goes back to normal when you return to Aero Launcher)</label>
      <div class="toggle" style="flex-direction:column;align-items:stretch">
        <div style="display:flex;align-items:center;gap:10px">Junk files <span class="muted" id="junkSum">Not scanned yet</span><button class="btn small" id="junkScan" style="margin-left:auto">Scan</button><button class="btn small orange hidden" id="junkClean">Clean up</button></div>
        <div id="junkList" class="plist" style="margin:0"></div>
        <p class="muted" style="margin:4px 0 0">Removes old temporary files, crash reports and caches only. Your games, saves, photos and videos are never touched.</p>
      </div>
      <div class="toggle" style="flex-direction:column;align-items:stretch">
        <div style="display:flex;align-items:center;gap:10px">Apps using the most memory <button class="btn small grey" id="heavyRef" style="margin-left:auto">Refresh</button></div>
        <div id="heavyList" class="plist" style="margin:0"><p class="muted">Press Refresh to see what's running.</p></div>
        <p class="muted" style="margin:4px 0 0">Close apps you don't need before gaming to free up memory. Unsaved work in an app you close will be lost.</p>
      </div>`;
  } else if (tab === 'music') {
    const srcm = draft.musicSource || 'off';
    h += `<div class="section-h">Box &amp; game music</div>
      <label class="toggle"><input type="checkbox" data-k="music" ${draft.music ? 'checked' : ''}> Play a game's or box's own song when you land on it</label>
      <div class="section-h">Automatic music <small>never replaces music you've set yourself</small></div>
      <label class="toggle"><input type="checkbox" data-k="musicMatchLocal" ${draft.musicMatchLocal !== false ? 'checked' : ''}> Match songs in my Music folder to games by name (e.g. “Halo Theme.mp3” goes on Halo)</label>
      <label class="toggle"><input type="checkbox" data-k="musicSteamOst" ${draft.musicSteamOst !== false ? 'checked' : ''}> Use soundtracks I own on Steam</label>
      <label class="toggle"><input type="checkbox" data-k="spotifyOst" ${draft.spotifyOst ? 'checked' : ''}> Play a game's official soundtrack from Spotify when I land on it <span class="muted">(needs Spotify Premium and the Spotify app open)</span></label>
      <div class="toggle">Spotify <span class="muted" id="spSt" style="flex:1">Checking…</span><button class="btn small" id="spConn">Connect Spotify</button></div>
      <label class="toggle"><input type="checkbox" data-k="ytOst" ${draft.ytOst ? 'checked' : ''}> Play a game's official soundtrack from YouTube when I land on it <span class="muted">(streams from YouTube, may include adverts)</span></label>
      <label class="toggle"><input type="checkbox" data-k="musicGenerated" ${draft.musicGenerated ? 'checked' : ''}> When a game has no music, play a gentle tune Aero makes itself (royalty-free)</label>
      <div class="toggle">Find matching music now <button class="btn small grey" id="mmNow">Scan</button></div>
      <div class="section-h">Background music</div>
      <div class="seg">${[['off', 'Off'], ['files', 'My song files'], ['spotify', 'Spotify']].map(([k, t]) => `<button data-src="${k}" class="${srcm === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    if (srcm === 'files') {
      const list = draft.playlist || [];
      h += `<div class="plist">${list.length ? list.map((p, i) => `<div class="pi"><span>${i + 1}. ${esc(baseName(p))}</span><button data-up="${i}" title="Move up">↑</button><button data-rm="${i}" title="Remove">✕</button></div>`).join('') : '<p class="muted">No songs yet. Add mp3, m4a, flac, ogg or wav files from your laptop.</p>'}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" id="plAdd">Add songs</button>${list.length ? '<button class="btn small grey" id="plClear">Remove all</button>' : ''}</div>
        <label class="toggle" style="margin-top:8px"><input type="checkbox" data-k="shuffle" ${draft.shuffle ? 'checked' : ''}> Shuffle</label>`;
    } else if (srcm === 'spotify') {
      h += `<p class="muted">Aero Launcher controls the Spotify app on this laptop: play, pause and skip, and it shows what's playing. Pick your songs or playlist in Spotify as normal. Works with free Spotify too.</p>
        <div style="display:flex;gap:8px"><button class="btn small" id="spOpen">Open Spotify</button></div>
        <label class="toggle" style="margin-top:8px"><input type="checkbox" data-k="spotifyPauseOnLaunch" ${draft.spotifyPauseOnLaunch ? 'checked' : ''}> Pause Spotify when a game starts</label>`;
    }
    h += `${srcm !== 'off' ? `<p class="muted">When a box or game has its own song, background music pauses and picks up again when you move off it. Keys: <b>M</b> pause, <b>N</b> next song, <b>B</b> previous. Controller: press the left stick to pause, the right stick for the next song.</p>` : ''}
      <div class="toggle">Box &amp; game music volume <input type="range" min="0" max="1" step="0.05" data-k="musicVolume" value="${draft.musicVolume ?? 0.6}" style="flex:1"></div>
      ${srcm === 'files' ? `<div class="toggle">Background music volume <input type="range" min="0" max="1" step="0.05" data-k="bgVolume" value="${draft.bgVolume ?? draft.musicVolume ?? 0.6}" style="flex:1"></div>` : ''}
      ${srcm === 'spotify' ? `<p class="muted">Spotify's volume is set in Spotify (or Windows' volume mixer).</p>` : ''}
      ${srcm === 'files' ? `<label class="toggle"><input type="checkbox" data-k="musicInBackground" ${draft.musicInBackground ? 'checked' : ''}> Keep my songs playing when the launcher isn't on screen (e.g. while gaming)</label>` : ''}
      <div class="section-h">Look</div>
      <div class="packs">${Object.entries(PACKS).map(([k, p]) => `<button class="pack ${(draft.themePack || 'aero') === k ? 'on' : ''}" data-pack="${k}"><span class="pv" style="background:${p.a ? `linear-gradient(180deg,${p.a},${p.b})` : 'linear-gradient(180deg,#36b0ff,#0a5fd0)'}"><i style="background:${p.btn ? `linear-gradient(180deg,${p.btn[0]},${p.btn[2]})` : 'linear-gradient(180deg,#9ee21b,#4f9c06)'}"></i><i style="background:${p.btn2 ? `linear-gradient(180deg,${p.btn2[0]},${p.btn2[2]})` : 'linear-gradient(180deg,#ffb52b,#e07500)'}"></i></span>${esc(p.name)}</button>`).join('')}</div>
      <p class="muted" style="margin-top:0">Theme packs change the background, buttons, light/dark and menu sounds together. Your boxes, covers and music stay the same.${S.config.launcherBg ? ' You have your own launcher background set, which shows instead of the pack background (remove it below to see the pack).' : ''}</p>
      <div class="muted" style="margin:4px 0">Game boxes show</div><div class="seg" style="margin-bottom:8px">${[['covers', '🖼 Cover art'], ['names', '▭ Names only (every game in the same plain box)']].map(([k, t]) => `<button data-boxstyle="${k}" class="${(draft.boxStyle || 'covers') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg" style="margin-bottom:8px">${[['auto', '◐ Match the style'], ['dark', '☾ Dark'], ['light', '☀ Light']].map(([k, t]) => `<button data-mode="${k}" class="${(draft.mode || 'auto') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="muted">This one setting covers every home screen style.</p>
      <div class="toggle">Continue Playing keeps <select id="sRecent">${[[0, 'nothing (hide it)'], [3, '3 games'], [6, '6 games'], [10, '10 games']].map(([v, t]) => `<option value="${v}" ${(draft.recentMax ?? 3) === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn small grey" id="sRecentClr">Clear it</button></div>
      <label class="toggle"><input type="checkbox" data-k="sounds" ${draft.sounds ? 'checked' : ''}> Menu click sounds</label>
      <div class="toggle">Darken background <input type="range" min="0" max="0.7" step="0.05" data-k="bgDim" value="${draft.bgDim ?? 0}" style="flex:1"></div>
      <label class="toggle"><input type="checkbox" data-k="consoleSounds" ${draft.consoleSounds !== false ? 'checked' : ''}> Console-style menu sounds (PlayStation, Nintendo and Xbox boxes each sound different)</label>
      <label class="toggle"><input type="checkbox" data-k="sleepRecap" ${draft.sleepRecap !== false ? 'checked' : ''}> Show my week (hours played and top games) on the sleep screen</label>
      <label class="toggle"><input type="checkbox" data-k="sleepNews" ${draft.sleepNews !== false ? 'checked' : ''}> Show Steam deals and new Game Pass games on the sleep screen</label>
      <div class="toggle">Sleep screen after <select data-k="sleepMins">${[[0, 'Never'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes']].map(([v, t]) => `<option value="${v}" ${(+(draft.sleepMins ?? 10)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select> of not touching anything</div>
      <label class="toggle"><input type="checkbox" data-k="showClock" ${draft.showClock !== false ? 'checked' : ''}> Show the clock</label>
      <label class="toggle"><input type="checkbox" data-k="showHints" ${draft.showHints !== false ? 'checked' : ''}> Show button hints at the bottom</label>
      <div class="row"><div class="lbl">Launcher background</div><div class="fields">
        <div class="field"><span>${S.config.launcherBg ? (S.config.launcherBg.video ? 'Video' : 'Photo') : 'Automatic'}</span>
          <input type="text" readonly value="${esc(S.config.launcherBg ? decodeURIComponent(S.config.launcherBg.url.split('/').pop()) : 'Changes to match each box')}">
          <button class="btn small" id="lbgPick">Choose photo or video</button>
          ${S.config.launcherBg ? '<button class="btn small grey" id="lbgClear">Remove</button>' : ''}</div>
        <p class="muted" style="margin:0">Shows behind the whole launcher, on every box. Videos loop with no sound. Any box you've given its own background keeps it.</p>
      </div></div>
      <p class="muted">To give a game or a box its own song or background: select it, then press <b>□ / X</b> on your controller, right-click it, or press the <b>⋯</b> button.</p>`;
  } else if (tab === 'home') {
    h += homeTabHTML();
  } else {
    const hidden = S.library.filter((g) => g.hidden).length;
    h += `<div class="row"><div class="lbl">Steam folder</div><div class="fields">${fld('Folder', 'steamPath', draft.steamPath, S.steamFound ? 'Found automatically' : 'Not found — choose your Steam folder', 'folder')}</div></div>
      <label class="toggle"><input type="checkbox" data-k="groupConsoles" ${draft.groupConsoles ? 'checked' : ''}> Group consoles into PlayStation / Nintendo / Xbox boxes</label>
      <label class="toggle"><input type="checkbox" data-k="minimizeOnLaunch" ${draft.minimizeOnLaunch ? 'checked' : ''}> Minimise the launcher when a game starts</label>
      <label class="toggle"><input type="checkbox" data-k="backToLauncher" ${draft.backToLauncher !== false ? 'checked' : ''}> Come back to Aero Launcher when a game closes</label>
      <div class="section-h">Features <small>turn any of these off</small></div>
      <label class="toggle"><input type="checkbox" data-k="storeOn" ${draft.storeOn !== false ? 'checked' : ''}> Store (Steam, Epic, Microsoft Store and Game Pass)</label>
      <label class="toggle"><input type="checkbox" data-k="randomOn" ${draft.randomOn !== false ? 'checked' : ''}> Pick a game for me</label>
      <div class="toggle">Pick-a-game button <select data-k="randomBtn">${[['', 'None (use the menu or R key)'], ['l3', 'Press the left stick (L3) — replaces pause music'], ['r3', 'Press the right stick (R3) — replaces next song'], ['y', 'Y / △ — replaces favourite']].map(([v, t]) => `<option value="${v}" ${(draft.randomBtn || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select> from <select data-k="randomFrom">${[['box', 'the box I’m in'], ['all', 'all my games'], ['unfinished', 'games I haven’t finished']].map(([v, t]) => `<option value="${v}" ${(draft.randomFrom || 'box') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <label class="toggle"><input type="checkbox" data-k="backlogOn" ${draft.backlogOn !== false ? 'checked' : ''}> Backlog (Playing, Finished, 100%…) on each game's info page and in the library</label>
      <label class="toggle"><input type="checkbox" data-k="hltbOn" ${draft.hltbOn !== false ? 'checked' : ''}> How long to beat, on each game's info page</label>
      <label class="toggle"><input type="checkbox" data-k="priceOn" ${draft.priceOn !== false ? 'checked' : ''}> Price check on PC games' info pages</label>
      <div class="toggle">Effects <select id="sPerf">${[['auto', 'Automatic (best for this PC)'], ['low', 'Smooth: fewer effects, for slower PCs'], ['high', 'Full effects']].map(([v, t]) => `<option value="${v}" ${(draft.perfMode || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="toggle">Time to cancel when you start a game <select id="sLaunchCd">${[[0, 'Start straight away'], [2, '2 seconds'], [3, '3 seconds'], [5, '5 seconds']].map(([v, t]) => `<option value="${v}" ${(draft.launchDelay ?? 2) === v ? 'selected' : ''}>${t}</option>`).join('')}</select> <span class="muted">press B / ○ / Esc to cancel</span></div>
      <label class="toggle"><input type="checkbox" data-k="achPopups" ${draft.achPopups !== false ? 'checked' : ''}> Achievement pop-ups while I play (Steam and RetroAchievements)</label>
      <label class="toggle"><input type="checkbox" data-k="captureOn" ${draft.captureOn !== false ? 'checked' : ''}> Controller capture: <b>Select + RB</b> takes a screenshot, <b>Select + LB</b> saves the last 30 seconds <span class="muted">(uses Xbox Game Bar; turn on its background recording for clips)</span></label>
      <label class="toggle"><input type="checkbox" data-k="newsOn" ${draft.newsOn !== false ? 'checked' : ''}> Game news and update badges</label>
      <label class="toggle"><input type="checkbox" data-k="trailersOn" ${draft.trailersOn ? 'checked' : ''}> Play trailers when I sit on a Steam game, after <select data-k="trailerDelay">${[[1, '1 second'], [2, '2 seconds'], [4, '4 seconds']].map(([v, t]) => `<option value="${v}" ${(+(draft.trailerDelay || 2)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="toggle"><input type="checkbox" data-k="trailerSound" ${draft.trailerSound ? 'checked' : ''}> Trailers with sound (box music fades out)</label>
      <div class="toggle">Session timer: remind me I've been playing every <select data-k="sessionMins">${[[0, 'Off'], [30, '30 minutes'], [45, '45 minutes'], [60, 'hour'], [90, '1½ hours'], [120, '2 hours']].map(([v, t]) => `<option value="${v}" ${(+(draft.sessionMins || 0)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="section-h">Updates</div>
      <label class="toggle"><input type="checkbox" data-k="autoUpdate" ${draft.autoUpdate !== false ? 'checked' : ''}> Check for new versions of Aero Launcher automatically</label>
      <div class="toggle"><span id="verNow" class="muted" style="flex:1">Version…</span><button class="btn small" id="updNow">Check for updates</button></div>
      <div class="section-h">Profiles</div>
      <div class="toggle">Separate playtime, favourites and home screen for each person <button class="btn small" id="profBtn">Profiles</button></div>
      <label class="toggle"><input type="checkbox" data-k="homeButton" ${draft.homeButton !== false ? 'checked' : ''}> Press the <b>PS / Xbox / Home button</b> to jump back to the Aero home screen, even in the middle of a game (it works when you let go)</label>
      <label class="toggle"><input type="checkbox" data-k="padCloseAny" ${draft.padCloseAny !== false ? 'checked' : ''}> Hold <b>PS + press Options</b> (Xbox + Menu) to close whatever game you're playing straight away</label>
      <div class="toggle"><label style="display:flex;align-items:center;gap:10px;flex:1"><input type="checkbox" data-k="padMouse" ${draft.padMouse !== false ? 'checked' : ''}> Use the <b>PlayStation touchpad</b> as a mouse (press it to click, two fingers to right-click or scroll). Pauses while a game is running</label><select data-k="padMouseSpeed">${[['1', 'Slow'], ['1.6', 'Normal'], ['2.4', 'Fast']].map(([v, t]) => `<option value="${v}" ${String(draft.padMouseSpeed || '1.6') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <label class="toggle"><input type="checkbox" data-k="padCloseCombo" ${draft.padCloseCombo !== false ? 'checked' : ''}> Hold <b>Select + Start</b> on the controller to close an emulated game and come back</label>
      <label class="toggle"><input type="checkbox" data-k="startFullscreen" ${draft.startFullscreen ? 'checked' : ''}> Start in fullscreen</label>
      <label class="toggle"><input type="checkbox" data-k="startWithWindows" ${draft.startWithWindows ? 'checked' : ''}> Open Aero Launcher when Windows starts</label>
      <label class="toggle"><input type="checkbox" data-k="rememberLast" ${draft.rememberLast !== false ? 'checked' : ''}> Open on the box I used last</label>
      <div class="toggle">Window <button class="btn small grey" id="wFull">Fullscreen on / off</button><button class="btn small grey" id="wMin">Minimise</button><button class="btn small red" id="wClose">Close Aero Launcher</button></div>
      <div class="toggle">Controller picture ${(() => { const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!p) return '<span class="muted">Connect a controller to choose</span>'; const key = p.id.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 60); const cur = (draft.controllerOverride || {})[key] || ''; return `<select id="padOv" data-key="${key}"><option value="">Automatic (${esc(PADS[padModel(p.id)].name)})</option>${Object.entries(PADS).filter(([k]) => k !== 'generic').map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`; })()}</div>
      <div class="section-h">Wake this laptop</div>
      <div class="freeup" id="wakeBox"><p class="muted" style="margin:0">Checking…</p></div>
      <label class="toggle"><input type="checkbox" data-k="wakeToLauncher" ${draft.wakeToLauncher !== false ? 'checked' : ''}> Like a console: when the laptop wakes up, bring Aero Launcher to the front</label>
      <div class="toggle">Desktop shortcut (blue A icon) <button class="btn small" id="mkShort">Make it again</button></div>
      <div class="toggle">${hidden} hidden game${hidden === 1 ? '' : 's'} <button class="btn small grey" id="unhide" ${hidden ? '' : 'disabled'}>Unhide all</button></div>`;
  }
  b.innerHTML = h;
  b.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener(inp.type === 'range' ? 'input' : 'change', () => {
    setDraft(inp.dataset.k, inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : inp.value);
    if (inp.dataset.k === 'bgVolume') pl.volume = +inp.value;
    if (inp.dataset.k === 'musicVolume' && !audio.paused) { cancelAnimationFrame(fadeRaf); audio.volume = +inp.value; }
  }));
  b.querySelectorAll('[data-browse]').forEach((btn) => (btn.onclick = async () => {
    const f = await pickFile(btn.dataset.browse); if (!f) return;
    const inp = b.querySelector(`[data-k="${btn.dataset.for}"]`); inp.value = f.path; setDraft(btn.dataset.for, f.path);
  }));
  const lp = $('#lbgPick'); if (lp) lp.onclick = async () => {
    const f = await pickFile('media', 'Choose a photo or video for the launcher background');
    if (!f) return;
    S.config.launcherBg = { url: f.url, video: /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(f.path) };
    await window.api.saveConfig({ launcherBg: S.config.launcherBg });
    bgKey = null; applyBackground(); drawTab(); toast('Background changed');
  };
  const lc = $('#lbgClear'); if (lc) lc.onclick = async () => {
    S.config.launcherBg = null;
    await window.api.saveConfig({ launcherBg: null });
    bgKey = null; applyBackground(); drawTab(); toast('Back to automatic backgrounds');
  };
  const pca = $('#pcAdd'); if (pca) pca.onclick = async () => { const f = await pickFile('folder', 'Choose a folder you install PC games into'); if (f && f.path && !pcf().includes(f.path)) { draft.pcFolders = [...pcf(), f.path]; drawTab(); } };
  b.querySelectorAll('[data-pcrm]').forEach((x) => (x.onclick = () => { draft.pcFolders = pcf().filter((_, i) => i !== +x.dataset.pcrm); drawTab(); }));
  if (tab === 'home') wireHome(b);
  // Mac and Linux: hide options that only work on Windows
  if (S.platform && S.platform !== 'win32') b.querySelectorAll('[data-k="gamePassAll"], [data-k="xboxGames"], [data-k="padProfiles"], [data-k="launcherLowGpu"], [data-k="gameFreeUp"], [data-k="gameBoost"], [data-k="browserShrink"], [data-k="padCloseCombo"], [data-k="padCloseAny"], [data-k="padMouse"], [data-k="wakeToLauncher"], #wakeBox, #ds4Box').forEach((e) => { const r = e.closest('.toggle, .row, .freeup') || e; r.style.display = 'none'; });
  b.querySelectorAll('[data-guide]').forEach((x) => (x.onclick = () => openEmuGuide(x.dataset.guide)));
  { const pb = $('#profBtn'); if (pb) pb.onclick = openProfiles; }
  { const vn = $('#verNow'); if (vn) window.api.feat('version').then((v) => { vn.textContent = 'You have version ' + v; }); const un = $('#updNow'); if (un) un.onclick = async () => { toast('Checking for updates…'); const r = await window.api.feat('upd-check'); if (!r || !r.ok) toast('Couldn’t check for updates right now'); else if (r.newer) openUpdate(r); else toast('✓ You have the newest version (' + r.current + ')'); }; }
  if (tab === 'tools') fillAi();
  if (tab === 'tools') window.api.feat('sunshine').then((s) => { const e = $('#sunBox'); if (!e || !s) return;
    e.innerHTML = `<div class="section-h">Play PC games on your phone <small>Sunshine on this laptop + Moonlight on your phone, both free</small></div>
      ${s.installed ? `<div class="toggle" style="flex-wrap:wrap">✓ Sunshine is installed. <button class="btn small" id="sunOpen">Open Sunshine settings</button><span class="muted" style="flex-basis:100%">1. On your phone, open Aero Launcher → PC tab → 📺 and install Moonlight. 2. In Moonlight, tap your laptop; it shows a 4-digit PIN. 3. Here, open Sunshine settings → PIN and type it. 4. In Moonlight choose Desktop, then open Aero Launcher. Use your phone's controller, or a controller connected to the phone.</span></div>`
        : s.installer ? `<div class="toggle" style="flex-wrap:wrap">The Sunshine installer is ready. <button class="btn small" id="sunInst">Install Sunshine</button><span class="muted" style="flex-basis:100%">Windows will ask for permission. When it’s installed, Sunshine opens in your browser: create a username and password there (only for Sunshine).</span></div>`
        : `<div class="toggle">Sunshine isn’t installed. <button class="btn small" id="sunGet">Get Sunshine (official site)</button></div>`}`;
    const o = $('#sunOpen'); if (o) o.onclick = () => window.api.feat('sunshine-open');
    const i = $('#sunInst'); if (i) i.onclick = () => window.api.feat('sunshine-install', s.installer);
    const g = $('#sunGet'); if (g) g.onclick = () => window.api.feat('open', 'https://app.lizardbyte.dev/Sunshine/');
    refreshModalNav(true); });
  if (tab === 'tools') virusHTML().then((h2) => { const vb = $('#virusBox'); if (!vb) return; vb.innerHTML = h2; vb.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('change', () => setDraft(inp.dataset.k, inp.type === 'checkbox' ? inp.checked : inp.value))); wireVirus(); refreshModalNav(true); });
  if (tab === 'music') { window.api.feat('sp-status').then((r) => { const e = $('#spSt'), bt = $('#spConn'); if (!e) return; e.textContent = r && r.connected ? 'Connected' : 'Not connected'; bt.textContent = r && r.connected ? 'Disconnect' : 'Connect Spotify'; bt.onclick = async () => { if (r && r.connected) { await window.api.feat('sp-disconnect'); toast('Spotify disconnected'); } else { toast('Sign in to Spotify in your browser…', 4000); const ok = await window.api.feat('sp-connect'); toast(ok ? '✓ Spotify connected' : 'Spotify wasn’t connected', 3500); } if (modalOpen && tab === 'music') drawTab(); }; }); const mm = $('#mmNow'); if (mm) mm.onclick = async () => { toast('Looking for music…'); const n = await window.api.feat('music-match'); toast(n ? `Added music to ${n} game${n === 1 ? '' : 's'}` : 'No new matches found', 3500); }; }
  if (tab === 'consoles') drawEden();
  if (tab === 'general') drawWake();
  if (tab === 'tools') drawDs4();
  if (tab === 'storage') wireStorage(b);
  { const fa = $('#findAll'); if (fa) fa.onclick = () => startFinder(); }
  const afa = $('#afAdd'); if (afa) afa.onclick = async () => { const f = await pickFile('folder', 'Choose a folder with games in it'); if (f && f.path && !(draft.autoFolders || []).includes(f.path)) { draft.autoFolders = [...(draft.autoFolders || []), f.path]; drawTab(); } };
  b.querySelectorAll('[data-afrm]').forEach((x) => (x.onclick = () => { draft.autoFolders.splice(+x.dataset.afrm, 1); drawTab(); }));
  b.querySelectorAll('[data-boxstyle]').forEach((x) => (x.onclick = () => { draft.boxStyle = x.dataset.boxstyle; S.config.boxStyle = draft.boxStyle; clearShelf(); render(); if (typeof layRefresh === 'function') layRefresh(); drawTab(); refreshModalNav(true); toast(draft.boxStyle === 'names' ? 'Games now show their names in matching boxes' : 'Games now show their cover art'); }));
  b.querySelectorAll('[data-pack]').forEach((x) => (x.onclick = () => { const k = x.dataset.pack; draft.themePack = k; S.config.themePack = k; const p = PACKS[k]; if (p.a) { draft.theme = p.dark ? 'dark' : 'light'; S.config.theme = draft.theme; } applyLook(); bgKey = null; applyBackground(); drawTab(); }));
  // light/dark is saved straight away (it's shared with the Home Screen tab)
  b.querySelectorAll('[data-mode]').forEach((x) => (x.onclick = async () => { await setMode(x.dataset.mode); drawTab(); refreshModalNav(true); }));
  { const sp = $('#sPerf'); if (sp) sp.onchange = () => { draft.perfMode = sp.value; S.config.perfMode = sp.value; applyPerf(); }; }
  { const lc = $('#sLaunchCd'); if (lc) lc.onchange = () => { draft.launchDelay = +lc.value; }; }
  { const sr = $('#sRecent'); if (sr) sr.onchange = () => { draft.recentMax = +sr.value; S.config.recentMax = draft.recentMax; rebuild(); layRefresh(); }; const sc = $('#sRecentClr'); if (sc) sc.onclick = async () => { S.config.recentClear = Date.now(); await window.api.saveConfig({ recentClear: S.config.recentClear }); rebuild(); layRefresh(); toast('Continue Playing cleared'); }; }
  b.querySelectorAll('[data-src]').forEach((x) => (x.onclick = () => { draft.musicSource = x.dataset.src; drawTab(); }));
  const pa = $('#plAdd'); if (pa) pa.onclick = async () => {
    const r = await pickFile('audio-multi', 'Choose songs for your playlist'); if (!r || !r.paths) return;
    draft.playlist = [...(draft.playlist || []), ...r.paths.filter((p) => !(draft.playlist || []).includes(p))]; drawTab();
  };
  const pc = $('#plClear'); if (pc) pc.onclick = () => { draft.playlist = []; drawTab(); };
  b.querySelectorAll('[data-rm]').forEach((x) => (x.onclick = () => { draft.playlist.splice(+x.dataset.rm, 1); drawTab(); }));
  b.querySelectorAll('[data-up]').forEach((x) => (x.onclick = () => { const i = +x.dataset.up; if (i > 0) { const l = draft.playlist; [l[i - 1], l[i]] = [l[i], l[i - 1]]; drawTab(); } }));
  const wf = $('#wFull'); if (wf) { wf.onclick = () => window.api.win('full'); $('#wMin').onclick = () => window.api.win('min'); $('#wClose').onclick = () => window.api.win('close'); }
  b.querySelectorAll('[data-ytmode]').forEach((x) => (x.onclick = () => { draft.ytMode = x.dataset.ytmode; S.config.ytMode = draft.ytMode; window.api.saveConfig({ ytMode: draft.ytMode }); drawTab(); }));
  const yo = $('#ytOpen'); if (yo) yo.onclick = () => { closeModal(); window.api.tools('yt-open'); };
  const fu = $('#fuGo'); if (fu) { fu.onclick = freeUpUI; busyUI(); }
  const js = $('#junkScan'); if (js) js.onclick = junkScanUI;
  const jc = $('#junkClean'); if (jc) jc.onclick = junkCleanUI;
  const hr = $('#heavyRef'); if (hr) hr.onclick = heavyUI;
  toolsLive(tab === 'tools');
  if (tab === 'tools') drawRemote();
  if (tab === 'saves') wireSaves(b);
  if (tab === 'stats' && S.config.raUser && S.config.raKey) window.api.extras('ra-recent').then((r) => { const el = $('#raRecent'); if (!el || !r || !r.length) return; el.innerHTML = `<div class="section-h">Recent RetroAchievements</div><div class="achs">${r.map((x) => `<div class="ach done" title="${esc(x.desc)}"><img src="${esc(x.icon)}"><div><b>${esc(x.name)}</b><span>${esc(x.game)} • ${ago(x.when)}</span></div></div>`).join('')}</div>`; });
  if (tab === 'friends') wireFriends(b);
  if (tab === 'shots') wireShots(b);
  const po = $('#padOv'); if (po) po.onchange = () => { draft.controllerOverride = { ...(draft.controllerOverride || {}), [po.dataset.key]: po.value }; if (!po.value) delete draft.controllerOverride[po.dataset.key]; S.config.controllerOverride = draft.controllerOverride; padNow = null; drawPad(pollPads.last); };
  const ms = $('#mkShort'); if (ms) ms.onclick = async () => toast((await window.api.desktopShortcut()) ? 'Shortcut added to your desktop' : 'Couldn\'t make the shortcut');
  const so = $('#spOpen'); if (so) so.onclick = () => window.api.spotify('open');
  const add = (id, fn) => { const e = $(id); if (e) e.onclick = () => { fn(); drawTab(); }; };
  add('#addFr', () => draft.franchises.push({ name: '', keywords: '', enabled: true }));
  add('#addCg', () => draft.customGames.push({ id: Date.now().toString(36), name: '', target: '', args: '', system: 'pc' }));
  b.querySelectorAll('[data-del-fr]').forEach((x) => (x.onclick = () => { draft.franchises.splice(+x.dataset.delFr, 1); drawTab(); }));
  b.querySelectorAll('[data-del-cg]').forEach((x) => (x.onclick = () => { draft.customGames.splice(+x.dataset.delCg, 1); drawTab(); }));
  const un = $('#unhide'); if (un) un.onclick = async () => { for (const g of S.library.filter((x) => x.hidden)) await setGame(g, { hidden: null }); toast('All games unhidden'); drawTab(); rebuild(); };
}
function setDraft(k, v) {
  const p = k.split('.');
  if (p[0] === 'sys') { draft.systems[p[1]] = draft.systems[p[1]] || {}; draft.systems[p[1]][p[2]] = v; }
  else if (p[0] === 'fr') draft.franchises[+p[1]][p[2]] = v;
  else if (p[0] === 'cg') draft.customGames[+p[1]][p[2]] = v;
  else draft[k] = v;
  if (k === 'musicVolume' && !audio.paused) audio.volume = v;
}
// settings added later; saved like the rest
const EXTRA_KEYS = ['launcherLowGpu', 'backToLauncher', 'padCloseCombo', 'homeButton', 'padCloseAny', 'padMouse', 'padMouseSpeed', 'storeOn', 'randomOn', 'randomBtn', 'randomFrom', 'backlogOn', 'hltbOn', 'priceOn', 'newsOn', 'trailersOn', 'trailerSound', 'trailerDelay', 'sessionMins', 'virusOn', 'virusDownloads', 'virusQuickHours', 'virusFullDays', 'musicMatchLocal', 'musicSteamOst', 'spotifyOst', 'musicGenerated', 'ytOst', 'aiOn', 'achPopups', 'captureOn', 'autoUpdate', 'launchDelay', 'perfMode'];
async function saveSettings() {
  draft.franchises = draft.franchises.filter((f) => f.name && f.name.trim());
  draft.customGames = draft.customGames.filter((g) => g.name && g.target);
  const patch = {};
  for (const k of [...EXTRA_KEYS, 'systems', 'franchises', 'customGames', 'music', 'musicVolume', 'sounds', 'steamPath', 'groupConsoles', 'minimizeOnLaunch', 'startFullscreen',
    'musicSource', 'playlist', 'shuffle', 'bgVolume', 'musicInBackground', 'spotifyPauseOnLaunch', 'startWithWindows', 'rememberLast', 'showClock', 'showHints', 'bgDim', 'theme', 'autoFolders', 'autoWatch', 'autoEmulators', 'gameBoost', 'gameFreeUp', 'ytMode', 'saveAuto', 'saveKeep', 'saveDir', 'discordId', 'sleepMins', 'consoleSounds', 'controllerOverride', 'xboxGames', 'gamePassAll', 'steamApiKey', 'boxStyle', 'raUser', 'raKey', 'sleepNews', 'pcFolders', 'browserShrink', 'emuUpdateCheck', 'padProfiles', 'ds4Default', 'wakeToLauncher', 'batteryWarn', 'boostWhenPlugged', 'crashHelper', 'sleepRecap', 'themePack', 'recentMax', 'mode']) patch[k] = k === 'saveKeep' || k === 'sleepMins' ? +draft[k] : draft[k];
  await window.api.saveConfig(patch);
  Object.assign(S.config, patch);
  window.api.loginItem();
  window.api.extras('discord');
  applyLook(); pl.volume = bgVol(); spPoll(); scheduleMusic();
  closeModal();
  toast('Scanning your games…');
  const st = await window.api.rescan();
  S = { ...S, ...st };
  sysById = Object.fromEntries(S.systems.map((s) => [s.id, s]));
  coverCache.forEach((v, k) => { if (v == null) coverCache.delete(k); });
  rebuild();
  toast(`Found ${S.library.length} games`);
}

/* =====================================================================
   Input: mouse, keyboard, controller
   ===================================================================== */
let toastT;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

$('#prevBtn').onclick = () => move(-1);
$('#nextBtn').onclick = () => move(1);
$('#optBtn') && ($('#optBtn').onclick = openItemOptions);
$('#backBtn').onclick = back;
$('#playBtn').onclick = activate;
$('#settingsBtn').onclick = openSettings;
document.querySelectorAll('[data-win]').forEach((b) => (b.onclick = () => window.api.win(b.dataset.win)));
let wheelLock = 0;
window.addEventListener('wheel', (e) => {
  if (modalOpen) return;
  const now = Date.now(); if (now - wheelLock < 90) return; wheelLock = now;
  if (typeof L !== 'undefined' && L.on) { if (layTop().kind === 'library') return; layInput((e.deltaY || e.deltaX) > 0 ? 'right' : 'left'); return; }
  move((e.deltaY || e.deltaX) > 0 ? 1 : -1);
}, { passive: true });

document.addEventListener('mousedown', () => { lastInput = 'kb'; }, true);
document.addEventListener('keydown', (e) => {
  if (launchPending) { e.preventDefault(); if (e.key === 'Escape' || e.key === 'Backspace') launchPending(false); else if (e.key === 'Enter' || e.key === ' ') launchPending(true); return; }
  if (wakeUp()) { e.preventDefault(); return; }
  lastInput = 'kb';
  if (osk) {
    if (e.key === 'Escape') oskClose(false);
    else if (e.key === 'Enter') oskClose(true);
    else if (e.key === 'Backspace') { osk.value = osk.value.slice(0, -1); oskDraw(); }
    else if (e.key.length === 1) { osk.value += e.key; oskDraw(); }
    e.preventDefault(); return;
  }
  if (lb) { const m = { ArrowLeft: 'left', ArrowRight: 'right', Escape: 'b', Enter: 'b' }[e.key]; if (m) { lbPad(m); e.preventDefault(); } return; }
  if (pk) {
    const m = { ArrowDown: 'down', ArrowUp: 'up', ArrowRight: 'right', ArrowLeft: 'left', Enter: 'a', Backspace: 'b', Escape: 'start' }[e.key];
    if (m) { pkPad(m); e.preventDefault(); }
    return;
  }
  if (modalOpen) {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox';
    if (e.key === 'Escape') closeModal();
    else if (!typing && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) { modalMove(1); e.preventDefault(); }
    else if (!typing && (e.key === 'ArrowUp' || e.key === 'ArrowLeft')) { modalMove(-1); e.preventDefault(); }
    else if (!typing && e.key === 'Enter' && modalFocus >= 0) { modalActivate(); e.preventDefault(); }
    return;
  }
  if (typeof L !== 'undefined' && L.on) {
    const k = { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down', Enter: 'a', ' ': 'a', Escape: 'b', Backspace: 'b', PageUp: 'lb', PageDown: 'rb', ContextMenu: 'x', Tab: e.shiftKey ? 'lb' : 'rb' }[e.key] || { o: 'x', f: 'y', s: 'start', q: 'lb', e: 'rb' }[e.key.toLowerCase()];
    if (k) { e.preventDefault(); layInput(k); return; }
    if (e.key.toLowerCase() === 'i' && L.focus && L.focus.kind === 'game') return openInfo(L.focus.game);
    if (e.key.toLowerCase() === 'n' || e.key === 'MediaTrackNext') return musicNext(1);
    if (e.key.toLowerCase() === 'b' || e.key === 'MediaTrackPrevious') return musicNext(-1);
    if (e.key.toLowerCase() === 'm' || e.key === 'MediaPlayPause') return musicToggle();
    if (e.key.toLowerCase() === 'r' && typeof pickRandomGame === 'function' && S.config.randomOn !== false) return pickRandomGame();
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(-1);
  else if (e.key === 'PageDown') move(5);
  else if (e.key === 'PageUp') move(-5);
  else if (e.key === 'Enter' || e.key === ' ') activate();
  else if (e.key === 'Escape' || e.key === 'Backspace') back();
  else if (e.key.toLowerCase() === 'f') toggleFav();
  else if (e.key.toLowerCase() === 'i') { const it = view().items[view().sel]; if (it && it.kind === 'game') openInfo(it.game); }
  else if (e.key.toLowerCase() === 'o' || e.key === 'ContextMenu') openItemOptions();
  else if (e.key.toLowerCase() === 's') openSettings();
  else if (e.key.toLowerCase() === 'n' || e.key === 'MediaTrackNext') musicNext(1);
  else if (e.key.toLowerCase() === 'b' || e.key === 'MediaTrackPrevious') musicNext(-1);
  else if (e.key.toLowerCase() === 'm' || e.key === 'MediaPlayPause') musicToggle();
});

// Controller (DualSense / Xbox / any standard-mapped pad)
const padPrev = {}; const padRepeat = {};
let padStyle = null;
function padPress(btn) {
  if (btn === 'view') return window.api.win('full'); // Share / Select: fullscreen on or off, whatever is open (also from the phone remote)
  if (launchPending) { if (btn === 'b') launchPending(false); else if (btn === 'a') launchPending(true); return; }
  if (typeof L !== 'undefined' && L.bootSkip && L.bootSkip()) return;
  if (wakeUp()) return;
  lastInput = 'pad';
  if (osk) return oskPad(btn);
  if (pk) return pkPad(btn);
  if (lb) return lbPad(btn);
  if (!modalOpen && S.config.randomBtn && btn === S.config.randomBtn && S.config.randomOn !== false && !(typeof L !== 'undefined' && L.on)) return pickRandomGame();
  if (modalOpen) {
    if (btn === 'down') modalMove(1);
    else if (btn === 'up') modalMove(-1);
    else if (btn === 'right') modalSide(1);
    else if (btn === 'left') modalSide(-1);
    else if (btn === 'rb') modalTab(1);
    else if (btn === 'lb') modalTab(-1);
    else if (btn === 'a') modalActivate();
    else if (btn === 'b') { const c = $('#sCancel') || $('#mx'); c ? c.click() : closeModal(); }
    else if (btn === 'start') { const sv = $('#sSave'); sv ? sv.click() : closeModal(); }
    return;
  }
  if (typeof L !== 'undefined' && L.on) { layInput(btn); return; }
  if (S.config.randomBtn && btn === S.config.randomBtn && S.config.randomOn !== false && typeof pickRandomGame === 'function') return pickRandomGame();
  ({ left: () => move(-1), right: () => move(1), up: () => move(-1), down: () => move(1), lb: () => move(-5), rb: () => move(5),
     a: activate, b: back, x: openItemOptions, y: toggleFav, start: openSettings, l3: musicToggle, r3: () => musicNext(1) })[btn]?.();
}
// a small controller log in the launcher's settings folder (padlog.txt), to find out why a controller isn't read
function padLog(pads) {
  const now = Date.now(); if (now - (padLog.t || 0) < 1000) return; padLog.t = now;
  const sig = pads.map((p) => p.id + '|' + p.mapping + '|' + p.buttons.map((b, i) => (b.pressed ? i : '')).filter((x) => x !== '').join(',') + '|' + p.axes.map((a) => (Math.abs(a) > 0.5 ? a.toFixed(1) : 0)).join(',')).join(' ;; ') + ' focus=' + document.hasFocus() + ' hidden=' + document.hidden;
  if (sig === padLog.last) return; padLog.last = sig; window.api.feat('pad-log', sig);
}
// PS / Xbox / Home button: close anything open and go back to the first screen of the home menu
function goHomeScreen() {
  const now = Date.now(); if (now - (goHomeScreen.t || 0) < 600) return; goHomeScreen.t = now;
  lastInput = 'pad';
  try { if (lb) closeLightbox(); } catch {}
  try { if (osk) oskClose(false); } catch {}
  try { if (pk) pkClose(null); } catch {}
  try { if (modalOpen) closeModal(); } catch {}
  try { if (ytOpen) window.api.tools('yt-close'); } catch {}
  try {
    if (typeof L !== 'undefined' && L.on) { if (L.ctx.length > 1) L.ctx = [L.ctx[0]]; L.def.draw(); }
    else if (stack.length > 1) { clearShelf(); stack = [stack[0]]; render(true); }
  } catch {}
}
function pollPads() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  try { padLog(pads); } catch {}
  const style = pads.length ? PADS[padModel(pads[0].id)].style : 'kb';
  const pid = pads.length ? pads[0].id : null;
  if (pid !== pollPads.last) { pollPads.last = pid; drawPad(pid); if (pid) watchBattery(); }
  // Share / Select / View button: fullscreen on or off from anywhere in Aero Launcher (menus, Settings, keyboard, every home-screen style).
  // It's read even when a menu or the YouTube player has the focus; the launcher only changes when it's the window in front, so games keep their own Share button.
  if (pads.length) {
    let shareNow = false;
    for (const p of pads) { const raw = p.mapping !== 'standard' && /054c|dualsense|dualshock|^wireless controller/i.test(p.id) && !/xbox|045e/i.test(p.id); const sb = p.buttons[raw ? 9 : 8]; if (sb && sb.pressed && (p.mapping === 'standard' || raw)) shareNow = true; }
    if (shareNow && !padPrev.share) window.api.win('full-front');
    padPrev.share = shareNow;
  }
  if (style !== padStyle) { padStyle = style; drawHints(); }
  if (pads.length && document.hasFocus() && !document.hidden) {
    // read every connected pad (Steam and DS4Windows can add a second, virtual one), and fix PlayStation pads
    // that Windows reports without the standard layout, where ✕ is button 1 instead of button 0
    const state = { a: false, b: false, x: false, y: false, lb: false, rb: false, start: false, view: false, l3: false, r3: false, up: false, down: false, left: false, right: false };
    // use proper controllers only: other devices Windows lists as "gamepads" (sensors, wheels, odd receivers) can sit
    // with a stick or button stuck on, which would make the launcher scroll by itself or ignore presses
    const isPS = (p) => /054c|dualsense|dualshock|^wireless controller/i.test(p.id) && !/xbox|045e/i.test(p.id);
    let use = pads.filter((p) => p.mapping === 'standard' || isPS(p));
    if (!use.length) use = [pads[0]];
    for (const p of use) {
      const raw = p.mapping !== 'standard' && isPS(p);
      const map = raw ? [1, 2, 0, 3, 4, 5, 8, 9, 10, 11, 6, 7] : [0, 1, 2, 3, 4, 5, 9, 8, 10, 11, 12, 13]; // a b x y lb rb start view l3 r3
      const B = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const k = ['a', 'b', 'x', 'y', 'lb', 'rb', 'start', 'view', 'l3', 'r3'];
      k.forEach((n, i) => { if (B(map[i])) state[n] = true; });
      if (raw) { const h = p.axes[9]; const hat = h != null && h >= -1.05 && h <= 1.05 ? Math.round((h + 1) * 3.5) : -1; if (hat === 0 || hat === 1 || hat === 7) state.up = true; if (hat >= 1 && hat <= 3) state.right = true; if (hat >= 3 && hat <= 5) state.down = true; if (hat >= 5 && hat <= 7) state.left = true; }
      else { if (B(12)) state.up = true; if (B(13)) state.down = true; if (B(14)) state.left = true; if (B(15)) state.right = true; }
      if (ay < -0.6) state.up = true; if (ay > 0.6) state.down = true; if (ax < -0.6) state.left = true; if (ax > 0.6) state.right = true;
    }
    let homeNow = false;
    for (const p of use) { const raw = p.mapping !== 'standard' && isPS(p); const hb = p.buttons[raw ? 12 : 16]; if (hb && hb.pressed) homeNow = true; }
    if (homeNow && !padPrev.home && S.config.homeButton !== false) goHomeScreen();
    padPrev.home = homeNow;
    const now = performance.now();
    for (const k in state) {
      if (k === 'view') { padPrev[k] = state[k]; continue; } // handled above, so it works everywhere
      if (state[k] && !padPrev[k]) { padPress(k); padRepeat[k] = now + 380; }
      else if (state[k] && ['left', 'right', 'up', 'down', 'lb', 'rb'].includes(k) && now > padRepeat[k]) { padPress(k); padRepeat[k] = now + 110; }
      padPrev[k] = state[k];
    }
  }
  // no controller connected: check twice a second instead of every frame (saves power on slower PCs)
  if (pads.length) requestAnimationFrame(pollPads); else setTimeout(() => requestAnimationFrame(pollPads), 500);
}
function drawHints() {
  if (typeof layHints === 'function') layHints();
  const h = {
    ps: [['✕', 'Play / Open'], ['○', 'Back'], ['□', 'Options & music'], ['△', 'Favourite'], ['L1 R1', 'Jump'], ['L3', 'Pause music'], ['R3', 'Next song'], ['☰', 'Settings'], ['Share', 'Fullscreen']],
    xbox: [['A', 'Play / Open'], ['B', 'Back'], ['X', 'Options & music'], ['Y', 'Favourite'], ['LB RB', 'Jump'], ['LS', 'Pause music'], ['RS', 'Next song'], ['☰', 'Settings'], ['View', 'Fullscreen']],
    switch: [['B', 'Play / Open'], ['A', 'Back'], ['Y', 'Options & music'], ['X', 'Favourite'], ['L R', 'Jump'], ['L3', 'Pause music'], ['R3', 'Next song'], ['+', 'Settings'], ['−', 'Fullscreen']],
    kb: [['Enter', 'Play / Open'], ['Esc', 'Back'], ['Right-click', 'Options & music'], ['F', 'Favourite'], ['M', 'Pause music'], ['N', 'Next song'], ['F11', 'Fullscreen']],
  }[padStyle || 'kb'];
  $('#hints').innerHTML = h.map(([k, t]) => `<b>${k}</b>${t}`).join('');
}

/* ----- look settings, clock, remember last box ----- */
// Smooth mode for slower PCs: fewer blurs, shadows and moving backgrounds. "Auto" turns it on for PCs with 4 or fewer processor threads or 4 GB of memory or less.
function perfLow() { const m = S.config.perfMode || 'auto'; if (m === 'low') return true; if (m === 'high') return false; return (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4; }
function applyPerf() { document.body.classList.toggle('lowfx', perfLow()); }
function applyLook() {
  applyPerf();
  document.body.classList.toggle('dark', S.config.theme === 'dark');
  const pk = pack(), R = document.documentElement.style;
  document.body.classList.toggle('packed', !!pk);
  if (pk) { R.setProperty('--btnA', pk.btn[0]); R.setProperty('--btnB', pk.btn[1]); R.setProperty('--btnC', pk.btn[2]); R.setProperty('--btn2A', pk.btn2[0]); R.setProperty('--btn2B', pk.btn2[1]); R.setProperty('--btn2C', pk.btn2[2]); R.setProperty('--btnText', pk.btnText || '#fff'); }
  document.documentElement.style.setProperty('--bgDim', S.config.bgDim || 0);
  document.body.classList.toggle('nohints', S.config.showHints === false);
  $('#clock').classList.toggle('hidden', S.config.showClock === false);
  drawClock(); drawNowPlaying();
}
function drawClock() {
  const d = new Date();
  $('#clock').innerHTML = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '<small>' + d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase() + '</small>';
}
setInterval(() => S && S.config && drawClock(), 10000);
let lastSaveT = null;
function rememberTop() {
  if (typeof L !== 'undefined' && L.on) return;
  if (!S.config || S.config.rememberLast === false || stack.length !== 1) return;
  const it = stack[0].items[stack[0].sel]; if (!it || it.key === S.config.lastTop) return;
  S.config.lastTop = it.key;
  clearTimeout(lastSaveT); lastSaveT = setTimeout(() => window.api.saveConfig({ lastTop: S.config.lastTop }), 1500);
}

/* =====================================================================
   Scaling & start
   ===================================================================== */
function fit() {
  const s = Math.min(innerWidth / 1600, innerHeight / 900);
  const st = $('#stage');
  st.style.transform = `scale(${s})`;
  st.style.left = (innerWidth - 1600 * s) / 2 + 'px';
  st.style.top = (innerHeight - 900 * s) / 2 + 'px';
}
window.addEventListener('resize', fit);
fit();

(async function start() {
  // wait until every script on the page has loaded (the home screen styles come after this file),
  // otherwise a quick start could skip your saved style and open on Aero Original
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  const st = await window.api.getState();
  S = st;
  S.config.boxMusic = S.config.boxMusic || {}; S.config.backgrounds = S.config.backgrounds || {}; S.config.boxArt = S.config.boxArt || {};
  sysById = Object.fromEntries(S.systems.map((s) => [s.id, s]));
  stack = [buildTop()];
  if (S.config.rememberLast !== false && S.config.lastTop) { const i = stack[0].items.findIndex((x) => x.key === S.config.lastTop); if (i >= 0) stack[0].sel = i; }
  render(true);
  drawHints();
  applyLook();
  if (typeof layApply === 'function') { layApply(true); layStartup(); }
  $('#npPlay').onclick = () => (S.config.musicSource === 'spotify' && (sp.state === 'closed') ? window.api.spotify('open').then(() => setTimeout(spPoll, 3000)) : musicToggle());
  $('#npNext').onclick = () => musicNext(1);
  $('#npPrev').onclick = () => musicNext(-1);
  spPoll();
  scheduleMusic();
  window.api.onLibrary(onLibraryChanged);
  window.api.onCrashed(onCrashed);
  window.api.onFinder(finderEvent);
  window.api.onUpdate((d) => { if (d.info) { updBanner(d.info); updPopupOnce(d.info); } if (d.pct != null) { const e = $('#updPct'); if (e) e.textContent = d.pct + '%'; } });
  window.api.onVirus((d) => { if (d && d.result && d.result.ok && !d.result.clean) toast('⚠ Virus check: ' + (d.result.threats || []).join(', ') + ' found. ' + (d.result.note || ''), 7000); });
  window.api.onEmuUpdates((l) => { S.config.emuUpdates = { t: Date.now(), list: l || [] }; drawUpdateDot(); if (l && l.some((x) => x.update) && S.config.emuUpdateCheck !== false) toast('Emulator update ready • Settings → Storage & Updates'); });
  drawUpdateDot();
  window.api.onYt(onYtState);
  window.api.onVisible((v) => { document.body.classList.toggle('paused', !v); document.querySelectorAll('.bglayer video, #layBg video, #lay video').forEach((x) => (v ? x.play().catch(() => {}) : x.pause())); });
  window.api.onRemote((k) => { lastInput = 'pad'; padPress(k); });
  window.api.onGoHome && window.api.onGoHome(() => goHomeScreen());
  window.api.onPadClosed && window.api.onPadClosed((n) => toast('Closed ' + (n || 'the game')));
  window.api.onPlayed((d) => {
    const g = S.library.find((x) => x.id === d.id); if (g) { g.playtime = d.playtime; if (d.resume) g.resume = d.resume; }
    S.config.playLog = d.playLog;
    if (d.secs >= 60) toast(`Played ${g ? g.name : ''} for ${fmtTime(d.secs)}`, 3500);
    rebuild();
  });
  $('#ytClose').onclick = () => window.api.tools('yt-close');
  window.addEventListener('focus', () => window.api.checkNew());
  requestAnimationFrame(pollPads);
})();
function onLibraryChanged(st) {
  const keep = { theme: S.config.theme, launcherBg: S.config.launcherBg };
  S = { ...S, config: { ...st.config, ...keep }, systems: st.systems, library: st.library, steamFound: st.steamFound };
  S.config.boxMusic = S.config.boxMusic || {}; S.config.backgrounds = S.config.backgrounds || {}; S.config.boxArt = S.config.boxArt || {};
  sysById = Object.fromEntries(S.systems.map((s) => [s.id, s]));
  coverCache.forEach((v, k) => { if (v == null) coverCache.delete(k); });
  if (st.profile) { S.config.theme = st.config.theme; if (typeof layApply === 'function') layApply(true); if (!(typeof L !== 'undefined' && L.on)) { stack = [buildTop()]; clearShelf(); render(true); } applyLook(); return; }
  rebuild();
  const a = st.added || [];
  if (a.length === 1) toast(`New game: ${a[0].name} → ${a[0].system}`, 4000);
  else if (a.length > 1) toast(`${a.length} new games added`, 4000);
}
