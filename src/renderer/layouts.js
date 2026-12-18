/* =====================================================================
   Aero Launcher home screen layouts
   Every layout uses the same games, boxes, music, covers, options menu, Settings and controller
   buttons as the Aero coverflow. Only the look and the way you move around changes.
   Logos are always the Aero Launcher logo; icons, sounds and artwork are Aero's own.
   ===================================================================== */
const LAYOUTS = {};
const L = { on: false, id: 'aero', def: null, ctx: [], root: null, bg: null, focus: null, raf: 0 };
const LAY_COMMON = { cats: true, dark: null, accent: '', wallpaper: '', wallpaperVideo: false, tile: 'm', clock: true, hints: true, motion: 'normal', startup: 'launch', soundPack: 'auto', content: true, name: '' };

function layEntry(id) {
  id = id || S.config.layout || 'aero';
  if (id.startsWith('my-')) { const m = (S.config.myLayouts || []).find((x) => x.id === id); if (m && LAYOUTS[m.base]) return { id, base: m.base, opts: m.opts || {}, name: m.name }; return { id: 'aero', base: 'aero', opts: {} }; }
  return LAYOUTS[id] ? { id, base: id, opts: ((S.config.layoutOpts || {})[id]) || {} } : { id: 'aero', base: 'aero', opts: {} };
}
function layOpts() { const e = layEntry(L.id); const d = LAYOUTS[e.base] || {}; return { ...LAY_COMMON, ...(d.defaults || {}), ...e.opts }; }
// One light/dark setting for everything: "Match the style" (auto), Dark or Light
function layDark() { const m = S.config.mode || 'auto'; if (m === 'dark') return true; if (m === 'light') return false; const o = layOpts(); const d = LAYOUTS[layEntry(L.id).base] || {}; return o.dark == null ? !!d.darkDefault : !!o.dark; }
async function setMode(m) {
  const patch = { mode: m }; if (m !== 'auto') patch.theme = m;
  Object.assign(S.config, patch); if (typeof draft !== 'undefined' && draft) Object.assign(draft, patch);
  await window.api.saveConfig(patch); applyLook(); if (typeof bgKey !== 'undefined') { bgKey = null; applyBackground(); } layApply();
}

const layOn = () => L.on;

