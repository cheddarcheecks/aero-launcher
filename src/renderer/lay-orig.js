/* =====================================================================
   Aero's own layouts: Game Shelf, Arcade Wheel, Minimal, Library Grid and Cinema
   ===================================================================== */
// rows of games used by Shelf and Cinema: Continue playing, Favourites, then each box
function layRows() {
  const rows = [];
  const rec = layRecent(14).filter(inRecent).slice(0, S.config.recentMax ?? 6); if (rec.length) rows.push({ key: 'recent', name: 'Continue playing', games: rec });
  const pins = (S.config.pins || []).map((id) => S.library.find((g) => g.id === id)).filter((g) => g && !g.hidden); if (pins.length) rows.push({ key: 'pins', name: 'Pinned', games: pins });
  for (const b of layBoxes()) { if (b.key === 'recent' || b.key === 'all' || !b.games.length) continue; if (b.key === 'cols') { for (const c of b.consoles) if (c.games.length) rows.push({ key: c.key, name: c.name, games: c.games, cat: c }); continue; } rows.push({ key: b.key, name: b.name, games: b.key.startsWith('fam:') ? b.games.slice().sort(byName) : b.games, cat: b }); }
  if (!rows.length) rows.push({ key: 'all', name: 'All games', games: games().slice().sort(byName) });
  return rows;
}
function storeActsRow() { return [storeOn() && actItem('store'), actItem('library'), actItem('random'), actItem('settings')].filter(Boolean); }

