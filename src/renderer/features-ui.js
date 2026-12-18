/* =====================================================================
   New features on screen: Store, Pick a game, backlog, how long to beat, prices, news,
   trailers, virus checker, profiles, emulator setup guides and music extras.
   Every one has an on/off switch in Settings → General → Features (or its own tab).
   ===================================================================== */
const featOn = (k, def = true) => (S.config[k] == null ? def : S.config[k] !== false);
const BACKLOG = [['', 'Not set', ''], ['playing', 'Playing', '▶'], ['finished', 'Finished', '✓'], ['100', '100%', '★'], ['wishlist', 'Want to play', '♡'], ['dropped', 'Stopped playing', '✕']];
const blName = (k) => (BACKLOG.find((b) => b[0] === k) || BACKLOG[0])[1];

/* ---------------- Pick a game for me ---------------- */
function randomPool() {
  let pool = [];
  if (typeof L !== 'undefined' && L.on) { const c = stack[0] && stack[0].cat; pool = c && c.games ? c.games : []; }
  else { const v = view(); const c = v.cat || (v.items[v.sel] && v.items[v.sel].kind === 'cat' ? v.items[v.sel] : null); pool = c ? c.games : v.items.filter((i) => i.kind === 'game').map((i) => i.game); }
  if (!pool.length || S.config.randomFrom === 'all') pool = games();
  if (S.config.randomFrom === 'unfinished') pool = pool.filter((g) => !['finished', '100', 'dropped'].includes(g.backlog));
  return pool.filter((g) => !(g.source === 'xbox' && !g.installed));
}
function pickRandomGame() {
  if (!featOn('randomOn')) return;
  const pool = randomPool(); if (!pool.length) return toast('No games to pick from here');
  const reel = Array.from({ length: 22 }, () => pool[Math.floor(Math.random() * pool.length)]);
  const pick = reel[reel.length - 1];
  sndPlay('open');
  openModal(`<div class="mhead"><h2>Pick a game for me</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody rnd"><div class="rnd-win"><div class="rnd-reel">${reel.map((g) => `<div class="rnd-c">${covHTML(g)}</div>`).join('')}</div></div>
      <div class="rnd-name"></div></div>
    <div class="mfoot"><button class="btn grey" data-nav id="rAgain">🎲 Spin again</button><button class="btn" data-nav id="rPlay">▶ Play it</button></div>`);
  covHydrate($('#modalBox'));
  $('#modalBox').querySelectorAll('.lcov').forEach((e) => covFill(e));
  $('#mx').onclick = closeModal;
  const reelEl = $('.rnd-reel'); const W = 236;
  let k = 0; const tick = setInterval(() => { if (k++ < 18) sndPlay('move'); else clearInterval(tick); }, 90);
  requestAnimationFrame(() => { reelEl.style.transform = `translateX(${-(reel.length - 1) * W}px)`; });
  setTimeout(() => { clearInterval(tick); sndPlay('launch'); $('.rnd-name') && ($('.rnd-name').innerHTML = `<b>${esc(pick.name)}</b><small>${esc(sysName(pick.system))}${playSecs(pick) >= 60 ? ' • ' + fmtTime(playSecs(pick)) + ' played' : ' • never played'}</small>`); refreshModalNav(); const p = $('#rPlay'); if (p) { p.classList.add('focus'); modalFocus = modalNav.indexOf(p); } }, 2300);
  $('#rAgain').onclick = () => { closeModal(); setTimeout(pickRandomGame, 50); };
  $('#rPlay').onclick = async () => { closeModal(); stack = [{ key: 'rnd', items: [{ kind: 'game', game: pick, key: pick.id }], sel: 0, cat: null, lay: true }]; await activate(); if (L.on) layRefresh(); else rebuild(); };
}

