/* =====================================================================
   Row-style home screens: PS5, PS4, Switch and Xbox One styles
   ===================================================================== */
const gameItem = (g) => ({ kind: 'game', game: g, key: g.id });
function rowItems(n, withStore = true, withLib = true) {
  const r = [];
  if (withStore && storeOn()) r.push(actItem('store'));
  r.push(...layRecent(n).map(gameItem));
  r.push(...layCats());
  if (withLib) r.push(actItem('library'));
  return r;
}
function itemName(it) { return it ? (it.kind === 'game' ? it.game.name : it.name) : ''; }
function itemSub(it) {
  if (!it) return '';
  if (it.kind === 'game') { const g = it.game; const p = playSecs(g); return [sysShort(g), p >= 60 ? fmtTime(p) + ' played' : '', g.lastPlayed ? 'Last played ' + ago(g.lastPlayed) : ''].filter(Boolean).join('  •  '); }
  if (it.kind === 'cat') return `${it.games.length} game${it.games.length === 1 ? '' : 's'}`;
  return { store: 'Steam, Epic, Microsoft Store and Game Pass', library: `${games().length} games`, settings: 'Change anything in Aero Launcher', music: 'Box music, playlists and Spotify', shots: 'Your game screenshots', stats: 'Your playtime and achievements', friends: 'See who is online', pad: 'Controllers and profiles', random: 'Can’t decide? Let Aero choose' }[it.act] || '';
}
function tileInner(it, cls = '') {
  if (it.kind === 'game') return covHTML(it.game, 'cfill ' + cls);
  if (it.kind === 'cat') return boxHTML(it, cls);
  return `<div class="lact ${cls}">${ico(it.icon)}</div>`;
}
// hero background for the selected game (Steam hero art, otherwise its cover, blurred and zoomed)
let heroKey = null;
function setHero(host, it, opts = {}) {
  const g = it && it.kind === 'game' ? it.game : null;
  const key = (g ? g.id : (it ? it.key : 'none')) + '|' + (layOpts().wallpaper || '');
  if (key === heroKey && host.firstChild) return;
  heroKey = key;
  const old = [...host.querySelectorAll('.lhero')];
  const d = document.createElement('div'); d.className = 'lhero';
  const wp = layOpts().wallpaper;
  if (wp && !opts.gameArt) d.innerHTML = layWallpaper('');
  else if (g) {
    const hero = heroUrl(g);
    const c = coverCache.get(g.id);
    d.innerHTML = (c ? `<img class="lhero-blur" src="${c.url}">` : `<div class="lhero-fill" style="background:linear-gradient(135deg, ${lighten(sysColor(g.system), .2)}, ${darken(sysColor(g.system), .6)})"></div>`)
      + (hero ? `<img class="lhero-img" src="${hero}">` : (c ? `<img class="lhero-cover" src="${c.url}">` : ''));
    if (!c && !coverCache.has(g.id)) { getCover(g.id); onCover(g.id, (cv) => { if (cv && heroKey === key) { heroKey = null; setHero(host, it, opts); } }); }
  } else d.innerHTML = opts.idle || '';
  const hi = d.querySelector('.lhero-img'); if (hi) hi.addEventListener('error', () => hi.remove());
  if (typeof trailerMaybe === 'function') trailerMaybe(g, d);
  host.appendChild(d);
  requestAnimationFrame(() => d.classList.add('on'));
  old.forEach((o) => { o.classList.remove('on'); setTimeout(() => o.remove(), 700); });
}
// keeps the selected tile at a fixed spot and slides the row (PS4 / PS5 / Xbox style)
function slideRow(row, i, anchorX, gap) {
  const tiles = row.children; if (!tiles.length) return;
  let x = 0; for (let k = 0; k < i; k++) x += tiles[k].offsetWidth + gap;
  row.style.transform = `translateX(${anchorX - x}px)`;
}