/* ---------------- Game Shelf ---------------- */
LAYOUTS.shelf = {
  name: 'Game Shelf', group: 'Aero originals', darkDefault: false, sound: 'wood',
  desc: 'Your game cases standing on wooden shelves, one shelf per box. The selected game slides out towards you.',
  defaults: { wood: 'oak' },
  woods: { oak: ['#b98a55', '#8a5f32', 'Oak'], walnut: ['#6e4a2f', '#4a2f1c', 'Walnut'], white: ['#f2efe9', '#cfc8bb', 'White'], black: ['#3a3a3d', '#1c1c1e', 'Black'] },
  st: { r: 0, cols: {} },
  homeSel() { return 0; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    const w = this.woods[layOpts().wood] || this.woods.oak;
    $('#layBg').innerHTML = layWallpaper(`<div class="sh-bg ${layDark() ? 'dark' : ''}"></div>`);
    if (c.kind === 'library') { root.innerHTML = '<div class="sh sh-libwrap"></div>'; libDraw(root.firstChild, { cls: 'shlib', cols: 7 }); return; }
    const rows = layRows(); this._rows = rows; st.r = Math.min(st.r, rows.length - 1);
    root.innerHTML = `<div class="sh" style="--w1:${w[0]};--w2:${w[1]}">
      <div class="sh-info"><b></b><small></small></div>
      <div class="sh-acts">${storeActsRow().map((a, i) => `<span class="sh-a" data-a="${a.act}">${ico(a.icon)}</span>`).join('')}</div>
      <div class="sh-rows">${rows.map((r, ri) => `<div class="sh-row" data-r="${ri}"><div class="sh-plaque">${esc(r.name)}</div><div class="sh-cases">${r.games.map((g, i) => `<div class="sh-case" data-i="${i}">${covHTML(g)}</div>`).join('')}</div><div class="sh-plank"></div></div>`).join('')}</div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.sh-case').forEach((e) => (e.onclick = () => { const ri = +e.parentElement.parentElement.dataset.r, i = +e.dataset.i; if (ri === st.r && i === (st.cols[rows[ri].key] || 0)) layAct(L.focus); else { st.r = ri; st.cols[rows[ri].key] = i; this.sel(); } }));
    root.querySelectorAll('.sh-a').forEach((e) => (e.onclick = () => { sndPlay('open'); ACTS[e.dataset.a].run(); }));
    this.sel(true);
  },
  sel(first) {
    const root = $('#lay'); const st = this.st; const rows = this._rows; const row = rows[st.r];
    const i = Math.min(st.cols[row.key] || 0, row.games.length - 1); st.cols[row.key] = i;
    const wrap = root.querySelector('.sh-rows'); if (first) wrap.classList.add('notrans');
    wrap.style.transform = `translateY(${-Math.max(0, st.r - 1) * 300}px)`;
    root.querySelectorAll('.sh-row').forEach((rEl, ri) => {
      const cases = rEl.querySelector('.sh-cases'); const ci = st.cols[rows[ri].key] || 0;
      cases.style.transform = `translateX(${-Math.max(0, ci - 3) * 168}px)`;
      rEl.querySelectorAll('.sh-case').forEach((e, k) => e.classList.toggle('sel', ri === st.r && k === ci));
      rEl.classList.toggle('cur', ri === st.r);
    });
    if (first) requestAnimationFrame(() => wrap.classList.remove('notrans'));
    const g = row.games[i];
    root.querySelector('.sh-info b').textContent = g ? g.name : '';
    root.querySelector('.sh-info small').textContent = g ? itemSub(gameItem(g)) : '';
    layFocus(g ? gameItem(g) : null, row.cat);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .sh-libwrap'), btn) ? undefined : false;
    const rows = this._rows; const row = rows[st.r]; const i = st.cols[row.key] || 0;
    if (btn === 'left' || btn === 'right' || btn === 'lb' || btn === 'rb') { const d = { left: -1, right: 1, lb: -5, rb: 5 }[btn]; const s = Math.max(0, Math.min(row.games.length - 1, i + d)); if (s !== i) { st.cols[row.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'up' || btn === 'down') { const r = Math.max(0, Math.min(rows.length - 1, st.r + (btn === 'down' ? 1 : -1))); if (r !== st.r) { st.r = r; sndPlay('tab'); this.sel(); } }
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (st.r) { st.r = 0; sndPlay('back'); this.sel(); } }
    else return false;
  },
  boot() { return `<div class="bsh">${AERO_LOGO}<div class="bsh-plank"></div></div>`; },
  bootMs: 2400, bootSound() { bootChord([[196, 0, 0.5, 0.06, 'triangle'], [262, 0.18, 0.6, 0.05, 'triangle'], [392, 0.36, 0.9, 0.04, 'triangle']]); },
};

/* ---------------- Arcade Wheel ---------------- */
LAYOUTS.wheel = {
  name: 'Arcade Wheel', group: 'Aero originals', darkDefault: true, sound: 'retro',
  desc: 'A spinning wheel of game names down the right, with a big preview of the selected game. Great for retro games.',
  st: { fi: 0, sels: {} },
  homeSel() { return 0; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    if (c.kind === 'library') { root.innerHTML = '<div class="wh wh-libwrap"></div>'; libDraw(root.firstChild, { cls: 'whlib', cols: 7 }); return; }
    const fs = layFilters(); this._fs = fs; st.fi = Math.min(st.fi, fs.length - 1);
    const f = fs[st.fi] || { games: [], name: '' };
    root.innerHTML = `<div class="wh ${layDark() ? '' : 'light'}">
      <div class="wh-box"><span class="wh-arr">${padLbl('lb')}</span><b>${esc(f.name)}</b><span class="wh-arr">${padLbl('rb')}</span></div>
      <div class="wh-prev"><div class="wh-cov"></div><div class="wh-meta"><b></b><small></small><div class="wh-play">${padLbl('a')} Play  ${padLbl('x')} Options</div></div></div>
      <div class="wh-wheel">${f.games.map((g, i) => `<div class="wh-i" data-i="${i}"><span>${esc(g.name)}</span></div>`).join('')}</div>
    </div>`;
    root.querySelectorAll('.wh-i').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (i === (st.sels[f.key] || 0)) layAct(L.focus); else { st.sels[f.key] = i; this.sel(); } }));
    this.sel();
  },
  sel() {
    const root = $('#lay'); const st = this.st; const f = this._fs[st.fi]; if (!f) return;
    const i = Math.min(st.sels[f.key] || 0, f.games.length - 1); st.sels[f.key] = Math.max(0, i);
    root.querySelectorAll('.wh-i').forEach((e, k) => {
      const d = k - i; const vis = Math.abs(d) <= 5;
      e.style.transform = `translate(${d * d * 11}px, ${d * 88}px) rotate(${d * 2.5}deg) scale(${d === 0 ? 1.1 : 1 - Math.min(0.3, Math.abs(d) * 0.05)})`; e.style.zIndex = 20 - Math.abs(d);
      e.style.opacity = vis ? (d === 0 ? 1 : 0.75 - Math.abs(d) * 0.08) : 0;
      e.classList.toggle('sel', d === 0);
    });
    const g = f.games[i];
    const cov = root.querySelector('.wh-cov');
    cov.innerHTML = g ? covHTML(g) : ''; covHydrate(cov);
    if (g) { cov.firstChild.classList.add('pop'); }
    root.querySelector('.wh-meta b').textContent = g ? g.name : 'No games here yet';
    root.querySelector('.wh-meta small').textContent = g ? itemSub(gameItem(g)) : '';
    setHero($('#layBg'), g ? gameItem(g) : null, { idle: '<div class="wh-idle"></div>' });
    layFocus(g ? gameItem(g) : null, f.cat);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .wh-libwrap'), btn) ? undefined : false;
    const f = this._fs[st.fi]; const n = f ? f.games.length : 0; const i = st.sels[f.key] || 0;
    if (btn === 'up' || btn === 'down') { const s = (i + (btn === 'down' ? 1 : -1) + n) % Math.max(1, n); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(n - 1, i + (btn === 'right' ? 8 : -8))); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'lb' || btn === 'rb') { st.fi = (st.fi + (btn === 'rb' ? 1 : -1) + this._fs.length) % this._fs.length; sndPlay('tab'); this.draw(); }
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (st.fi) { st.fi = 0; sndPlay('back'); this.draw(); } }
    else return false;
  },
  boot() { return `<div class="bwh"><div class="bwh-rays"></div>${AERO_LOGO}<div class="bwh-ins">PRESS START</div></div>`; },
  bootMs: 2600, bootSound() { bootChord([[523, 0, 0.12, 0.04, 'square'], [659, 0.12, 0.12, 0.04, 'square'], [784, 0.24, 0.12, 0.04, 'square'], [1046, 0.36, 0.4, 0.04, 'square']]); },
};

/* ---------------- Minimal ---------------- */
LAYOUTS.minimal = {
  name: 'Minimal', group: 'Aero originals', darkDefault: true, sound: 'ps5',
  desc: 'One large cover in the middle on a soft blurred background, with almost nothing else on screen.',
  st: { fi: 0, sels: {} },
  homeSel() { return 0; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    if (c.kind === 'library') { root.innerHTML = '<div class="mn mn-libwrap"></div>'; libDraw(root.firstChild, { cls: 'mnlib', cols: 7 }); return; }
    const fs = [{ key: 'recent', name: 'Recently played', games: layRecent(30) }, ...layFilters()]; this._fs = fs; st.fi = Math.min(st.fi, fs.length - 1);
    const f = fs[st.fi];
    root.innerHTML = `<div class="mn ${layDark() ? '' : 'light'}"><div class="mn-box">${esc(f.name)}</div><div class="mn-strip">${f.games.map((g, i) => `<div class="mn-c" data-i="${i}">${covHTML(g)}</div>`).join('')}</div><div class="mn-t"><b></b><small></small></div><div class="mn-bar"><i></i></div></div>`;
    covHydrate(root);
    root.querySelectorAll('.mn-c').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (i === (st.sels[f.key] || 0)) layAct(L.focus); else { st.sels[f.key] = i; this.sel(); } }));
    this.sel(true);
  },
  sel(first) {
    const root = $('#lay'); const st = this.st; const f = this._fs[st.fi]; const n = f.games.length;
    const i = Math.min(st.sels[f.key] || 0, Math.max(0, n - 1)); st.sels[f.key] = i;
    const strip = root.querySelector('.mn-strip'); if (first) strip.classList.add('notrans');
    strip.querySelectorAll('.mn-c').forEach((e, k) => { const d = k - i; e.style.transform = `translateX(${d * 300 + (d > 0 ? 90 : d < 0 ? -90 : 0)}px) scale(${d === 0 ? 1 : 0.62})`; e.style.opacity = Math.abs(d) > 3 ? 0 : d === 0 ? 1 : 0.35; e.classList.toggle('sel', d === 0); });
    if (first) requestAnimationFrame(() => strip.classList.remove('notrans'));
    const g = f.games[i];
    root.querySelector('.mn-t b').textContent = g ? g.name : '';
    root.querySelector('.mn-t small').textContent = g ? sysShort(g) + (playSecs(g) >= 60 ? '  ·  ' + fmtTime(playSecs(g)) : '') : '';
    root.querySelector('.mn-bar i').style.width = (n ? ((i + 1) / n) * 100 : 0) + '%';
    setHero($('#layBg'), g ? gameItem(g) : null, { idle: '<div class="mn-idle"></div>' });
    layFocus(g ? gameItem(g) : null, f.cat);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .mn-libwrap'), btn) ? undefined : false;
    const f = this._fs[st.fi]; const n = f.games.length; const i = st.sels[f.key] || 0;
    if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(n - 1, i + (btn === 'right' ? 1 : -1))); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'up' || btn === 'down' || btn === 'lb' || btn === 'rb') { st.fi = (st.fi + (btn === 'down' || btn === 'rb' ? 1 : -1) + this._fs.length) % this._fs.length; sndPlay('tab'); this.draw(); }
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (st.fi) { st.fi = 0; sndPlay('back'); this.draw(); } }
    else return false;
  },
  boot() { return `<div class="bmn">${AERO_LOGO}</div>`; },
  bootMs: 1800, bootSound() { bootChord([[440, 0, 1.4, 0.03], [660, 0.2, 1.3, 0.02]]); },
};

/* ---------------- Library Grid ---------------- */
LAYOUTS.grid = {
  name: 'Library Grid', group: 'Aero originals', darkDefault: true, sound: 'aero',
  desc: 'Every game in a neat grid, with your boxes down the side. Handy once your collection gets big.',
  st: { zone: 'grid', fi: 0, sel: 0, si: 0 },
  homeSel() { return 0; },
  draw() {
    const root = $('#lay'); const st = this.st;
    $('#layBg').innerHTML = layWallpaper(`<div class="gr-bg ${layDark() ? '' : 'light'}"></div>`);
    const fs = layFilters(); this._fs = fs; st.fi = Math.min(st.fi, fs.length - 1); const f = fs[st.fi] || { games: [] };
    st.sel = Math.min(st.sel, Math.max(0, f.games.length - 1));
    const side = [...fs.map((x, i) => ({ t: x.name, n: x.games.length, fi: i, sub: x.sub })), ...storeActsRow().filter((a) => a.act !== 'library').map((a) => ({ t: a.name, act: a.act, icon: a.icon }))];
    this._side = side;
    root.innerHTML = `<div class="gr ${layDark() ? '' : 'light'}">
      <div class="gr-side"><img class="gr-logo" src="logo.png">${side.map((x, i) => `<div class="gr-s ${x.sub ? 'sub' : ''} ${x.fi === st.fi ? 'on' : ''}" data-s="${i}">${x.act ? ico(x.icon) : ''}<span>${esc(x.t)}</span>${x.n != null ? `<i>${x.n}</i>` : ''}</div>`).join('')}</div>
      <div class="gr-main"><div class="gr-head"><h2>${esc(f.name || '')}</h2><span class="gr-clock">${layClock()}</span></div>
        <div class="gr-grid">${f.games.map((g, i) => `<div class="gr-i" data-i="${i}">${covHTML(g)}${g.fav ? '<em>★</em>' : ''}</div>`).join('')}</div>
        <div class="gr-det"><b></b><small></small><span>${padLbl('a')} Play ${padLbl('x')} Options ${padLbl('y')} Favourite</span></div></div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.gr-i').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; st.zone = 'grid'; if (i === st.sel) layAct(L.focus); else { st.sel = i; this.sel(); } }));
    root.querySelectorAll('.gr-s').forEach((e) => (e.onclick = () => { st.si = +e.dataset.s; this.sact(); }));
    this.sel(true);
  },
  sact() { const st = this.st; const x = this._side[st.si]; if (x.act) { sndPlay('open'); return ACTS[x.act].run(); } st.fi = x.fi; st.sel = 0; st.zone = 'grid'; sndPlay('tab'); this.draw(); },
  cols() { return 7; },
  sel(first) {
    const root = $('#lay'); const st = this.st; const f = this._fs[st.fi] || { games: [] };
    root.querySelectorAll('.gr-i').forEach((e, i) => e.classList.toggle('sel', st.zone === 'grid' && i === st.sel));
    root.querySelectorAll('.gr-s').forEach((e, i) => e.classList.toggle('sel', st.zone === 'side' && i === st.si));
    const se = root.querySelector('.gr-s.sel') || root.querySelector('.gr-s.on'); if (se) se.scrollIntoView({ block: 'nearest' });
    const el = root.querySelector(`.gr-i[data-i="${st.sel}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: first ? 'auto' : 'smooth' });
    const g = f.games[st.sel];
    root.querySelector('.gr-det b').textContent = g ? g.name : 'No games here yet';
    root.querySelector('.gr-det small').textContent = g ? itemSub(gameItem(g)) : '';
    layFocus(st.zone === 'grid' && g ? gameItem(g) : null, f.cat);
  },
  input(btn) {
    const st = this.st; const f = this._fs[st.fi] || { games: [] }; const n = f.games.length; const C = this.cols();
    if (st.zone === 'side') {
      if (btn === 'up' || btn === 'down') { st.si = Math.max(0, Math.min(this._side.length - 1, st.si + (btn === 'down' ? 1 : -1))); sndPlay('move'); this.sel(); }
      else if (btn === 'right' || btn === 'b') { st.zone = 'grid'; sndPlay('move'); this.sel(); }
      else if (btn === 'a') this.sact();
      return;
    }
    if (btn === 'left' && st.sel % C === 0) { st.zone = 'side'; st.si = this._side.findIndex((x) => x.fi === st.fi); sndPlay('move'); this.sel(); return; }
    const d = { left: -1, right: 1, up: -C, down: C }[btn];
    if (d) { const s = Math.max(0, Math.min(n - 1, st.sel + d)); if (s !== st.sel) { st.sel = s; sndPlay('move'); this.sel(); } return; }
    if (btn === 'lb' || btn === 'rb') { st.fi = (st.fi + (btn === 'rb' ? 1 : -1) + this._fs.length) % this._fs.length; st.sel = 0; sndPlay('tab'); this.draw(); return; }
    if (btn === 'a') return layAct(L.focus); if (btn === 'x') return layOptions(L.focus); if (btn === 'y') { layFav(L.focus); return; }
    if (btn === 'b') { if (st.sel) { st.sel = 0; sndPlay('back'); this.sel(); } return; }
    return false;
  },
  tick() { const e = $('#lay .gr-clock'); if (e) e.textContent = layClock(); },
  boot() { return `<div class="bgr">${'<i></i>'.repeat(28)}${AERO_LOGO}</div>`; },
  bootMs: 2200, bootSound() { bootChord([[392, 0, 0.6, 0.04], [587, 0.15, 0.8, 0.03]]); },
};

/* ---------------- Cinema ---------------- */
LAYOUTS.cinema = {
  name: 'Cinema', group: 'Aero originals', darkDefault: true, sound: 'xone',
  desc: 'Full-screen artwork with the game’s title and details, like a streaming app, and rows of games along the bottom.',
  st: { r: 0, cols: {}, zone: 'rows', btn: 0 },
  homeSel() { return 0; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    if (c.kind === 'library') { root.innerHTML = '<div class="cn cn-libwrap"></div>'; libDraw(root.firstChild, { cls: 'cnlib', cols: 7 }); return; }
    const rows = layRows(); this._rows = rows; st.r = Math.min(st.r, rows.length - 1);
    root.innerHTML = `<div class="cn">
      <div class="cn-top"><img src="logo.png" class="cn-logo"><div class="cn-acts">${storeActsRow().map((a) => `<span class="cn-a" data-a="${a.act}">${ico(a.icon)}<em>${esc(a.name)}</em></span>`).join('')}</div><span class="cn-clock">${layClock()}</span></div>
      <div class="cn-hero"><h1></h1><div class="cn-meta"></div><div class="cn-btns"><button class="cn-b" data-b="0">${ico('play')} Play</button><button class="cn-b sec" data-b="1">${ico('more')} Options</button><button class="cn-b sec" data-b="2">${ico('info')} Info</button></div></div>
      <div class="cn-rows">${rows.map((r, ri) => `<div class="cn-row" data-r="${ri}"><div class="cn-rn">${esc(r.name)}</div><div class="cn-tiles">${r.games.map((g, i) => `<div class="cn-t" data-i="${i}">${covHTML(g, 'wide')}<span>${esc(g.name)}</span></div>`).join('')}</div></div>`).join('')}</div>
    </div>`;
    covHydrate(root);
    root.querySelectorAll('.cn-t').forEach((e) => (e.onclick = () => { const ri = +e.closest('.cn-row').dataset.r, i = +e.dataset.i; st.zone = 'rows'; if (ri === st.r && i === (st.cols[rows[ri].key] || 0)) layAct(L.focus); else { st.r = ri; st.cols[rows[ri].key] = i; this.sel(); } }));
    root.querySelectorAll('.cn-b').forEach((e) => (e.onclick = () => { st.btn = +e.dataset.b; this.bact(); }));
    root.querySelectorAll('.cn-a').forEach((e) => (e.onclick = () => { sndPlay('open'); ACTS[e.dataset.a].run(); }));
    this.sel(true);
  },
  bact() { const b = this.st.btn; if (b === 0) layAct(L.focus); else if (b === 1) layOptions(L.focus); else if (L.focus && L.focus.kind === 'game') openInfo(L.focus.game); },
  sel(first) {
    const root = $('#lay'); const st = this.st; const rows = this._rows; const row = rows[st.r];
    const i = Math.min(st.cols[row.key] || 0, row.games.length - 1); st.cols[row.key] = i;
    const wrap = root.querySelector('.cn-rows'); if (first) wrap.classList.add('notrans');
    wrap.style.transform = `translateY(${-st.r * 214}px)`;
    root.querySelectorAll('.cn-row').forEach((rEl, ri) => {
      const ci = st.cols[rows[ri].key] || 0; rEl.querySelector('.cn-tiles').style.transform = `translateX(${-Math.max(0, ci - 1) * 300}px)`;
      rEl.querySelectorAll('.cn-t').forEach((e, k) => e.classList.toggle('sel', st.zone === 'rows' && ri === st.r && k === ci));
      rEl.classList.toggle('cur', ri === st.r); rEl.classList.toggle('gone', ri < st.r);
    });
    if (first) requestAnimationFrame(() => wrap.classList.remove('notrans'));
    root.querySelectorAll('.cn-b').forEach((e, k) => e.classList.toggle('sel', st.zone === 'btns' && k === st.btn));
    root.querySelectorAll('.cn-a').forEach((e, k) => e.classList.toggle('sel', st.zone === 'acts' && k === st.btn));
    const g = row.games[i];
    root.querySelector('.cn-hero h1').textContent = g ? g.name : '';
    root.querySelector('.cn-meta').innerHTML = g ? `<span class="cn-sys">${esc(sysShort(g))}</span>${playSecs(g) >= 60 ? `<span>${fmtTime(playSecs(g))} played</span>` : ''}${g.lastPlayed ? `<span>Last played ${ago(g.lastPlayed)}</span>` : ''}${g.fav ? '<span>★ Favourite</span>' : ''}` : '';
    setHero($('#layBg'), g ? gameItem(g) : null, { idle: '<div class="cn-idle"></div>' });
    layFocus(g ? gameItem(g) : null, row.cat);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .cn-libwrap'), btn) ? undefined : false;
    const rows = this._rows; const row = rows[st.r]; const i = st.cols[row.key] || 0;
    if (st.zone === 'acts') {
      const n = storeActsRow().length;
      if (btn === 'left' || btn === 'right') { st.btn = Math.max(0, Math.min(n - 1, st.btn + (btn === 'right' ? 1 : -1))); sndPlay('move'); this.sel(); }
      else if (btn === 'down' || btn === 'b') { st.zone = 'btns'; st.btn = 0; sndPlay('move'); this.sel(); }
      else if (btn === 'a') { sndPlay('open'); ACTS[storeActsRow()[st.btn].act].run(); }
      return;
    }
    if (st.zone === 'btns') {
      if (btn === 'left' || btn === 'right') { st.btn = Math.max(0, Math.min(2, st.btn + (btn === 'right' ? 1 : -1))); sndPlay('move'); this.sel(); }
      else if (btn === 'down' || btn === 'b') { st.zone = 'rows'; sndPlay('move'); this.sel(); }
      else if (btn === 'up') { st.zone = 'acts'; st.btn = 0; sndPlay('move'); this.sel(); }
      else if (btn === 'a') this.bact();
      return;
    }
    if (btn === 'left' || btn === 'right' || btn === 'lb' || btn === 'rb') { const d = { left: -1, right: 1, lb: -4, rb: 4 }[btn]; const s = Math.max(0, Math.min(row.games.length - 1, i + d)); if (s !== i) { st.cols[row.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'down') { if (st.r < rows.length - 1) { st.r++; sndPlay('tab'); this.sel(); } }
    else if (btn === 'up') { if (st.r > 0) { st.r--; sndPlay('tab'); this.sel(); } else { st.zone = 'btns'; st.btn = 0; sndPlay('move'); this.sel(); } }
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (st.r) { st.r = 0; sndPlay('back'); this.sel(); } }
    else return false;
  },
  tick() { const e = $('#lay .cn-clock'); if (e) e.textContent = layClock(); },
  boot() { return `<div class="bcn"><div class="bcn-bar t"></div><div class="bcn-bar b"></div>${AERO_LOGO}</div>`; },
  bootMs: 2800, bootSound() { bootChord([[110, 0, 2.2, 0.06], [165, 0.05, 2.2, 0.04], [220, 0.4, 1.8, 0.03]]); },
};

/* The Aero coverflow itself, so it shows up in the list with the others */
LAYOUTS.aero = {
  name: 'Aero Original', group: 'Aero', darkDefault: false, sound: null,
  desc: 'Your Aero Launcher coverflow: game cases getting smaller to the right, a reflective floor and big Play and Settings buttons.',
  boot() { return `<div class="bae"><div class="bae-ring"></div>${AERO_LOGO}</div>`; },
  bootMs: 2200, bootSound() { bootChord([[523, 0, 0.8, 0.035], [784, 0.12, 0.9, 0.03], [1046, 0.24, 1.0, 0.02]]); },
};