/* ---------------- Store ---------------- */
let storeTab = 'deals', storeQ = '';
function openStore() {
  if (!featOn('storeOn')) return;
  const tabs = [['deals', 'Deals'], ['steam', 'Steam'], ['epic', 'Epic Games'], ['gp', 'Game Pass'], ['search', 'Search'], ['where', 'Where to buy']];
  openModal(`<div class="mhead"><h2>Store</h2><button class="round" id="mx">✕</button></div>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${k === storeTab ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
    <div class="mbody store" id="stBody"><p class="muted">Loading…</p></div>
    <div class="mfoot"><span class="padhint">Buying always happens on the store's own website or app. Aero Launcher never sees your account or card.</span><button class="btn grey" data-nav id="stClose">Close</button></div>`);
  $('#modalBox').classList.add('storebox');
  $('#mx').onclick = closeModal; $('#stClose').onclick = closeModal;
  $('#modalBox').querySelectorAll('.tab').forEach((t) => (t.onclick = () => { storeTab = t.dataset.tab; $('#modalBox').querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === t)); drawStore(); }));
  drawStore();
}
const sCard = (x) => `<button class="sc ${x.thumb ? '' : 'noimg'}" data-url="${esc(x.url)}">${x.thumb ? `<img src="${esc(x.thumb)}">` : `<div class="sc-ic">${ico(/steam/i.test(x.title) ? 'grid' : /epic/i.test(x.title) ? 'store' : /xbox|microsoft/i.test(x.title) ? 'disc' : /playstation/i.test(x.title) ? 'pad' : /nintendo/i.test(x.title) ? 'handheld' : /sunshine|moonlight/i.test(x.title) ? 'monitor' : /ollama/i.test(x.title) ? 'info' : x.store === 'Official site' ? 'joystick' : 'store')}</div>`}<b>${esc(x.title)}</b><span>${esc(x.store || '')}${x.price ? ' • ' + esc(x.price) : ''}${x.off ? ` <em>-${x.off}%</em>` : ''}${x.free ? ' <em>FREE</em>' : x.soon ? ' <em class="soon">Free soon</em>' : ''}</span></button>`;
async function drawStore() {
  const b = $('#stBody'); if (!b) return; const t = storeTab;
  const wire = () => { b.querySelectorAll('.sc[data-url]').forEach((c) => (c.onclick = () => { window.api.feat('open', c.dataset.url); toast('Opening the store page…'); })); refreshModalNav(true); };
  const fail = '<p class="muted">Couldn’t reach the store right now. Check your internet connection and try again.</p>';
  if (t === 'where') {
    b.innerHTML = `<div class="section-h">Official stores</div><div class="sgrid">${[['Steam', 'https://store.steampowered.com'], ['Epic Games Store', 'https://store.epicgames.com'], ['Microsoft Store / Xbox', 'https://www.xbox.com/games/browse'], ['GOG', 'https://www.gog.com'], ['PlayStation Store', 'https://store.playstation.com'], ['Nintendo eShop', 'https://www.nintendo.com/store/']].map(([n, u]) => sCard({ title: n, url: u, store: 'Official' })).join('')}</div>
      <div class="section-h">Authorised key sellers <small>often cheaper, and the keys are legitimate</small></div><div class="sgrid">${[['Humble Bundle', 'https://www.humblebundle.com/store'], ['Fanatical', 'https://www.fanatical.com'], ['Green Man Gaming', 'https://www.greenmangaming.com'], ['GamesPlanet', 'https://uk.gamesplanet.com']].map(([n, u]) => sCard({ title: n, url: u, store: 'Authorised' })).join('')}</div>
      <p class="muted">Aero Launcher doesn't link to grey-market key sites. Keys sold there are sometimes stolen and can be taken back, so you could lose the game.</p>
      <div class="section-h">Official software downloads</div><div class="sgrid">${EMU_GUIDE_LINKS().map(([n, u]) => sCard({ title: n, url: u, store: 'Official site' })).join('')}</div>`;
    return wire();
  }
  if (t === 'search') {
    b.innerHTML = `<div class="toggle"><input type="text" id="stQ" value="${esc(storeQ)}" placeholder="Search for a game"><button class="btn" id="stGo">Search</button></div><div class="sgrid" id="stRes"></div>`;
    const go = async () => { storeQ = $('#stQ').value.trim(); if (!storeQ) return; $('#stRes').innerHTML = '<p class="muted">Searching…</p>'; const r = await window.api.feat('search', storeQ); if (!$('#stRes')) return; $('#stRes').innerHTML = r && r.length ? r.map(sCard).join('') : '<p class="muted">Nothing found.</p>'; wire(); };
    $('#stGo').onclick = go; $('#stQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    return wire();
  }
  b.innerHTML = '<p class="muted">Loading…</p>';
  if (t === 'deals') { const d = await window.api.feat('deals'); if (storeTab !== t || !$('#stBody')) return; b.innerHTML = d ? `<p class="muted" style="margin-top:0">The best current deals from official stores and authorised sellers (prices in US dollars).</p><div class="sgrid">${d.map(sCard).join('')}</div>` : fail; }
  if (t === 'steam') { const d = await window.api.feat('steam-featured'); if (storeTab !== t || !$('#stBody')) return; b.innerHTML = d ? `<div class="section-h">On sale</div><div class="sgrid">${d.specials.map(sCard).join('')}</div><div class="section-h">Top sellers</div><div class="sgrid">${d.top.map(sCard).join('')}</div><div class="section-h">New</div><div class="sgrid">${d.new.map(sCard).join('')}</div>` : fail; }
  if (t === 'epic') { const d = await window.api.feat('epic'); if (storeTab !== t || !$('#stBody')) return; b.innerHTML = d ? `<p class="muted" style="margin-top:0">Epic gives away games every week. Epic doesn't offer an official way for apps to read its store, so this section can sometimes be empty.</p><div class="sgrid">${d.map(sCard).join('') || '<p class="muted">No free games listed right now.</p>'}</div><div class="sgrid">${sCard({ title: 'Open the Epic Games Store', url: 'https://store.epicgames.com', store: 'Epic Games' })}</div>` : fail; }
  if (t === 'gp') { const d = await window.api.feat('gamepass'); if (storeTab !== t || !$('#stBody')) return; const own = new Set(S.library.filter((g) => g.source === 'xbox' && g.installed).map((g) => g.storeId)); b.innerHTML = d && d.length ? `<p class="muted" style="margin-top:0">${d.length} PC Game Pass games. Choosing one opens it in the Xbox app so you can install it.</p><div class="sgrid">${d.slice(0, 200).map((x) => sCard({ title: x.name, thumb: x.boxart || x.poster ? (x.boxart || x.poster) + '?w=300' : '', url: 'ms-windows-store://pdp/?productid=' + x.id, store: own.has(x.id) ? 'Installed' : 'Game Pass' })).join('')}</div>` : '<p class="muted">The Game Pass list hasn’t been downloaded yet. Turn on Game Pass games in Settings → Consoles.</p>'; b.querySelectorAll('.sc[data-url^="ms-windows-store"]').forEach((c) => (c.onclick = () => { window.api.feat('open-store', c.dataset.url); toast('Opening the Xbox app…'); })); refreshModalNav(true); return; }
  wire();
}

/* ---------------- Info page extras: backlog, how long to beat, prices, news, update badge ---------------- */
async function infoExtras(g) {
  const host = $('#iExtra'); if (!host) return;
  let h = '';
  if (featOn('backlogOn')) h += `<div class="section-h">Backlog</div><div class="blrow">${BACKLOG.map(([k, t, ic]) => `<button class="btn small ${((g.backlog || '') === k) ? '' : 'grey'}" data-bl="${k}">${ic ? ic + ' ' : ''}${t}</button>`).join('')}</div>`;
  if (g.needsUpdate) h += `<p class="iupd">⬆ Steam has an update ready for this game. It downloads when you start it from Steam.</p>`;
  h += '<div id="iHltb"></div><div id="iPrice"></div><div id="iNews"></div>';
  host.innerHTML = h; refreshModalNav(true);
  host.querySelectorAll('[data-bl]').forEach((b) => (b.onclick = async () => { await setGame(g, { backlog: b.dataset.bl || null }); toast(b.dataset.bl ? 'Backlog: ' + blName(b.dataset.bl) : 'Backlog cleared'); infoExtras(g); }));
  if (featOn('hltbOn')) window.api.feat('hltb', g.name).then((r) => { const e = $('#iHltb'); if (!e || !r || !r.found) return; const f = (v) => (v ? v + 'h' : '–'); e.innerHTML = `<div class="section-h">How long to beat <small>from HowLongToBeat</small></div><div class="istats hltb"><div><b>${f(r.main)}</b><span>story</span></div><div><b>${f(r.extra)}</b><span>story + extras</span></div><div><b>${f(r.complete)}</b><span>everything</span></div><div><b>${playSecs(g) >= 60 ? fmtTime(playSecs(g)) : '–'}</b><span>you</span></div></div>`; });
  if (featOn('priceOn') && ['steam', 'pc'].includes(g.system)) window.api.feat('price', g.name).then((r) => { const e = $('#iPrice'); if (!e || !r || !r.found || !r.offers.length) return; e.innerHTML = `<div class="section-h">Price check <small>official stores and authorised sellers, US dollars</small></div><div class="plist2">${r.offers.slice(0, 5).map((o) => `<button class="sp" data-url="${esc(o.url)}"><b>${esc(o.store)}</b><span>$${o.price.toFixed(2)}${o.off ? ` <em>-${o.off}%</em>` : ''}</span></button>`).join('')}</div>${r.cheapestEver ? `<p class="muted">Cheapest ever: $${r.cheapestEver.toFixed(2)}</p>` : ''}`; e.querySelectorAll('.sp').forEach((b) => (b.onclick = () => window.api.feat('open', b.dataset.url))); refreshModalNav(true); });
  if (featOn('newsOn') && g.appid) window.api.feat('news', g.id).then((r) => { const e = $('#iNews'); if (!e || !r || !r.length) return; e.innerHTML = `<div class="section-h">News and updates</div>${r.map((n) => `<button class="inews" data-url="${esc(n.url)}"><b>${n.patch ? '⬆ ' : ''}${esc(n.title)}</b><small>${new Date(n.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small><span>${esc(n.text.slice(0, 220))}${n.text.length > 220 ? '…' : ''}</span></button>`).join('')}`; e.querySelectorAll('.inews').forEach((b) => (b.onclick = () => window.api.feat('open', b.dataset.url))); refreshModalNav(true); });
}

/* ---------------- Trailers on hover (off unless you turn them on) ---------------- */
let trailerT = null, trailerFor = null;
function trailerOff() { clearTimeout(trailerT); trailerFor = null; document.querySelectorAll('video.ltrailer').forEach((v) => { v.pause(); v.remove(); }); if (S.config.trailerSound) scheduleMusic(); }
function trailerMaybe(g, host) {
  clearTimeout(trailerT);
  if (!S.config.trailersOn || !g || g.source !== 'steam' || !host) { trailerOff(); return; }
  if (trailerFor === g.id) return;
  trailerOff();
  trailerT = setTimeout(async () => {
    const r = await window.api.feat('trailer', g.id); if (!r || !r.url || (L.focus && L.focus.game !== g && !(!L.on && view().items[view().sel] && view().items[view().sel].game === g))) return;
    trailerFor = g.id;
    const v = document.createElement('video'); v.className = 'ltrailer'; v.src = r.url; v.autoplay = true; v.loop = true; v.playsInline = true; v.muted = !S.config.trailerSound;
    host.appendChild(v); requestAnimationFrame(() => v.classList.add('on'));
    if (S.config.trailerSound) stopMusic();
  }, (+S.config.trailerDelay || 2) * 1000);
}

/* ---------------- Virus checker (Settings → Tools) ---------------- */
let virusState = null;
async function virusHTML() {
  const st = await window.api.feat('virus-status'); virusState = st;
  const by = st.scanner === 'defender' ? 'Microsoft Defender' : st.scanner === 'clamav' ? 'ClamAV' : null;
  const last = st.last; const ago2 = (t) => (t ? agoShort(t) : 'never');
  return `<div class="section-h">Virus checker <small>${by ? 'uses ' + by : 'no scanner found'}</small></div>
    <label class="toggle"><input type="checkbox" data-k="virusOn" ${S.config.virusOn !== false ? 'checked' : ''}> Check for viruses in the background (pauses while you play)</label>
    <label class="toggle"><input type="checkbox" data-k="virusDownloads" ${S.config.virusDownloads !== false ? 'checked' : ''}> Scan new installers and game files in Downloads as they arrive</label>
    <div class="toggle">Quick scan every <select data-k="virusQuickHours">${[[1, 'hour'], [3, '3 hours'], [6, '6 hours'], [24, 'day'], [0, 'never']].map(([v, t]) => `<option value="${v}" ${(+(S.config.virusQuickHours ?? 1)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select> and a full scan every <select data-k="virusFullDays">${[[7, 'week'], [14, '2 weeks'], [30, 'month'], [0, 'never']].map(([v, t]) => `<option value="${v}" ${(+(S.config.virusFullDays ?? 7)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="toggle"><button class="btn small" id="vFile">Scan a file</button><button class="btn small" id="vFolder">Scan a folder</button><button class="btn small grey" id="vQuick">Quick scan now</button><button class="btn small grey" id="vFull">Full scan now</button></div>
    <div class="vlast" id="vLast">${st.busy ? '<b>Scanning…</b>' : last ? virusLine(last) : '<span class="muted">No scans yet.</span>'}<span class="muted">Last quick scan ${ago2(st.quickT)} • last full scan ${ago2(st.fullT)}</span></div>
    <p class="muted">Microsoft Defender also checks every file as it's opened, so you're protected between scans. If something is found, Defender quarantines it. Nothing is deleted, and your videos are never touched.</p>`;
}
function virusLine(r) {
  if (!r.ok) return `<b class="vbad">⚠ ${esc(r.error || 'Scan failed')}</b>`;
  const what = r.kind === 'file' ? fileName(r.target) : r.kind === 'full' ? 'Full scan' : 'Quick scan';
  return r.clean ? `<b class="vok">✓ ${esc(what)}: no threats found</b>` : `<b class="vbad">⚠ ${esc(what)}: ${esc((r.threats || []).join(', '))}</b><span>${esc(r.note || '')}</span>`;
}
function wireVirus() {
  const on = (id, fn) => { const e = $('#' + id); if (e) e.onclick = fn; };
  const go = async (cmd, a, label) => { const v = $('#vLast'); if (v) v.innerHTML = `<b>Scanning ${esc(label)}… you can keep using the launcher.</b>`; toast('Virus scan started'); const r = await window.api.feat(cmd, a); const e = $('#vLast'); if (e) e.innerHTML = virusLine(r); toast(r.ok ? (r.clean ? '✓ No threats found' : '⚠ Threat found — Defender has dealt with it') : (r.error || 'Scan failed'), 4500); };
  on('vFile', async () => { const f = await pickFile('any', 'Choose a file to scan'); if (f) go('virus-file', f.path, fileName(f.path)); });
  on('vFolder', async () => { const f = await pickFile('folder', 'Choose a folder to scan'); if (f) go('virus-file', f.path, fileName(f.path)); });
  on('vQuick', () => go('virus-quick', null, 'your PC (quick)'));
  on('vFull', () => go('virus-full', null, 'your whole PC (this can take an hour or more)'));
}

/* ---------------- Profiles ---------------- */
async function openProfiles() {
  const p = await window.api.feat('profiles'); const list = p.list.length ? p.list : [{ id: 'main', name: 'Player 1' }];
  const cols = ['#ff7a59', '#2a7de1', '#2fbf71', '#b05cf0', '#f0a000', '#e3008c'];
  openModal(`<div class="mhead"><h2>Who's playing?</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody"><div class="profs">${list.map((x, i) => `<button class="prof ${x.id === p.active ? 'on' : ''}" data-p="${x.id}"><span style="background:${cols[i % cols.length]}">${x.pic ? `<img class="avimg" src="${esc(x.pic)}" alt="">` : esc((x.name || '?').slice(0, 1).toUpperCase())}</span><b>${esc(x.name)}</b>${x.id === p.active ? '<small>playing now</small>' : ''}</button>`).join('')}<button class="prof add" id="pAdd"><span>＋</span><b>Add profile</b></button></div>
      <p class="muted">Each profile has its own playtime, favourites, backlog, pins and home screen. Games, music and emulator saves are shared.</p>
      <div class="toggle"><button class="btn small grey" id="pPic">🖼 Change picture</button>${(list.find((x) => x.id === p.active) || {}).pic ? '<button class="btn small grey" id="pPicOff">Remove picture</button>' : ''}<button class="btn small grey" id="pRen">Rename this profile</button>${list.length > 1 ? '<button class="btn small red" id="pDel">Delete this profile</button>' : ''}</div></div>`);
  $('#mx').onclick = closeModal;
  const save = async (lst) => { S.config.profiles = lst; await window.api.saveConfig({ profiles: lst }); };
  $('#modalBox').querySelectorAll('.prof[data-p]').forEach((b) => (b.onclick = async () => { const id = b.dataset.p; closeModal(); if (id === p.active) return; await window.api.feat('profile', id); toast('Hi ' + (list.find((x) => x.id === id) || {}).name + '!'); }));
  $('#pAdd').onclick = () => namePrompt('New profile', '', async (n) => { const lst = list.slice(); if (!lst.some((x) => x.id === 'main')) lst.unshift({ id: 'main', name: S.config.profileName || 'Player 1' }); lst.push({ id: 'p' + Date.now().toString(36), name: n }); await save(lst); openProfiles(); });
  // profile pictures: any picture on the PC, shrunk to a small square and kept in the launcher's folder
  const setPic = async (pic) => { let lst = list.slice(); if (!lst.some((x) => x.id === p.active)) lst.push({ id: p.active, name: profileName() }); lst = lst.map((x) => (x.id === p.active ? { ...x, pic } : x)); await save(lst); if (typeof layRefresh === 'function') layRefresh(); openProfiles(); };
  $('#pPic').onclick = async () => {
    const f = await pickFile('image', 'Choose a profile picture'); if (!f) return openProfiles();
    const d = await window.api.feat('file-data', f.path); if (!d) { toast('That picture is too big or not supported'); return openProfiles(); }
    const im = new Image(); im.onload = async () => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const s = Math.min(im.naturalWidth, im.naturalHeight);
      c.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
      const out = await window.api.feat('save-data-file', c.toDataURL('image/jpeg', 0.9)); if (!out) return toast('Couldn’t save the picture');
      await setPic(out.url); toast('Profile picture updated');
    }; im.onerror = () => toast('That picture couldn’t be opened'); im.src = d;
  };
  { const po = $('#pPicOff'); if (po) po.onclick = () => setPic(null); }
  $('#pRen').onclick = () => namePrompt('Rename profile', (list.find((x) => x.id === p.active) || {}).name || '', async (n) => { S.config.activeProfile = p.active; S.config.profiles = list; await renameProfile(n); toast('Renamed to ' + n); openProfiles(); });
  const del = $('#pDel'); if (del) del.onclick = () => confirmModal('Delete this profile?', 'Its playtime, favourites and backlog are removed. Games, music and saves aren’t touched.', 'Delete', async () => { const r = await window.api.feat('profile-delete', p.active); if (r && r.list) S.config.profiles = r.list; toast(r ? 'Profile deleted. Hi ' + ((r.list || []).find((x) => x.id === r.active) || {}).name + '!' : 'Couldn’t delete it'); }, () => openProfiles());
}

/* ---------------- Emulator setup guides ---------------- */
const EMU_GUIDES = {
  ps1: ['DuckStation', 'https://www.duckstation.org/', 'BIOS needed: yes. DuckStation needs a PlayStation BIOS file dumped from your own console.'],
  ps2: ['PCSX2', 'https://pcsx2.net/downloads', 'BIOS needed: yes. PCSX2 needs a PS2 BIOS dumped from your own console.'],
  ps3: ['RPCS3', 'https://rpcs3.net/download', 'Firmware needed: yes. Download the official PS3 system software from PlayStation’s website and install it in RPCS3 (File → Install Firmware).'],
  ps4: ['shadPS4', 'https://shadps4.net/', 'Still early: many games don’t run yet.'],
  psp: ['PPSSPP', 'https://www.ppsspp.org/download/', 'Nothing extra needed.'],
  vita: ['Vita3K', 'https://vita3k.org/', 'Firmware needed: yes. Vita3K’s setup walks you through installing the official firmware.'],
  nes: ['Mesen', 'https://www.mesen.ca/', 'Nothing extra needed.'],
  snes: ['Mesen', 'https://www.mesen.ca/', 'Nothing extra needed.'],
  n64: ['RetroArch (Mupen64Plus-Next core)', 'https://www.retroarch.com/?page=platforms', 'Nothing extra needed. After installing, open RetroArch → Online Updater → Core Downloader → Nintendo 64.'],
  gamecube: ['Dolphin', 'https://dolphin-emu.org/download/', 'Nothing extra needed.'],
  wii: ['Dolphin', 'https://dolphin-emu.org/download/', 'Nothing extra needed.'],
  wiiu: ['Cemu', 'https://cemu.info/', 'Keys needed: Wii U games need keys dumped from your own console.'],
  switch: ['Eden', 'https://eden-emu.dev/', 'Keys and firmware needed: dump them from your own Switch. Aero Launcher can set up a downloaded Eden zip for you (below).'],
  gb: ['mGBA', 'https://mgba.io/downloads.html', 'Nothing extra needed.'], gbc: ['mGBA', 'https://mgba.io/downloads.html', 'Nothing extra needed.'], gba: ['mGBA', 'https://mgba.io/downloads.html', 'Nothing extra needed.'],
  ds: ['melonDS', 'https://melonds.kuribo64.net/downloads.php', 'Nothing extra needed for most games.'],
  '3ds': ['Azahar', 'https://azahar-emu.org/', 'Games need to be decrypted copies of games you own.'],
  xbox: ['xemu', 'https://xemu.app/', 'BIOS and hard disk image needed: xemu’s setup guide explains how to dump them from your own Xbox.'],
  xbox360: ['Xenia', 'https://xenia.jp/', 'Still developing: many games work, some don’t.'],
  vb: ['Mednafen', 'https://mednafen.github.io/', 'Nothing extra needed.'],
};
const EMU_GUIDE_LINKS = () => [...new Map(Object.values(EMU_GUIDES).map(([n, u]) => [n, u])).entries()].concat([['Sunshine (stream to your phone)', 'https://app.lizardbyte.dev/Sunshine/'], ['Moonlight (stream to your phone)', 'https://moonlight-stream.org/'], ['Ollama (AI helper)', 'https://ollama.com/download']]);
function openEmuGuide(sid) {
  const s = sysById[sid] || { name: sid }; const gd = EMU_GUIDES[sid]; if (!gd) return toast('No guide for this console yet');
  const [emu, url, note] = gd; const cur = (S.config.systems[sid] || {});
  const steps = [
    ['Download ' + emu, `From its official website only: <b>${esc(url)}</b>`, `<button class="btn small" id="gDl">Open download page</button>`],
    ['Install it', `Unzip or install it somewhere easy to find, like <b>D:\\Emulators\\${esc(emu.split(' ')[0])}</b>. ${esc(note)}`, ''],
    ['Connect it', cur.emulator ? `✓ Connected: <b>${esc(fileName(cur.emulator))}</b>` : 'Aero Launcher looks for it automatically. If it isn’t found, choose its .exe.', `<button class="btn small" id="gFind">Find it automatically</button><button class="btn small grey" id="gPick">Choose the .exe</button>`],
    ['Choose your games folder', cur.romDir ? `✓ <b>${esc(cur.romDir)}</b>` : `The folder with your ${esc(s.name)} games.`, `<button class="btn small" id="gRom">Choose folder</button>`],
    ['Recommended settings for your PC', 'Use fullscreen, Vulkan graphics if offered, 2× resolution on your laptop (1× on weaker PCs), and turn on shader caching. Aero Launcher starts games fullscreen for you.', ''],
    ['Test a game', `Go to the ${esc(s.name)} box and start a game. If it closes straight away, Aero Launcher shows what went wrong.`, ''],
  ];
  openModal(`<div class="mhead"><h2>Set up ${esc(s.name)}</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody"><p class="muted" style="margin-top:0">Recommended emulator: <b>${esc(emu)}</b></p>
      ${steps.map(([t, d, btn], i) => `<div class="gstep"><i>${i + 1}</i><div><b>${t}</b><p>${d}</p>${btn ? `<div class="gbtns">${btn}</div>` : ''}</div></div>`).join('')}
      <p class="muted">Aero Launcher never downloads BIOS, firmware, keys or games for you. Dump them from consoles and games you own.</p></div>
    <div class="mfoot"><button class="btn" data-nav id="gDone">Done</button></div>`);
  $('#mx').onclick = closeModal; $('#gDone').onclick = closeModal;
  $('#gDl').onclick = () => window.api.feat('open', url);
  $('#gFind').onclick = async () => { toast('Looking for ' + emu + '…'); const st = await window.api.feat('rescan-emus'); S = { ...S, ...st }; sysById = Object.fromEntries(S.systems.map((x) => [x.id, x])); const e = (S.config.systems[sid] || {}).emulator; toast(e ? '✓ Found ' + fileName(e) : 'Not found yet. Choose the .exe instead.', 3500); openEmuGuide(sid); };
  const setSys = async (k, v) => { const sy = { ...(S.config.systems || {}) }; sy[sid] = { ...(sy[sid] || {}), [k]: v }; S.config.systems = sy; await window.api.saveConfig({ systems: sy }); openEmuGuide(sid); };
  $('#gPick').onclick = async () => { const f = await pickFile('exe', 'Choose ' + emu); if (f) setSys('emulator', f.path); };
  $('#gRom').onclick = async () => { const f = await pickFile('folder', 'Choose your ' + s.name + ' games folder'); if (f) setSys('romDir', f.path); };
}

/* ---------------- Royalty-free music made by the launcher (optional) ---------------- */
// A gentle looping tune made on the fly, in a style that fits the console. Nobody owns it, so it's free to use.
let genMus = null;
function genMusicStop() { if (!genMus) return; const g = genMus; genMus = null; try { g.gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.4); setTimeout(() => { clearInterval(g.timer); try { g.ctx.close(); } catch {} }, 1500); } catch {} }
function genMusicPlay(seedStr, fam) {
  if (genMus && genMus.seed === seedStr) return;
  genMusicStop();
  let seed = 0; for (const c of seedStr) seed = (seed * 31 + c.charCodeAt(0)) >>> 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ctx = new AudioContext(); const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
  const vol = (S.config.musicVolume ?? 0.6) * 0.35; gain.gain.setTargetAtTime(vol, ctx.currentTime, 1.2);
  const scales = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 4, 5, 7, 9, 11]]; const sc = scales[Math.floor(rnd() * scales.length)];
  const root = 196 * Math.pow(2, Math.floor(rnd() * 5) / 12); const wave = fam === 'Nintendo' ? 'square' : fam === 'retro' ? 'square' : fam === 'Xbox' ? 'sawtooth' : 'triangle';
  const prog = [0, 3, 4, 0].map((x) => (x + Math.floor(rnd() * 2)) % sc.length); const pat = Array.from({ length: 8 }, () => Math.floor(rnd() * sc.length * 2));
  const note = (f, t, d, v, type) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); if (type !== 'sine') { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; o.connect(lp).connect(g); } else o.connect(g); g.connect(gain); o.start(t); o.stop(t + d + 0.05); };
  const fq = (deg, oct = 0) => root * Math.pow(2, (sc[deg % sc.length] + 12 * (Math.floor(deg / sc.length) + oct)) / 12);
  let bar = 0; const beat = 0.32;
  const playBar = () => { const t0 = ctx.currentTime + 0.05; const ch = prog[bar % prog.length]; for (const k of [0, 2, 4]) note(fq(ch + k, -1), t0, beat * 8, 0.05, 'sine'); pat.forEach((p, i) => { if (rnd() < 0.82) note(fq(ch + p), t0 + i * beat, beat * 1.6, 0.06, wave); }); bar++; };
  playBar(); const timer = setInterval(playBar, beat * 8 * 1000);
  genMus = { ctx, gain, timer, seed: seedStr };
}

/* ---------------- Aero AI helper (off by default) ---------------- */
let aiMsgs = [];
const AI_SUGGEST = ['Help me set up my PS2 games', 'Why won’t my game start?', 'Which emulator should I use for GameCube?', 'Where should I keep my game files?', 'Make my games run smoother'];
async function aiSettingsHTML() {
  const s = await window.api.feat('ai-status');
  return `<div class="section-h">AI helper <small>runs on this laptop, nothing goes online</small></div>
    <label class="toggle"><input type="checkbox" id="aiOn" ${s.on ? 'checked' : ''}> Aero AI helper (helps set up games, folders and emulators, and fix games that won’t start)</label>
    ${s.on ? (!s.installed ? `<div class="toggle" style="flex-wrap:wrap">Step 1: install Ollama, the free program that runs the AI. <button class="btn small" id="aiDl">Open the Ollama download page</button><span class="muted" style="flex-basis:100%">After installing, come back here.</span></div>`
      : !s.hasModel ? `<div class="toggle" style="flex-wrap:wrap">Step 2: download the AI model (${esc(s.model)}, about 2 GB). <button class="btn small" id="aiPull">Download it</button><span class="muted" id="aiProg" style="flex-basis:100%"></span></div>`
      : `<div class="toggle">Ready. <button class="btn small" id="aiOpen">Ask Aero AI</button><span class="muted">or press ${padStyle === 'ps' ? '△ + □' : 'the AI button'} in the ⋯ menu</span></div>`) : '<p class="muted">When it’s off, nothing is downloaded and it uses no memory.</p>'}
    <p class="muted">The AI only suggests changes. Nothing happens until you press Yes, and it never deletes anything.</p>`;
}
function wireAiSettings() {
  const on = $('#aiOn'); if (!on) return;
  on.onchange = async () => { draft.aiOn = on.checked; S.config.aiOn = on.checked; await window.api.saveConfig({ aiOn: on.checked }); fillAi(); };
  const dl = $('#aiDl'); if (dl) dl.onclick = () => confirmModal('Download Ollama?', 'This opens ollama.com in your browser so you can download and install Ollama (free). Aero Launcher doesn’t install it for you.', 'Open the page', () => { window.api.feat('ai-open-download'); tab = 'tools'; openSettings(); }, () => { tab = 'tools'; openSettings(); });
  const pl = $('#aiPull'); if (pl) pl.onclick = () => confirmModal('Download the AI model?', 'About 2 GB is downloaded by Ollama onto this laptop. It can take a while on slower internet.', 'Download', async () => {
    tab = 'tools'; openSettings();
    window.api.onAi((d) => { const e = $('#aiProg'); if (e && d.progress) e.textContent = d.progress.pct != null ? `Downloading… ${d.progress.pct}%` : d.progress.status || ''; });
    const ok = await window.api.feat('ai-pull'); toast(ok ? '✓ AI model ready' : 'The download didn’t finish. Try again.', 4000); if (modalOpen && tab === 'tools') fillAi();
  }, () => { tab = 'tools'; openSettings(); });
  const op = $('#aiOpen'); if (op) op.onclick = openAi;
}
async function fillAi() { const b = $('#aiBox'); if (!b) return; b.innerHTML = await aiSettingsHTML(); wireAiSettings(); refreshModalNav(true); }
function openAi() {
  if (!S.config.aiOn) { toast('Turn on the AI helper in Settings → Tools first'); return; }
  const draw = () => {
    openModal(`<div class="mhead"><h2>Aero AI</h2><button class="round" id="mx">✕</button></div>
      <div class="mbody aichat" id="aiChat">${aiMsgs.length ? aiMsgs.map((m, i) => `<div class="aim ${m.role}">${esc(m.content).replace(/\n/g, '<br>')}${m.action ? `<div class="aiact"><span>${esc(aiActionText(m.action))}</span><button class="btn small" data-aiyes="${i}">Yes, do it</button></div>` : ''}</div>`).join('') : '<p class="muted">Ask anything about setting up your games. Pick a question or type your own.</p>'}
        <div class="aisug">${AI_SUGGEST.map((q) => `<button class="btn small grey" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>
      <div class="mfoot"><input type="text" id="aiIn" placeholder="Ask Aero AI…" style="flex:1"><button class="btn" data-nav id="aiSend">Ask</button></div>`);
    $('#mx').onclick = closeModal;
    const c = $('#aiChat'); c.scrollTop = c.scrollHeight;
    $('#modalBox').querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => ask(b.dataset.q)));
    $('#aiSend').onclick = () => { const v = $('#aiIn').value.trim(); if (v) ask(v); };
    $('#aiIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = e.target.value.trim(); if (v) ask(v); } });
    $('#modalBox').querySelectorAll('[data-aiyes]').forEach((b) => (b.onclick = () => aiDo(aiMsgs[+b.dataset.aiyes].action)));
  };
  const ask = async (q) => {
    aiMsgs.push({ role: 'user', content: q }); aiMsgs.push({ role: 'assistant', content: '…' }); draw();
    window.api.onAi((d) => { if (d.token != null) { aiMsgs[aiMsgs.length - 1].content = d.token; const last = $('#aiChat .aim.assistant:last-of-type'); if (last) last.innerHTML = esc(d.token).replace(/\n/g, '<br>'); } });
    const r = await window.api.feat('ai-chat', aiMsgs.slice(0, -1).map((m) => ({ role: m.role, content: m.content })));
    aiMsgs[aiMsgs.length - 1] = r.ok ? { role: 'assistant', content: r.text, action: r.action } : { role: 'assistant', content: r.error };
    if (modalOpen) draw();
  };
  draw();
}
function aiActionText(a) {
  const s = sysById[a.system] || { name: a.system };
  return a.do === 'setRomDir' ? `Set the ${s.name} games folder to ${a.path}` : a.do === 'setEmulator' ? `Use ${fileName(a.path)} for ${s.name}` : a.do === 'rescan' ? 'Look for games again' : a.do === 'openGuide' ? `Open the ${s.name} set-up guide` : a.do === 'openSettings' ? `Open Settings → ${a.tab}` : 'Do this';
}
async function aiDo(a) {
  if (!a) return;
  const sy = { ...(S.config.systems || {}) };
  if ((a.do === 'setRomDir' || a.do === 'setEmulator') && a.system && a.path) { sy[a.system] = { ...(sy[a.system] || {}), [a.do === 'setRomDir' ? 'romDir' : 'emulator']: a.path }; S.config.systems = sy; await window.api.saveConfig({ systems: sy }); toast('Done. Looking for games…'); const st2 = await window.api.rescan(); S = { ...S, ...st2 }; sysById = Object.fromEntries(S.systems.map((x) => [x.id, x])); rebuild(); toast(`Found ${S.library.length} games`); }
  else if (a.do === 'rescan') { const st2 = await window.api.rescan(); S = { ...S, ...st2 }; rebuild(); toast(`Found ${S.library.length} games`); }
  else if (a.do === 'openGuide' && a.system) openEmuGuide(a.system);
  else if (a.do === 'openSettings') { tab = a.tab || 'general'; openSettings(); }
}

/* ---------------- Auto-updates ---------------- */
// A new version opens its update window by itself once (so it works with just a controller), then stays as a
// button at the top until you update. Never on top of a game or something you're in the middle of.
function updPopupOnce(info) {
  if (!info || !info.newer) return;
  let seen = ''; try { seen = localStorage.getItem('updSeen') || ''; } catch {}
  if (seen === info.latest) return;
  const tryOpen = (n) => {
    if (document.hidden || !document.hasFocus() || modalOpen || document.getElementById('boot')) { if (n < 120) setTimeout(() => tryOpen(n + 1), 5000); return; }
    try { localStorage.setItem('updSeen', info.latest); } catch {}
    openUpdate(info);
  };
  tryOpen(0);
}
function updBanner(info) {
  if (document.getElementById('updBar') || !info || !info.newer) return;
  const b = document.createElement('button'); b.id = 'updBar'; b.innerHTML = `⬆ Aero Launcher ${esc(info.latest)} is ready <b>Update</b>`;
  b.onclick = () => openUpdate(info); document.body.appendChild(b);
}
function openUpdate(info) {
  openModal(`<div class="mhead"><h2>Update Aero Launcher</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody"><p><b>Version ${esc(info.latest)}</b> is ready (you have ${esc(info.current)}).</p>${info.notes ? `<p class="muted">${esc(info.notes)}</p>` : ''}
      <p class="muted">Your games, music, covers and settings all stay. The current version is backed up first, so it can be put back.</p>
      <p id="updSt"></p></div>
    <div class="mfoot"><button class="btn grey" data-nav id="updLater">Later</button><button class="btn" data-nav id="updGo">Download and restart</button></div>`);
  $('#mx').onclick = closeModal; $('#updLater').onclick = closeModal;
  $('#updGo').onclick = async () => {
    const st = $('#updSt'); st.innerHTML = 'Downloading… <span id="updPct">0%</span>'; $('#updGo').disabled = true;
    const r = await window.api.feat('upd-download');
    if (!r || !r.ok) { st.textContent = (r && r.error) || 'The download didn’t work. Try again later.'; $('#updGo').disabled = false; return; }
    st.textContent = 'Restarting…'; setTimeout(() => window.api.feat('upd-restart'), 600);
  };
}

/* ---------------- Share layouts ---------------- */
async function exportLayout() {
  const e = layEntry(curLayId()); const keep = L.id; L.id = curLayId(); const opts = { ...layOpts() }; L.id = keep;
  for (const k of Object.keys(LAY_COMMON)) if (opts[k] === LAY_COMMON[k]) delete opts[k];
  // a photo background goes inside the file so it works on other PCs (videos are too big and are left out)
  if (opts.wallpaper) { if (opts.wallpaperVideo) { delete opts.wallpaper; delete opts.wallpaperVideo; } else { const d = await window.api.feat('file-data', opts.wallpaper); if (d) opts.wallpaper = d; else delete opts.wallpaper; } }
  const sounds = {}; for (const [k, f] of Object.entries(S.config.soundFiles || {})) { const d = await window.api.feat('file-data', f); if (d) sounds[k] = d; }
  const file = { aeroLayout: 1, name: e.name || LAYOUTS[e.base].name, base: e.base, opts, soundPack: S.config.soundPack || 'auto', sounds };
  const out = await window.api.feat('layout-export', file);
  if (out) toast('Saved — send ' + fileName(out) + ' to anyone with Aero Launcher', 4500);
}
async function importLayout() {
  const f = await pickFile('layout', 'Choose an .aerolayout file'); if (!f) return;
  const j = await window.api.feat('layout-read', f.path);
  if (!j || !j.aeroLayout || !LAYOUTS[j.base]) return toast('That isn’t an Aero layout file');
  const opts = { ...(j.opts || {}) };
  if (opts.wallpaper && /^data:/.test(opts.wallpaper)) { const s2 = await window.api.feat('save-data-file', opts.wallpaper); if (s2) opts.wallpaper = s2.url; else delete opts.wallpaper; }
  const m = { id: 'my-' + Date.now().toString(36), name: String(j.name || 'Imported layout').slice(0, 40), base: j.base, opts };
  const patch = { myLayouts: [...(S.config.myLayouts || []), m], layout: m.id };
  if (j.sounds && Object.keys(j.sounds).length) { const sf = {}; for (const [k, d] of Object.entries(j.sounds)) { const s2 = await window.api.feat('save-data-file', d); if (s2) sf[k] = s2.path; } patch.soundFiles = sf; }
  if (j.soundPack) patch.soundPack = j.soundPack;
  await saveLay(patch); toast('Added “' + m.name + '”'); tab = 'home'; openSettings();
}

/* backlog straight from a game's ⋯ menu */
function openBacklogPick(g) {
  openModal(`<div class="mhead"><h2>Backlog: ${esc(g.name)}</h2><button class="round" id="mx">✕</button></div>
    <div class="mbody"><div class="blrow">${BACKLOG.map(([k, t, ic]) => `<button class="btn ${((g.backlog || '') === k) ? '' : 'grey'}" data-blp="${k}">${ic ? ic + ' ' : ''}${esc(t)}</button>`).join('')}</div>
    <p class="muted">Games you mark show up in the <b>Backlog</b> box on the home screen and in the library.</p></div>`);
  $('#mx').onclick = closeModal;
  $('#modalBox').querySelectorAll('[data-blp]').forEach((b) => (b.onclick = async () => { await setGame(g, { backlog: b.dataset.blp || null }); closeModal(); toast(b.dataset.blp ? 'Backlog: ' + blName(b.dataset.blp) : 'Backlog cleared'); rebuild(); if (typeof layRefresh === 'function') layRefresh(); }));
}

/* ---------------- Find all my games ---------------- */
let finderOn = false;
async function startFinder() {
  if (finderOn) return finderPanel();
  const r = await window.api.feat('find-games'); if (!r) return;
  finderOn = true; finderPanel(); sndPlay('open');
}
function finderPanel(p) {
  let el = $('#finderBar');
  if (!el) { el = document.createElement('div'); el.id = 'finderBar'; el.innerHTML = '<div class="fb-spin"></div><div class="fb-t"><b>Finding your games…</b><span id="fbSub">Starting</span></div><button class="btn small grey" id="fbStop">Stop</button>'; document.body.appendChild(el); $('#fbStop').onclick = () => window.api.feat('find-games-stop'); }
  if (p) $('#fbSub').textContent = `${p.games} found so far • ${p.dirs.toLocaleString()} folders checked`;
}
function finderEvent(d) {
  if (d.running) { finderOn = true; return finderPanel(d); }
  finderOn = false; const el = $('#finderBar'); if (el) el.remove();
  if (!d.done) return;
  // if Settings is open, add what was found to it too, so pressing Save there doesn't undo it
  if (typeof draft !== 'undefined' && draft) {
    draft.autoFolders = [...new Set([...(draft.autoFolders || []), ...(S.config.autoFolders || [])])];
    const ids = new Set((draft.customGames || []).map((g) => g.id)); draft.customGames = [...(draft.customGames || []), ...(S.config.customGames || []).filter((g) => !ids.has(g.id))];
    draft.systems = draft.systems || {}; for (const [k, v] of Object.entries(S.config.systems || {})) if (v && v.emulator && !(draft.systems[k] || {}).emulator) draft.systems[k] = { ...(draft.systems[k] || {}), emulator: v.emulator };
    if (typeof drawTab === 'function' && modalOpen && $('#sbody')) drawTab();
  }
  const parts = [];
  if (d.romFolders) parts.push(`${d.romFolders} new game folder${d.romFolders === 1 ? '' : 's'}`);
  if (d.pc) parts.push(`${d.pc} PC game${d.pc === 1 ? '' : 's'}`);
  if (d.emulators) parts.push(`${d.emulators} emulator${d.emulators === 1 ? '' : 's'}`);
  sndPlay(parts.length ? 'launch' : 'back');
  toast(parts.length ? `✓ Added ${parts.join(', ')}. New games are in their console boxes.` : d.cancelled ? 'Stopped looking for games' : '✓ Finished: everything was already in the launcher', 6000);
}
