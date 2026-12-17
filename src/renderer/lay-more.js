/* =====================================================================
   PS3 (cross bar), Xbox 360 (tile dashboard) and Wii (channel grid) styles
   ===================================================================== */

/* ---------------- PS3 style ---------------- */
const XMB_MONTHS = ['#9a8f6d', '#6b8f3a', '#4c9a3f', '#c67fa3', '#c45f9e', '#8a8f99', '#2f7f8a', '#3f6fae', '#6a49a8', '#c08a2e', '#8a5a2b', '#a32b2b'];
LAYOUTS.ps3 = {
  name: 'PS3 style', group: 'Consoles', darkDefault: false, sound: 'ps3',
  desc: 'Categories across the screen and games down the middle, over a flowing wave that changes colour each month.',
  defaults: { colour: 'month', wave: true },
  st: { ci: 0, rows: {} },
  homeSel() { return 0; },
  cats() {
    const out = [{ key: 'set', name: 'Settings', icon: 'settings', items: [['home', 'Home screen & sounds', 'brush'], ['consoles', 'Consoles & games', 'pad'], ['music', 'Music & Look', 'music'], ['tools', 'Tools', 'settings'], ['storage', 'Storage & Updates', 'bell'], ['saves', 'Saves', 'folder'], ['stats', 'Stats', 'trophy'], ['friends', 'Friends', 'friends'], ['shots', 'Screenshots', 'photo'], ['general', 'General', 'settings'], ['power', 'Turn off Aero Launcher', 'power']].map(([k, n, ic]) => ({ kind: 'set', key: 'set:' + k, tab: k, name: n, icon: ic })) }];
    if (storeOn()) out.push({ key: 'store', name: 'Store', icon: 'store', items: [actItem('store')] });
    for (const b of layBoxes()) {
      const icon = { recent: 'clock', fav: 'star', most: 'trophy', cols: 'folder', all: 'library', steam: 'grid', pc: 'monitor', 'fam:PlayStation': 'pad', 'fam:Nintendo': 'handheld', 'fam:Xbox': 'disc' }[b.key] || (b.key.startsWith('sys:') ? 'joystick' : 'pad');
      const items = b.consoles && b.key !== 'cols' ? b.games.slice().sort(byName).map(gameItem) : b.consoles ? b.consoles.map((c) => c) : b.games.map(gameItem);
      out.push({ key: b.key, name: b.name, icon, items, cat: b });
    }
    return out;
  },
  colour() { const o = layOpts(); if (layDark()) return '#1b1b1f'; return o.colour && o.colour !== 'month' ? o.colour : XMB_MONTHS[new Date().getMonth()]; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    const col = this.colour();
    if (!$('#layBg .xm-bg') || this._col !== col || this._wp !== layOpts().wallpaper) {
      this._col = col; this._wp = layOpts().wallpaper;
      $('#layBg').innerHTML = layWallpaper(`<div class="xm-bg" style="--a:${lighten(col, .25)};--b:${darken(col, .55)}"></div>`) + (layOpts().wave !== false ? '<canvas class="xm-wave"></canvas>' : '');
      this.wave();
    }
    if (c.kind === 'library') { root.innerHTML = '<div class="xm xm-libwrap"></div>'; libDraw(root.firstChild, { cls: 'xmlib', cols: 7 }); return; }
    const cats = this.cats(); this._cats = cats;
    if (!this._init) { this._init = true; const i = cats.findIndex((x) => x.key !== 'set' && x.key !== 'store'); st.ci = i >= 0 ? i : 0; }
    st.ci = Math.min(st.ci, cats.length - 1);
    root.innerHTML = `<div class="xm">
      <div class="xm-clock">${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' })} ${layClock()}</div>
      <div class="xm-cats">${cats.map((k, i) => `<div class="xm-c" data-c="${i}">${ico(k.icon)}<span>${esc(k.name)}</span></div>`).join('')}</div>
      <div class="xm-items"></div>
      <div class="xm-hint">${padLbl('a')} Select ${padLbl('x')} Options ${padLbl('b')} Back</div>
    </div>`;
    root.querySelectorAll('.xm-c').forEach((e) => (e.onclick = () => { st.ci = +e.dataset.c; sndPlay('tab'); this.sel(); }));
    this.sel(true);
  },
  wave() {
    cancelAnimationFrame(L.raf);
    const cv = $('#layBg .xm-wave'); if (!cv) return;
    const ctx = cv.getContext('2d'); let t0 = performance.now(), last = 0;
    const step = (t) => {
      if (!cv.isConnected) return;
      if (document.body.classList.contains('paused')) { L.raf = requestAnimationFrame(step); return; }
      // drawn at 30 frames a second (15 and half size in Smooth mode), and the canvas is only resized when the window is
      const low = document.body.classList.contains('lowfx'); const gap = low ? 66 : 33;
      if (t - last < gap) { L.raf = requestAnimationFrame(step); return; } last = t;
      const sc = low ? 0.5 : 1, W = Math.round(innerWidth * sc), H = Math.round(innerHeight * sc);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const w = W, h = H; const s = (t - t0) / 1000 * (layOpts().motion === 'calm' ? 0.5 : 1);
      ctx.clearRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = h * 0.52 + Math.sin(x / w * 5 + s * (0.35 + k * 0.12) + k) * h * 0.06 + Math.sin(x / w * 11 - s * 0.6 + k * 2) * h * 0.018;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.22 - k * 0.05})`; ctx.lineWidth = (2 + k * 10) * sc; ctx.shadowColor = 'rgba(255,255,255,.6)'; ctx.shadowBlur = low ? 0 : 18;
        ctx.stroke();
      }
      L.raf = requestAnimationFrame(step);
    };
    L.raf = requestAnimationFrame(step);
  },
  sel(first) {
    const root = $('#lay'); const st = this.st; const cats = this._cats; const cat = cats[st.ci]; if (!cat) return;
    const CX = 440;
    root.querySelectorAll('.xm-c').forEach((e, i) => { e.style.transform = `translateX(${CX + (i - st.ci) * 170 - 60}px)`; e.classList.toggle('sel', i === st.ci); });
    const r = st.rows[cat.key] || 0; const n = cat.items.length; const ri = Math.min(r, Math.max(0, n - 1)); st.rows[cat.key] = ri;
    const host = root.querySelector('.xm-items');
    if (host.dataset.cat !== cat.key) {
      host.dataset.cat = cat.key;
      host.innerHTML = cat.items.map((it, i) => `<div class="xm-i" data-i="${i}"><div class="xm-ic">${it.kind === 'game' ? covHTML(it.game, 'cfill') : it.kind === 'cat' ? boxHTML(it) : `<div class="lact">${ico(it.icon)}</div>`}</div><div class="xm-t"><b>${esc(it.name || itemName(it))}</b><small>${esc(it.kind === 'set' ? '' : itemSub(it))}</small></div></div>`).join('') || '<div class="xm-i empty"><div class="xm-t"><b>Nothing here yet</b></div></div>';
      host.querySelectorAll('.xm-i[data-i]').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (i === st.rows[cat.key]) this.act(); else { st.rows[cat.key] = i; this.sel(); } }));
      covHydrate(host);
      if (!first) { host.classList.add('swap'); requestAnimationFrame(() => host.classList.remove('swap')); }
    }
    host.querySelectorAll('.xm-i[data-i]').forEach((e, i) => {
      const d = i - ri; const y = d < 0 ? 150 + d * 74 : 290 + d * 78 + (d > 0 ? 34 : 0);
      e.style.transform = `translate(${CX - 46}px, ${y}px)`; e.classList.toggle('sel', d === 0); e.classList.toggle('above', d < 0);
      e.style.opacity = y < -80 || y > 900 ? 0 : '';
    });
    const it = cat.items[ri];
    layFocus(it && it.kind === 'set' ? null : it, cat.cat && !cat.cat.consoles ? cat.cat : null);
  },
  act() {
    const cat = this._cats[this.st.ci]; const it = cat.items[this.st.rows[cat.key] || 0]; if (!it) return;
    if (it.kind === 'set') { sndPlay('open'); if (it.tab === 'power') return ACTS.power.run(); tab = it.tab; return openSettings(); }
    if (it.kind === 'cat') { sndPlay('open'); return layOpenCat(it); }
    layAct(it);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .xm-libwrap'), btn) ? undefined : false;
    const cat = this._cats[st.ci]; const n = cat.items.length; const r = st.rows[cat.key] || 0;
    if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(this._cats.length - 1, st.ci + (btn === 'right' ? 1 : -1))); if (s !== st.ci) { st.ci = s; sndPlay('tab'); this.sel(); } }
    else if (btn === 'up' || btn === 'down' || btn === 'lb' || btn === 'rb') { const d = { up: -1, down: 1, lb: -6, rb: 6 }[btn]; const s = Math.max(0, Math.min(n - 1, r + d)); if (s !== r) { st.rows[cat.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'a') this.act();
    else if (btn === 'x') { const it = cat.items[r]; if (it && it.kind !== 'set') layOptions(it); }
    else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (r > 0) { st.rows[cat.key] = 0; sndPlay('back'); this.sel(); } }
    else return false;
  },
  unmount() { cancelAnimationFrame(L.raf); },
  tick() { const e = $('#lay .xm-clock'); if (e) e.textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' }) + ' ' + layClock(); },
  boot() { const col = this.colour(); return `<div class="b3" style="--a:${lighten(col, .3)};--b:${darken(col, .6)}"><svg class="b3-w" viewBox="0 0 1600 900" preserveAspectRatio="none"><path d="M-50 470 C 300 400, 600 560, 900 470 S 1400 400, 1650 470"/><path d="M-50 500 C 350 430, 650 600, 950 500 S 1450 430, 1650 500"/></svg>${AERO_LOGO}</div>`; },
  bootMs: 4200, bootSound() { bootChord([[220, 0, 3.6, 0.04], [330, 0.3, 3.3, 0.035], [440, 0.6, 3.1, 0.03], [554, 1.0, 2.8, 0.025], [880, 1.5, 2.4, 0.015]]); },
};

/* ---------------- Xbox 360 style ---------------- */
LAYOUTS.x360 = {
  name: 'Xbox 360 style', group: 'Consoles', darkDefault: false, sound: 'x360',
  desc: 'Text tabs across the top (home, games, collections, store, settings) and a grid of big and small tiles.',
  defaults: {},
  st: { tab: 0, zone: 'tiles', ti: 3 },
  homeSel() { return 0; },
  tabs() { return ['home', 'games', 'collections', storeOn() && 'store', 'settings'].filter(Boolean); },
  // tile positions on the 1600 × 900 canvas (from the real dashboard's proportions)
  HOME: [[207, 227, 235, 173], [207, 408, 235, 173], [207, 588, 235, 176], [449, 227, 627, 354], [451, 588, 308, 176], [767, 588, 309, 176], [1084, 227, 235, 173], [1084, 408, 235, 173], [1084, 588, 235, 176]],
  tiles(name) {
    const g = (i) => { const r = layRecent(8)[i]; return r ? { kind: 'game', game: r, key: r.id, label: 'Play ' + r.name } : null; };
    const green = (act, label, icon) => ({ ...actItem(act), green: true, label: label || ACTS[act].name, icon: icon || ACTS[act].icon });
    if (name === 'home') return [g(1), { ...actItem('cols'), green: true, label: 'My Pins', icon: 'pin', pins: true }, { kind: 'act', key: 'act:recent', act: 'library', green: true, label: 'Recent', icon: 'clock', name: 'Recent', recent: true }, g(0), g(2), g(3), g(4), storeOn() ? green('store') : green('stats'), green('random', 'Pick a game')].map((x, i) => x || green(i % 2 ? 'library' : 'settings'));
    if (name === 'games') { const bx = layBoxes().filter((b) => !['recent', 'fav', 'most', 'cols'].includes(b.key)); return [green('library', 'My games', 'library'), ...bx.slice(0, 7).map((b) => ({ ...b, label: b.name })), green('random', 'Pick a game')]; }
    if (name === 'collections') { const bx = layBoxes().filter((b) => ['recent', 'fav', 'most', 'cols'].includes(b.key)); return [...bx.map((b) => ({ ...b, label: b.name })), green('cols', 'My Collections', 'folder'), green('layouts', 'Customise home', 'brush')]; }
    if (name === 'store') return [green('store', 'Store', 'store'), green('store', 'Game Pass', 'grid'), green('store', 'Deals', 'star'), green('updates', 'Updates', 'bell')];
    return [['home', 'Home screen', 'brush'], ['consoles', 'Consoles', 'pad'], ['music', 'Music & Look', 'music'], ['tools', 'Tools', 'settings'], ['storage', 'Storage', 'folder'], ['saves', 'Saves', 'clock'], ['general', 'General', 'info'], ['power', 'Turn Off', 'power']].map(([t, n, ic]) => ({ kind: 'set', key: 'set:' + t, tab: t, label: n, icon: ic, green: true, dim: false }));
  },
  rects(name, n) {
    if (name === 'home') return this.HOME;
    const out = []; const big = name === 'games' || name === 'collections';
    for (let i = 0; i < n; i++) {
      if (big && i === 0) { out.push([207, 227, 470, 354]); continue; }
      const k = big ? i - 1 : i; const cols = big ? 4 : 4; const W = big ? 262 : 268, H = big ? 173 : 262, X0 = big ? 690 : 207, gap = 8;
      out.push([X0 + (k % cols) * (W + gap), 227 + Math.floor(k / cols) * ((big ? 173 : 262) + gap + (big ? 0 : 0)), W, H]);
    }
    return out;
  },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    $('#layBg').innerHTML = layWallpaper('<div class="x3-bg"></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="x3 x3-libwrap"></div>'; libDraw(root.firstChild, { cls: 'x3lib', cols: 7 }); return; }
    const tabs = this.tabs(); st.tab = Math.min(st.tab, tabs.length - 1);
    const name = tabs[st.tab]; const tiles = this.tiles(name); const R = this.rects(name, tiles.length);
    this._tiles = tiles; this._rects = R;
    if (st.ti >= tiles.length) st.ti = 0;
    root.innerHTML = `<div class="x3">
      <div class="x3-av">${avIc()}</div>
      <div class="x3-tabs">${tabs.map((t, i) => `<span data-t="${i}" class="${i === st.tab ? 'on' : ''}">${t}</span>`).join('')}</div>
      <div class="x3-panel">${tiles.map((t, i) => { const [x, y, w, h] = R[i] || [0, 0, 0, 0]; const big = w > 400;
        const inner = t.kind === 'game' ? covHTML(t.game, big ? 'whole-ok' : 'cfill') : t.kind === 'cat' ? boxHTML(t) : `<div class="x3-gi">${ico(t.icon)}</div>`;
        return `<div class="x3-t ${t.green ? 'green' : ''} ${big ? 'big' : ''}" data-i="${i}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${inner}<div class="x3-l">${esc(t.label || t.name || '')}</div></div>`; }).join('')}</div>
      <div class="x3-peek"></div>
      <div class="x3-hint">${padLbl('a')} Select</div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.x3-t').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; st.zone = 'tiles'; if (i === st.ti) this.act(); else { st.ti = i; this.sel(); } }));
    root.querySelectorAll('.x3-tabs span').forEach((e) => (e.onclick = () => { this.goTab(+e.dataset.t); }));
    root.querySelector('.x3-av').onclick = openProfiles;
    this.sel(true);
  },
  goTab(i) {
    const st = this.st; if (i === st.tab) return; const dir = i > st.tab ? 1 : -1;
    st.tab = i; st.ti = this.tabs()[i] === 'home' ? 3 : 0; st.zone = 'tiles'; sndPlay('tab'); this.draw();
    const p = $('#lay .x3-panel'); if (p) { p.classList.add('notrans', dir > 0 ? 'in-r' : 'in-l'); requestAnimationFrame(() => { p.classList.remove('notrans'); requestAnimationFrame(() => p.classList.remove('in-r', 'in-l')); }); }
  },
  sel() {
    const root = $('#lay'); const st = this.st;
    root.querySelectorAll('.x3-t').forEach((e, i) => e.classList.toggle('sel', st.zone === 'tiles' && i === st.ti));
    root.querySelectorAll('.x3-tabs span').forEach((e, i) => e.classList.toggle('sel', st.zone === 'tabs' && i === st.tab));
    const t = this._tiles[st.ti];
    layFocus(st.zone === 'tiles' && t && t.kind !== 'set' ? (t.kind === 'act' ? actItem(t.act) : t) : null);
  },
  act() {
    const t = this._tiles[this.st.ti]; if (!t) return;
    if (t.kind === 'set') { sndPlay('open'); if (t.tab === 'power') return ACTS.power.run(); tab = t.tab; return openSettings(); }
    if (t.pins) { sndPlay('open'); if (!(S.config.pins || []).length) return toast('No pins yet. Press ' + (padStyle === 'ps' ? '□' : 'X') + ' on a game and choose Pin to Home.', 4000); return layOpenLibrary('pins', 'My Pins'); }
    if (t.recent) { sndPlay('open'); return layOpenLibrary('recent', 'Recent'); }
    if (t.kind === 'act') { sndPlay('open'); return ACTS[t.act].run(); }
    layAct(t);
  },
  // move to the tile whose centre is nearest in the pressed direction
  near(dir) {
    const R = this._rects; const [x, y, w, h] = R[this.st.ti]; const cx = x + w / 2, cy = y + h / 2;
    let best = -1, bs = 1e9;
    R.forEach(([X, Y, W, H], i) => {
      if (i === this.st.ti || i >= this._tiles.length) return;
      const dx = X + W / 2 - cx, dy = Y + H / 2 - cy;
      const ok = { left: X + W <= x + 4, right: X >= x + w - 4, up: Y + H <= y + 4, down: Y >= y + h - 4 }[dir];
      if (!ok) return;
      const main = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy), side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const sc = main + side * 1.6; if (sc < bs) { bs = sc; best = i; }
    });
    return best;
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .x3-libwrap'), btn) ? undefined : false;
    const tabs = this.tabs();
    if (btn === 'lb' || btn === 'rb') { const i = Math.max(0, Math.min(tabs.length - 1, st.tab + (btn === 'rb' ? 1 : -1))); if (i !== st.tab) this.goTab(i); return; }
    if (st.zone === 'tabs') {
      if (btn === 'left' || btn === 'right') { const i = Math.max(0, Math.min(tabs.length - 1, st.tab + (btn === 'right' ? 1 : -1))); if (i !== st.tab) { this.goTab(i); st.zone = 'tabs'; this.sel(); } }
      else if (btn === 'down' || btn === 'a') { st.zone = 'tiles'; sndPlay('move'); this.sel(); }
      return;
    }
    if (['left', 'right', 'up', 'down'].includes(btn)) {
      const n = this.near(btn);
      if (n >= 0) { st.ti = n; sndPlay('move'); this.sel(); }
      else if (btn === 'up') { st.zone = 'tabs'; sndPlay('move'); this.sel(); }
      else if (btn === 'right' && st.tab < tabs.length - 1) this.goTab(st.tab + 1);
      else if (btn === 'left' && st.tab > 0) { this.goTab(st.tab - 1); }
      return;
    }
    if (btn === 'a') return this.act();
    if (btn === 'x') { const t = this._tiles[st.ti]; if (t && (t.kind === 'game' || t.kind === 'cat')) layOptions(t); return; }
    if (btn === 'y') return layFav(L.focus);
    if (btn === 'b') { if (st.tab !== 0) this.goTab(0); return; }
    return false;
  },
  boot() { return `<div class="b360"><div class="b360-r r1"></div><div class="b360-r r2"></div><div class="b360-r r3"></div>${AERO_LOGO}</div>`; },
  bootMs: 3600, bootSound() { bootChord([[261, 0, 1.2, 0.04], [329, 0.15, 1.2, 0.035], [392, 0.3, 1.3, 0.035], [523, 0.5, 1.6, 0.03], [1046, 1.0, 1.4, 0.012]]); },
};