/* ---------- data ---------- */
function layRecent(n) {
  const G = games();
  const played = G.filter(inRecent).sort((a, b) => b.lastPlayed - a.lastPlayed);
  const rest = G.filter((g) => !inRecent(g)).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || byName(a, b));
  const pins = (S.config.pins || []).map((id) => G.find((g) => g.id === id)).filter(Boolean);
  const out = [...pins]; for (const g of played.concat(rest)) if (!out.includes(g)) out.push(g);
  return out.slice(0, n);
}
function layBoxes() { return buildTop().items.filter((c) => c.kind === 'cat'); }
// boxes for library filters: the home boxes, with consoles listed out of the PlayStation / Nintendo / Xbox boxes
function layFilters() {
  const out = [{ key: 'all', name: 'All games', games: games().slice().sort(byName) }];
  const pins = (S.config.pins || []).map((id) => S.library.find((g) => g.id === id)).filter((g) => g && !g.hidden);
  if (pins.length) out.push({ key: 'pins', name: 'My Pins', games: pins });
  if (S.config.backlogOn !== false) for (const [k, t] of [['playing', 'Playing'], ['wishlist', 'Want to play'], ['finished', 'Finished'], ['100', '100%']]) { const l = games().filter((g) => g.backlog === k); if (l.length) out.push({ key: 'bl:' + k, name: t, games: l.sort(byName) }); }
  for (const b of layBoxes()) {
    if (b.key === 'all') continue;
    if (b.consoles) { const withGames = b.consoles.filter((c) => c.games.length); if (b.key === 'cols') out.push(...withGames.map((c) => ({ key: c.key, name: c.name, games: c.games, cat: c }))); else { out.push({ key: b.key, name: b.name, games: b.games, cat: b }); out.push(...withGames.map((c) => ({ key: c.key, name: c.name, games: c.games, cat: c, sub: true }))); } }
    else out.push({ key: b.key, name: b.name, games: b.games, cat: b });
  }
  return out.filter((f) => f.games.length);
}
// the console and store boxes (PS2, Switch, Steam, Xbox…) with games in them, for the home screens
function layCats() {
  if (layOpts().cats === false) return [];
  const seen = new Set();
  return layFilters().filter((f) => f.cat && f.cat.kind === 'cat' && !f.cat.consoles && !['fav', 'recent', 'all', 'cols'].includes(f.cat.key) && !seen.has(f.cat.key) && seen.add(f.cat.key)).map((f) => f.cat);
}
function heroUrl(g) {
  if (!g) return null;
  if (g.source === 'steam' && g.appid) return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${g.appid}/library_hero.jpg`;
  return null;
}
const sysShort = (g) => (g.system === 'steam' ? 'Steam' : sysName(g.system));

/* ---------- covers inside layouts (lazy, only when visible) ---------- */
let layIO = null;
function covHTML(g, cls = '') {
  const badge = (g.needsUpdate && S.config.newsOn !== false ? '<b class="lupd" title="Update ready">⬆</b>' : '') + (g.source === 'xbox' && !g.installed ? '<b class="ldl" title="Needs downloading">⬇</b>' : '');
  return `<div class="lcov ${cls}" data-cov="${esc(g.id)}" style="--sc:${sysColor(g.system)}"><div class="lph"><span>${esc(g.name)}</span><i>${esc(sysShort(g))}</i></div>${badge}</div>`;
}
function covFill(el) {
  const id = el.dataset.cov; if (!id || el.dataset.done) return;
  if (S.config.boxStyle === 'names') { el.classList.add('named'); return; } // "Names only": every game in the same plain box
  el.dataset.done = '1';
  const put = (c) => {
    if (!c || !el.isConnected) return;
    const g = S.library.find((x) => x.id === id);
    const mode = (g && g.coverFit) || 'auto';
    el.insertAdjacentHTML('beforeend', `<img class="lbg" src="${c.url}" draggable="false"><img class="limg ${c.wide ? 'wide' : ''} ${c.square ? 'sq' : ''}" data-fit="${mode}" src="${c.url}" draggable="false">`);
    const im = el.querySelector('.limg');
    im.onload = () => {
      const bw = el.clientWidth, bh = el.clientHeight; el.classList.add('has'); if (!bw || !bh) return;
      const off = Math.abs(Math.log((im.naturalWidth / im.naturalHeight) / (bw / bh)));
      // tiles marked "cfill" are icon-style squares: crop the cover to fill them, like console home screens do
      const whole = el.classList.contains('cfill') ? (mode === 'fit' || (c.wide && off > 0.5)) : (mode === 'fit' || c.wide || c.square || (mode === 'auto' && off > 0.16));
      el.classList.toggle('whole', !!(whole && mode !== 'fill'));
    };
  };
  if (coverCache.has(id)) put(coverCache.get(id)); else { getCover(id); onCover(id, put); }
}
/* Game rows (Club, Dragon Café, Shinobi): the games sit on a track that slides with a transform instead of a
   scrolling box. Scrolling boxes inside the scaled home screen can be reset to the start, or drawn with cards
   missing, on some laptops' graphics; a transform can't be. */
function layRowHTML(row, html) { row.innerHTML = `<div class="ltrack">${html}</div>`; row._x = null; return row.firstElementChild; }
function layRowTo(row, i) {
  const tr = row && row.firstElementChild; if (!tr || !tr.classList.contains('ltrack')) return;
  const s = tr.children[i]; if (!s) return;
  const cs = getComputedStyle(row); const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
  const view = row.clientWidth - pl - pr; const max = Math.max(0, tr.offsetWidth - view);
  const x = Math.round(Math.max(0, Math.min(max, s.offsetLeft + s.offsetWidth / 2 - view / 2)));
  row.scrollLeft = 0;
  if (row._x == null) { tr.style.transition = 'none'; tr.style.transform = `translateX(${-x}px)`; void tr.offsetWidth; tr.style.transition = ''; }
  else if (row._x !== x) tr.style.transform = `translateX(${-x}px)`;
  row._x = x;
}
function covHydrate(root) {
  if (!layIO) layIO = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) { layIO.unobserve(e.target); covFill(e.target); } }, { rootMargin: '300px' });
  root.querySelectorAll('[data-cov]:not([data-done])').forEach((el) => layIO.observe(el));
}
// a box (console / collection / Steam...) drawn as a tile
const CONSOLE_PICS = new Set(['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'vita', 'nes', 'snes', 'n64', 'gamecube', 'wii', 'wiiu', 'switch', 'gb', 'gbc', 'gba', 'ds', '3ds', 'vb', 'xbox', 'xbox360', 'xboxone', 'xboxseries']);
const FAM_PIC = { 'fam:PlayStation': 'ps5', 'fam:Nintendo': 'switch', 'fam:Xbox': 'xboxseries' };
function boxHTML(c, cls = '') {
  const sid = c.key.startsWith('sys:') ? c.key.slice(4) : FAM_PIC[c.key];
  const art = S.config.boxArt[c.key];
  const th = themeFor(c);
  let inner;
  if (art) inner = `<img class="limg" src="${art}">`;
  else if (sid && CONSOLE_PICS.has(sid)) inner = `<img class="lphoto" src="consoles/${sid}.jpg" draggable="false">`;
  else { const gs = c.games.slice(0, 4); inner = gs.length ? `<div class="lcol n${gs.length}">${gs.map((g) => covHTML(g)).join('')}</div>` : ''; }
  return `<div class="lbox ${cls}" style="--a:${th.a};--b:${th.b}">${inner}<div class="lbname">${esc(c.name)}</div></div>`;
}

/* ---------- icons (Aero's own, simple shapes) ---------- */
const LI = {
  store: '<path d="M6 9h20l-2 15H8z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M11 9a5 5 0 0 1 10 0" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  library: '<rect x="5" y="6" width="5" height="20" rx="1.5" fill="currentColor"/><rect x="12" y="6" width="5" height="20" rx="1.5" fill="currentColor"/><rect x="19" y="8" width="5" height="18" rx="1.5" transform="rotate(-12 21 17)" fill="currentColor"/>',
  settings: '<circle cx="16" cy="16" r="4.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M7.5 24.5l2.8-2.8M21.7 10.3l2.8-2.8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  search: '<circle cx="14" cy="14" r="7.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M19.5 19.5L26 26" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  power: '<path d="M16 5v10" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M10 8.5a9.5 9.5 0 1 0 12 0" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  bell: '<path d="M9 21V14a7 7 0 0 1 14 0v7l2 3H7z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M13.5 26a2.5 2.5 0 0 0 5 0" fill="currentColor"/>',
  friends: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><circle cx="22" cy="13" r="3.5" fill="currentColor" opacity=".7"/><path d="M4 26c0-5 3.5-8 8-8s8 3 8 8z" fill="currentColor"/><path d="M19 19.5c4 0 8 2 8 6.5h-6" fill="currentColor" opacity=".7"/>',
  trophy: '<path d="M10 6h12v6a6 6 0 0 1-12 0z" fill="currentColor"/><path d="M10 8H6a4 4 0 0 0 4 6M22 8h4a4 4 0 0 1-4 6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 18h4v4h3v3H11v-3h3z" fill="currentColor"/>',
  music: '<path d="M12 22V8l12-3v14" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="9" cy="22" r="3.5" fill="currentColor"/><circle cx="21" cy="19" r="3.5" fill="currentColor"/>',
  photo: '<rect x="5" y="8" width="22" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="14" r="2.5" fill="currentColor"/><path d="M7 22l6-5 4 3 4-4 4 4v2z" fill="currentColor"/>',
  pad: '<path d="M9 10h14a6 6 0 0 1 6 6l-1 5a3.5 3.5 0 0 1-6 1.5L20 20h-8l-2 2.5A3.5 3.5 0 0 1 4 21l-1-5a6 6 0 0 1 6-6z" fill="currentColor"/><path d="M9.5 13.5v5M7 16h5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="21" cy="14.5" r="1.3" fill="#fff"/><circle cx="23.5" cy="17" r="1.3" fill="#fff"/>',
  random: '<path d="M5 10h5l12 12h5M5 22h5l3-3M19 13l3-3h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 7l3 3-3 3M24 19l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M16 4l3.6 7.6 8.2 1-6 5.7 1.5 8.2L16 22.6l-7.3 3.9 1.5-8.2-6-5.7 8.2-1z" fill="currentColor"/>',
  clock: '<circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 9v7l5 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  folder: '<path d="M4 9a2 2 0 0 1 2-2h7l3 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="currentColor"/>',
  pin: '<path d="M12 4h8l-1 7 4 4H9l4-4zM16 15v12" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  home: '<path d="M4 15L16 5l12 10M8 12v14h6v-7h4v7h6V12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>',
  mail: '<rect x="4" y="8" width="24" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M5 10l11 8 11-8" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  info: '<circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 14v8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="10" r="1.8" fill="currentColor"/>',
  play: '<path d="M11 7l14 9-14 9z" fill="currentColor"/>',
  more: '<circle cx="8" cy="16" r="2.6" fill="currentColor"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/><circle cx="24" cy="16" r="2.6" fill="currentColor"/>',
  wifi: '<path d="M4 12a17 17 0 0 1 24 0M8 16a11 11 0 0 1 16 0M12 20a5 5 0 0 1 8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="24" r="2" fill="currentColor"/>',
  battery: '<rect x="3" y="10" width="23" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="6" y="13" width="14" height="6" rx="1" fill="currentColor"/><rect x="27" y="14" width="2.5" height="4" rx="1" fill="currentColor"/>',
  user: '<circle cx="16" cy="12" r="6" fill="currentColor"/><path d="M5 28c0-6 5-10 11-10s11 4 11 10z" fill="currentColor"/>',
  grid: '<rect x="5" y="5" width="9" height="9" rx="2" fill="currentColor"/><rect x="18" y="5" width="9" height="9" rx="2" fill="currentColor"/><rect x="5" y="18" width="9" height="9" rx="2" fill="currentColor"/><rect x="18" y="18" width="9" height="9" rx="2" fill="currentColor"/>',
  monitor: '<rect x="4" y="6" width="24" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 26h8M16 21v5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  handheld: '<rect x="3" y="9" width="26" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="10" y="12" width="12" height="8" rx="1" fill="currentColor"/><circle cx="6.5" cy="16" r="1.5" fill="currentColor"/><circle cx="25.5" cy="16" r="1.5" fill="currentColor"/>',
  disc: '<circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="16" cy="16" r="3" fill="currentColor"/><path d="M9 11a8 8 0 0 1 5-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  joystick: '<circle cx="16" cy="9" r="4.5" fill="currentColor"/><path d="M16 13v8" stroke="currentColor" stroke-width="3"/><path d="M6 22h20l2 5H4z" fill="currentColor"/>',
  brush: '<path d="M22 4l6 6-11 11-6-6z" fill="currentColor"/><path d="M10 17l5 5c-1 4-5 6-10 5 2-2 1-5 5-10z" fill="currentColor"/>',
};
const ico = (k, cls = '') => `<svg class="lico ${cls}" viewBox="0 0 32 32">${LI[k] || ''}</svg>`;

/* ---------- actions shared by every layout ---------- */
// "act" items are things like Store, Library and Settings that sit next to games in some layouts
const ACTS = {
  store: { name: 'Store', icon: 'store', run: () => (typeof openStore === 'function' ? openStore() : toast('The Store is coming soon')) },
  library: { name: 'Game Library', icon: 'library', run: () => layOpenLibrary() },
  settings: { name: 'Settings', icon: 'settings', run: () => openSettings() },
  layouts: { name: 'Change home screen', icon: 'brush', run: () => { tab = 'home'; openSettings(); } },
  random: { name: 'Pick a game for me', icon: 'random', run: () => (typeof pickRandomGame === 'function' ? pickRandomGame() : null) },
  power: { name: 'Close Aero Launcher', icon: 'power', run: () => confirmModal('Close Aero Launcher?', 'You can open it again from the desktop shortcut.', 'Close', () => window.api.win('close')) },
  friends: { name: 'Friends', icon: 'friends', run: () => { tab = 'friends'; openSettings(); } },
  shots: { name: 'Screenshots', icon: 'photo', run: () => { tab = 'shots'; openSettings(); } },
  stats: { name: 'Stats', icon: 'trophy', run: () => { tab = 'stats'; openSettings(); } },
  updates: { name: 'Updates', icon: 'bell', run: () => { tab = 'storage'; openSettings(); } },
  pad: { name: 'Controllers', icon: 'pad', run: () => { tab = 'tools'; openSettings(); } },
  music: { name: 'Music', icon: 'music', run: () => { tab = 'music'; openSettings(); } },
  cols: { name: 'My Collections', icon: 'folder', run: () => { const c = layBoxes().find((b) => b.key === 'cols'); if (c) layOpenCat(c); else toast('No collections yet. Add a game to one from its ⋯ / X menu.'); } },
};
const actItem = (k) => ({ kind: 'act', key: 'act:' + k, act: k, name: ACTS[k].name, icon: ACTS[k].icon });
function storeOn() { return S.config.storeOn !== false; }

// the proxy view: lets the existing Play / Options / Favourite / music code act on what the layout has selected
function layFocus(item, cat) {
  L.focus = item;
  stack = [{ key: cat ? cat.key : 'top', title: '', items: item ? [item] : [], sel: 0, cat: cat || null, lay: true }];
  scheduleMusic();
  if (L.def && L.def.onFocus) L.def.onFocus(item);
}
function layAct(item) {
  if (!item) return;
  if (item.kind === 'act') { sndPlay('open'); ACTS[item.act].run(); return; }
  if (item.kind === 'cat') { sndPlay('open'); return layOpenCat(item); }
  sndPlay('launch'); activate();
}
function layOptions(item) { if (!item) return; if (item.kind === 'act') { if (item.act === 'settings' || item.act === 'layouts') { tab = 'home'; openSettings(); } return; } sndPlay('open'); openItemOptions(); }
function layFav(item) { if (item && item.kind === 'game') { toggleFav(); } }

/* ---------- library (every layout has one, styled its own way) ---------- */
function layOpenLibrary(key, title) {
  const fs = layFilters();
  let fi = Math.max(0, fs.findIndex((f) => f.key === key));
  L.ctx.push({ kind: 'library', fi, sel: 0, title: title || 'Game Library' });
  L.def.draw();
}
function layOpenCat(c) {
  if (c.consoles && c.key !== 'cols') { const fs = layFilters(); const i = fs.findIndex((f) => f.key === c.key); L.ctx.push({ kind: 'library', fi: Math.max(0, i), sel: 0, title: c.name }); L.def.draw(); return; }
  if (c.key === 'cols') { L.ctx.push({ kind: 'library', fi: Math.max(0, layFilters().findIndex((f) => f.key.startsWith('col:'))), sel: 0, title: 'My Collections' }); L.def.draw(); return; }
  if (!c.games.length) { const s = sysById[c.key.slice(4)]; toast(s && !s.ext.length ? `${c.name} can't be emulated yet — add games in Settings → Shortcuts` : `No ${c.name} games yet — set up its emulator and games folder`, 3500); tab = s && !s.ext.length ? 'shortcuts' : 'consoles'; return openSettings(); }
  const fs = layFilters(); const i = fs.findIndex((f) => f.key === c.key);
  L.ctx.push({ kind: 'library', fi: Math.max(0, i), sel: 0, title: c.name }); L.def.draw();
}
const layTop = () => L.ctx[L.ctx.length - 1];
function layBack() { if (L.ctx.length > 1) { L.ctx.pop(); sndPlay('back'); L.def.draw(); return true; } return false; }