/* ---------------- PS5 style ---------------- */
LAYOUTS.ps5 = {
  name: 'PS5 style', group: 'Consoles', darkDefault: true, sound: 'ps5',
  desc: 'Games and Media tabs, a row of game icons along the top and big game artwork filling the screen.',
  defaults: { content: true },
  st: { tab: 0, zone: 'row', top: 0, btn: 0, card: 0 },
  homeSel() { return storeOn() ? 1 : 0; },
  items() { return this.st.tab === 1 ? ['music', 'shots', 'stats', 'friends', 'pad', 'layouts'].map(actItem) : rowItems(14); },
  topItems() { return ['tab0', 'tab1', 'search', 'settings', 'profile']; },
  draw() {
    const root = $('#lay'); const c = layTop();
    if (c.kind === 'library') { root.innerHTML = '<div class="p5 p5-libwrap"></div>'; setHero($('#layBg'), null, { idle: layWallpaper('<div class="p5-idle"></div>') }); libDraw(root.firstChild, { cls: 'p5lib', cols: 7 }); return; }
    const st = this.st; const items = this.items(); c.sel = Math.min(c.sel, items.length - 1);
    root.innerHTML = `<div class="p5">
      <div class="p5-top">
        <div class="p5-tabs"><span data-t="0" class="${st.tab === 0 ? 'on' : ''}">Games</span><span data-t="1" class="${st.tab === 1 ? 'on' : ''}">Media</span></div>
        <div class="p5-right"><span class="p5-ic" data-k="search">${ico('search')}</span><span class="p5-ic" data-k="settings">${ico('settings')}</span><span class="p5-av" data-k="profile">${avIc()}</span><span class="p5-clock">${layClock()}</span></div>
      </div>
      <div class="p5-rowwrap"><div class="p5-row">${items.map((it, i) => `<div class="p5-t ${it.kind}" data-i="${i}">${tileInner(it)}</div>`).join('')}</div><div class="p5-tname"></div></div>
      <div class="p5-info"><div class="p5-ttl"></div><div class="p5-sub"></div>
        <div class="p5-btns"><button class="p5-b p5-play" data-b="0">Play</button><button class="p5-b p5-more" data-b="1">${ico('more')}</button></div></div>
      <div class="p5-cards"></div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.p5-t').forEach((t) => (t.onclick = () => { const i = +t.dataset.i; st.zone = 'row'; if (i === c.sel) layAct(L.focus); else { c.sel = i; this.sel(); } }));
    root.querySelectorAll('.p5-tabs span').forEach((t) => (t.onclick = () => { st.tab = +t.dataset.t; c.sel = st.tab ? 0 : this.homeSel(); sndPlay('tab'); this.draw(); }));
    root.querySelectorAll('[data-k]').forEach((t) => (t.onclick = () => this.topAct(t.dataset.k)));
    root.querySelector('.p5-play').onclick = () => layAct(L.focus); root.querySelector('.p5-more').onclick = () => layOptions(L.focus);
    this.sel(true);
  },
  topAct(k) { if (k === 'search') layOpenLibrary(); else if (k === 'settings') openSettings(); else if (k === 'profile') openProfiles(); else if (k === 'tab0' || k === 'tab1') { this.st.tab = +k.slice(3); layTop().sel = this.st.tab ? 0 : this.homeSel(); this.draw(); } },
  sel(first) {
    const root = $('#lay'); const c = layTop(); const st = this.st; const items = this.items(); const it = items[c.sel];
    const row = root.querySelector('.p5-row'); if (!row) return;
    row.querySelectorAll('.p5-t').forEach((t, i) => t.classList.toggle('sel', i === c.sel && st.zone === 'row'));
    row.querySelectorAll('.p5-t').forEach((t, i) => t.classList.toggle('cur', i === c.sel));
    if (first) row.classList.add('notrans');
    slideRow(row, Math.max(0, c.sel - 1), 70, 14);
    if (first) requestAnimationFrame(() => row.classList.remove('notrans'));
    const nm = root.querySelector('.p5-tname'); nm.textContent = st.zone === 'row' ? itemName(it) : '';
    const cur = row.children[c.sel]; if (cur) nm.style.left = (cur.offsetLeft + parseFloat((row.style.transform.match(/-?[\d.]+/) || [0])[0])) + 'px';
    root.querySelector('.p5-ttl').textContent = itemName(it);
    root.querySelector('.p5-sub').textContent = itemSub(it);
    const play = root.querySelector('.p5-play'); play.textContent = it && it.kind === 'game' ? (it.game.source === 'xbox' && !it.game.installed ? 'Download' : 'Play') : 'Open';
    root.querySelectorAll('.p5-b').forEach((b, i) => b.classList.toggle('sel', st.zone === 'btns' && st.btn === i));
    root.querySelectorAll('.p5-tabs span, .p5-right [data-k]').forEach((e, i) => e.classList.toggle('sel', st.zone === 'top' && st.top === i));
    this.cards(it);
    setHero($('#layBg'), it, { idle: layWallpaper('<div class="p5-idle"></div>') });
    layFocus(it, it && it.kind === 'game' ? null : null);
  },
  cards(it) {
    const host = $('#lay .p5-cards'); if (!host) return; const st = this.st;
    if (layOpts().content === false || !it) { host.innerHTML = ''; return; }
    let list = [];
    if (it.kind === 'game') { const g = it.game; list = games().filter((x) => x.system === g.system && x.id !== g.id).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 6); host.innerHTML = list.length ? `<div class="p5-ch">More from ${esc(sysShort(g))}</div><div class="p5-cr">${list.map((x, i) => `<div class="p5-card ${st.zone === 'cards' && st.card === i ? 'sel' : ''}" data-c="${i}">${covHTML(x, 'wide')}<div class="p5-cn">${esc(x.name)}</div></div>`).join('')}</div>` : ''; }
    else host.innerHTML = '';
    this._cards = list;
    covHydrate(host);
    host.querySelectorAll('.p5-card').forEach((e) => (e.onclick = () => { const g = this._cards[+e.dataset.c]; const items = this.items(); const i = items.findIndex((x) => x.key === g.id); if (i >= 0) { layTop().sel = i; this.st.zone = 'row'; this.sel(); } else { layFocus(gameItem(g)); layAct(L.focus); } }));
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') { if (libInput($('#lay .p5-libwrap'), btn)) return; return false; }
    const items = this.items();
    if (btn === 'b') { if (st.zone !== 'row') { st.zone = 'row'; sndPlay('back'); this.sel(); } return; }
    if (btn === 'lb' || btn === 'rb') { st.tab = btn === 'rb' ? 1 : 0; c.sel = st.tab ? 0 : this.homeSel(); st.zone = 'row'; sndPlay('tab'); this.draw(); return; }
    if (st.zone === 'row') {
      if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(items.length - 1, c.sel + (btn === 'right' ? 1 : -1))); if (s !== c.sel) { c.sel = s; sndPlay('move'); this.sel(); } }
      else if (btn === 'up') { st.zone = 'top'; st.top = st.tab; sndPlay('move'); this.sel(); }
      else if (btn === 'down') { st.zone = 'btns'; st.btn = 0; sndPlay('move'); this.sel(); }
      else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') { layFav(L.focus); }
      else return false;
    } else if (st.zone === 'top') {
      const n = this.topItems().length;
      if (btn === 'left') { st.top = Math.max(0, st.top - 1); sndPlay('move'); this.sel(); } else if (btn === 'right') { st.top = Math.min(n - 1, st.top + 1); sndPlay('move'); this.sel(); }
      else if (btn === 'down') { st.zone = 'row'; sndPlay('move'); this.sel(); } else if (btn === 'a') { sndPlay('open'); this.topAct(this.topItems()[st.top]); }
    } else if (st.zone === 'btns') {
      if (btn === 'left' || btn === 'right') { st.btn = btn === 'right' ? 1 : 0; sndPlay('move'); this.sel(); }
      else if (btn === 'up') { st.zone = 'row'; sndPlay('move'); this.sel(); }
      else if (btn === 'down') { if (this._cards && this._cards.length) { st.zone = 'cards'; st.card = 0; sndPlay('move'); this.cards(items[c.sel]); this.sel(); } }
      else if (btn === 'a') { if (st.btn === 0) layAct(L.focus); else layOptions(L.focus); }
      else if (btn === 'x') layOptions(L.focus);
    } else if (st.zone === 'cards') {
      const n = (this._cards || []).length;
      if (btn === 'left') { st.card = Math.max(0, st.card - 1); sndPlay('move'); this.cards(items[c.sel]); } else if (btn === 'right') { st.card = Math.min(n - 1, st.card + 1); sndPlay('move'); this.cards(items[c.sel]); }
      else if (btn === 'up') { st.zone = 'btns'; sndPlay('move'); this.sel(); }
      else if (btn === 'a') { const g = this._cards[st.card]; const i = items.findIndex((x) => x.key === g.id); if (i >= 0) { c.sel = i; st.zone = 'row'; sndPlay('move'); this.sel(); } else { layFocus(gameItem(g)); layAct(L.focus); } }
    }
  },
  tick() { const e = $('#lay .p5-clock'); if (e) e.textContent = layClock(); },
  boot() { return `<div class="b5"><div class="b5-glow"></div>${AERO_LOGO}<div class="b5-press">Press any button</div></div>`; },
  bootMs: 3600, bootSound() { bootChord([[262, 0, 2.6, 0.05], [392, 0.15, 2.4, 0.04], [523, 0.3, 2.3, 0.035], [784, 0.6, 2, 0.02]]); },
};

/* ---------------- PS4 style ---------------- */
LAYOUTS.ps4 = {
  name: 'PS4 style', group: 'Consoles', darkDefault: false, sound: 'ps4',
  desc: 'A blue wavy background, a row of square tiles with the selected one big at the front and a function bar above.',
  defaults: { theme: 'blue' },
  themes: { blue: ['#0d4fb8', '#03205f', 'Blue (default)'], black: ['#2a2d33', '#07080a', 'Black'], red: ['#b8202c', '#3e0508', 'Red'], purple: ['#5f2bb8', '#1b0745', 'Purple'], green: ['#1f8f4e', '#06331b', 'Green'], gold: ['#b8892a', '#3d2a05', 'Gold'] },
  st: { zone: 'row', top: 0, card: 0 },
  homeSel() { return storeOn() ? 1 : 0; },
  topItems() { return [['store', 'store'], ['updates', 'bell'], ['friends', 'friends'], ['stats', 'trophy'], ['settings', 'settings'], ['power', 'power']].filter(([k]) => k !== 'store' || storeOn()); },
  colors() { const o = layOpts(); const t = this.themes[o.theme] || this.themes.blue; return layDark() ? ['#1c1f24', '#050608'] : t; },
  draw() {
    const root = $('#lay'); const c = layTop(); const st = this.st;
    const [ca, cb] = this.colors();
    $('#layBg').innerHTML = layWallpaper(`<div class="p4-bg" style="--a:${ca};--b:${cb}"><svg class="p4-waves" viewBox="0 0 1600 900" preserveAspectRatio="none"><path class="w1" d="M-100 520 C 300 380, 600 640, 1000 470 S 1500 380, 1800 470"/><path class="w2" d="M-100 600 C 280 470, 700 700, 1050 560 S 1500 470, 1800 560"/><path class="w3" d="M-100 260 C 350 120, 700 360, 1100 180 S 1550 120, 1800 200"/></svg></div>`);
    if (c.kind === 'library') { root.innerHTML = '<div class="p4 p4-libwrap"></div>'; libDraw(root.firstChild, { cls: 'p4lib', cols: 7 }); return; }
    const items = rowItems(16); c.sel = Math.min(c.sel, items.length - 1);
    root.innerHTML = `<div class="p4">
      <div class="p4-top"><div class="p4-icons">${this.topItems().map(([k, ic], i) => `<span class="p4-ic" data-k="${k}">${ico(ic)}${k === 'updates' && emuUpdateCount() ? '<i class="p4-dot">' + emuUpdateCount() + '</i>' : ''}</span>`).join('')}</div>
        <div class="p4-user"><span class="p4-av">${avIc()}</span>${esc(profileName())}</div><div class="p4-trophy">${ico('clock')} ${fmtTime(weekHours())} this week</div><div class="p4-clock">${layClock('ampm')}</div></div>
      <div class="p4-rowwrap"><div class="p4-row">${items.map((it, i) => `<div class="p4-t ${it.kind}" data-i="${i}">${tileInner(it)}<div class="p4-start">${it.kind === 'game' ? 'Start' : 'Open'}</div></div>`).join('')}</div></div>
      <div class="p4-name"></div>
      <div class="p4-cards"></div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.p4-t').forEach((t) => (t.onclick = () => { const i = +t.dataset.i; st.zone = 'row'; if (i === c.sel) layAct(L.focus); else { c.sel = i; this.sel(); } }));
    root.querySelectorAll('.p4-ic').forEach((t) => (t.onclick = () => { sndPlay('open'); ACTS[t.dataset.k].run(); }));
    root.querySelector('.p4-user').onclick = openProfiles;
    this._items = items; this.sel(true);
  },
  sel(first) {
    const root = $('#lay'); const c = layTop(); const st = this.st; const it = this._items[c.sel];
    const row = root.querySelector('.p4-row'); if (!row) return;
    row.querySelectorAll('.p4-t').forEach((t, i) => { t.classList.toggle('sel', i === c.sel); t.classList.toggle('before', i < c.sel); t.classList.toggle('dim', st.zone !== 'row' && i === c.sel); });
    if (first) row.classList.add('notrans');
    slideRow(row, c.sel, 0, 12);
    if (first) requestAnimationFrame(() => row.classList.remove('notrans'));
    const nm = root.querySelector('.p4-name'); nm.textContent = itemName(it);
    root.querySelectorAll('.p4-ic').forEach((e, i) => e.classList.toggle('sel', st.zone === 'top' && st.top === i));
    this.cards(it);
    layFocus(it);
  },
  cards(it) {
    const host = $('#lay .p4-cards'); if (!host) return; const st = this.st;
    if (layOpts().content === false || !it) { host.innerHTML = ''; this._cards = []; return; }
    let cards = [];
    if (it.kind === 'game') {
      const g = it.game;
      cards = [{ t: g.source === 'xbox' && !g.installed ? 'Download' : 'Start', ic: 'play', run: () => layAct(it), big: true },
        { t: 'Options', ic: 'more', run: () => layOptions(it) },
        { t: 'Game info', ic: 'info', run: () => openInfo(g) },
        { t: g.fav ? 'In Favourites' : 'Add to Favourites', ic: 'star', run: () => layFav(it) }];
      const more = games().filter((x) => x.system === g.system && x.id !== g.id).slice(0, 3);
      cards.push(...more.map((x) => ({ g: x, run: () => { const i = this._items.findIndex((y) => y.key === x.id); if (i >= 0) { layTop().sel = i; st.zone = 'row'; this.sel(); } else { layFocus(gameItem(x)); layAct(L.focus); } } })));
    } else cards = [{ t: itemName(it), ic: it.icon || 'library', run: () => layAct(it), big: true, sub: itemSub(it) }];
    this._cards = cards;
    host.innerHTML = cards.map((k, i) => `<div class="p4-card ${k.big ? 'big' : ''} ${k.g ? 'game' : ''} ${st.zone === 'cards' && st.card === i ? 'sel' : ''}" data-c="${i}">${k.g ? covHTML(k.g, 'cfill') + `<div class="p4-cn">${esc(k.g.name)}</div>` : `${ico(k.ic)}<div class="p4-cn">${esc(k.t)}${k.sub ? `<small>${esc(k.sub)}</small>` : ''}</div>`}</div>`).join('');
    covHydrate(host);
    host.querySelectorAll('.p4-card').forEach((e) => (e.onclick = () => this._cards[+e.dataset.c].run()));
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .p4-libwrap'), btn) ? undefined : false;
    const n = this._items.length;
    if (btn === 'b') { if (st.zone !== 'row') { st.zone = 'row'; sndPlay('back'); this.sel(); } return; }
    if (st.zone === 'row') {
      if (btn === 'left' || btn === 'right' || btn === 'lb' || btn === 'rb') { const d = { left: -1, right: 1, lb: -5, rb: 5 }[btn]; const s = Math.max(0, Math.min(n - 1, c.sel + d)); if (s !== c.sel) { c.sel = s; sndPlay('move'); this.sel(); } }
      else if (btn === 'up') { st.zone = 'top'; st.top = 0; sndPlay('tab'); this.sel(); }
      else if (btn === 'down') { if (this._cards && this._cards.length) { st.zone = 'cards'; st.card = 0; sndPlay('move'); this.sel(); } }
      else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
      else return false;
    } else if (st.zone === 'top') {
      const t = this.topItems();
      if (btn === 'left') { st.top = Math.max(0, st.top - 1); sndPlay('move'); this.sel(); } else if (btn === 'right') { st.top = Math.min(t.length - 1, st.top + 1); sndPlay('move'); this.sel(); }
      else if (btn === 'down') { st.zone = 'row'; sndPlay('tab'); this.sel(); } else if (btn === 'a') { sndPlay('open'); ACTS[t[st.top][0]].run(); }
    } else if (st.zone === 'cards') {
      if (btn === 'left') { st.card = Math.max(0, st.card - 1); sndPlay('move'); this.sel(); } else if (btn === 'right') { st.card = Math.min(this._cards.length - 1, st.card + 1); sndPlay('move'); this.sel(); }
      else if (btn === 'up') { st.zone = 'row'; sndPlay('move'); this.sel(); } else if (btn === 'a') { sndPlay('open'); this._cards[st.card].run(); }
      else if (btn === 'x') layOptions(L.focus);
    }
  },
  tick() { const e = $('#lay .p4-clock'); if (e) e.textContent = layClock('ampm'); },
  boot() { const [a, b] = this.colors(); return `<div class="b4" style="--a:${a};--b:${b}"><svg class="b4-w" viewBox="0 0 1600 900" preserveAspectRatio="none"><path d="M-100 520 C 300 380, 600 640, 1000 470 S 1500 380, 1800 470"/></svg>${AERO_LOGO}</div>`; },
  bootMs: 3400, bootSound() { bootChord([[330, 0, 1.6, 0.05], [494, 0.25, 1.6, 0.04], [659, 0.5, 1.8, 0.035], [988, 0.9, 1.6, 0.02]]); },
};