/* ---------------- Wii style ---------------- */
LAYOUTS.wii = {
  name: 'Wii style', group: 'Consoles', darkDefault: false, sound: 'wii',
  desc: 'Pages of 12 rounded channels with a big clock at the bottom. Select a channel to see it up close, then Start.',
  defaults: { order: 'recent' },
  st: { page: 0, i: 0, zone: 'grid', btn: 0, zoom: null },
  homeSel() { return 0; },
  channels() {
    const o = layOpts().order;
    let G = games().slice();
    if (o === 'name') G.sort(byName); else if (o === 'console') G.sort((a, b) => sysName(a.system).localeCompare(sysName(b.system)) || byName(a, b)); else G = layRecent(G.length);
    if (o !== 'recent') { const favs = G.filter((g) => g.fav); G = favs.concat(G.filter((g) => !g.fav)); }
    const out = [{ ...actItem('library'), chan: 'Game Library' }];
    if (storeOn()) out.push({ ...actItem('store'), chan: 'Store' });
    out.push(...layCats().map((c) => ({ ...c, chan: c.name })));
    out.push(...G.map(gameItem));
    return out;
  },
  SLOT: { x0: 86, y0: 46, w: 340, h: 192, gx: 22, gy: 22 },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    $('#layBg').innerHTML = layWallpaper('<div class="wi-bg"></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="wi wi-libwrap"></div>'; libDraw(root.firstChild, { cls: 'wilib', cols: 6 }); return; }
    const ch = this.channels(); this._ch = ch;
    const pages = Math.max(1, Math.ceil(ch.length / 12)); st.page = Math.min(st.page, pages - 1); this._pages = pages;
    const S0 = this.SLOT; const slots = [];
    for (let k = 0; k < 12; k++) {
      const idx = st.page * 12 + k; const it = ch[idx]; const x = S0.x0 + (k % 4) * (S0.w + S0.gx), y = S0.y0 + Math.floor(k / 4) * (S0.h + S0.gy);
      const inner = !it ? '' : it.kind === 'game' ? `${covHTML(it.game, 'cfill')}` : it.kind === 'cat' ? `<div class="wi-cat">${boxHTML(it)}</div>` : `<div class="wi-act">${ico(it.icon)}<span>${esc(it.chan || it.name)}</span></div>`;
      slots.push(`<div class="wi-s ${it ? '' : 'empty'}" data-k="${k}" style="left:${x}px;top:${y}px">${inner}</div>`);
    }
    const d = new Date();
    root.innerHTML = `<div class="wi">
      <div class="wi-grid">${slots.join('')}</div>
      ${pages > 1 ? `<div class="wi-arr l ${st.page ? '' : 'off'}" data-p="-1">◀</div><div class="wi-arr r ${st.page < pages - 1 ? '' : 'off'}" data-p="1">▶</div>` : ''}
      <div class="wi-bar"><svg viewBox="0 0 1600 220" preserveAspectRatio="none"><path d="M0 70 C 300 70, 420 30, 560 30 L 1040 30 C 1180 30, 1300 70, 1600 70 L1600 220 L0 220Z"/></svg>
        <div class="wi-clock">${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div><div class="wi-date">${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'numeric' })}</div>
        <div class="wi-btn l" data-b="0"><img src="logo.png"></div><div class="wi-btn r" data-b="1">${ico('mail')}${emuUpdateCount() ? '<i></i>' : ''}</div>
        <div class="wi-pg">${pages > 1 ? Array.from({ length: pages }, (_, i) => `<i class="${i === st.page ? 'on' : ''}"></i>`).join('') : ''}</div></div>
      <div class="wi-tip"></div>
      <div class="wi-zoom hidden"></div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.wi-s[data-k]').forEach((e) => (e.onclick = () => { const k = +e.dataset.k; if (!ch[st.page * 12 + k]) return; st.zone = 'grid'; if (k === st.i) this.act(); else { st.i = k; this.sel(); } }));
    root.querySelectorAll('.wi-arr').forEach((e) => (e.onclick = () => this.page(+e.dataset.p)));
    root.querySelectorAll('.wi-btn').forEach((e) => (e.onclick = () => { st.zone = 'btns'; st.btn = +e.dataset.b; this.act(); }));
    this.sel();
  },
  page(d) { const st = this.st; const p = Math.max(0, Math.min(this._pages - 1, st.page + d)); if (p === st.page) return sndPlay('error'); st.page = p; st.i = Math.min(st.i, Math.max(0, this._ch.length - p * 12 - 1)); sndPlay('tab'); this.draw(); const g = $('#lay .wi-grid'); if (g) { g.classList.add(d > 0 ? 'in-r' : 'in-l'); requestAnimationFrame(() => requestAnimationFrame(() => g.classList.remove('in-r', 'in-l'))); } },
  sel() {
    const root = $('#lay'); const st = this.st;
    root.querySelectorAll('.wi-s').forEach((e, k) => e.classList.toggle('sel', st.zone === 'grid' && k === st.i));
    root.querySelectorAll('.wi-btn').forEach((e, k) => e.classList.toggle('sel', st.zone === 'btns' && k === st.btn));
    const it = st.zone === 'grid' ? this._ch[st.page * 12 + st.i] : null;
    const tip = root.querySelector('.wi-tip');
    if (it) { const S0 = this.SLOT; const x = S0.x0 + (st.i % 4) * (S0.w + S0.gx) + S0.w / 2, y = S0.y0 + Math.floor(st.i / 4) * (S0.h + S0.gy); tip.textContent = it.chan || itemName(it); tip.style.left = x + 'px'; tip.style.top = (y + S0.h + 4) + 'px'; tip.classList.add('on'); }
    else if (st.zone === 'btns') { tip.textContent = st.btn ? 'Updates & news' : 'Settings'; tip.style.left = (st.btn ? 1460 : 140) + 'px'; tip.style.top = '700px'; tip.classList.add('on'); }
    else tip.classList.remove('on');
    layFocus(it);
  },
  act() {
    const st = this.st;
    if (st.zone === 'btns') { sndPlay('open'); return st.btn ? ACTS.updates.run() : openSettings(); }
    const it = this._ch[st.page * 12 + st.i]; if (!it) return;
    if (it.kind === 'act') { sndPlay('open'); return ACTS[it.act].run(); }
    if (it.kind === 'cat') { sndPlay('open'); return layOpenCat(it); } // a console box opens its games
    this.zoom(it);
  },
  // the channel preview screen with "Menu" and "Start" buttons
  zoom(it) {
    const z = $('#lay .wi-zoom'); const st = this.st; st.zoom = it; st.zb = 1; sndPlay('open');
    const g = it.game; const c = coverCache.get(g.id);
    z.innerHTML = `<div class="wi-zbg">${c ? `<img class="wi-zblur" src="${c.url}"><img class="wi-zcov" src="${c.url}">` : `<div class="wi-zph" style="--sc:${sysColor(g.system)}">${esc(g.name)}</div>`}<div class="wi-zt"><b>${esc(g.name)}</b><small>${esc(itemSub(it))}</small></div></div>
      <div class="wi-zbtns"><div class="wi-zb" data-z="0">Menu</div><div class="wi-zb" data-z="1">Start</div></div>`;
    z.classList.remove('hidden'); requestAnimationFrame(() => z.classList.add('on'));
    z.querySelectorAll('.wi-zb').forEach((b) => (b.onclick = () => { st.zb = +b.dataset.z; this.zact(); }));
    this.zsel();
  },
  zsel() { $('#lay .wi-zoom').querySelectorAll('.wi-zb').forEach((b, i) => b.classList.toggle('sel', i === this.st.zb)); },
  zclose() { const z = $('#lay .wi-zoom'); this.st.zoom = null; z.classList.remove('on'); sndPlay('back'); setTimeout(() => z.classList.add('hidden'), 350); },
  zact() { if (this.st.zb === 1) { const it = this.st.zoom; this.zclose(); layFocus(it); layAct(it); } else this.zclose(); },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .wi-libwrap'), btn) ? undefined : false;
    if (st.zoom) {
      if (btn === 'left' || btn === 'right') { st.zb = btn === 'right' ? 1 : 0; sndPlay('move'); this.zsel(); }
      else if (btn === 'a') this.zact(); else if (btn === 'b') this.zclose(); else if (btn === 'x') layOptions(st.zoom);
      return;
    }
    if (btn === 'lb' || btn === 'rb') return this.page(btn === 'rb' ? 1 : -1);
    if (st.zone === 'btns') {
      if (btn === 'left' || btn === 'right') { st.btn = btn === 'right' ? 1 : 0; sndPlay('move'); this.sel(); }
      else if (btn === 'up' || btn === 'b') { st.zone = 'grid'; sndPlay('move'); this.sel(); }
      else if (btn === 'a') this.act();
      return;
    }
    const n = Math.min(12, this._ch.length - st.page * 12);
    const col = st.i % 4, row = Math.floor(st.i / 4);
    if (btn === 'right') { if (col < 3 && st.i + 1 < n) { st.i++; sndPlay('move'); this.sel(); } else if (st.page < this._pages - 1) { st.i = row * 4; this.page(1); } else sndPlay('error'); }
    else if (btn === 'left') { if (col > 0) { st.i--; sndPlay('move'); this.sel(); } else if (st.page > 0) { st.page--; st.i = row * 4 + 3; sndPlay('tab'); this.draw(); } else sndPlay('error'); }
    else if (btn === 'down') { if (st.i + 4 < n) { st.i += 4; sndPlay('move'); this.sel(); } else { st.zone = 'btns'; st.btn = col < 2 ? 0 : 1; sndPlay('move'); this.sel(); } }
    else if (btn === 'up') { if (row > 0) { st.i -= 4; sndPlay('move'); this.sel(); } }
    else if (btn === 'a') this.act();
    else if (btn === 'x') { const it = this._ch[st.page * 12 + st.i]; if (it && it.kind === 'game') layOptions(it); }
    else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') return;
    else return false;
  },
  tick() { const e = $('#lay .wi-clock'); if (e) e.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); },
  boot() { return `<div class="bwi">${AERO_LOGO}<p>Welcome back! Remember to take a break now and then,<br>and enjoy your games.</p><div class="bwi-press">Press ${padLbl('a')} to continue.</div></div>`; },
  bootMs: 1800, bootWait: true, bootSound() { bootChord([[784, 0, 0.25, 0.04], [1046, 0.12, 0.4, 0.035]]); },
};