// generic library grid used by layouts that don't draw their own
function libDraw(host, opt = {}) {
  const c = layTop(); const fs = layFilters(); c.fi = Math.min(c.fi, fs.length - 1); const f = fs[c.fi] || { games: [], name: '' };
  const list = f.games; c.sel = Math.min(c.sel, Math.max(0, list.length - 1));
  host.innerHTML = `<div class="llib ${opt.cls || ''}">
    <div class="llib-head"><h2>${esc(c.title)}</h2><div class="llib-count">${list.length} game${list.length === 1 ? '' : 's'}</div></div>
    <div class="llib-tabs">${fs.map((x, i) => `<button class="llib-tab ${i === c.fi ? 'on' : ''} ${x.sub ? 'sub' : ''}" data-fi="${i}">${esc(x.name)}</button>`).join('')}</div>
    <div class="llib-grid" style="--cols:${opt.cols || 7}">${list.map((g, i) => `<div class="llib-it ${i === c.sel ? 'sel' : ''}" data-i="${i}">${covHTML(g)}<div class="llib-name">${esc(g.name)}</div></div>`).join('')}${list.length ? '' : '<div class="llib-empty">No games here yet</div>'}</div>
    <div class="llib-bar">${padLbl('lb')} ${padLbl('rb')} Change box <span></span>${padLbl('a')} Play ${padLbl('x')} Options ${padLbl('b')} Back</div></div>`;
  covHydrate(host);
  host.querySelectorAll('.llib-tab').forEach((b) => (b.onclick = () => { c.fi = +b.dataset.fi; c.sel = 0; sndPlay('tab'); L.def.draw(); }));
  host.querySelectorAll('.llib-it').forEach((b) => (b.onclick = () => { if (c.sel === +b.dataset.i) layAct(L.focus); else { c.sel = +b.dataset.i; libSel(host); } }));
  libSel(host, true);
}
function libSel(host, first) {
  const c = layTop(); const f = layFilters()[c.fi]; const g = f && f.games[c.sel];
  host.querySelectorAll('.llib-it.sel').forEach((e) => e.classList.remove('sel'));
  const el = host.querySelector(`.llib-it[data-i="${c.sel}"]`);
  if (el) { el.classList.add('sel'); el.scrollIntoView({ block: 'nearest', behavior: first || layOpts().motion === 'off' ? 'auto' : 'smooth' }); }
  const tabEl = host.querySelector('.llib-tab.on'); if (tabEl) tabEl.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  layFocus(g ? { kind: 'game', game: g, key: g.id } : null, f && f.cat);
}
function libInput(host, btn) {
  const c = layTop(); const fs = layFilters(); const f = fs[c.fi]; const n = f ? f.games.length : 0;
  const grid = host.querySelector('.llib-grid'); const cols = grid ? Math.max(1, Math.round(grid.clientWidth / ((grid.querySelector('.llib-it') || {}).offsetWidth + 16 || 200))) : 6;
  const mv = (d) => { const s = Math.max(0, Math.min(n - 1, c.sel + d)); if (s !== c.sel) { c.sel = s; sndPlay('move'); libSel(host); } };
  if (btn === 'left') mv(-1); else if (btn === 'right') mv(1); else if (btn === 'up') { if (c.sel < cols) return false; mv(-cols); } else if (btn === 'down') mv(cols);
  else if (btn === 'lb' || btn === 'rb') { c.fi = (c.fi + (btn === 'rb' ? 1 : -1) + fs.length) % fs.length; c.sel = 0; sndPlay('tab'); L.def.draw(); }
  else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
  else if (btn === 'b') layBack();
  else return false;
  return true;
}

