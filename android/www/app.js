'use strict';
/* Aero Launcher for Android: phone & tablet games + PC companion */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const A = window.Aero;

/* ---------- native bridge with callbacks ---------- */
const pending = {};
let cbId = 0;
window.__cb = (id, data) => { const f = pending[id]; delete pending[id]; f && f(data); };
const call = (fn, ...args) => new Promise((res) => { const id = 'c' + (++cbId); pending[id] = res; A[fn](id, ...args); });
async function http(method, url, body, headers) {
  const r = await call('http', method, url, body ? JSON.stringify(body) : '', JSON.stringify(headers || {}));
  let json = null; try { json = JSON.parse(r.body); } catch {}
  return { status: r.status, text: r.body, json };
}

/* ---------- saved state ---------- */
const DEF = { games: [], apks: [], lastScan: 0, emu: {}, favs: {}, recent: {}, theme: 'dark', boxStyle: 'covers', pc: null, covers: {}, scanned: 0, cols: [], playLog: {}, emuUp: null, batteryWarn: true, crashHelper: true };
let st = Object.assign({}, DEF, (() => { try { return JSON.parse(localStorage.getItem('aero') || '{}'); } catch { return {}; } })());
const save = () => { try { localStorage.setItem('aero', JSON.stringify(st)); } catch {} syncPc(); };
// the home screen widget needs the laptop's address, code and wake details
let pcSig = null;
function syncPc() { try { const o = st.pc ? { host: st.pc.host, pin: st.pc.pin, mac: (st.pc.wake || {}).mac || '', broadcast: (st.pc.wake || {}).broadcast || '' } : null; const sig = JSON.stringify(o); if (sig !== pcSig && window.Aero && Aero.setPc) { pcSig = sig; Aero.setPc(o ? sig : ''); } } catch {} }
let apps = [];
const toast = (t, ms = 2600) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };

/* ---------- helpers ---------- */
const cleanName = (f) => f.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '').replace(/\s+/g, ' ').trim();
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
const nameSize = (n) => { const l = n.length; return l <= 6 ? 27 : l <= 10 ? 22 : l <= 16 ? 17 : l <= 26 ? 14 : 11; };
const emusFor = (sys) => apps.filter((a) => a.emulator && a.systems.split(',').includes(sys));
function emuChoice(sys) { const want = st.emu[sys]; const list = emusFor(sys); return list.find((a) => a.pkg === want) || list[0] || null; }
function games() {
  return st.games.map((g) => ({ ...g, name: cleanName(g.file), id: g.path, fav: !!st.favs[g.path], last: st.recent[g.path] || 0 }));
}
function androidGames() { return apps.filter((a) => a.game).map((a) => ({ id: 'app:' + a.pkg, name: a.label, pkg: a.pkg, system: 'android', fav: !!st.favs['app:' + a.pkg], last: st.recent['app:' + a.pkg] || 0 })); }