/* ---------------- Switch style ---------------- */
LAYOUTS.switch = {
  name: 'Switch style', group: 'Consoles', darkDefault: false, sound: 'switch',
  desc: 'Big square game tiles in a row, round shortcut buttons underneath, Basic White or Basic Black.',
  st: { zone: 'row', btn: 0 },
  homeSel() { return 0; },
  btns() { return [storeOn() && 'store', 'updates', 'shots', 'cols', 'pad', 'settings', 'power'].filter(Boolean).map(actItem); },
  BTN_COL: { store: '#f5a300', updates: '#e60012', shots: '#2a7de1', cols: '#00a2b8', pad: '#888', settings: '#888', power: '#888' },
  draw() {
    const root = $('#lay'); const c = layTop(); const st = this.st;
    $('#layBg').innerHTML = layWallpaper('<div class="sw-bg"></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="sw sw-libwrap"></div>'; libDraw(root.firstChild, { cls: 'swlib', cols: 6 }); return; }
    const items = layRecent(12).map(gameItem); items.push(...layCats(), actItem('library'));
    c.sel = Math.min(c.sel, items.length - 1);
    const btns = this.btns(); this._items = items; this._btns = btns;
    root.innerHTML = `<div class="sw">
      <div class="sw-top"><span class="sw-av">${avIc()}</span><span class="sw-st"><span class="sw-clock">${layClock()}</span>${ico('wifi')}${ico('battery')}</span></div>
      <div class="sw-name"></div>
      <div class="sw-rowwrap"><div class="sw-row">${items.map((it, i) => `<div class="sw-t ${it.kind}" data-i="${i}">${it.kind === 'act' ? `<div class="sw-all">${ico('grid')}<span>All Software</span></div>` : tileInner(it)}</div>`).join('')}${'<div class="sw-t empty"></div>'.repeat(Math.max(0, 5 - items.length))}</div></div>
      <div class="sw-btns">${btns.map((b, i) => `<div class="sw-b" data-b="${i}" style="--bc:${this.BTN_COL[b.act] || '#888'}">${ico(b.icon)}</div>`).join('')}</div>
      <div class="sw-blbl"></div>
      <div class="sw-foot"><span class="sw-ft">${ico('pad')}</span><span class="sw-ok">${padLbl('a')} OK</span></div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.sw-t[data-i]').forEach((t) => (t.onclick = () => { const i = +t.dataset.i; st.zone = 'row'; if (i === c.sel) layAct(L.focus); else { c.sel = i; this.sel(); } }));
    root.querySelector('.sw-av').onclick = openProfiles;
    root.querySelectorAll('.sw-b').forEach((t) => (t.onclick = () => { st.zone = 'btns'; st.btn = +t.dataset.b; this.sel(); layAct(this._btns[st.btn]); }));
    this.sel(true);
  },
  sel(first) {
    const root = $('#lay'); const c = layTop(); const st = this.st;
    const row = root.querySelector('.sw-row'); if (!row) return;
    const it = st.zone === 'row' ? this._items[c.sel] : this._btns[st.btn];
    row.querySelectorAll('.sw-t[data-i]').forEach((t, i) => { t.classList.toggle('sel', st.zone === 'row' && i === c.sel); t.classList.toggle('cur', i === c.sel); });
    // the row only scrolls when the selection reaches the edge, like the real thing
    const tw = 330, vis = 4; const first0 = this._off || 0;
    let off = first0; if (c.sel < off) off = c.sel; if (c.sel > off + vis - 1) off = c.sel - vis + 1; this._off = off;
    if (first) row.classList.add('notrans');
    row.style.transform = `translateX(${-off * tw}px)`;
    if (first) requestAnimationFrame(() => row.classList.remove('notrans'));
    const nm = root.querySelector('.sw-name');
    nm.textContent = st.zone === 'row' ? itemName(it) : '';
    nm.style.left = (128 + (c.sel - off) * tw + 158) + 'px';
    root.querySelectorAll('.sw-b').forEach((b, i) => b.classList.toggle('sel', st.zone === 'btns' && i === st.btn));
    const bl = root.querySelector('.sw-blbl'); const bEl = root.querySelectorAll('.sw-b')[st.btn];
    bl.textContent = st.zone === 'btns' ? itemName(it) : ''; if (bEl) bl.style.left = (bEl.offsetLeft + bEl.offsetWidth / 2) + 'px';
    layFocus(it);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .sw-libwrap'), btn) ? undefined : false;
    if (st.zone === 'row') {
      if (btn === 'left' || btn === 'right' || btn === 'lb' || btn === 'rb') { const d = { left: -1, right: 1, lb: -5, rb: 5 }[btn]; const s = Math.max(0, Math.min(this._items.length - 1, c.sel + d)); if (s !== c.sel) { c.sel = s; sndPlay('move'); this.sel(); } else sndPlay('error'); }
      else if (btn === 'down') { st.zone = 'btns'; st.btn = Math.min(this._btns.length - 1, Math.max(0, Math.round((c.sel - (this._off || 0)) * 1.3))); sndPlay('move'); this.sel(); }
      else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
      else if (btn === 'b' || btn === 'up') return;
      else return false;
    } else {
      if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(this._btns.length - 1, st.btn + (btn === 'right' ? 1 : -1))); if (s !== st.btn) { st.btn = s; sndPlay('move'); this.sel(); } else sndPlay('error'); }
      else if (btn === 'up' || btn === 'b') { st.zone = 'row'; sndPlay('move'); this.sel(); }
      else if (btn === 'a') layAct(this._btns[st.btn]);
    }
  },
  tick() { const e = $('#lay .sw-clock'); if (e) e.textContent = layClock(); },
  boot() { return `<div class="bsw"><div class="bsw-logo">${AERO_LOGO}</div></div>`; },
  bootMs: 2300, bootSound() { bootChord([[1318, 0, 0.09, 0.06, 'square'], [1760, 0.1, 0.18, 0.05, 'square']]); }, bootSoundAt: 650,
};

/* ---------------- Xbox One style ---------------- */
LAYOUTS.xone = {
  name: 'Xbox One style', group: 'Consoles', darkDefault: true, sound: 'xone',
  desc: 'Big game artwork, a row of game tiles near the bottom and large cards below, with your profile at the top.',
  defaults: { accent: '' },
  accents: { '': ['#107c10', 'Green (default)'], '#744da9': ['#744da9', 'Purple'], '#0078d7': ['#0078d7', 'Blue'], '#e81123': ['#e81123', 'Red'], '#ff8c00': ['#ff8c00', 'Orange'], '#00b7c3': ['#00b7c3', 'Teal'], '#e3008c': ['#e3008c', 'Pink'] },
  st: { zone: 'row', top: 0, card: 0 },
  homeSel() { return 0; },
  topItems() { return [['library', 'library'], storeOn() && ['store', 'store'], ['random', 'random'], ['search', 'search'], ['settings', 'settings']].filter(Boolean); },
  draw() {
    const root = $('#lay'); const c = layTop(); const st = this.st;
    if (c.kind === 'library') { root.innerHTML = '<div class="xo xo-libwrap"></div>'; setHero($('#layBg'), null, { idle: layWallpaper('<div class="xo-idle"></div>') }); libDraw(root.firstChild, { cls: 'xolib', cols: 7 }); return; }
    const items = layRecent(10).map(gameItem).concat(layCats()); c.sel = Math.min(c.sel, items.length - 1); this._items = items;
    const cards = [{ t: 'Browse your games', ic: 'library', act: 'library' }, { t: 'Customise your Home', ic: 'brush', act: 'layouts' }, storeOn() ? { t: 'Store', ic: 'store', act: 'store' } : { t: 'Stats', ic: 'trophy', act: 'stats' }, { t: 'Controllers', ic: 'pad', act: 'pad' }];
    this._cards = cards;
    root.innerHTML = `<div class="xo">
      <div class="xo-top"><div class="xo-prof"><span class="xo-av">${avIc()}</span><div><b>${esc(profileName())}</b><small>${ico('clock')} ${fmtTime(weekHours())} this week</small></div></div>
        <div class="xo-icons">${this.topItems().map(([k, ic]) => `<span class="xo-ic" data-k="${k}">${ico(ic)}</span>`).join('')}</div>
        <div class="xo-st">${ico('battery')}<span class="xo-clock">${layClock('ampm')}</span></div></div>
      <div class="xo-rowwrap"><div class="xo-row">${items.map((it, i) => `<div class="xo-t" data-i="${i}">${tileInner(it)}<div class="xo-tn">${esc(itemName(it))}</div></div>`).join('')}</div></div>
      <div class="xo-cards">${cards.map((k, i) => `<div class="xo-card" data-c="${i}">${k.act === 'library' ? `<div class="xo-mont">${layRecent(4).map((g) => covHTML(g, 'cfill')).join('')}</div>` : ''}<div class="xo-ci">${ico(k.ic)}</div><div class="xo-cn">${esc(k.t)}</div></div>`).join('')}</div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.xo-t').forEach((t) => (t.onclick = () => { const i = +t.dataset.i; st.zone = 'row'; if (i === c.sel) layAct(L.focus); else { c.sel = i; this.sel(); } }));
    root.querySelectorAll('.xo-ic').forEach((t) => (t.onclick = () => this.topAct(t.dataset.k)));
    root.querySelector('.xo-prof').onclick = openProfiles;
    root.querySelectorAll('.xo-card').forEach((t) => (t.onclick = () => { sndPlay('open'); ACTS[this._cards[+t.dataset.c].act].run(); }));
    this.sel(true);
  },
  topAct(k) { sndPlay('open'); if (k === 'search') layOpenLibrary(); else ACTS[k].run(); },
  sel(first) {
    const root = $('#lay'); const c = layTop(); const st = this.st; const it = this._items[c.sel];
    const row = root.querySelector('.xo-row'); if (!row) return;
    row.querySelectorAll('.xo-t').forEach((t, i) => { t.classList.toggle('sel', st.zone === 'row' && i === c.sel); t.classList.toggle('cur', i === c.sel); });
    if (first) row.classList.add('notrans');
    slideRow(row, Math.max(0, c.sel - 3), 0, 20);
    if (first) requestAnimationFrame(() => row.classList.remove('notrans'));
    root.querySelectorAll('.xo-ic').forEach((e, i) => e.classList.toggle('sel', st.zone === 'top' && st.top === i));
    root.querySelectorAll('.xo-card').forEach((e, i) => e.classList.toggle('sel', st.zone === 'cards' && st.card === i));
    setHero($('#layBg'), st.zone === 'row' ? it : (this._heroIt || it), { idle: layWallpaper('<div class="xo-idle"></div>') });
    if (st.zone === 'row') this._heroIt = it;
    layFocus(st.zone === 'row' ? it : st.zone === 'cards' ? actItem(this._cards[st.card].act) : actItem(this.topItems()[st.top][0] === 'search' ? 'library' : this.topItems()[st.top][0]));
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .xo-libwrap'), btn) ? undefined : false;
    if (btn === 'b') { if (st.zone !== 'row') { st.zone = 'row'; sndPlay('back'); this.sel(); } return; }
    const zoneLen = { row: this._items.length, top: this.topItems().length, cards: this._cards.length }[st.zone];
    const key = { row: 'sel', top: 'top', cards: 'card' }[st.zone]; const obj = st.zone === 'row' ? c : st;
    if (btn === 'left' || btn === 'right' || btn === 'lb' || btn === 'rb') { const d = { left: -1, right: 1, lb: -4, rb: 4 }[btn]; const s = Math.max(0, Math.min(zoneLen - 1, obj[key] + d)); if (s !== obj[key]) { obj[key] = s; sndPlay('move'); this.sel(); } return; }
    if (btn === 'up') { if (st.zone === 'cards') st.zone = 'row'; else if (st.zone === 'row') { st.zone = 'top'; st.top = Math.min(st.top, this.topItems().length - 1); } else return; sndPlay('move'); this.sel(); return; }
    if (btn === 'down') { if (st.zone === 'top') st.zone = 'row'; else if (st.zone === 'row') { st.zone = 'cards'; st.card = Math.min(st.card, this._cards.length - 1); } else return; sndPlay('move'); this.sel(); return; }
    if (btn === 'a') { if (st.zone === 'row') layAct(L.focus); else if (st.zone === 'top') this.topAct(this.topItems()[st.top][0]); else { sndPlay('open'); ACTS[this._cards[st.card].act].run(); } return; }
    if (btn === 'x') return layOptions(L.focus); if (btn === 'y') return layFav(L.focus);
    return false;
  },
  tick() { const e = $('#lay .xo-clock'); if (e) e.textContent = layClock('ampm'); },
  boot() { return `<div class="bxo"><div class="bxo-orb"></div>${AERO_LOGO}</div>`; },
  bootMs: 3600, bootSound() { bootChord([[196, 0, 2.6, 0.05], [294, 0.2, 2.4, 0.04], [392, 0.5, 2.2, 0.035], [587, 0.9, 1.8, 0.025]]); },
};