/* ---------- controller button labels for hint bars ---------- */
function padLbl(k) {
  const m = {
    ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', start: 'OPTIONS' },
    xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', start: '☰' },
    switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', start: '+' },
    kb: { a: 'Enter', b: 'Esc', x: 'O', y: 'F', lb: 'PgUp', rb: 'PgDn', start: 'S' },
  }[padStyle || 'kb'];
  return `<kbd class="lk lk-${k}">${m[k] || k}</kbd>`;
}

/* ---------- clock / profile ---------- */
function layClock(fmt) {
  const d = new Date();
  if (fmt === 'ampm') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
// the name of whoever's playing: the same name everywhere (Profiles, the home screen and Settings)
function profileName() { const id = S.config.activeProfile || 'main'; const p = (S.config.profiles || []).find((x) => x.id === id); return ((p && p.name) || (id === 'main' ? S.config.profileName : '') || '').trim() || 'Player 1'; }
// the active profile's picture (or the plain person icon when there isn't one)
function profilePic() { const id = S.config.activeProfile || 'main'; const p = (S.config.profiles || []).find((x) => x.id === id); return (p && p.pic) || ''; }
function avIc() { const pic = profilePic(); return pic ? `<img class="avimg" src="${esc(pic)}" alt="">` : ico('user'); }
async function renameProfile(n) { n = String(n || '').trim().slice(0, 24); if (!n) return; const id = S.config.activeProfile || 'main'; let list = (S.config.profiles || []).slice(); if (!list.length) list = [{ id: 'main', name: 'Player 1' }]; if (list.some((x) => x.id === id)) list = list.map((x) => (x.id === id ? { ...x, name: n } : x)); else list.push({ id, name: n }); S.config.profiles = list; S.config.profileName = n; await window.api.saveConfig({ profiles: list, profileName: n }); if (typeof layRefresh === 'function') layRefresh(); }
function weekHours() { const log = S.config.playLog || {}; let t = 0; for (let i = 0; i < 7; i++) { const k = dayKeyJs(Date.now() - i * 864e5); for (const v of Object.values(log[k] || {})) t += v; } return t; }

/* ---------- mounting ---------- */
function layApply(first) {
  const e = layEntry();
  const id = e.base;
  const want = id !== 'aero';
  [...document.body.classList].forEach((c) => { if (c.startsWith('L-')) document.body.classList.remove(c); });
  if (!want) {
    if (L.on) { L.on = false; cancelAnimationFrame(L.raf); if (L.def && L.def.unmount) L.def.unmount(); $('#lay').innerHTML = ''; $('#layBg').innerHTML = ''; document.body.classList.remove('lay'); stack = [buildTop()]; clearShelf(); render(true); }
    L.id = e.id; L.def = null; applyLayVars(); return;
  }
  const changed = !L.on || L.id !== e.id;
  L.on = true; L.id = e.id; L.def = LAYOUTS[id];
  document.body.classList.add('lay', 'L-' + id);
  if (layDark()) document.body.classList.add('L-dark');
  applyLayVars();
  if (changed || first) { L.ctx = [{ kind: 'home', sel: L.def.homeSel ? L.def.homeSel() : 1 }]; clearShelf(); }
  $('#lay').className = 'lay-' + id;
  L.def.draw();
  layFit();
  layHints();
}
// a button guide along the bottom of every home screen style (Switch, PS3 and Xbox 360 draw their own, in their own look)
const OWN_HINTS = ['switch', 'ps3', 'x360', 'club', 'maid', 'shinobi'];
function layHints() {
  let el = $('#lhints'); if (!el) { el = document.createElement('div'); el.id = 'lhints'; document.body.appendChild(el); }
  const base = L.on && L.def ? layEntry(L.id).base : null;
  const inLib = L.ctx && L.ctx.length && L.ctx[L.ctx.length - 1].kind === 'library';
  if (!base || OWN_HINTS.includes(base) || inLib) { if (!el.hidden) { el.innerHTML = ''; el.hidden = true; } return; }
  const rnd = S.config.randomOn !== false && S.config.randomBtn ? [[S.config.randomBtn, 'Pick a game for me']] : [];
  const items = [['a', 'Select'], ['b', 'Back'], ['x', 'Options'], ['y', 'Favourite'], ['lb', ''], ['rb', 'Jump'], ['start', 'Settings'], ...rnd];
  const html = items.map(([k, t]) => `<span>${padLbl(k)}${t ? ' ' + esc(t) : ''}</span>`).join('');
  el.hidden = false; if (el.innerHTML !== html) el.innerHTML = html;
}
function applyLayVars() {
  const o = layOpts(); const R = document.documentElement.style;
  if (o.accent) R.setProperty('--lacc', o.accent); else R.removeProperty('--lacc');
  R.setProperty('--ltile', { s: 0.85, m: 1, l: 1.15 }[o.tile] || 1);
  document.body.classList.toggle('L-nomotion', o.motion === 'off');
  document.body.classList.toggle('L-slow', o.motion === 'calm');
  document.body.classList.toggle('L-noclock', o.clock === false);
  document.body.classList.toggle('L-nohints', o.hints === false);
}
// layouts are drawn on a 1600 × 900 canvas that's scaled to the window, like the Aero home screen
function layFit() {
  const el = $('#lay'); if (!el) return;
  const s = Math.min(innerWidth / 1600, innerHeight / 900);
  el.style.transform = `scale(${s})`;
  el.style.left = (innerWidth - 1600 * s) / 2 + 'px';
  el.style.top = (innerHeight - 900 * s) / 2 + 'px';
}
window.addEventListener('resize', layFit);
// wallpaper chosen in the layout's settings (photo or video), behind everything
function layWallpaper(defHTML) {
  const o = layOpts();
  if (o.wallpaper) return o.wallpaperVideo ? `<video class="lwall" src="${o.wallpaper}" autoplay muted loop playsinline></video>` : `<div class="lwall" style="background-image:url('${o.wallpaper}')"></div>`;
  return defHTML;
}
function layInput(btn) {
  if (!L.on || !L.def) return false;
  if (btn === 'start') { sndPlay('open'); openSettings(); return true; }
  if (btn === 'l3') { musicToggle(); return true; }
  if (btn === 'r3') { musicNext(1); return true; }
  if (S.config.randomBtn && btn === S.config.randomBtn && S.config.randomOn !== false && typeof pickRandomGame === 'function') { pickRandomGame(); return true; }
  // a move that goes nowhere (the end of a row or list) always gives the edge bump, in every style
  const dir = ['left', 'right', 'up', 'down'].includes(btn);
  const sig = () => { try { return JSON.stringify([L.def.st, typeof layTop === 'function' ? layTop() : null, L.lib || null, L.view || null]); } catch { return Math.random(); } };
  const s0 = dir ? sig() : null, c0 = sndCount, e0 = dir ? $('#lay .sel') : null;
  const r = L.def.input(btn) !== false;
  if (dir && sndCount === c0 && sig() === s0 && $('#lay .sel') === e0 && !$('#boot')) sndPlay('edge');
  return r;
}
function layRefresh() { if (L.on && L.def) L.def.draw(true); }
setInterval(() => { try { layHints(); } catch {} }, 700);
setInterval(() => { if (L.on && L.def && L.def.tick) L.def.tick(); }, 10000);

/* =====================================================================
   Sounds: a pack per layout, all made here (no recordings from consoles)
   ===================================================================== */
const SND_PACKS = {
  aero: { name: 'Aero', move: [['sine', 700, 0.05, 0.05]], tab: [['sine', 600, 0.05, 0.05], ['sine', 900, 0.05, 0.04, 0.04]], open: [['sine', 520, 0.09, 0.06]], back: [['sine', 420, 0.08, 0.05]], launch: [['sine', 880, 0.12, 0.06]], error: [['square', 180, 0.12, 0.04]] },
  ps5: { name: 'Soft light', move: [['sine', 1320, 0.04, 0.035, 0, 1500]], tab: [['sine', 990, 0.07, 0.035, 0, 1180]], open: [['sine', 660, 0.12, 0.05, 0, 990], ['sine', 1320, 0.1, 0.025, 0.05]], back: [['sine', 880, 0.1, 0.04, 0, 600]], launch: [['sine', 523, 0.35, 0.05], ['sine', 784, 0.35, 0.04, 0.08], ['sine', 1046, 0.4, 0.035, 0.16]], error: [['triangle', 220, 0.15, 0.05]] },
  ps4: { name: 'Blue tick', move: [['triangle', 1050, 0.035, 0.06]], tab: [['triangle', 820, 0.05, 0.06]], open: [['triangle', 700, 0.07, 0.06], ['sine', 1400, 0.09, 0.03, 0.03]], back: [['triangle', 560, 0.07, 0.06]], launch: [['sine', 440, 0.3, 0.05], ['sine', 660, 0.3, 0.04, 0.1], ['sine', 990, 0.35, 0.03, 0.2]], error: [['triangle', 200, 0.15, 0.06]] },
  ps3: { name: 'Cross bar', move: [['square', 2400, 0.012, 0.025], ['sine', 1200, 0.03, 0.03]], tab: [['square', 1800, 0.015, 0.025], ['sine', 900, 0.04, 0.035]], open: [['sine', 1500, 0.06, 0.04, 0, 2200]], back: [['sine', 1100, 0.06, 0.04, 0, 700]], launch: [['sine', 660, 0.25, 0.04], ['sine', 1320, 0.3, 0.025, 0.06]], error: [['square', 300, 0.1, 0.03]] },
  switch: { name: 'Snap', move: [['square', 1900, 0.012, 0.03], ['triangle', 950, 0.02, 0.05]], tab: [['square', 1500, 0.015, 0.03]], open: [['triangle', 880, 0.05, 0.06, 0, 1320], ['square', 2600, 0.01, 0.025, 0.05]], back: [['triangle', 700, 0.05, 0.06, 0, 500]], launch: [['triangle', 660, 0.08, 0.06], ['triangle', 990, 0.12, 0.06, 0.08]], error: [['triangle', 260, 0.1, 0.06], ['triangle', 200, 0.12, 0.06, 0.1]] },
  xone: { name: 'Swish', move: [['sine', 800, 0.05, 0.04, 0, 1000]], tab: [['sine', 600, 0.08, 0.04, 0, 900]], open: [['sine', 500, 0.12, 0.05, 0, 900]], back: [['sine', 900, 0.1, 0.04, 0, 500]], launch: [['sine', 392, 0.3, 0.05], ['sine', 587, 0.35, 0.04, 0.09]], error: [['sine', 180, 0.18, 0.06]] },
  x360: { name: 'Click', move: [['square', 3000, 0.008, 0.025], ['triangle', 1400, 0.02, 0.04]], tab: [['triangle', 1000, 0.05, 0.05, 0, 1300]], open: [['triangle', 800, 0.06, 0.05, 0, 1200]], back: [['triangle', 1000, 0.06, 0.05, 0, 700]], launch: [['sine', 523, 0.2, 0.05], ['sine', 1046, 0.25, 0.035, 0.07]], error: [['square', 220, 0.12, 0.04]] },
  wii: { name: 'Bubble', move: [['sine', 1046, 0.05, 0.04, 0, 1396]], tab: [['sine', 784, 0.07, 0.05, 0, 1175]], open: [['sine', 659, 0.07, 0.05], ['sine', 988, 0.1, 0.05, 0.07]], back: [['sine', 988, 0.07, 0.05], ['sine', 659, 0.1, 0.05, 0.07]], launch: [['sine', 523, 0.1, 0.05], ['sine', 659, 0.1, 0.05, 0.1], ['sine', 784, 0.2, 0.05, 0.2]], error: [['sine', 330, 0.12, 0.05], ['sine', 262, 0.15, 0.05, 0.12]] },
  retro: { name: 'Retro', move: [['square', 1200, 0.03, 0.03]], tab: [['square', 900, 0.04, 0.03]], open: [['square', 660, 0.04, 0.03], ['square', 1320, 0.06, 0.03, 0.04]], back: [['square', 1320, 0.04, 0.03], ['square', 660, 0.06, 0.03, 0.04]], launch: [['square', 523, 0.08, 0.03], ['square', 784, 0.08, 0.03, 0.08], ['square', 1046, 0.15, 0.03, 0.16]], error: [['square', 150, 0.2, 0.04]] },
  wood: { name: 'Wood', move: [['triangle', 760, 0.035, 0.07, 0, 560]], tab: [['triangle', 640, 0.045, 0.07, 0, 480]], open: [['triangle', 580, 0.06, 0.08, 0, 430], ['triangle', 1160, 0.04, 0.04, 0.04]], back: [['triangle', 680, 0.05, 0.07, 0, 460]], launch: [['sine', 523, 0.25, 0.05], ['sine', 784, 0.3, 0.04, 0.08]], error: [['triangle', 420, 0.12, 0.07]] },
  silent: { name: 'No sounds' },
};
let sndCtx = null; const sndBuf = {};
function sndPackId() {
  const o = L.on ? layOpts() : {};
  const p = S.config.soundPack && S.config.soundPack !== 'auto' ? S.config.soundPack : (o.soundPack && o.soundPack !== 'auto' ? o.soundPack : (L.on && L.def && L.def.sound) || null);
  return p;
}
// Low notes sound quiet on laptop and phone speakers, so they get a boost, and every pack is evened out to the same loudness.
const sndLoud = (type, f, v) => v * (f < 900 ? Math.min(3.2, Math.pow(900 / f, 0.9)) : 1) * (type === 'square' ? 0.6 : type === 'triangle' ? 0.9 : 1);
const sndGain = (pk) => { if (pk._g) return pk._g; const m = pk.move && pk.move[0]; pk._g = m ? Math.max(0.6, Math.min(3, sndLoud('sine', 700, 0.05) / sndLoud(m[0], m[1], m[3]))) : 1; return pk._g; };
// the bump when you can't go any further, in the pack's own sound
const sndEdge = (pk) => { const m = pk.move[0]; const t = m[0] === 'square' ? 'triangle' : m[0]; const f = Math.max(520, Math.min(900, m[1] * 0.6)); return [[t, f, 0.07, m[3] * 1.4], [t, f * 0.8, 0.09, m[3] * 1.2, 0.06]]; };
let sndCount = 0;
function sndPlay(ev) {
  sndCount++;
  if (!S.config || S.config.sounds === false) return;
  const vol = (S.config.soundVolume ?? 0.8);
  // a home screen style can have its own sound files (set in its options); otherwise your own sounds, then the pack
  const lsf = (L.on && layOpts().soundFiles) || {};
  const file = lsf[ev] || (ev === 'edge' && lsf.error) || (S.config.soundFiles || {})[ev];
  try {
    sndCtx = sndCtx || new AudioContext();
    if (file) { sndFile(file, vol); return; }
    if (!file && ev === 'edge') { const f2 = lsf.error || (S.config.soundFiles || {}).error; if (f2) { sndFile(f2, vol); return; } }
    const pid = sndPackId(); if (!pid) return blip({ move: 700, tab: 600, open: 520, back: 420, launch: 880, error: 520, edge: 520 }[ev] || 700, ev === 'launch' ? .12 : .06, .05 * vol / 0.8, true);
    const pk = SND_PACKS[pid] || SND_PACKS.aero; if (!pk.move) return;
    const notes = ev === 'edge' || ev === 'error' ? sndEdge(pk) : pk[ev] || pk.move;
    const t0 = sndCtx.currentTime; const pg = sndGain(pk);
    for (const [type, f, dur, v0, delay = 0, f2] of notes) {
      const v = Math.min(0.22, sndLoud(type, f, v0) * pg);
      const o = sndCtx.createOscillator(), g = sndCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t0 + delay); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + delay + dur);
      g.gain.setValueAtTime(0.0001, t0 + delay); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * vol * 1.25), t0 + delay + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      o.connect(g).connect(sndOut(sndCtx)); o.start(t0 + delay); o.stop(t0 + delay + dur + 0.02);
    }
  } catch {}
}
// every sound goes through a gentle limiter so nothing is ever too loud
const sndOuts = new WeakMap();
function sndOut(ctx) {
  let o = sndOuts.get(ctx); if (o) return o;
  const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.knee.value = 10; c.ratio.value = 8; c.attack.value = 0.002; c.release.value = 0.15;
  c.connect(ctx.destination); sndOuts.set(ctx, c); return c;
}
// your own sound files are measured once and turned up or down to match the built-in sounds
const sndRms = {};
async function sndFile(p, vol) {
  try {
    if (!sndBuf[p]) { const url = await window.api.fileUrl(p); const r = await fetch(url); sndBuf[p] = await sndCtx.decodeAudioData(await r.arrayBuffer()); }
    if (sndRms[p] == null) { const d = sndBuf[p].getChannelData(0); let sum = 0, n = 0; for (let i = 0; i < d.length; i += 4) { sum += d[i] * d[i]; n++; } const rms = Math.sqrt(sum / Math.max(1, n)); sndRms[p] = rms > 0.0005 ? Math.max(0.15, Math.min(4, 0.08 / rms)) : 1; }
    const src = sndCtx.createBufferSource(), g = sndCtx.createGain(); g.gain.value = vol * sndRms[p]; src.buffer = sndBuf[p]; src.connect(g).connect(sndOut(sndCtx)); src.start();
  } catch {}
}