/* ---------- covers (local image, GameTDB by disc ID, libretro by name) ---------- */
const lrIndex = {};
async function libretroIndex(name) {
  if (lrIndex[name]) return lrIndex[name];
  const r = await http('GET', 'https://thumbnails.libretro.com/' + encodeURIComponent(name) + '/Named_Boxarts/');
  const idx = {};
  if (r.status === 200) for (const m of r.text.matchAll(/href="([^"]+\.png)"/gi)) { try { const n = decodeURIComponent(m[1]).replace(/\.png$/i, ''); (idx[norm(n)] = idx[norm(n)] || []).push(n); } catch {} }
  return (lrIndex[name] = idx);
}
const regionScore = (n) => (/\((?:[^)]*)(Europe|UK)/.test(n) ? 3 : /\(World/.test(n) ? 2.5 : /\((?:[^)]*)USA/.test(n) ? 2 : 0) - (/\((Beta|Proto|Demo|Sample)/i.test(n) ? 3 : 0);
const coverQueue = []; let coverBusy = 0;
function coverFor(g, cb) {
  if (g.system === 'android') return cb(null);
  if (st.covers[g.id] !== undefined) return cb(st.covers[g.id]);
  coverQueue.push([g, cb]); pumpCovers();
}
async function pumpCovers() {
  if (coverBusy >= 3 || !coverQueue.length) return;
  coverBusy++;
  const [g, cb] = coverQueue.shift();
  let url = null;
  try {
    url = A.localCover(g.path) || null;
    if (!url && g.gameId && ['wii', 'gamecube', 'ds', '3ds'].includes(g.system)) {
      const id = g.gameId, reg = { E: 'US', J: 'JA', P: 'EN', D: 'DE', F: 'FR' }[id[3]] || 'EN';
      const base = g.system === 'ds' ? 'ds/coverM' : g.system === '3ds' ? '3ds/coverM' : 'wii/cover';
      const ext = g.system === 'wii' || g.system === 'gamecube' ? 'png' : 'jpg';
      for (const rg of [...new Set([reg, 'EN', 'US'])]) { const u = `https://art.gametdb.com/${base}/${rg}/${id}.${ext}`; const h = await http('HEAD', u); if (h.status === 200) { url = u; break; } }
    }
    const s = SYS[g.system];
    if (!url && s && s.lr) {
      const idx = await libretroIndex(s.lr);
      for (const n of [cleanName(g.file), g.file.replace(/\.[^.]+$/, '')]) {
        const c = idx[norm(n)];
        if (c && c.length) { const best = c.slice().sort((a, b) => regionScore(b) - regionScore(a))[0]; url = 'https://thumbnails.libretro.com/' + encodeURIComponent(s.lr) + '/Named_Boxarts/' + encodeURIComponent(best) + '.png'; break; }
      }
    }
  } catch {}
  st.covers[g.id] = url; save();
  cb(url);
  coverBusy--; pumpCovers();
}

/* ---------- home: console boxes ---------- */
let view = 'device', boxes = [], sel = 0, openBox = null;
const THEME = { cols: ['#7d6bff', '#3a2a9e'], recent: ['#36c6c0', '#0b7a86'], fav: ['#ffd23f', '#f08a00'], android: ['#3ddc84', '#0b6b3a'], all: ['#b4e01c', '#62a800'] };
function boxTheme(b) { if (THEME[b.key]) return THEME[b.key]; const s = SYS[b.key]; const c = s ? s.color : '#555'; return [mix(c, '#fff', .28), mix(c, '#000', .35)]; }
function mix(hex, to, t) { const h = (x) => { x = x.replace('#', ''); if (x.length === 3) x = x.split('').map((c) => c + c).join(''); const n = parseInt(x, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }; const a = h(hex), b = h(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function buildBoxes() {
  const G = games(), AG = androidGames(), all = [...G, ...AG];
  const out = [];
  const recent = all.filter((g) => g.last).sort((a, b) => b.last - a.last).slice(0, st.recentMax ?? 6);
  if (recent.length) out.push({ key: 'recent', name: 'Continue Playing', label: 'CONTINUE', games: recent });
  const favs = all.filter((g) => g.fav);
  if (favs.length) out.push({ key: 'fav', name: 'Favourites', label: 'FAVOURITES', games: favs });
  if (AG.length) out.push({ key: 'android', name: 'Android Games', label: 'ON THIS DEVICE', games: AG.sort((a, b) => a.name.localeCompare(b.name)) });
  for (const s of SYSTEMS) { const list = G.filter((g) => g.system === s.id).sort((a, b) => a.name.localeCompare(b.name)); if (list.length) out.push({ key: s.id, name: s.name, label: s.label, games: list, sys: s }); }
  const byId = new Map(all.map((g) => [g.id, g]));
  if ((st.cols || []).length) out.push({ key: 'cols', name: 'My Collections', label: 'MY COLLECTIONS', games: [...new Set(st.cols.flatMap((c) => c.games))].map((id) => byId.get(id)).filter(Boolean), cols: true });
  if (all.length > 1) out.push({ key: 'all', name: 'All Games', label: 'EVERYTHING', games: all.slice().sort((a, b) => a.name.localeCompare(b.name)) });
  return out;
}
function boxHTML(b) {
  const [ca, cb] = boxTheme(b);
  const count = `${b.games.length} game${b.games.length === 1 ? '' : 's'}`;
  if (b.sys && b.sys.photo) return `<div class="studio"><img src="consoles/${b.sys.photo}.jpg"></div><div class="band" style="background:linear-gradient(180deg,${ca},${cb})"><b style="font-size:${nameSize(b.name)}cqw">${esc(b.name)}</b><span>${count}</span></div>`;
  const tiles = b.games.slice(0, 4).map((g) => `<div class="t" ${st.boxStyle === 'names' ? '' : `data-cv="${esc(g.id)}"`}>${g.pkg ? `<img src="${A.icon(g.pkg)}">` : `<span>${esc(g.name)}</span>`}</div>`).join('');
  return `<div class="coll n${Math.min(4, b.games.length)}" style="background:linear-gradient(160deg,${ca},${cb})">${tiles}</div><div class="shade"></div><div class="bname" style="font-size:${nameSize(b.name)}cqw">${esc(b.name)}</div><div class="bcount">${count}</div>`;
}
function drawShelf() {
  boxes = buildBoxes();
  const shelf = $('#shelf');
  const has = boxes.length > 0;
  $('#welcome').classList.toggle('hidden', has);
  $('#shelfWrap').classList.toggle('hidden', !has || !!openBox);
  $('#caption').classList.toggle('hidden', !has || !!openBox);
  if (!has) return drawWelcome();
  let ban = $('#allowBanner');
  if (!A.hasAllFiles()) {
    if (!ban) { ban = document.createElement('button'); ban.id = 'allowBanner'; ban.className = 'f'; $('#device').appendChild(ban); }
    ban.innerHTML = '📂 <b>Allow all files access</b> so Aero can find your emulator games'; ban.onclick = () => A.requestAllFiles();
  } else if (ban) ban.remove();
  shelf.innerHTML = boxes.map((b, i) => `<button class="box f" data-i="${i}"><div class="hdr" style="background:${boxTheme(b)[1]}">${esc(b.label)}</div><div class="art">${boxHTML(b)}</div></button>`).join('');
  shelf.querySelectorAll('.box').forEach((el) => {
    el.onclick = () => { const i = +el.dataset.i; if (i === sel) openBoxView(boxes[i]); else selectBox(i, true); };
    el.onfocus = () => selectBox(+el.dataset.i, true);
  });
  // collage covers
  shelf.querySelectorAll('[data-cv]').forEach((t) => { const g = boxes.flatMap((b) => b.games).find((x) => x.id === t.dataset.cv); if (g && !g.pkg) coverFor(g, (u) => { if (u) t.innerHTML = `<img src="${esc(u)}">`; }); });
  sel = Math.min(sel, boxes.length - 1);
  requestAnimationFrame(() => selectBox(sel, false));
}
function selectBox(i, smooth) {
  sel = Math.max(0, Math.min(boxes.length - 1, i));
  const els = [...document.querySelectorAll('#shelf .box')];
  els.forEach((e, j) => e.classList.toggle('sel', j === sel));
  const el = els[sel]; if (!el) return;
  const wrap = $('#shelfWrap');
  wrap.scrollTo({ left: el.offsetLeft - (wrap.clientWidth - el.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  const b = boxes[sel];
  $('#capName').textContent = b.name;
  $('#capSub').textContent = b.sys ? `${b.games.length} games • ${emuChoice(b.key) ? 'plays in ' + emuChoice(b.key).name : 'no emulator installed'}` : `${b.games.length} games`;
  setBg(boxTheme(b));
}
let shelfScrollT = null;
$('#shelfWrap').addEventListener('scroll', () => {
  clearTimeout(shelfScrollT);
  shelfScrollT = setTimeout(() => {
    const wrap = $('#shelfWrap'), mid = wrap.scrollLeft + wrap.clientWidth / 2;
    let best = 0, bd = 1e9;
    document.querySelectorAll('#shelf .box').forEach((e, j) => { const d = Math.abs(e.offsetLeft + e.clientWidth / 2 - mid); if (d < bd) { bd = d; best = j; } });
    if (best !== sel) selectBox(best, true);
  }, 90);
}, { passive: true });
let bgFlip = false;
function setBg([a, b]) {
  const on = bgFlip ? $('#bgA') : $('#bgB'), off = bgFlip ? $('#bgB') : $('#bgA');
  bgFlip = !bgFlip;
  on.style.background = `radial-gradient(120% 80% at 50% 0%, ${a} 0%, ${b} 55%, ${mix(b, '#000', .6)} 100%)`;
  on.classList.add('on'); off.classList.remove('on');
}

/* ---------- box contents ---------- */
function openBoxView(b) {
  openBox = b;
  $('#boxView').classList.remove('hidden'); $('#shelfWrap').classList.add('hidden'); $('#caption').classList.add('hidden');
  $('#bvTitle').textContent = b.name; $('#bvSearch').value = '';
  colFilter = '';
  drawColChips();
  drawGrid();
  setTimeout(() => focusFirst('#grid'), 50);
}
function closeBoxView() { openBox = null; $('#boxView').classList.add('hidden'); $('#shelfWrap').classList.remove('hidden'); $('#caption').classList.remove('hidden'); selectBox(sel, false); setTimeout(() => { const e = document.querySelectorAll('#shelf .box')[sel]; e && e.focus(); }, 30); }
function gameCard(g) {
  const s = SYS[g.system];
  const named = st.boxStyle === 'names';
  const inner = g.pkg ? `<div class="appart"><img class="blur" src="${A.icon(g.pkg)}"><img class="ico" src="${A.icon(g.pkg)}"></div>`
    : `<div class="ph" style="--c:${s ? s.color : '#444'}"><span style="font-size:${nameSize(g.name) * .8}cqw">${esc(g.name)}</span></div>`;
  return `<button class="gcard f ${named ? 'named' : ''}" data-id="${esc(g.id)}"><div class="case"><div class="ghdr" style="background:${s ? s.color : '#3ddc84'}">${esc(s ? s.label : 'ANDROID')}</div><div class="gart">${inner}</div>${g.fav ? '<div class="star">★</div>' : ''}</div><b>${esc(g.name)}</b></button>`;
}
let colFilter = '';
function drawColChips() {
  const el = $('#bvChips'); if (!el) return;
  if (!openBox || !openBox.cols) { el.innerHTML = ''; el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.innerHTML = [`<button class="chip f ${!colFilter ? 'on' : ''}" data-c="">All</button>`, ...st.cols.map((c) => `<button class="chip f ${colFilter === c.id ? 'on' : ''}" data-c="${esc(c.id)}">${esc(c.name)} <small>${c.games.length}</small></button>`), '<button class="chip f" id="colManage">✎ Manage</button>'].join('');
  el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { colFilter = b.dataset.c; drawColChips(); drawGrid(); }));
  $('#colManage').onclick = manageCols;
}
function drawGrid() {
  const q = norm($('#bvSearch').value);
  const inCol = openBox.cols && colFilter ? new Set((st.cols.find((c) => c.id === colFilter) || { games: [] }).games) : null;
  const list = openBox.games.filter((g) => (!q || norm(g.name).includes(q)) && (!inCol || inCol.has(g.id)));
  $('#grid').innerHTML = list.map(gameCard).join('') || '<p class="muted">No games match.</p>';
  $('#grid').querySelectorAll('.gcard').forEach((el) => {
    const g = list.find((x) => x.id === el.dataset.id);
    el.onclick = () => openGame(g);
    if (!g.pkg && st.boxStyle !== 'names') coverFor(g, (u) => { if (u) el.querySelector('.gart').innerHTML = `<img src="${esc(u)}" onerror="this.remove()">`; });
  });
}
$('#bvSearch').oninput = drawGrid;
$('#bvBack').onclick = closeBoxView;

/* ---------- game sheet ---------- */
function openGame(g) {
  const s = SYS[g.system];
  const emus = g.pkg ? [] : emusFor(g.system);
  const emu = g.pkg ? null : emuChoice(g.system);
  const cover = st.covers[g.id];
  openSheet(`<div class="gsheet">
    <div class="gcover">${g.pkg ? `<img class="ico" src="${A.icon(g.pkg)}">` : cover ? `<img src="${esc(cover)}">` : `<div class="ph" style="--c:${s ? s.color : '#444'}"><span>${esc(g.name)}</span></div>`}</div>
    <div class="ginfo"><h2>${esc(g.name)}</h2><div class="muted">${esc(g.pkg ? 'Android game' : s ? s.name : '')}${g.last ? ' • last played ' + ago(g.last) : ''}</div>
      ${g.pkg ? '' : emus.length ? `<div class="emus">${emus.map((e) => `<button class="chip f ${emu && e.pkg === emu.pkg ? 'on' : ''}" data-emu="${esc(e.pkg)}">${esc(e.name)}</button>`).join('')}</div>`
        : `<p class="warn">No ${esc(s ? s.name : '')} emulator found on this device. Try ${esc(SUGGEST[g.system] || 'an emulator')} from the Play Store or its official site${st.apks.some((a) => !a.installed && Emulators(a, g.system)) ? ', or install the one found in your Downloads (Settings)' : ''}.</p>`}
      <div class="gbtns"><button class="btn big f" id="gPlay" ${!g.pkg && !emu ? 'disabled' : ''}>▶ Play</button><button class="btn grey f" id="gFav">${g.fav ? '★' : '☆'}</button><button class="btn grey f" id="gCol" title="Add to collection">＋ Collection</button>${['gamecube', 'wii'].includes(g.system) ? '<button class="btn grey f" id="gNet">🌐 Online</button>' : ''}</div>
      ${colsOf(g.id).length ? `<div class="muted">In: ${esc(colsOf(g.id).join(', '))}</div>` : ''}
      ${g.path ? `<div class="path">${esc(g.path)}</div>` : ''}
    </div></div>`);
  $('#gPlay').onclick = () => play(g);
  $('#gCol').onclick = () => addToCol(g);
  const gn = $('#gNet'); if (gn) gn.onclick = () => netplaySheet(g, emu);
  $('#gFav').onclick = () => { if (st.favs[g.id]) delete st.favs[g.id]; else st.favs[g.id] = 1; save(); g.fav = !g.fav; $('#gFav').textContent = g.fav ? '★' : '☆'; };
  document.querySelectorAll('[data-emu]').forEach((c) => (c.onclick = () => { st.emu[g.system] = c.dataset.emu; save(); openGame(g); toast(`${s.name} games will open in ${c.textContent}`); }));
  setTimeout(() => $('#gPlay').focus(), 40);
}
function Emulators(apk, sys) { return (apk.systems || '').split(',').includes(sys); }
function play(g) {
  st.recent[g.id] = Date.now(); save();
  closeSheet();
  let low = null; try { const b = JSON.parse(A.battery()); if (st.batteryWarn !== false && b.level != null && b.level <= 20 && !b.charging) low = b.level; } catch {}
  if (low != null && !play.warned) {
    // shown as a phone message too, so it stays on screen over the game, and the game waits a moment so it can be read
    const msg = `🔋 Battery at ${low}%: plug in for a long session (games slow down on low battery)`;
    toast(msg, 3000); try { window.AeroSys && AeroSys.nativeToast(msg); } catch {}
    play.warned = true; setTimeout(() => { play.warned = false; }, 60000);
    return setTimeout(() => startGame(g), 1800);
  }
  startGame(g);
}
function startGame(g) {
  launching = { id: g.id, t: Date.now() };
  if (g.pkg) { A.launchApp(g.pkg); return; }
  const emu = emuChoice(g.system);
  if (!emu) return toast('Install an emulator for this console first');
  toast(`Starting ${g.name} in ${emu.name}…`);
  const r = A.launchGame(emu.pkg, g.path, g.system);
  if (r === 'OPENED_APP') toast(`${emu.name} is open: pick ${g.name} there (it can't be started automatically)`, 4500);
  else if (r) toast(r, 4000);
  setTimeout(drawShelf, 400);
}
function ago(t) { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; }

/* ---------- sheets ---------- */
function openSheet(html) { clearTimeout(closeSheet.t); $('#sheetBox').innerHTML = html; $('#sheet').classList.remove('hidden'); requestAnimationFrame(() => $('#sheet').classList.add('on')); }
function closeSheet() { $('#sheet').classList.remove('on'); clearTimeout(closeSheet.t); closeSheet.t = setTimeout(() => $('#sheet').classList.add('hidden'), 220); }
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

/* ---------- welcome / scan ---------- */
function drawWelcome() {
  const ok = A.hasAllFiles();
  $('#welcome').innerHTML = `<div class="wcard"><img src="logo.png"><h2>${ok ? 'Looking for your games…' : 'Let Aero find your games'}</h2>
    <p>${ok ? 'Scanning your storage and SD card for games, emulators and emulator installers.' : 'Aero Launcher scans everything on this device and your SD card for games, finds the emulators you have installed, and puts it all into console boxes with covers.'}</p>
    ${ok ? '<div class="spin"></div><p class="muted" id="scanCount"></p>' : '<button class="btn big f" id="allow">Allow all files access</button><p class="muted">Android will open a settings page: switch on "Allow access to manage all files", then come back.</p>'}</div>`;
  const al = $('#allow'); if (al) { al.onclick = () => A.requestAllFiles(); setTimeout(() => al.focus(), 50); }
}
let scanning = false;
async function scan(manual) {
  if (scanning || !A.hasAllFiles()) return;
  scanning = true;
  if (manual) toast('Scanning your device…');
  const r = await call('scan');
  scanning = false;
  const before = st.games.length;
  st.games = r.games || []; st.apks = r.apks || []; st.lastScan = Date.now(); st.scanned = r.files || 0; save();
  apps = JSON.parse(A.apps());
  drawShelf();
  if (manual || !before) toast(`Found ${st.games.length} games and ${apps.filter((a) => a.emulator).length} emulators`);
  if (view === 'settings') drawSettings();
}
window.onScanProgress = (n) => { const e = $('#scanCount'); if (e) e.textContent = `${n.toLocaleString()} files checked`; const s = $('#scanProg'); if (s) s.textContent = `${n.toLocaleString()} files checked…`; };
/* ---------- playtime + "it crashed" helper (the app sees when you leave to play and come back) ---------- */
let launching = null, away = null;
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
window.onPauseApp = () => { if (launching && Date.now() - launching.t < 15000) away = { id: launching.id, t: Date.now() }; launching = null; };
function backFromGame() {
  if (!away) return; const a = away; away = null;
  const secs = Math.round((Date.now() - a.t) / 1000);
  const g = [...games(), ...androidGames()].find((x) => x.id === a.id); if (!g) return;
  if (secs < 30 && st.crashHelper !== false) return crashSheet(g);
  if (secs >= 30 && secs < 10 * 3600) { const k = dayKey(Date.now()); st.playLog[k] = st.playLog[k] || {}; st.playLog[k][g.id] = (st.playLog[k][g.id] || 0) + secs; for (const d of Object.keys(st.playLog)) if (d < dayKey(Date.now() - 60 * 864e5)) delete st.playLog[d]; save(); if (secs >= 120) toast(`Played ${g.name} for ${fmtTime(secs)}`); }
}
function crashSheet(g) {
  const emus = g.pkg ? [] : emusFor(g.system), emu = g.pkg ? null : emuChoice(g.system);
  openSheet(`<div class="csheet"><h2>${esc(g.name)} closed straight away</h2><p class="muted">It stopped within 30 seconds, so it may have crashed. ${g.pkg ? 'Try again, or check the game has finished downloading its data.' : 'Common causes: missing BIOS / firmware / keys in the emulator, a damaged game file, or the emulator needing an update.'}</p>
    <div class="gbtns"><button class="btn big f" id="cAgain">↻ Try again</button>${emu ? `<button class="btn grey f" id="cEmu">Open ${esc(emu.name)}</button>` : ''}</div>
    ${emu && emus.length > 1 ? `<p class="muted">Or try another emulator:</p><div class="emus">${emus.filter((e) => e.pkg !== emu.pkg).map((e) => `<button class="chip f" data-emu2="${esc(e.pkg)}">${esc(e.name)}</button>`).join('')}</div>` : ''}</div>`);
  $('#cAgain').onclick = () => play(g);
  const ce = $('#cEmu'); if (ce) ce.onclick = () => { closeSheet(); A.launchApp(emu.pkg); };
  document.querySelectorAll('[data-emu2]').forEach((c) => (c.onclick = () => { st.emu[g.system] = c.dataset.emu2; save(); play(g); }));
  setTimeout(() => $('#cAgain').focus(), 40);
}

/* ---------- online play (Dolphin NetPlay, works with Dolphin on PC too) ---------- */
function netplaySheet(g, emu) {
  openSheet(`<div class="csheet"><h2>Play ${esc(g.name)} online</h2>
    <p><b>Host:</b> in Dolphin, long-press the game → <b>NetPlay → Host</b>, then send your friend the code.</p>
    <p><b>Join:</b> in Dolphin, open the menu → <b>NetPlay → Connect</b> and type the code your friend sent. Your laptop can host for you: Aero Launcher on PC → the game's ⋯ menu → Play online.</p>
    <p class="muted">Everyone needs the same Dolphin version and the same copy of the game. Wi-Fi works best.</p>
    <div class="gbtns">${emu ? `<button class="btn big f" id="npOpen">Open ${esc(emu.name)}</button>` : '<p class="warn">Install Dolphin first.</p>'}</div></div>`);
  const b = $('#npOpen'); if (b) b.onclick = () => { closeSheet(); A.launchApp(emu.pkg); };
  setTimeout(() => focusFirst('#sheet'), 40);
}

/* ---------- collections ---------- */
const colsOf = (id) => (st.cols || []).filter((c) => c.games.includes(id)).map((c) => c.name);
function addToCol(g) {
  openSheet(`<div class="csheet"><h2>Add ${esc(g.name)} to…</h2><div class="clist">${(st.cols || []).map((c) => `<button class="row f" data-tc="${esc(c.id)}"><div><b>${c.games.includes(g.id) ? '✓ ' : ''}${esc(c.name)}</b><span>${c.games.includes(g.id) ? 'In this collection, tap to remove' : c.games.length + ' games'}</span></div></button>`).join('')}</div>
    <div class="pcform"><input class="f" id="cNew" placeholder="New collection name" maxlength="40"><button class="btn f" id="cAdd">＋ Make</button></div></div>`);
  document.querySelectorAll('[data-tc]').forEach((b) => (b.onclick = () => { const c = st.cols.find((x) => x.id === b.dataset.tc); const on = !c.games.includes(g.id); c.games = c.games.filter((x) => x !== g.id).concat(on ? [g.id] : []); save(); toast(on ? `Added to ${c.name}` : `Removed from ${c.name}`); closeSheet(); drawShelf(); }));
  $('#cAdd').onclick = () => { const n = $('#cNew').value.trim(); if (!n) return toast('Type a name first'); st.cols = [...(st.cols || []), { id: Date.now().toString(36), name: n, games: [g.id] }]; save(); toast(`Made ${n}`); closeSheet(); drawShelf(); };
  setTimeout(() => focusFirst('#sheet'), 40);
}
function manageCols() {
  openSheet(`<div class="csheet"><h2>My collections</h2><div class="clist">${st.cols.map((c) => `<div class="row"><div><b>${esc(c.name)}</b><span>${c.games.length} games</span></div><button class="btn grey f" data-rn="${esc(c.id)}">Rename</button><button class="btn red f" data-dl="${esc(c.id)}">Delete</button></div>`).join('')}</div><p class="muted">Deleting a collection never deletes the games. Add games from any game's ＋ Collection button.</p></div>`);
  const refresh = () => { closeSheet(); drawShelf(); if (openBox && openBox.cols) { const nb = buildBoxes().find((x) => x.key === 'cols'); if (nb) { openBox = nb; colFilter = ''; drawColChips(); drawGrid(); } else closeBoxView(); } };
  document.querySelectorAll('[data-rn]').forEach((b) => (b.onclick = () => { const c = st.cols.find((x) => x.id === b.dataset.rn); const n = prompt('New name', c.name); if (n && n.trim()) { c.name = n.trim().slice(0, 40); save(); refresh(); } }));
  document.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = () => { const c = st.cols.find((x) => x.id === b.dataset.dl); if (!confirm(`Delete the collection "${c.name}"? The games stay.`)) return; st.cols = st.cols.filter((x) => x !== c); save(); refresh(); }));
  setTimeout(() => focusFirst('#sheet'), 40);
}

/* ---------- emulator updates (checked once a day) ---------- */
const EMU_REPOS = [
  [/^dolphin$/i, 'dolphin-emu/dolphin', true, 'https://dolphin-emu.org/download/'], [/ppsspp/i, 'hrydgard/ppsspp', true, 'https://www.ppsspp.org/download/'],
  [/^eden$/i, 'eden-emulator/Releases', false, 'https://github.com/eden-emulator/Releases/releases'], [/azahar/i, 'azahar-emu/azahar', false, 'https://github.com/azahar-emu/azahar/releases'],
  [/retroarch/i, 'libretro/RetroArch', true, 'https://www.retroarch.com/?page=platforms'], [/lemuroid/i, 'Swordfish90/Lemuroid', false, 'https://github.com/Swordfish90/Lemuroid/releases'],
  [/vita3k/i, 'Vita3K/Vita3K-Android', false, 'https://github.com/Vita3K/Vita3K-Android/releases'], [/melonds/i, 'rafaelvcaetano/melonDS-android', false, 'https://github.com/rafaelvcaetano/melonDS-android/releases'],
];
const vnums = (v) => (String(v || '').match(/\d+/g) || []).map(Number);
function vNewer(a, b) { const x = vnums(a), y = vnums(b); if (!x.length || !y.length) return false; for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
async function checkEmuUpdates(force) {
  if (!force && st.emuUp && Date.now() - st.emuUp.t < 20 * 3600e3) return;
  const list = [];
  for (const a of apps.filter((x) => x.emulator)) {
    const r = EMU_REPOS.find(([re]) => re.test(a.name)); if (!r) continue;
    const [, repo, tags, page] = r;
    const res = await http('GET', `https://api.github.com/repos/${repo}/${tags ? 'tags?per_page=10' : 'releases/latest'}`, null, { 'User-Agent': 'AeroLauncher', Accept: 'application/vnd.github+json' });
    let latest = '';
    if (res.status === 200 && res.json) latest = tags ? ((res.json || []).map((t) => t.name).filter((n) => /^v?\d/.test(n)).sort((p, q) => (vNewer(p, q) ? -1 : 1))[0] || '') : (res.json.tag_name || '');
    latest = latest.replace(/^v/i, '');
    list.push({ name: a.name, pkg: a.pkg, current: a.version || '?', latest: latest || '?', page, update: !!(latest && a.version && vNewer(latest, a.version)) });
  }
  st.emuUp = { t: Date.now(), list }; save();
  if (view === 'settings') drawSettings();
  if (list.some((x) => x.update)) toast('An emulator update is ready • Settings');
}

window.onResumeApp = () => {
  backFromGame();

  const had = apps.length; apps = JSON.parse(A.apps());
  if (A.hasAllFiles() && (Date.now() - st.lastScan > 6 * 3600e3 || !st.lastScan)) scan(false);
  else if (apps.length !== had) drawShelf();
  if (view === 'settings') drawSettings();
};

/* ---------- PC tab ---------- */
let pcGames = [], pcSys = '';
const pcBase = () => st.pc && `http://${st.pc.host}:47800`;
function drawPcConnect(msg) {
  $('#pcMain').classList.add('hidden'); $('#pcConnect').classList.remove('hidden');
  $('#pcConnect').innerHTML = `<div class="wcard"><img src="logo.png"><h2>Connect to your laptop</h2>
    <p>On your laptop: Aero Launcher → Settings → Tools → Phone remote → Turn on. Keep this ${A.device && JSON.parse(A.device()).tablet ? 'tablet' : 'phone'} on the same Wi-Fi.</p>
    <button class="btn big f" id="pcFind">🔍 Find my laptop</button>
    <div class="or">or type it in</div>
    <div class="pcform"><input class="f" id="pcHost" placeholder="Address, e.g. 192.168.1.20" value="${esc(st.pc ? st.pc.host : '')}" inputmode="decimal"><input class="f" id="pcPin" placeholder="Code" maxlength="6" inputmode="numeric" value="${esc(st.pc ? st.pc.pin : '')}"><button class="btn f" id="pcGo">Connect</button></div>
    <p class="muted" id="pcMsg">${esc(msg || '')}</p>${st.pc && st.pc.wake && st.pc.wake.mac ? '<button class="btn big f" id="pcWake">⏻ Wake my laptop</button>' : ''}</div>`;
  const wk = $('#pcWake'); if (wk) wk.onclick = () => wakeLaptop();
  $('#pcFind').onclick = async () => {
    $('#pcMsg').textContent = 'Looking on your Wi-Fi…';
    const hosts = await call('findLaptop');
    if (!hosts.length) { $('#pcMsg').textContent = "Couldn't find it. Check the phone remote is turned on and both are on the same Wi-Fi."; return; }
    $('#pcHost').value = hosts[0]; $('#pcMsg').textContent = `Found it at ${hosts[0]}. Now type the 6-digit code shown on your laptop.`; $('#pcPin').focus();
  };
  $('#pcGo').onclick = async () => { st.pc = { host: $('#pcHost').value.trim().replace(/^https?:\/\//, '').replace(/:.*$/, ''), pin: $('#pcPin').value.trim() }; save(); loadPc(); };
}
async function loadPc() {
  if (!st.pc || !st.pc.host) return drawPcConnect();
  const r = await http('GET', pcBase() + '/api/games', null, { 'x-pin': st.pc.pin });
  if (r.status === 401) return drawPcConnect('That code is wrong. Check the code on your laptop.');
  if (r.status !== 200 || !r.json) return drawPcConnect(`Couldn't reach your laptop at ${st.pc.host}. Is Aero Launcher open with the phone remote on?`);
  pcGames = r.json.games || [];
  $('#pcConnect').classList.add('hidden'); $('#pcMain').classList.remove('hidden');
  const ss = [...new Set(pcGames.map((g) => g.sys))].sort();
  const pcCols = [...new Set(pcGames.flatMap((g) => g.cols || []))].sort();
  $('#pcChips').innerHTML = ['<button class="chip f on" data-s="">All</button>', ...(pcGames.some((g) => g.resume) ? ['<button class="chip f" data-s="~resume">⏯ Continue</button>'] : []), ...pcCols.map((c) => `<button class="chip f" data-s="col:${esc(c)}">★ ${esc(c)}</button>`), ...ss.map((s) => `<button class="chip f" data-s="${esc(s)}">${esc(s)}</button>`)].join('');
  $('#pcChips').querySelectorAll('.chip').forEach((c) => (c.onclick = () => { pcSys = c.dataset.s; $('#pcChips').querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c)); drawPcGrid(); }));
  drawPcGrid(); pcStatus();
}
function drawPcGrid() {
  const q = norm($('#pcSearch').value);
  const list = pcGames.filter((g) => (!pcSys || (pcSys === '~resume' ? g.resume : pcSys.startsWith('col:') ? (g.cols || []).includes(pcSys.slice(4)) : g.sys === pcSys)) && (!q || norm(g.name).includes(q)));
  $('#pcGrid').innerHTML = list.map((g) => `<button class="gcard f" data-id="${esc(g.id)}"><div class="case"><div class="ghdr">${esc(g.sys.toUpperCase())}</div><div class="gart"><img loading="lazy" src="${pcBase()}/cover/${encodeURIComponent(g.id)}?pin=${encodeURIComponent(st.pc.pin)}" onerror="this.outerHTML='<div class=ph><span>'+this.alt+'</span></div>'" alt="${esc(g.name)}"></div>${g.needsDownload ? '<div class="dl">⬇</div>' : ''}</div><b>${esc(g.name)}</b></button>`).join('');
  $('#pcGrid').querySelectorAll('.gcard').forEach((el) => (el.onclick = () => {
    const g = pcGames.find((x) => x.id === el.dataset.id);
    openSheet(`<div class="gsheet"><div class="gcover"><img src="${pcBase()}/cover/${encodeURIComponent(g.id)}?pin=${encodeURIComponent(st.pc.pin)}" onerror="this.remove()"></div><div class="ginfo"><h2>${esc(g.name)}</h2><div class="muted">${esc(g.sys)} • on your laptop</div>
      <div class="gbtns"><button class="btn big f" id="pcPlay">${g.needsDownload ? '⬇ Download on laptop' : '▶ Play on laptop'}</button>${g.resume ? '<button class="btn f" id="pcResume" style="background:#0a84d6">⏯ Continue</button>' : ''}</div>${g.cols && g.cols.length ? `<div class="muted">In: ${esc(g.cols.join(', '))}</div>` : ''}</div></div>`);
    const pr = $('#pcResume'); if (pr) pr.onclick = async () => { closeSheet(); const r = await http('POST', pcBase() + '/api/launch', { id: g.id, resume: true }, { 'x-pin': st.pc.pin }); toast(r.json && r.json.ok ? `Continuing ${g.name} on your laptop` : (r.json && r.json.error) || "Couldn't start it"); };
    $('#pcPlay').onclick = async () => { closeSheet(); const r = await http('POST', pcBase() + '/api/launch', { id: g.id }, { 'x-pin': st.pc.pin }); toast(r.json && r.json.ok ? (r.json.download ? 'Opening the Xbox app on your laptop' : `Starting ${g.name} on your laptop`) : (r.json && r.json.error) || "Couldn't start it"); };
    setTimeout(() => $('#pcPlay').focus(), 40);
  }));
}
$('#pcSearch').oninput = drawPcGrid;
async function pcStatus() {
  if (view !== 'pc' || !st.pc) return;
  const r = await http('GET', pcBase() + '/api/status', null, { 'x-pin': st.pc.pin });
  const d = r.json;
  if (d && d.wake && d.wake.mac && JSON.stringify(d.wake) !== JSON.stringify(st.pc.wake)) { st.pc.wake = d.wake; save(); }
  if (d && d.week != null && st.pc.week !== d.week) { st.pc.week = d.week; save(); }
  $('#pcNow').innerHTML = d ? `<div class="now">${d.playing && d.playing.length ? `<span class="dot"></span><b>Playing ${esc(d.playing.map((p) => p.name).join(', '))}</b>` : '<span class="dot idle"></span><b>Laptop connected</b>'}
    ${d.week != null ? `<span>${fmtTime(d.week)} this week</span>` : ''}${d.gpu && d.gpu.watts != null ? `<span>GPU ${Math.round(d.gpu.watts)} W${d.gpu.usage != null ? ' • ' + Math.round(d.gpu.usage) + '%' : ''} • ${d.gpu.temp}°C</span>` : ''}${d.cpu && d.cpu.usage != null ? `<span>CPU ${Math.round(d.cpu.usage)}%</span>` : ''}<button class="pill f" id="pcDisc">Disconnect</button></div>` : '';
  const dc = $('#pcDisc'); if (dc) dc.onclick = () => { st.pc = null; save(); drawPcConnect(); };
  clearTimeout(pcStatus.t); pcStatus.t = setTimeout(pcStatus, 5000);
}
// Wake-on-LAN: sends the "wake up" packet to the laptop over Wi-Fi, then keeps trying to connect for a minute
async function wakeLaptop() {
  if (!st.pc || !st.pc.wake) return toast('Connect to your laptop once first');
  A.wol(st.pc.wake.mac, st.pc.wake.broadcast || '255.255.255.255');
  toast('Waking your laptop…');
  for (let i = 0; i < 12; i++) {
    const m = $('#pcMsg'); if (m) m.textContent = `Waking your laptop… (${60 - i * 5}s)`;
    await new Promise((r) => setTimeout(r, 5000));
    if (i === 2) A.wol(st.pc.wake.mac, st.pc.wake.broadcast || '255.255.255.255');
    const r = await http('GET', pcBase() + '/api/status', null, { 'x-pin': st.pc.pin });
    if (r.status === 200) { toast('Laptop is awake'); return loadPc(); }
  }
  const m = $('#pcMsg'); if (m) m.textContent = "Your laptop didn't wake up. It has to be asleep (not shut down) with Aero Launcher open, and waking turned on in Aero Launcher → Settings → General.";
}
const fmtB = (b) => b >= 1e12 ? (b / 1e12).toFixed(1) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.round((b || 0) / 1e3) + ' KB';
// installers (.apk) for emulators that are already installed
function leftoverApks() { const have = new Set(apps.map((a) => a.pkg)); return (st.apks || []).filter((a) => a.installed || (a.pkg && have.has(a.pkg))); }
function weekHTML() {
  const cut = dayKey(Date.now() - 6 * 864e5), per = {}; let total = 0;
  for (const [d, v] of Object.entries(st.playLog || {})) if (d >= cut) for (const [id, s] of Object.entries(v)) { per[id] = (per[id] || 0) + s; total += s; }
  const all = [...games(), ...androidGames()];
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, s]) => ({ g: all.find((x) => x.id === id), s })).filter((x) => x.g);
  const pcw = st.pc && st.pc.week;
  if (total < 60 && !pcw) return '';
  return `<div class="sec week"><h3>Your week</h3><div class="wk"><div class="wkh"><div><b>${fmtTime(total)}</b><span>on this ${A.device && JSON.parse(A.device()).tablet ? 'tablet' : 'phone'}</span></div>${pcw ? `<div><b>${fmtTime(pcw)}</b><span>on your laptop</span></div>` : ''}</div>${top.map((x, i) => `<div class="wkg"><b>${i + 1}. ${esc(x.g.name)}</b><span>${fmtTime(x.s)}</span></div>`).join('')}</div></div>`;
}
function fmtTime(s) {
 s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; }
$('#remoteBtn').onclick = () => { $('#remote').classList.remove('hidden'); requestAnimationFrame(() => $('#remote').classList.add('on')); };
$('#rClose').onclick = () => { $('#remote').classList.remove('on'); setTimeout(() => $('#remote').classList.add('hidden'), 220); };
document.querySelectorAll('#remote [data-k]').forEach((b) => (b.onclick = () => { navigator.vibrate && navigator.vibrate(12); http('POST', pcBase() + '/api/key', { k: b.dataset.k }, { 'x-pin': st.pc.pin }); }));

/* ---------- settings ---------- */
function drawSettings() {
  const ok = A.hasAllFiles();
  const emuApps = apps.filter((a) => a.emulator);
  const used = [...new Set(st.games.map((g) => g.system))];
  const sysList = SYSTEMS.filter((s) => used.includes(s.id));
  const notInstalled = st.apks.filter((a) => !a.installed);
  $('#setBody').innerHTML = `
    ${weekHTML()}
    <div class="sec"><h3>Storage</h3>
      <div class="row"><div><b>All files access</b><span>${ok ? 'On: Aero can scan your whole device and SD card' : 'Off: needed to find your games'}</span></div>${ok ? '<span class="ok">✓</span>' : '<button class="btn f" id="sAllow">Allow</button>'}</div>
      <div class="row"><div><b>Scan for games</b><span id="scanProg">${st.lastScan ? `${st.games.length} games found • ${(st.scanned || 0).toLocaleString()} files checked • ${ago(st.lastScan)}` : 'Not scanned yet'}</span></div><button class="btn f" id="sScan" ${ok ? '' : 'disabled'}>Scan now</button></div>
      ${(() => { let v = []; try { v = JSON.parse(A.storage()); } catch {} return v.map((d) => { const pct = d.total ? Math.round((d.total - d.free) / d.total * 100) : 0; return `<div class="row"><div style="flex:1"><b>${esc(d.name)}</b><span>${fmtB(d.free)} free of ${fmtB(d.total)}</span><div class="bar"><div style="width:${pct}%;background:${pct > 90 ? '#e5484d' : pct > 75 ? '#f5a524' : '#3dbb5b'}"></div></div></div></div>`; }).join(''); })()}
      ${leftoverApks().length ? `<p class="muted">Installers for emulators you've already installed (safe to delete):</p>${leftoverApks().map((a, i) => `<div class="row"><div><b>${esc(a.name)}</b><span>${esc(a.path)} • ${fmtB(A.fileSize(a.path))}</span></div><button class="btn grey f" data-lo="${i}">Delete</button></div>`).join('')}` : ''}
    </div>
    <div class="sec"><h3>Emulators <small>${emuApps.length} installed</small></h3>
      ${sysList.length ? sysList.map((s) => { const list = emusFor(s.id), cur = emuChoice(s.id); const n = st.games.filter((g) => g.system === s.id).length;
        return `<div class="row"><div><b>${esc(s.name)}</b><span>${n} game${n === 1 ? '' : 's'}</span></div>${list.length ? `<select class="f" data-sys="${s.id}">${list.map((e) => `<option value="${esc(e.pkg)}" ${cur && cur.pkg === e.pkg ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>` : `<span class="warn">None — try ${esc(SUGGEST[s.id] || 'an emulator')}</span>`}</div>`; }).join('') : '<p class="muted">Scan your device to see which consoles you have games for.</p>'}
      ${st.emuUp && st.emuUp.list.length ? `<div class="ups">${st.emuUp.list.map((u, i) => `<div class="row"><div><b>${u.update ? '<i class="udot"></i>' : ''}${esc(u.name)}</b><span>${u.update ? `Update ready: ${esc(u.latest)} (you have ${esc(u.current)})` : `Up to date • ${esc(u.current)}`}</span></div>${u.update ? `<button class="btn f" data-up="${i}">Get update</button>` : ''}</div>`).join('')}</div>` : ''}
      <div class="row"><div><b>Emulator updates</b><span>${st.emuUp ? 'Checked ' + ago(st.emuUp.t) : 'Not checked yet'} • never installed for you</span></div><button class="btn grey f" id="upChk">Check now</button></div>
      ${emuApps.filter((a) => !a.systems).map((a) => `<div class="row"><div><b>${esc(a.name)}</b><span>Emulator found (opens the app)</span></div></div>`).join('')}
    </div>
    ${notInstalled.length ? `<div class="sec"><h3>Emulator installers found</h3>${notInstalled.map((a, i) => `<div class="row"><div><b>${esc(a.name)}</b><span>${esc(a.path)}</span></div><button class="btn f" data-apk="${i}">Install</button></div>`).join('')}</div>` : ''}
    <div class="sec"><h3>Playing</h3>
      <label class="row f"><div><b>Low battery warning</b><span>Tell me when I start a game under 20% and not charging</span></div><input type="checkbox" id="sBat" ${st.batteryWarn !== false ? 'checked' : ''}></label>
      <label class="row f"><div><b>"It crashed" helper</b><span>If a game closes within 30 seconds, offer to try again or another emulator</span></div><input type="checkbox" id="sCrash" ${st.crashHelper !== false ? 'checked' : ''}></label>
    </div>
    <div class="sec"><h3>Look</h3>
      <div class="row"><div><b>Game boxes show</b><span>Cover art, or every game in the same plain box with just its name</span></div></div>
      <div class="seg"><button class="f ${st.boxStyle !== 'names' ? 'on' : ''}" data-bs="covers">🖼 Cover art</button><button class="f ${st.boxStyle === 'names' ? 'on' : ''}" data-bs="names">▭ Names only</button></div>
      <div class="row"><div><b>Continue Playing</b><span>How many recent games it keeps</span></div><select class="f" id="sRecent">${[[0, 'Hide it'], [3, '3 games'], [6, '6 games'], [10, '10 games']].map(([v, t]) => `<option value="${v}" ${(st.recentMax ?? 6) === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn grey f" id="sRecentClr">Clear</button></div>
      <p class="muted">Light and dark mode are under Home screen style at the top.</p>
    </div>
    <div class="sec"><h3>Laptop</h3><div class="row"><div><b>${st.pc ? 'Connected to ' + esc(st.pc.host) : 'Not connected'}</b><span>Use the PC tab to browse and start games on your laptop</span></div>${st.pc && st.pc.wake ? '<button class="btn f" id="sWake">⏻ Wake</button>' : ''}${st.pc ? '<button class="btn grey f" id="sForget">Forget</button>' : ''}</div></div>
    <p class="muted center">Aero Launcher for Android • console photos from Wikimedia Commons • covers from libretro and GameTDB</p>`;
  const al = $('#sAllow'); if (al) al.onclick = () => A.requestAllFiles();
  $('#sScan').onclick = () => { $('#scanProg').textContent = 'Scanning…'; scan(true); };
  document.querySelectorAll('[data-sys]').forEach((sl) => (sl.onchange = () => { st.emu[sl.dataset.sys] = sl.value; save(); toast('Saved'); }));
  document.querySelectorAll('[data-apk]').forEach((b) => (b.onclick = () => A.installApk(notInstalled[+b.dataset.apk].path)));
  document.querySelectorAll('[data-bs]').forEach((b) => (b.onclick = () => { st.boxStyle = b.dataset.bs; save(); drawShelf(); drawSettings(); setTimeout(() => { const e = document.querySelector(`[data-bs="${b.dataset.bs}"]`); e && e.focus(); }, 30); toast(st.boxStyle === 'names' ? 'Games now show their names in matching boxes' : 'Games now show their cover art'); }));
  $('#sRecent').onchange = (e) => { st.recentMax = +e.target.value; save(); drawShelf(); };
  $('#sRecentClr').onclick = () => { st.recent = {}; save(); drawShelf(); toast('Continue Playing cleared'); };
  const sw = $('#sWake'); if (sw) sw.onclick = () => { A.wol(st.pc.wake.mac, st.pc.wake.broadcast || '255.255.255.255'); toast('Wake signal sent to your laptop'); };
  document.querySelectorAll('[data-lo]').forEach((b) => (b.onclick = () => { const a = leftoverApks()[+b.dataset.lo]; if (!confirm(`Delete ${a.path.split('/').pop()}? ${a.name} stays installed.`)) return; if (A.deleteApk(a.path)) { st.apks = st.apks.filter((x) => x.path !== a.path); save(); toast('Deleted'); } else toast("Couldn't delete it"); drawSettings(); }));
  document.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => A.openUrl(st.emuUp.list[+b.dataset.up].page)));
  const uc = $('#upChk'); if (uc) uc.onclick = () => { uc.disabled = true; uc.textContent = 'Checking…'; checkEmuUpdates(true); };
  $('#sBat').onchange = (e) => { st.batteryWarn = e.target.checked; save(); };
  $('#sCrash').onchange = (e) => { st.crashHelper = e.target.checked; save(); };
  const fg = $('#sForget'); if (fg) fg.onclick = () => { st.pc = null; save(); drawSettings(); };
}
function applyTheme() { document.body.classList.toggle('dark', st.theme !== 'light'); document.body.classList.toggle('light', st.theme === 'light'); }

/* ---------- tabs ---------- */
function setTab(t) {
  view = t;
  if (!$('#sheet').classList.contains('hidden')) { $('#sheet').classList.remove('on'); $('#sheet').classList.add('hidden'); }
  $('#remote').classList.remove('on'); $('#remote').classList.add('hidden');
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === t));
  if (t === 'pc') loadPc();
  if (t === 'settings') drawSettings();
  if (t === 'device') { drawShelf(); if (openBox) drawGrid(); }
  setTimeout(() => focusFirst('#' + t), 60);
}
document.querySelectorAll('.tab').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
window.goBack = () => {
  if (!$('#remote').classList.contains('hidden')) return $('#rClose').click();
  if (!$('#sheet').classList.contains('hidden')) return closeSheet();
  if (openBox) return closeBoxView();
  if (view !== 'device') return setTab('device');
};

/* ---------- controller & keyboard: move focus to the nearest item ---------- */
function focusables(root) { return [...(root ? document.querySelector(root) : document).querySelectorAll('.f')].filter((e) => e.offsetParent !== null && !e.disabled && !e.closest('.hidden')); }
function focusFirst(root) { const sheetOpen = !$('#sheet').classList.contains('hidden'); const f = focusables(sheetOpen ? '#sheet' : root)[0]; f && f.focus(); }
function move(dx, dy) {
  const scope = !$('#remote').classList.contains('hidden') ? '#remote' : !$('#sheet').classList.contains('hidden') ? '#sheet' : null;
  const els = focusables(scope);
  const cur = document.activeElement && els.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) return els[0] && els[0].focus();
  if (cur.classList.contains('box') && dy === 0 && !scope) return selectBoxAndFocus(sel + dx);
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bd = 1e9;
  for (const e of els) {
    if (e === cur) continue;
    const q = e.getBoundingClientRect(), ex = q.left + q.width / 2, ey = q.top + q.height / 2;
    const ddx = ex - cx, ddy = ey - cy;
    if (dx && Math.sign(ddx) !== dx) continue; if (dy && Math.sign(ddy) !== dy) continue;
    if (dx && Math.abs(ddx) < 4) continue; if (dy && Math.abs(ddy) < 4) continue;
    const d = dx ? Math.abs(ddx) + Math.abs(ddy) * 2.5 : Math.abs(ddy) + Math.abs(ddx) * 2.5;
    if (d < bd) { bd = d; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
}
function selectBoxAndFocus(i) { selectBox(i, true); const e = document.querySelectorAll('#shelf .box')[sel]; e && e.focus({ preventScroll: true }); }
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|SELECT/.test(document.activeElement.tagName);
  const map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (map[e.key] && !(typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { e.preventDefault(); move(...map[e.key]); }
  else if (e.key === 'Escape') { e.preventDefault(); goBack(); }
  else if (e.key === 'GamepadLeftShoulder' || e.key === 'PageUp') cycleTab(-1);
  else if (e.key === 'GamepadRightShoulder' || e.key === 'PageDown') cycleTab(1);
});
function cycleTab(d) { const t = ['device', 'pc', 'settings']; setTab(t[(t.indexOf(view) + d + 3) % 3]); }
// Gamepad API (DualSense, Xbox, 8BitDo…) for shoulder buttons and sticks
const prev = {};
function pollPads() {
  const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (p) {
    const B = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const s = { lb: B(4), rb: B(5), x: B(2), y: B(3), lx: (p.axes[0] || 0) < -0.6, rx: (p.axes[0] || 0) > 0.6, uy: (p.axes[1] || 0) < -0.6, dy: (p.axes[1] || 0) > 0.6 };
    if (s.lb && !prev.lb) cycleTab(-1);
    if (s.rb && !prev.rb) cycleTab(1);
    if (s.lx && !prev.lx) move(-1, 0); if (s.rx && !prev.rx) move(1, 0); if (s.uy && !prev.uy) move(0, -1); if (s.dy && !prev.dy) move(0, 1);
    if (s.y && !prev.y && openBox && document.activeElement.classList.contains('gcard')) document.activeElement.click();
    Object.assign(prev, s);
    drawPadBadge(p.id);
  } else drawPadBadge(null);
  requestAnimationFrame(pollPads);
}
function drawPadBadge(id) {
  if (id === drawPadBadge.last) return; drawPadBadge.last = id;
  const el = $('#pad'); if (!id) { el.classList.add('hidden'); return; }
  const s = id.toLowerCase();
  const m = /054c.*(0ce6|0df2)|dualsense/.test(s) ? ['dualsense', 'DualSense'] : /054c|dualshock|wireless controller/.test(s) ? ['ds4', 'DualShock 4'] : /2dc8|8bitdo/.test(s) ? ['8bitdo-pro3', '8BitDo Pro 3'] : /057e|pro controller|nintendo/.test(s) ? ['switchpro', 'Switch Pro'] : ['xbox', 'Xbox controller'];
  el.innerHTML = `<img src="controllers/${m[0]}.jpg"><span>${m[1]}</span>`; el.classList.remove('hidden');
  toast(`🎮 ${m[1]} connected`);
}

/* ---------- clock & start ---------- */
function clock() { $('#clock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
setInterval(clock, 10000); clock();
(function start() {
  applyTheme();
  try { const d = JSON.parse(A.device()); document.body.classList.toggle('tablet', !!d.tablet); $('#devName').textContent = d.tablet ? 'This tablet' : 'This phone'; } catch {}
  apps = JSON.parse(A.apps());
  setTimeout(() => checkEmuUpdates(false).catch(() => {}), 8000);
  syncPc();
  drawShelf();
  if (A.hasAllFiles() && (!st.lastScan || Date.now() - st.lastScan > 6 * 3600e3)) scan(false);
  requestAnimationFrame(pollPads);
  setTimeout(() => { const e = document.querySelectorAll('#shelf .box')[sel] || focusables()[0]; e && e.focus({ preventScroll: true }); }, 200);
})();
