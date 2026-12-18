'use strict';
/* ---------------- Dragon Café: a cosy maid-café look ----------------
   A café menu card down the right (your boxes, written like a menu with dotted lines to the number of games),
   a frilly apron shelf along the bottom with your games as tilted photo cards, and a speech bubble that
   "takes your order". Green dragon-scale trim, cream paper and warm orange. Looks best with your own background. */

SND_PACKS.maid = { name: 'Café bell', move: [['triangle', 1568, 0.05, 0.05, 0, 1760]], tab: [['triangle', 1175, 0.07, 0.05]], open: [['triangle', 1318, 0.09, 0.05], ['triangle', 1976, 0.18, 0.04, 0.07]], back: [['triangle', 1318, 0.07, 0.05], ['triangle', 988, 0.12, 0.05, 0.07]], launch: [['triangle', 1568, 0.12, 0.05], ['triangle', 2093, 0.14, 0.05, 0.1], ['sine', 2637, 0.5, 0.04, 0.2]], error: [['triangle', 784, 0.12, 0.05]] };

LAYOUTS.maid = {
  name: 'Dragon Café', group: 'Anime', darkDefault: false, sound: 'maid',
  desc: 'A cosy maid-café look: a café menu of your boxes, a frilly shelf of games as photo cards and a speech bubble that takes your order. Great with your own background picture.',
  st: { zone: 'games', mi: 0, sels: {} },
  homeSel() { return 0; },
  menu() {
    const fs = [{ key: 'recent', name: 'Today\'s specials', games: layRecent(30), cat: null }, ...layFilters().filter((f) => !f.sub)];
    const acts = storeActsRow().map((a) => ({ name: a.act === 'random' ? 'Chef\'s choice' : a.act === 'library' ? 'Full menu' : a.act === 'store' ? 'Shop' : a.name, act: a.act }));
    return [...fs.map((f) => ({ ...f, kind: 'f' })), ...acts.map((a) => ({ ...a, kind: 'act' }))];
  },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    $('#layBg').innerHTML = layWallpaper('<div class="md-bg"></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="md md-libwrap"></div>'; libDraw(root.firstChild, { cls: 'mdlib', cols: 7 }); return; }
    const m = this.menu(); this._m = m; st.mi = Math.min(st.mi, m.length - 1);
    if (this.cur().kind !== 'f' || !this.cur().games.length) st.zone = 'menu';
    root.innerHTML = `<div class="md ${layDark() ? 'dark' : ''}">
      <div class="md-ribbon"><div class="md-logo">${AERO_LOGO}</div><span class="md-clock">${layClock()}</span></div>
      <div class="md-card"><div class="md-card-h">♥ Menu ♥</div>
        <div class="md-items">${m.map((x, i) => `<div class="md-it" data-i="${i}"><span>${esc(x.name)}</span><i></i><b>${x.kind === 'f' ? x.games.length : '♥'}</b></div>`).join('')}</div></div>
      <div class="md-bubble"><b></b><span></span></div>
      <div class="md-shelf"><div class="md-frill"></div><div class="md-row"></div></div>
      <div class="md-quick">${[['a', 'Play'], ['x', 'Options'], ['y', 'Favourite'], ['b', 'Back'], ['start', 'Settings']].map(([k, t]) => `<span>${padLbl(k)} ${t}</span>`).join('')}</div>
    </div>`;
    root.querySelectorAll('.md-it').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (st.mi === i && st.zone === 'menu') this.enter(); else { st.mi = i; st.zone = 'menu'; sndPlay('tab'); this.sel(); } }));
    this.sel();
  },
  cur() { return this._m[this.st.mi]; },
  row() {
    const st = this.st; const f = this.cur(); const row = $('#lay .md-row'); if (!row) return;
    const games = f.kind === 'f' ? f.games : [];
    if (row.dataset.k !== f.key + games.length) {
      row.dataset.k = f.key + games.length;
      row.innerHTML = games.map((g, i) => `<div class="md-g" data-i="${i}" style="--r:${((i * 37) % 9) - 4}deg">${covHTML(g)}${g.fav ? '<em>♥</em>' : ''}</div>`).join('');
      covHydrate(row);
      row.querySelectorAll('.md-g').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (st.zone === 'games' && (st.sels[f.key] || 0) === i) layAct(L.focus); else { st.zone = 'games'; st.sels[f.key] = i; sndPlay('move'); this.sel(); } }));
    }
    const i = Math.min(st.sels[f.key] || 0, Math.max(0, games.length - 1)); st.sels[f.key] = i;
    row.querySelectorAll('.md-g').forEach((e, k) => e.classList.toggle('sel', st.zone === 'games' && k === i));
    const s = row.children[i];
    if (s) { const fresh = !row._shown; row._shown = 1; row.scrollTo({ left: Math.max(0, s.offsetLeft - row.clientWidth / 2 + s.offsetWidth / 2), behavior: fresh ? 'instant' : 'smooth' }); }
  },
  sel() {
    const st = this.st; const root = $('#lay'); const f = this.cur(); if (!f) return;
    root.querySelectorAll('.md-it').forEach((e, k) => { e.classList.toggle('on', k === st.mi); e.classList.toggle('menu', k === st.mi && st.zone === 'menu'); });
    this.row();
    let title, text, item = null;
    if (f.kind === 'act') { title = f.name; text = { store: 'Shall we go shopping for something new?', library: 'Here\'s everything on the menu!', random: 'Leave it to me, I\'ll pick something delicious!', settings: 'Let\'s make the café just how you like it.' }[f.act] || ''; item = actItem(f.act); }
    else if (st.zone === 'menu') { const n = f.games.length; title = f.name; text = n ? `${n} game${n === 1 ? '' : 's'} on this menu. Press ↓ to choose!` : 'Nothing on this menu yet.'; item = f.cat || null; }
    else {
      const g = f.games[st.sels[f.key] || 0]; item = g ? gameItem(g) : null;
      title = g ? g.name : ''; text = g ? `${sysShort(g)}${playSecs(g) >= 60 ? ' • played ' + fmtTime(playSecs(g)) : ''} • One order coming up! Ready to play?` : '';
    }
    root.querySelector('.md-bubble b').textContent = title; root.querySelector('.md-bubble span').textContent = text;
    const b = root.querySelector('.md-bubble'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    layFocus(item, f.cat || null);
  },
  enter() {
    const st = this.st; const f = this.cur();
    if (f.kind === 'act') { sndPlay('open'); return ACTS[f.act].run(); }
    if (!f.games.length) return sndPlay('error');
    st.zone = 'games'; sndPlay('open'); this.sel();
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .md-libwrap'), btn) ? undefined : false;
    const f = this.cur(); const n = f.kind === 'f' ? f.games.length : 0; const i = st.sels[f.key] || 0;
    const step = (d) => { st.mi = (st.mi + d + this._m.length) % this._m.length; sndPlay('tab'); this.sel(); };
    if (btn === 'lb' || btn === 'rb') return step(btn === 'rb' ? 1 : -1);
    if (st.zone === 'menu') {
      if (btn === 'up' || btn === 'down') { const m = Math.max(0, Math.min(this._m.length - 1, st.mi + (btn === 'down' ? 1 : -1))); if (m !== st.mi) { st.mi = m; sndPlay('move'); this.sel(); } }
      else if (btn === 'a' || btn === 'left') this.enter();
      else if (btn === 'b') { if (n) { st.zone = 'games'; sndPlay('back'); this.sel(); } }
      else return false;
      return;
    }
    if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(n - 1, i + (btn === 'right' ? 1 : -1))); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } else if (btn === 'right') { st.zone = 'menu'; sndPlay('tab'); this.sel(); } }
    else if (btn === 'up') { st.zone = 'menu'; sndPlay('tab'); this.sel(); }
    else if (btn === 'down') return false;
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') layFav(L.focus);
    else if (btn === 'b') { if (st.mi) { st.mi = 0; st.zone = 'games'; sndPlay('back'); this.draw(); } }
    else return false;
  },
  tick() { const c = $('#lay .md-clock'); if (c) c.textContent = layClock(); },
  boot() { return `<div class="bmd"><div class="bmd-frill"></div><div class="bmd-logo">${AERO_LOGO}</div><div class="bmd-t">Welcome home!</div></div>`; },
  bootMs: 2600, bootSound() { bootChord([[1568, 0, 0.6, 0.035], [2093, 0.12, 0.6, 0.03], [1318, 0.5, 0.5, 0.035], [1568, 0.62, 1.2, 0.03]]); },
};