/* =====================================================================
   Start-up screens, one per layout (with the Aero Launcher logo)
   ===================================================================== */
function layStartup(force) {
  const e = layEntry(); const id = e.base; const o = layOpts();
  if (!force && (o.startup === 'off' || sessionStorage.getItem('aeroBooted'))) return;
  sessionStorage.setItem('aeroBooted', '1');
  const def = LAYOUTS[id] || LAYOUTS.aero; if (!def || !def.boot) return;
  const el = document.createElement('div'); el.id = 'boot'; el.className = 'boot-' + id + (layDark() ? ' dark' : '');
  el.innerHTML = def.boot();
  document.body.appendChild(el);
  const ms = def.bootMs || 3200;
  const end = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 600); window.removeEventListener('keydown', skip, true); };
  const skip = (ev) => { if (def.bootWait && el.classList.contains('ready')) { ev.preventDefault(); ev.stopPropagation(); sndPlay('open'); end(); } else if (!def.bootWait) { ev.preventDefault(); ev.stopPropagation(); end(); } };
  window.addEventListener('keydown', skip, true);
  L.bootSkip = () => { if (!el.isConnected) return false; if (def.bootWait && !el.classList.contains('ready')) return true; sndPlay('open'); end(); return true; };
  if (def.bootSound) setTimeout(() => def.bootSound(), def.bootSoundAt || 300);
  if (def.bootWait) setTimeout(() => el.classList.add('ready'), ms); else setTimeout(end, ms);
}
function bootChord(notes, base = 0) {
  try {
    sndCtx = sndCtx || new AudioContext(); const t0 = sndCtx.currentTime + base; const vol = S.config.soundVolume ?? 0.8;
    if (S.config.sounds === false) return;
    for (const [f, at, dur, v, type = 'sine'] of notes) {
      const o = sndCtx.createOscillator(), g = sndCtx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(Math.min(0.2, sndLoud(type, f, v)) * vol, t0 + at + Math.min(0.4, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(sndOut(sndCtx)); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
    }
  } catch {}
}
const AERO_LOGO = '<img class="bootlogo" src="logo.png" alt="Aero Launcher">';
